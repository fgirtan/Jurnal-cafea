import Anthropic from '@anthropic-ai/sdk';
import type { CoffeeFields } from '../types';
import { getApiKey, getModel } from './settings';

const FIELDS: (keyof CoffeeFields)[] = [
  'brand', 'name', 'origin', 'region', 'producer', 'process', 'varietal',
  'roastLevel', 'roastDate', 'altitude', 'tastingNotes', 'weight',
];

const SCHEMA = {
  type: 'object',
  properties: Object.fromEntries(FIELDS.map((f) => [f, { type: 'string' }])),
  required: FIELDS,
  additionalProperties: false,
};

const SYSTEM = `You read photos of specialty coffee bags and labels and extract the coffee's details for a personal coffee journal written in Romanian.

Return one JSON object with these fields. Use an empty string for anything the label does not show; do not guess from general knowledge.
- brand: the roaster or brand name.
- name: the coffee's own name as printed (for example "Guji Hambela" or "Finca El Paraíso"), without repeating the brand.
- origin: country of origin, written in Romanian (Etiopia, Columbia, Brazilia, Kenya, Guatemala, Costa Rica, Peru, Rwanda, Burundi, Indonesia, Yemen, Honduras, El Salvador, Panama, Mexic...). For a blend of several countries write "Blend" followed by the countries in parentheses.
- region: region, area or town.
- producer: farm, estate, washing station, cooperative or producer.
- process: processing method in the usual English term: Washed, Natural, Honey (add the colour if given, e.g. "Red Honey"), Anaerobic Natural, Anaerobic Washed, Carbonic Maceration, Wet-hulled, or the exact experimental process printed.
- varietal: variety or varieties, comma separated.
- roastLevel: roast level or profile as printed (Light, Medium, Dark, Filter, Espresso, Omni).
- roastDate: roast date as YYYY-MM-DD if a full date is printed; otherwise empty.
- altitude: altitude with unit, e.g. "1900–2100 m".
- tastingNotes: tasting notes, comma separated, translated to Romanian.
- weight: net weight in grams as a number only, e.g. "250".`;

/** Citește eticheta de pe poză cu Claude, folosind cheia API a utilizatorului. */
export async function extractWithClaude(jpegDataUrl: string): Promise<Partial<CoffeeFields>> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Adaugă o cheie API în Setări ca să citești eticheta cu Claude.');
  const model = getModel();
  const data = jpegDataUrl.slice(jpegDataUrl.indexOf(',') + 1);

  // Cheia e a utilizatorului și stă doar pe dispozitivul lui, deci apelul direct din browser e acceptabil aici.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  // Haiku nu are fallback pe server; Opus și Sonnet reîncearcă automat pe alt model dacă cererea e refuzată.
  const fallback = model.startsWith('claude-haiku')
    ? {}
    : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };

  let response;
  try {
    response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      ...fallback,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
            { type: 'text', text: 'Extract the coffee details from this bag.' },
          ],
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error('Cheia API nu e validă. Verific-o în Setări.');
    if (err instanceof Anthropic.PermissionDeniedError) throw new Error('Cheia API nu are acces la acest model. Alege alt model în Setări.');
    if (err instanceof Anthropic.RateLimitError) throw new Error('Prea multe cereri sau credit epuizat. Încearcă din nou peste un minut.');
    if (err instanceof Anthropic.APIConnectionError) throw new Error('Nu am putut contacta Claude. Verifică conexiunea la internet.');
    if (err instanceof Anthropic.APIError) throw new Error(`Claude a răspuns cu o eroare (${err.status ?? 'necunoscută'}): ${err.message}`);
    throw err;
  }

  if (response.stop_reason === 'refusal') throw new Error('Claude nu a putut procesa poza. Completează datele manual.');
  if (response.stop_reason === 'max_tokens') throw new Error('Răspunsul a fost tăiat. Încearcă din nou.');

  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Răspunsul lui Claude nu a putut fi citit. Încearcă din nou.');
  }
  const out: Partial<CoffeeFields> = {};
  for (const f of FIELDS) {
    const v = parsed[f];
    if (typeof v === 'string' && v.trim()) out[f] = v.trim();
  }
  if (out.roastDate && !/^\d{4}-\d{2}-\d{2}$/.test(out.roastDate)) delete out.roastDate;
  if (out.weight) out.weight = out.weight.replace(/[^\d.,]/g, '');
  return out;
}

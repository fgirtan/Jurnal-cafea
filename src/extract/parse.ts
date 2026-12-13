import type { CoffeeFields } from '../types';

// Țări producătoare: variante scrise pe pungi → numele în română.
const COUNTRIES: [RegExp, string][] = [
  [/\b(ethiopi[ae]|etiopia|äthiopien|etiopía)\b/i, 'Etiopia'],
  [/\b(kenya|kenia)\b/i, 'Kenya'],
  [/\b(colombi[ae]|columbia|kolumbien)\b/i, 'Columbia'],
  [/\b(brazil|brasil|brazilia|brasilien)\b/i, 'Brazilia'],
  [/\bguatemala\b/i, 'Guatemala'],
  [/\bhonduras\b/i, 'Honduras'],
  [/\bcosta\s*rica\b/i, 'Costa Rica'],
  [/\bpanam[aá]\b/i, 'Panama'],
  [/\bel\s*salvador\b/i, 'El Salvador'],
  [/\bnicaragua\b/i, 'Nicaragua'],
  [/\b(mexico|méxico|mexic)\b/i, 'Mexic'],
  [/\b(peru|perú)\b/i, 'Peru'],
  [/\bbolivia\b/i, 'Bolivia'],
  [/\becuador\b/i, 'Ecuador'],
  [/\b(rwanda|ruanda)\b/i, 'Rwanda'],
  [/\bburundi\b/i, 'Burundi'],
  [/\buganda\b/i, 'Uganda'],
  [/\btanzania\b/i, 'Tanzania'],
  [/\b(yemen|yemeni)\b/i, 'Yemen'],
  [/\b(india|indian)\b/i, 'India'],
  [/\b(indonesia|sumatra|java|sulawesi|bali|flores)\b/i, 'Indonesia'],
  [/\bpapua\s*new\s*guinea\b|\bpng\b/i, 'Papua Noua Guinee'],
  [/\bvietnam\b/i, 'Vietnam'],
  [/\b(china|yunnan)\b/i, 'China'],
  [/\b(congo|drc|kivu)\b/i, 'RD Congo'],
  [/\bmalawi\b/i, 'Malawi'],
  [/\bzambia\b/i, 'Zambia'],
  [/\bjamaica\b/i, 'Jamaica'],
  [/\b(hawaii|kona)\b/i, 'Hawaii (SUA)'],
  [/\b(dominican republic|rep[uú]blica dominicana)\b/i, 'Republica Dominicană'],
  [/\b(timor|east timor)\b/i, 'Timor-Leste'],
  [/\b(myanmar|burma)\b/i, 'Myanmar'],
  [/\b(thailand|thailanda)\b/i, 'Thailanda'],
  [/\blaos\b/i, 'Laos'],
];

// Regiuni cunoscute → țară (ajută când țara nu apare pe etichetă).
const REGIONS: [RegExp, string, string][] = [
  [/\byirga\s*ch?eff?e\b/i, 'Yirgacheffe', 'Etiopia'],
  [/\bguji\b/i, 'Guji', 'Etiopia'],
  [/\bsidam[ao]\b/i, 'Sidamo', 'Etiopia'],
  [/\bharr?ar\b/i, 'Harrar', 'Etiopia'],
  [/\blimu\b/i, 'Limu', 'Etiopia'],
  [/\bbensa\b/i, 'Bensa', 'Etiopia'],
  [/\bhuila\b/i, 'Huila', 'Columbia'],
  [/\bnari[ñn]o\b/i, 'Nariño', 'Columbia'],
  [/\bcauca\b/i, 'Cauca', 'Columbia'],
  [/\btolima\b/i, 'Tolima', 'Columbia'],
  [/\bantioquia\b/i, 'Antioquia', 'Columbia'],
  [/\bcerrado\b/i, 'Cerrado', 'Brazilia'],
  [/\bsul de minas|minas gerais\b/i, 'Minas Gerais', 'Brazilia'],
  [/\bmogiana\b/i, 'Mogiana', 'Brazilia'],
  [/\bnyeri\b/i, 'Nyeri', 'Kenya'],
  [/\bkirinyaga\b/i, 'Kirinyaga', 'Kenya'],
  [/\bembu\b/i, 'Embu', 'Kenya'],
  [/\bkiambu\b/i, 'Kiambu', 'Kenya'],
  [/\bhuehuetenango\b/i, 'Huehuetenango', 'Guatemala'],
  [/\bantigua\b/i, 'Antigua', 'Guatemala'],
  [/\bacatenango\b/i, 'Acatenango', 'Guatemala'],
  [/\btarraz[uú]\b/i, 'Tarrazú', 'Costa Rica'],
  [/\bwest valley\b/i, 'West Valley', 'Costa Rica'],
  [/\bboquete\b/i, 'Boquete', 'Panama'],
  [/\bmarcala\b/i, 'Marcala', 'Honduras'],
  [/\bsanta b[aá]rbara\b/i, 'Santa Bárbara', 'Honduras'],
  [/\bcajamarca\b/i, 'Cajamarca', 'Peru'],
  [/\bchiapas\b/i, 'Chiapas', 'Mexic'],
  [/\boaxaca\b/i, 'Oaxaca', 'Mexic'],
  [/\bkayanza\b/i, 'Kayanza', 'Burundi'],
  [/\bngozi\b/i, 'Ngozi', 'Burundi'],
  [/\bnyamasheke\b/i, 'Nyamasheke', 'Rwanda'],
  [/\bgakenke\b/i, 'Gakenke', 'Rwanda'],
  [/\b(aceh|gayo)\b/i, 'Aceh', 'Indonesia'],
];

const PROCESSES: [RegExp, string][] = [
  [/carbonic\s*macerat/i, 'Carbonic Maceration'],
  [/anaerob\w*\s*(natural|dry)/i, 'Anaerobic Natural'],
  [/anaerob\w*\s*(washed|lavado)/i, 'Anaerobic Washed'],
  [/anaerob/i, 'Anaerobic'],
  [/\b(co-?ferment|infused|thermal shock|double ferment)/i, 'Experimental'],
  [/\b(black)\s*honey\b/i, 'Black Honey'],
  [/\b(red)\s*honey\b/i, 'Red Honey'],
  [/\b(yellow)\s*honey\b/i, 'Yellow Honey'],
  [/\bhoney\b|\bmiere\b|\bmiel\b/i, 'Honey'],
  [/wet[\s-]*hulled|giling basah/i, 'Wet-hulled'],
  [/pulped\s*natural|semi[\s-]*washed/i, 'Pulped Natural'],
  [/\bnatural\b|\bnatur(al)?ă\b|dry[\s-]*process|\bsun[\s-]*dried\b/i, 'Natural'],
  [/\bwashed\b|fully\s*washed|\blavad[oa]\b|\blavé\b|spălat|wet[\s-]*process/i, 'Washed'],
];

const ROASTS: [RegExp, string][] = [
  [/omni[\s-]*roast|\bomni\b/i, 'Omni'],
  [/medium[\s-]*light/i, 'Medium-light'],
  [/medium[\s-]*dark/i, 'Medium-dark'],
  [/light\s*roast|\blight\b|\bblond|prăjire\s*deschisă/i, 'Light'],
  [/filter\s*roast|for\s*filter|\bfiltru\b/i, 'Filter'],
  [/espresso\s*roast|for\s*espresso/i, 'Espresso'],
  [/dark\s*roast|\bdark\b|prăjire\s*închisă/i, 'Dark'],
  [/medium\s*roast|\bmedium\b|prăjire\s*medie/i, 'Medium'],
];

const VARIETALS = [
  'Gesha', 'Geisha', 'Bourbon', 'Red Bourbon', 'Yellow Bourbon', 'Pink Bourbon', 'Typica', 'Caturra', 'Catuai', 'Catuaí',
  'Castillo', 'Pacamara', 'Pacas', 'Maragogype', 'SL28', 'SL34', 'SL-28', 'SL-34', 'Ruiru 11', 'Batian',
  'Heirloom', 'Landrace', 'JARC', '74110', '74112', '74158', 'Kurume', 'Wolisho', 'Sidra', 'Wush Wush', 'Mundo Novo',
  'Catimor', 'Sarchimor', 'Parainema', 'Laurina', 'Eugenioides', 'Tabi', 'Villa Sarchi', 'Obata', 'Marsellesa',
];

const MONTHS: Record<string, number> = {
  jan: 1, ian: 1, feb: 2, mar: 3, apr: 4, may: 5, mai: 5, jun: 6, iun: 6, jul: 7, iul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function toIso(y: number, m: number, d: number): string | undefined {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2015 || y > 2100) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function findDate(text: string): string | undefined {
  const lines = text.split('\n');
  const preferred = lines.filter((l) => /roast|prăjit|prajit|data|date|tostad/i.test(l));
  for (const l of [...preferred, ...lines]) {
    let m = l.match(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/);
    if (m) {
      const iso = toIso(+m[1], +m[2], +m[3]);
      if (iso) return iso;
    }
    m = l.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
    if (m) {
      const iso = toIso(+m[3], +m[2], +m[1]);
      if (iso) return iso;
    }
    m = l.match(/\b(\d{1,2})\s+([a-zăî]{3})[a-zăî]*\.?\s+(\d{4})\b/i);
    if (m && MONTHS[m[2].toLowerCase()]) {
      const iso = toIso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
      if (iso) return iso;
    }
  }
  return undefined;
}

/** „NORDIC BEANS" → „Nordic Beans"; textul scris normal rămâne cum e. */
function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** Scoate țara din numele cafelei („ETHIOPIA GUJI HAMBELA" → „GUJI HAMBELA"), dacă mai rămâne ceva. */
function stripOrigin(name: string, origin?: string): string {
  if (!origin) return name;
  const re = COUNTRIES.find(([, n]) => n === origin)?.[0];
  if (!re) return name;
  const rest = name.replace(new RegExp(re.source, 'i'), '').replace(/^[\s,\-–]+|[\s,\-–]+$/g, '');
  return rest.length >= 3 ? rest : name;
}

/** Extrage câmpuri din textul brut recunoscut de OCR. Rezultatul e o estimare: utilizatorul verifică. */
export function parseLabelText(raw: string): Partial<CoffeeFields> {
  const text = raw.replace(/[|_~`"“”]+/g, ' ').replace(/[ \t]+/g, ' ');
  const out: Partial<CoffeeFields> = {};

  const countries = COUNTRIES.filter(([re]) => re.test(text)).map(([, name]) => name);
  for (const [re, region, country] of REGIONS) {
    if (re.test(text)) {
      out.region ??= region;
      if (!countries.includes(country)) countries.push(country);
    }
  }
  if (countries.length === 1) out.origin = countries[0];
  else if (countries.length > 1) out.origin = /\bblend\b/i.test(text) ? `Blend (${countries.join(', ')})` : countries[0];
  else if (/\bblend\b/i.test(text)) out.origin = 'Blend';

  out.process = PROCESSES.find(([re]) => re.test(text))?.[1];
  out.roastLevel = ROASTS.find(([re]) => re.test(text))?.[1];

  const found = VARIETALS.filter((v) => new RegExp(`\\b${v.replace(/[-]/g, '[- ]?')}\\b`, 'i').test(text));
  const unique = [...new Set(found.map((v) => v.replace('Geisha', 'Gesha').replace('SL-', 'SL')))]
    .filter((v, _, all) => !(v === 'Bourbon' && all.some((o) => o !== v && o.endsWith('Bourbon'))));
  if (unique.length) out.varietal = unique.join(', ');

  // OCR confundă des „l" din „masl" cu „1", „!" sau „I".
  const alt =
    text.match(/(\d[\d.,]{2,5}(?:\s*[-–]\s*\d[\d.,]{2,5})?)\s*(?:m\.?\s*a\.?\s*s\.?\s*[l1!|I]\.?|mas[l1!|I]|metri|meters|m\b)/i) ??
    text.match(/(?:altitude|altitudine|elevation|altura|alt\.)\s*[:\-]?\s*(\d[\d.,]{2,5}(?:\s*[-–]\s*\d[\d.,]{2,5})?)/i);
  if (alt) out.altitude = `${alt[1].replace(/\s+/g, '').replace('-', '–')} m`;

  const weight = text.match(/\b(\d{3,4}|\d{2})\s?(?:g|gr|grams|grame)\b/i);
  if (weight && +weight[1] >= 50 && +weight[1] <= 5000) out.weight = weight[1];
  else if (/\b1\s?kg\b/i.test(text)) out.weight = '1000';

  out.roastDate = findDate(text);

  const notes = text.match(/(?:tasting\s*notes?|notes?|note(?:\s*de\s*gust)?|aroma|flavou?rs?|cupping)\s*[:\-]\s*([^\n]{3,120})/i);
  if (notes) out.tastingNotes = notes[1].trim().replace(/\s*[.;]\s*$/, '');

  const producer = text.match(/(?:producer|farm|finca|fazenda|estate|washing\s*station|cooperative|producător|ferm[aă])\s*[:\-]?\s*([^\n]{3,60})/i);
  if (producer) out.producer = producer[1].trim();

  // Brandul: de obicei primul rând scurt, fără „Cheie: valoare". Numele cafelei: următorul rând de același fel.
  const used = Object.values(out).filter(Boolean).join(' ').toLowerCase();
  const titles = text
    .split('\n')
    .map((l) => l.trim().replace(/\s+/g, ' '))
    .filter((l) => /[a-zA-Z]{3,}/.test(l) && l.length <= 40 && !l.includes(':') && !/\d{2,}/.test(l) && !used.includes(l.toLowerCase()));
  if (titles[0]) out.brand = titleCase(titles[0]);
  if (titles[1]) out.name = titleCase(stripOrigin(titles[1], out.origin));

  for (const k of Object.keys(out) as (keyof CoffeeFields)[]) if (!out[k]) delete out[k];
  return out;
}

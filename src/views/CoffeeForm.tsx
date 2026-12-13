import { useEffect, useRef, useState } from 'preact/hooks';
import { getState, saveCoffee, useData } from '../db';
import { Field, Icon, PageHeader } from '../components';
import { go } from '../router';
import { resizeImage, storedPhoto } from '../image';
import { claudeReady, keyOnServer } from '../extract/settings';
import { checkServerKeyOnce, readOnServer } from '../extract/server';
import { parseLabelText } from '../extract/parse';
import type { Coffee, CoffeeFields } from '../types';
import { uid } from '../util';

const EMPTY: CoffeeFields = {
  brand: '', name: '', origin: '', region: '', producer: '', process: '', varietal: '',
  roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '', comments: '',
};

const ORIGINS = ['Etiopia', 'Kenya', 'Columbia', 'Brazilia', 'Guatemala', 'Costa Rica', 'Panama', 'Honduras', 'El Salvador', 'Nicaragua', 'Peru', 'Bolivia', 'Ecuador', 'Mexic', 'Rwanda', 'Burundi', 'Uganda', 'Tanzania', 'RD Congo', 'Yemen', 'India', 'Indonesia', 'Papua Noua Guinee', 'China', 'Vietnam', 'Blend'];
const PROCESSES = ['Washed', 'Natural', 'Honey', 'Red Honey', 'Black Honey', 'Anaerobic Natural', 'Anaerobic Washed', 'Carbonic Maceration', 'Wet-hulled', 'Pulped Natural', 'Experimental'];
const ROASTS = ['Light', 'Medium-light', 'Medium', 'Medium-dark', 'Dark', 'Filter', 'Espresso', 'Omni'];

type Status =
  | { kind: 'idle' }
  | { kind: 'working'; text: string; progress?: number }
  | { kind: 'done'; text: string; ocrText?: string }
  | { kind: 'error'; text: string; canOcr: boolean };

export function CoffeeForm({ id }: { id?: string }) {
  useData();
  const existing = id ? getState().coffees.find((c) => c.id === id) : undefined;
  const [fields, setFields] = useState<CoffeeFields>(() => {
    if (!existing) return { ...EMPTY };
    const { id: _i, photo: _p, finished: _f, createdAt: _c, bag: _b, ...rest } = existing;
    return { ...EMPTY, ...rest };
  });
  const [photo, setPhoto] = useState<string | undefined>(existing?.photo);
  const [auto, setAuto] = useState<Set<keyof CoffeeFields>>(new Set());
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // Cu cont, cheia e pe server: o dată pe deschidere a aplicației întrebăm dacă e (de pe alt telefon, de exemplu).
  const [claude, setClaude] = useState(claudeReady);
  useEffect(() => {
    if (!keyOnServer()) return;
    let live = true;
    void checkServerKeyOnce().then(() => live && setClaude(claudeReady()));
    return () => {
      live = false;
    };
  }, []);
  const lastPhoto = useRef<string>('');
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  const set = (k: keyof CoffeeFields) => (e: Event) => {
    const v = (e.target as HTMLInputElement).value;
    setFields((f) => ({ ...f, [k]: v }));
    setAuto((a) => {
      if (!a.has(k)) return a;
      const n = new Set(a);
      n.delete(k);
      return n;
    });
  };

  /** Completează doar câmpurile goale, ca să nu suprascrie ce a scris utilizatorul. */
  const merge = (found: Partial<CoffeeFields>): number => {
    const current = fieldsRef.current;
    const filled: (keyof CoffeeFields)[] = [];
    const next = { ...current };
    for (const [k, v] of Object.entries(found) as [keyof CoffeeFields, string][]) {
      if (v && !current[k].trim()) {
        next[k] = v;
        filled.push(k);
      }
    }
    setFields(next);
    setAuto((a) => new Set([...a, ...filled]));
    return filled.length;
  };

  const runOcr = async (img: string) => {
    setStatus({ kind: 'working', text: 'Recunosc textul de pe etichetă', progress: 0 });
    try {
      const { ocrImage } = await import('../extract/ocr');
      const text = await ocrImage(img, (p) => setStatus({ kind: 'working', text: 'Recunosc textul de pe etichetă', progress: p }));
      const n = merge(parseLabelText(text));
      setStatus({
        kind: 'done',
        ocrText: text.trim(),
        text: n
          ? `Am completat ${n} ${n === 1 ? 'câmp' : 'câmpuri'} din textul recunoscut. Recunoașterea offline greșește uneori, verifică-le.`
          : 'Am citit textul, dar nu am găsit date clare. Completează de mână sau adaugă în Setări o cheie Claude pentru o citire mai bună.',
      });
    } catch (err) {
      setStatus({ kind: 'error', text: `Recunoașterea textului a eșuat: ${(err as Error).message}`, canOcr: false });
    }
  };

  const runClaude = async (img: string) => {
    setStatus({ kind: 'working', text: 'Claude citește eticheta' });
    try {
      // Cu cont, poza trece prin server, unde stă cheia; fără cont, merge direct din browser.
      const found = keyOnServer()
        ? await readOnServer(img)
        : await (await import('../extract/claude')).extractWithClaude(img);
      const n = merge(found);
      setStatus({
        kind: 'done',
        text: n ? `Am completat ${n} ${n === 1 ? 'câmp' : 'câmpuri'}. Verifică-le înainte să salvezi.` : 'Nu am găsit date noi pe această poză.',
      });
    } catch (err) {
      setStatus({ kind: 'error', text: (err as Error).message, canOcr: true });
    }
  };

  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setStatus({ kind: 'working', text: 'Pregătesc poza' });
    try {
      const [forReading, forStorage] = await Promise.all([resizeImage(file, 1568, 0.88), storedPhoto(file)]);
      if (!photo) setPhoto(forStorage);
      lastPhoto.current = forReading;
      if (claudeReady()) await runClaude(forReading);
      else await runOcr(forReading);
    } catch (err) {
      setStatus({ kind: 'error', text: (err as Error).message, canOcr: false });
    }
  };

  const save = async (e: Event) => {
    e.preventDefault();
    const trimmed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()])) as CoffeeFields;
    const coffee: Coffee = {
      ...trimmed,
      id: existing?.id ?? uid(),
      photo,
      finished: existing?.finished ?? false,
      // Cântărirea pungii rămâne; la alt gramaj pe pungă, numărătoarea pornește de la el.
      bag: existing?.bag && existing.weight.trim() === trimmed.weight ? existing.bag : null,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await saveCoffee(coffee);
    // Venit din preparat (fără nicio cafea încă): înapoi la preparat, cu cafeaua nouă.
    const after = existing ? null : sessionStorage.getItem('afterCoffee');
    sessionStorage.removeItem('afterCoffee');
    if (after?.startsWith('#/brew/new')) {
      const [path, q = ''] = after.split('?');
      const params = new URLSearchParams(q);
      params.set('coffee', coffee.id);
      go(`${path}?${params}`, true);
    } else go(`/coffee/${coffee.id}`, true);
  };

  const busy = status.kind === 'working';
  const input = (k: keyof CoffeeFields, props: Record<string, unknown> = {}) => (
    <input class={auto.has(k) ? 'auto' : ''} value={fields[k]} onInput={set(k)} {...props} />
  );

  return (
    <div class="page">
      <PageHeader title={existing ? 'Editează cafeaua' : 'Cafea nouă'} backTo={existing ? `/coffee/${existing.id}` : '/coffees'} />

      <section class="photo-panel" aria-live="polite">
        <div class="photo-frame">
          {photo ? <img src={photo} alt="Punga de cafea" /> : <Icon name="bag" size={44} />}
        </div>
        <div class="photo-actions">
          <p class="photo-lead">
            {photo ? 'Mai ai o etichetă pe spatele pungii? Fotografiaz-o și completez ce lipsește.' : 'Fotografiază eticheta și completez câmpurile automat.'}
          </p>
          <div class="row">
            <button type="button" class="btn primary" disabled={busy} onClick={() => cameraInput.current?.click()}>
              <Icon name="camera" size={18} /> {photo ? 'Încă o poză' : 'Fă o poză'}
            </button>
            <button type="button" class="btn ghost" disabled={busy} onClick={() => galleryInput.current?.click()}>
              <Icon name="image" size={18} /> Din galerie
            </button>
          </div>
          {photo && !busy && (
            <button type="button" class="link-btn" onClick={() => setPhoto(undefined)}>Scoate poza</button>
          )}
          {!claude && status.kind === 'idle' && (
            <p class="small muted">Citirea se face pe telefon. Pentru rezultate mai bune, adaugă o cheie Claude în <a href="#/settings">Setări</a>.</p>
          )}
        </div>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        <input ref={galleryInput} type="file" accept="image/*" hidden onChange={onFile} />
      </section>

      {status.kind !== 'idle' && (
        <div class={`status ${status.kind}`} role="status">
          {status.kind === 'working' && (
            <>
              <span class="spinner" aria-hidden="true" />
              <span>
                {status.text}
                {status.progress != null && status.progress > 0 && ` ${Math.round(status.progress * 100)}%`}
              </span>
            </>
          )}
          {status.kind === 'done' && (
            <div>
              <p>{status.text}</p>
              {status.ocrText && (
                <details>
                  <summary>Textul recunoscut</summary>
                  <pre>{status.ocrText}</pre>
                </details>
              )}
            </div>
          )}
          {status.kind === 'error' && (
            <div>
              <p>{status.text}</p>
              {status.canOcr && lastPhoto.current && (
                <button type="button" class="btn small ghost" onClick={() => runOcr(lastPhoto.current)}>Citește offline, fără Claude</button>
              )}
            </div>
          )}
        </div>
      )}

      <form class="form" onSubmit={save}>
        <div class="grid">
          <Field label="Prăjitorie / brand" wide>{input('brand', { autocomplete: 'off', placeholder: 'Cine a prăjit cafeaua' })}</Field>
          <Field label="Numele cafelei" wide>{input('name', { placeholder: 'ex. Guji Hambela' })}</Field>
          <Field label="Origine">{input('origin', { list: 'origins', placeholder: 'Țara' })}</Field>
          <Field label="Regiune">{input('region')}</Field>
          <Field label="Procesare">{input('process', { list: 'processes', placeholder: 'Washed, Natural…' })}</Field>
          <Field label="Varietate">{input('varietal', { placeholder: 'ex. Heirloom' })}</Field>
          <Field label="Producător / fermă" wide>{input('producer')}</Field>
          <Field label="Prăjire">{input('roastLevel', { list: 'roasts', placeholder: 'Light, Medium…' })}</Field>
          <Field label="Data prăjirii">{input('roastDate', { type: 'date' })}</Field>
          <Field label="Altitudine">{input('altitude', { placeholder: 'ex. 1900–2100 m' })}</Field>
          <Field label="Gramaj" hint="g">{input('weight', { inputMode: 'numeric', placeholder: '250' })}</Field>
          <Field label="Note de gust" wide>
            <textarea class={auto.has('tastingNotes') ? 'auto' : ''} rows={2} value={fields.tastingNotes} onInput={set('tastingNotes')} placeholder="ex. piersică, iasomie, bergamotă" />
          </Field>
          <Field label="Observațiile tale" wide>
            <textarea rows={2} value={fields.comments} onInput={set('comments')} placeholder="De unde ai luat-o, preț, impresii" />
          </Field>
        </div>
        {auto.size > 0 && <p class="small muted legend"><span class="auto-swatch" /> completat automat din poză</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit" disabled={busy}>
            <Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează cafeaua'}
          </button>
        </div>
      </form>

      <datalist id="origins">{ORIGINS.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="processes">{PROCESSES.map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="roasts">{ROASTS.map((o) => <option key={o} value={o} />)}</datalist>
    </div>
  );
}

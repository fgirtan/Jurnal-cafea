import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { getState, saveMethod, useData } from '../db';
import { Chip, DurationInput, Empty, Field, Icon, PageHeader } from '../components';
import { go } from '../router';
import { METHOD_INFO, OPTIONAL_METHODS, methodInfo } from '../methods';
import { findRecipe, grindText, isOwnRecipe, ownRecipes, ownerOf, recipeFacts, recipeType, recipesFor, type BrewRecipe } from '../recipes';
import type { MethodType, Recipe, Valve } from '../types';
import { deNum, fmtNum, num, parseTime, uid } from '../util';
import { guideRatio, guideText, parseGuide, scaleGuide } from '../guide';
import { shareRecipe } from '../share';
import { ValveTiming } from './brew/fields';

const INTRO = 'Puncte de plecare. Râșnițele diferă, așa că gradul de râșnire îl alegi tu după descriere, apoi îl reglezi după gust.';

export function RecipeCard({ r, children }: { r: BrewRecipe; children?: ComponentChildren }) {
  return (
    <article class={`recipe-card${isOwnRecipe(r.id) ? ' own' : ''}`}>
      <h3>{r.name}</h3>
      <p class="recipe-facts">
        {recipeFacts(r).map((f) => <span key={f}>{f}</span>)}
      </p>
      {r.steps && <p class="recipe-steps">{r.steps}</p>}
      {children}
    </article>
  );
}

/** Lista de rețete peste formularul de preparat; alegerea completează câmpurile. Ale tale vin primele. */
export function RecipeSheet({ type, onPick, onClose }: { type: MethodType; onPick: (r: BrewRecipe) => void; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  // Imediat ce apare foaia: focus și Escape merg de la primul cadru.
  useLayoutEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const mine = ownRecipes(type);
  const card = (r: BrewRecipe) => (
    <RecipeCard key={r.id} r={r}>
      <button type="button" class="btn small primary" onClick={() => onPick(r)}>Folosește</button>
    </RecipeCard>
  );

  return (
    <div class="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={panel}>
        <header class="sheet-head">
          <h2 id="sheet-title">Rețete {methodInfo(type).label}</h2>
          <button type="button" class="icon-btn" aria-label="Închide" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        {mine.length > 0 && (
          <>
            <h3 class="recipe-group">Rețetele mele</h3>
            <div class="recipe-list">{mine.map(card)}</div>
            <h3 class="recipe-group">Rețete incluse</h3>
          </>
        )}
        <p class="small muted sheet-intro">{INTRO}</p>
        <div class="recipe-list">{recipesFor(type).map(card)}</div>
      </div>
    </div>
  );
}

/** Metodele care au rețete, în ordinea din formularul de metodă. */
const RECIPE_TYPES = (Object.keys(METHOD_INFO) as MethodType[]).filter((t) => recipesFor(t).length > 0);

/** Pagina cu toate rețetele, pe metode: întâi ale tale, apoi cele incluse. */
export function RecipesPage({ type }: { type?: string }) {
  const { methods } = useData();
  const current = RECIPE_TYPES.includes(type as MethodType) ? (type as MethodType) : 'v60';
  const method = methods.find((m) => m.type === current);
  const label = methodInfo(current).label;
  const mine = ownRecipes(current, methods);
  const brewHref = (r: BrewRecipe) => `#/brew/new?method=${(isOwnRecipe(r.id) && ownerOf(r.id, methods)?.id) || method?.id}&recipe=${r.id}`;
  const [msg, setMsg] = useState('');
  const share = (r: BrewRecipe) => (
    <button type="button" class="btn small ghost" onClick={() => void shareRecipe(r, current, setMsg)}>Trimite</button>
  );

  return (
    <div class="page">
      <PageHeader title="Rețete" backTo="/gear" />
      {msg && <p class="status done" role="status">{msg}</p>}
      <div class="chips" role="group" aria-label="Metodă">
        {RECIPE_TYPES.map((t) => (
          <Chip key={t} active={t === current} onClick={() => go(`/recipes/${t}`, true)}>{methodInfo(t).label}</Chip>
        ))}
      </div>
      {!method && (
        <p class="status">
          <span>
            {OPTIONAL_METHODS.includes(current) ? `Ai un ${label}? ` : `Nu ai metoda ${label} în echipament. `}
            <a href={`#/method/new?type=${current}`}>{OPTIONAL_METHODS.includes(current) ? 'Adaugă-l în Echipament' : 'Adaug-o în Echipament'}</a> ca să prepari după aceste rețete.
          </span>
        </p>
      )}

      {method && (
        <section class="own-recipes">
          <header class="gear-head">
            <h2 class="section-title">Rețetele mele</h2>
            <a class="btn small ghost" href={`#/recipe/new?type=${current}`}><Icon name="plus" size={16} /> Adaugă</a>
          </header>
          {mine.length === 0 ? (
            <p class="small muted own-empty">
              Încă nu ai nicio rețetă {label} a ta. Când prepari după o rețetă și schimbi ceva, o poți păstra ca rețeta ta, din formularul de preparat. Sau apasă „Variantă” la oricare de mai jos.
            </p>
          ) : (
            <div class="recipe-list">
              {mine.map((r) => (
                <RecipeCard key={r.id} r={r}>
                  <div class="recipe-actions">
                    <a class="btn small primary" href={brewHref(r)}>Prepară</a>
                    <a class="btn small ghost" href={`#/recipe/${r.id}`}>Modifică</a>
                    {share(r)}
                  </div>
                </RecipeCard>
              ))}
            </div>
          )}
          <h2 class="section-title">Rețete incluse</h2>
        </section>
      )}

      <p class="small muted">{INTRO}</p>
      <div class="recipe-list">
        {recipesFor(current).map((r) => (
          <RecipeCard key={r.id} r={r}>
            <div class="recipe-actions">
              {method && <a class="btn small primary" href={brewHref(r)}>Prepară</a>}
              {method && <a class="btn small ghost" href={`#/recipe/new?from=${r.id}`}>Variantă</a>}
              {share(r)}
            </div>
          </RecipeCard>
        ))}
      </div>
    </div>
  );
}

const s = (n: number | null | undefined) => (n == null ? '' : fmtNum(n));

/** Rețeta ta: nouă, variantă a uneia incluse (?from=) sau una existentă de modificat. */
export function RecipeForm({ id, query }: { id?: string; query: URLSearchParams }) {
  const { methods, grinders, brews } = useData();
  const existing = id && isOwnRecipe(id) ? findRecipe(id, methods) : undefined;
  const from = existing ? undefined : findRecipe(query.get('from'), methods);
  const asked = query.get('type') ?? '';
  const type: MethodType =
    (existing && ownerOf(existing.id, methods)?.type) ||
    (from && recipeType(from.id, methods)) ||
    ((Object.keys(METHOD_INFO) as string[]).includes(asked) ? (asked as MethodType) : 'v60');
  const holder = existing ? ownerOf(existing.id, methods) : methods.find((m) => m.type === type && !m.archived) ?? methods.find((m) => m.type === type);
  const info = methodInfo(type);
  const src = existing ?? from;
  const lastGrinder = brews.find((b) => methods.some((m) => m.id === b.methodId && m.type === type))?.grinderId ?? '';

  const [name, setName] = useState(existing?.name ?? (from ? `${from.name}, varianta mea` : ''));
  const [dose, setDose] = useState(s(src?.dose ?? info.defaults.dose));
  const [water, setWater] = useState(s(src ? src.water : info.defaults.water));
  const [yld, setYield] = useState(s(src ? src.yield : info.defaults.yield));
  const [temp, setTemp] = useState(s(src ? src.temp : info.defaults.temp));
  const [time, setTime] = useState(() => {
    const t = src ? src.time : info.defaults.time;
    return t == null ? '' : String(t);
  });
  const [grinderId, setGrinderId] = useState(existing ? existing.grinderId ?? '' : lastGrinder);
  const [setting, setSetting] = useState(existing?.grindSetting ?? '');
  const [steps, setSteps] = useState(src?.steps ?? '');
  const [startGuide] = useState(() => guideText(src));
  const [guide, setGuide] = useState(startGuide);
  const [valveClose, setValveClose] = useState(src?.valve?.close == null ? '' : String(src.valve.close));
  const [valveOpen, setValveOpen] = useState(src?.valve?.open == null ? '' : String(src.valve.open));
  const [steepTemp, setSteepTemp] = useState(s(src?.valve?.temp));
  const [error, setError] = useState('');
  const backTo = `/recipes/${type}`;

  if (id && !existing) {
    return (
      <div class="page">
        <PageHeader title="Rețetă" backTo="/recipes" />
        <Empty title="Rețeta nu mai există">
          <p>Poate ai șters-o de pe alt dispozitiv.</p>
          <a class="btn primary" href="#/recipes">Înapoi la rețete</a>
        </Empty>
      </div>
    );
  }
  if (!holder) {
    return (
      <div class="page">
        <PageHeader title="Rețetă nouă" backTo={backTo} />
        <Empty title={`Nu ai metoda ${info.label}`}>
          <p>Rețetele tale stau pe metodă. Adaug-o întâi în Echipament.</p>
          <a class="btn primary" href={`#/method/new?type=${type}`}>Adaugă {info.label}</a>
        </Empty>
      </div>
    );
  }

  const grinder = grinders.find((g) => g.id === grinderId);
  const espresso = type === 'espresso';

  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return setError('Scrie un nume pentru rețetă.');
    const d = num(dose);
    if (d == null) return setError('Completează doza.');
    const t = parseTime(time);
    if (time.trim() && t == null) return setError('Timpul nu e valid. Completează minutele și secundele.');
    const close = parseTime(valveClose);
    const open = parseTime(valveOpen);
    const st = num(steepTemp);
    if (close != null && open != null && open <= close) return setError('Supapa se deschide după ce o închizi: verifică cât stă la infuzat.');
    // Apa pentru imersie nu se scrie aici: rămâne cea din rețeta de la care ai pornit.
    const vw = src?.valve?.water;
    const valve: Valve | null = close == null && open == null && st == null ? null : { close, open, temp: st, ...(vw != null ? { water: vw } : {}) };
    const g = guide.trim();
    const noTime = g.split('\n').map((l) => l.trim()).filter((l) => l && parseGuide(l).length === 0);
    if (noTime.length) return setError(`Fiecare pas cu timp începe cu momentul, ex. „0:45 Toarnă până la 150 g”. Verifică: „${noTime[0]}”.`);
    // Pașii neschimbați urmează cantitatea: la altă apă, gramele se recalculează.
    const finalGuide = src && g === startGuide.trim() ? scaleGuide(g, guideRatio(src, espresso ? '' : water, dose)) : g ? scaleGuide(g, 1) : '';
    const r: Recipe = {
      id: existing?.id ?? `my-${uid()}`,
      name: name.trim(),
      dose: d,
      ...(espresso ? { yield: num(yld) ?? undefined } : info.water ? { water: num(water) ?? undefined } : {}),
      temp: num(temp),
      time: t,
      // Fără râșniță și treaptă, păstrăm descrierea rețetei de la care ai pornit (ex. „mediu”).
      grind: grindText(grinder, setting) || (src && !src.grindSetting ? src.grind : ''),
      ...(grinderId ? { grinderId } : {}),
      ...(setting.trim() ? { grindSetting: setting.trim() } : {}),
      steps: steps.trim(),
      ...(finalGuide ? { guide: finalGuide } : {}),
      ...(info.valve ? { valve } : {}),
      ...(existing?.base ?? from?.id ? { base: existing?.base ?? from?.id } : {}),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    const h = getState().methods.find((m) => m.id === holder.id) ?? holder;
    const list = h.recipes ?? [];
    await saveMethod({ ...h, recipes: list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r] });
    go(backTo, true);
  };

  const remove = async () => {
    if (!existing) return;
    const n = getState().brews.filter((b) => b.recipe === existing.id).length;
    if (!confirm(n ? `Ștergi rețeta? Cele ${deNum(n)} preparate făcute după ea rămân în jurnal.` : 'Ștergi rețeta?')) return;
    const h = getState().methods.find((m) => m.id === holder.id) ?? holder;
    await saveMethod({ ...h, recipes: (h.recipes ?? []).filter((x) => x.id !== existing.id) });
    go(backTo, true);
  };

  return (
    <div class="page">
      <PageHeader title={existing ? 'Rețeta mea' : 'Rețetă nouă'} backTo={backTo} />
      <form class="form" onSubmit={save}>
        {from && <p class="small muted">Pornești de la „{from.name}”. Schimbă ce vrei; rețeta inclusă rămâne cum era.</p>}
        <div class="grid">
          <Field label="Nume" wide>
            <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder={`ex. ${info.label} de dimineață`} />
          </Field>
          <Field label="Doză" hint="g"><input inputMode="decimal" value={dose} onInput={(e) => setDose((e.target as HTMLInputElement).value)} /></Field>
          {espresso ? (
            <Field label="Yield" hint="g"><input inputMode="decimal" value={yld} onInput={(e) => setYield((e.target as HTMLInputElement).value)} /></Field>
          ) : (
            info.water && <Field label="Apă" hint="g"><input inputMode="decimal" value={water} onInput={(e) => setWater((e.target as HTMLInputElement).value)} /></Field>
          )}
          <Field label="Temperatură" hint="°C, opțional"><input inputMode="decimal" value={temp} onInput={(e) => setTemp((e.target as HTMLInputElement).value)} /></Field>
          <Field label={info.timeLabel} wide><DurationInput value={time} onChange={setTime} /></Field>
          <Field label="Râșniță" hint="opțional" wide>
            <select value={grinderId} onChange={(e) => setGrinderId((e.target as HTMLSelectElement).value)}>
              <option value="">Fără râșniță anume</option>
              {grinders.filter((g) => !g.archived || g.id === grinderId).map((g) => <option key={g.id} value={g.id}>{g.name}{g.archived ? ' (arhivată)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Grad de râșnire" hint={grinder?.scale || 'sau o descriere'} wide>
            <input value={setting} onInput={(e) => setSetting((e.target as HTMLInputElement).value)} placeholder={src?.grind || info.grindHint} />
          </Field>
          {info.valve && (
            <>
              <p class="small muted wide valve-note">Supapa: lasă gol dacă stă deschisă tot timpul, ca la V60.</p>
              <ValveTiming close={valveClose} open={valveOpen} setClose={setValveClose} setOpen={setValveOpen} />
              <Field label="Temperatura la imersie" hint="°C, opțional">
                <input inputMode="decimal" value={steepTemp} onInput={(e) => setSteepTemp((e.target as HTMLInputElement).value)} />
              </Field>
            </>
          )}
          <Field label="Pași" wide>
            <textarea rows={5} value={steps} onInput={(e) => setSteps((e.target as HTMLTextAreaElement).value)} placeholder="ex. bloom 45 g, 40 s; apoi până la 250 g în două turnări" />
          </Field>
          {type !== 'espresso' && (
            <Field label="Pași cu timp" hint="pentru cronometru, câte unul pe rând" wide>
              <textarea rows={5} class="guide-input" value={guide} onInput={(e) => setGuide((e.target as HTMLTextAreaElement).value)}
                placeholder={'0:00 Bloom: toarnă 45 g\n0:45 Toarnă până la 150 g\n1:15 Toarnă până la 250 g'} />
            </Field>
          )}
        </div>
        {error && <p class="error" role="alert">{error}</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit"><Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează rețeta'}</button>
          {existing && <button type="button" class="btn danger block" onClick={remove}><Icon name="trash" size={18} /> Șterge rețeta</button>}
        </div>
      </form>
    </div>
  );
}

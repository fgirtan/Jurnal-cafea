import { useState } from 'preact/hooks';
import { deleteGrinder, deleteMethod, getState, saveGrinder, saveMethod, useData } from '../db';
import { DurationInput, Empty, Field, Icon, PageHeader } from '../components';
import { go } from '../router';
import { BUILTIN_METHODS, METHOD_INFO, OPTIONAL_METHODS, methodInfo, sameBasket } from '../methods';
import { CareSummary } from './Care';
import type { Dial, Grinder, GrinderType, Method, MethodType } from '../types';
import { MIGNON_DIAL, dialOf } from '../dial';
import { deNum, fmtNum, formatTime, num, parseTime, uid } from '../util';

export function Gear() {
  const { grinders: allGrinders, methods: allMethods, brews } = useData();
  const [showArchive, setShowArchive] = useState(false);
  const uses = (pred: (b: { grinderId: string; methodId: string }) => boolean) => brews.filter(pred).length;
  // Ce ai arhivat stă deoparte: nu mai apare la preparate noi, dar istoricul îl arată în continuare.
  const grinders = allGrinders.filter((g) => !g.archived);
  const methods = allMethods.filter((m) => !m.archived);
  const archived = [...allGrinders.filter((g) => g.archived), ...allMethods.filter((m) => m.archived)];
  // Una arhivată contează ca existentă: o poți readuce din arhivă.
  const missing = BUILTIN_METHODS.filter((t) => !allMethods.some((m) => m.type === t));
  const extras = OPTIONAL_METHODS.filter((t) => !allMethods.some((m) => m.type === t));

  const addMissing = async () => {
    const now = Date.now();
    for (const [i, type] of missing.entries()) {
      await saveMethod({ id: uid(), type, name: methodInfo(type).label, notes: '', defaults: { ...methodInfo(type).defaults }, createdAt: now + i });
    }
  };

  return (
    <div class="page">
      <PageHeader title="Echipament" />

      <section class="gear-section">
        <header class="gear-head">
          <h2 class="section-title">Râșnițe</h2>
          <a class="btn small ghost" href="#/grinder/new"><Icon name="plus" size={16} /> Adaugă</a>
        </header>
        {grinders.length === 0 ? (
          <Empty title="Nicio râșniță">
            <p>Adaugă râșnița, manuală sau electrică, ca să știi la ce treaptă ai măcinat fiecare cafea.</p>
            <a class="btn primary" href="#/grinder/new">Adaugă o râșniță</a>
          </Empty>
        ) : (
          <ul class="gear-list">
            {grinders.map((g) => {
              const n = uses((b) => b.grinderId === g.id);
              return (
                <li key={g.id}>
                  <a class="gear-row" href={`#/grinder/${g.id}`}>
                    <span class={`gear-kind ${g.type}`}>{g.type === 'manual' ? 'Manuală' : 'Electrică'}</span>
                    <span class="gear-name">{g.name}</span>
                    <span class="muted small">{n === 1 ? '1 preparat' : `${deNum(n)} preparate`}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section class="gear-section">
        <header class="gear-head">
          <h2 class="section-title">Metode de preparare</h2>
          <a class="btn small ghost" href="#/method/new"><Icon name="plus" size={16} /> Adaugă</a>
        </header>
        <ul class="gear-list">
          {methods.map((m) => {
            const n = uses((b) => b.methodId === m.id);
            const d = m.defaults;
            return (
              <li key={m.id}>
                <a class="gear-row" href={`#/method/${m.id}`}>
                  <span class="gear-kind">{methodInfo(m.type).label}</span>
                  <span class="gear-name">{m.name}</span>
                  <span class="muted small">
                    {[d.dose && `${fmtNum(d.dose)} g`, d.water && `${fmtNum(d.water)} g apă`, d.yield && `${fmtNum(d.yield)} g yield`, d.time && formatTime(d.time), m.baskets?.length && sitesWord(m.baskets.length)].filter(Boolean).join(', ')}
                    {n > 0 && ` (${n})`}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        <a class="btn ghost block recipes-link" href="#/recipes">
          <Icon name="journal" size={18} /> Rețete pentru fiecare metodă
        </a>
        {extras.map((t) => (
          <a key={t} class="link-btn" href={`#/method/new?type=${t}`}>
            Ai și un {methodInfo(t).label}? Adaugă-l ca metodă separată, cu rețetele lui.
          </a>
        ))}
        {missing.length > 0 && (
          <button type="button" class="link-btn" onClick={addMissing}>
            Adaugă metodele standard care lipsesc: {missing.map((t) => methodInfo(t).label).join(', ')}
          </button>
        )}
      </section>

      {archived.length > 0 && (
        <section class="gear-section archive">
          <button type="button" class="link-btn" aria-expanded={showArchive} onClick={() => setShowArchive(!showArchive)}>
            {showArchive ? 'Ascunde arhiva' : `Arată arhiva (${archived.length})`}
          </button>
          {showArchive && (
            <>
              <p class="small muted">Nu mai apar când notezi un preparat. Preparatele și rețetele lor rămân în jurnal; le poți readuce oricând.</p>
              <ul class="gear-list">
                {archived.map((x) => {
                  const isGrinder = 'step' in x;
                  const n = uses((b) => (isGrinder ? b.grinderId : b.methodId) === x.id);
                  return (
                    <li key={x.id}>
                      <a class="gear-row" href={`#/${isGrinder ? 'grinder' : 'method'}/${x.id}`}>
                        <span class="gear-kind">{isGrinder ? 'Râșniță' : methodInfo((x as Method).type).label}</span>
                        <span class="gear-name">{x.name}</span>
                        <span class="muted small">{n === 1 ? '1 preparat' : `${deNum(n)} preparate`}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      <CareSummary />
    </div>
  );
}

/** Banda de sus pe pagina unui echipament arhivat, cu „Readu în listă”. */
function ArchivedNote({ since, what, onRestore }: { since: number; what: string; onRestore: () => void }) {
  return (
    <div class="archived-note" role="status">
      <p>{what} e în arhivă din {new Date(since).toLocaleDateString('ro-RO')}. Preparatele vechi o arată în continuare, dar nu mai apare la cele noi.</p>
      <button type="button" class="btn small primary" onClick={onRestore}>Readu în listă</button>
    </div>
  );
}

const sitesWord = (n: number) => (n === 1 ? '1 sită' : n % 100 >= 20 || (n % 100 === 0 && n > 0) ? `${n} de site` : `${n} site`);

export function GrinderForm({ id }: { id?: string }) {
  const existing = id ? getState().grinders.find((g) => g.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<GrinderType>(existing?.type ?? 'manual');
  const [scale, setScale] = useState(existing?.scale ?? '');
  const [step, setStep] = useState(String(existing?.step ?? 1));
  const [higherIsFiner, setHigherIsFiner] = useState(existing?.higherIsFiner ?? false);
  // Cadranul: ales aici, altfel după nume (o Mignon îl are pe al ei).
  const [dialChoice, setDialChoice] = useState<boolean | null>(existing?.dial === undefined ? null : Boolean(existing.dial));
  const preset = dialOf(existing) ?? MIGNON_DIAL;
  const [count, setCount] = useState(String(preset.count));
  const [ticks, setTicks] = useState(String(preset.divisions - 1));
  const dialOn = dialChoice ?? /mignon/i.test(name);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState('');

  const latest = () => (existing ? getState().grinders.find((x) => x.id === existing.id) ?? existing : undefined);
  const uses = existing ? getState().brews.filter((b) => b.grinderId === existing.id).length : 0;

  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return setError('Scrie numele râșniței.');
    let dial: Dial | null = null;
    if (dialOn) {
      const c = Number(count.trim());
      const t = Number(ticks.trim());
      if (!Number.isInteger(c) || c < 2 || c > 100) return setError('Pe cadran pot fi între 2 și 100 de numere.');
      if (!Number.isInteger(t) || t < 0 || t > 19) return setError('Între două numere pot fi cel mult 19 liniuțe.');
      dial = { count: c, divisions: t + 1 };
    }
    const g: Grinder = {
      ...latest(),
      id: existing?.id ?? uid(),
      name: name.trim(),
      type,
      scale: scale.trim(),
      step: num(step) || 1,
      higherIsFiner,
      dial,
      notes: notes.trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await saveGrinder(g);
    go('/gear', true);
  };

  const setArchived = async (on: boolean) => {
    const g = latest();
    if (!g) return;
    await saveGrinder({ ...g, archived: on ? Date.now() : null });
    go('/gear', true);
  };

  const remove = async () => {
    if (!existing) return;
    const n = uses;
    if (!confirm(n ? `Ștergi definitiv râșnița? Cele ${deNum(n)} preparate rămân, dar fără râșniță (în arhivă și-ar păstra numele).` : 'Ștergi râșnița?')) return;
    await deleteGrinder(existing.id);
    go('/gear', true);
  };

  return (
    <div class="page">
      <PageHeader title={existing ? 'Râșniță' : 'Râșniță nouă'} backTo="/gear" />
      {existing?.archived && <ArchivedNote since={existing.archived} what="Râșnița" onRestore={() => void setArchived(false)} />}
      <form class="form" onSubmit={save}>
        <div class="grid">
          <Field label="Nume" wide>
            <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Marca și modelul" />
          </Field>
          <div class="field wide">
            <span class="field-label">Tip</span>
            <div class="segmented" role="radiogroup" aria-label="Tip râșniță">
              {(['manual', 'electric'] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={type === t} class={type === t ? 'active' : ''} onClick={() => setType(t)}>
                  {t === 'manual' ? 'Manuală' : 'Electrică'}
                </button>
              ))}
            </div>
          </div>
          <Field label="Cum se numesc treptele" hint="opțional">
            <input value={scale} onInput={(e) => setScale((e.target as HTMLInputElement).value)} placeholder={type === 'manual' ? 'clicuri' : 'trepte 1–40'} />
          </Field>
          <Field label="Pas la +/−">
            <input inputMode="decimal" value={step} onInput={(e) => setStep((e.target as HTMLInputElement).value)} />
          </Field>
          <div class="field wide">
            <span class="field-label">Cadran<span class="field-hint">gradul se alege trăgând gradația butonului, ca la Eureka Mignon</span></span>
            <div class="segmented" role="radiogroup" aria-label="Cadran">
              {[false, true].map((on) => (
                <button key={String(on)} type="button" role="radio" aria-checked={dialOn === on} class={dialOn === on ? 'active' : ''} onClick={() => setDialChoice(on)}>
                  {on ? 'Cu cadran gradat' : 'Doar numărul'}
                </button>
              ))}
            </div>
          </div>
          {dialOn && (
            <>
              <Field label="Numere pe cadran" hint={Number(count) >= 2 ? `de la 0 la ${Number(count) - 1}` : 'de la 0'}>
                <input inputMode="numeric" value={count} onInput={(e) => setCount((e.target as HTMLInputElement).value)} />
              </Field>
              <Field label="Liniuțe între numere" hint={Number(ticks) >= 0 && ticks.trim() ? `pas de ${String(Math.round(100 / (Number(ticks) + 1)) / 100).replace('.', ',')}` : undefined}>
                <input inputMode="numeric" value={ticks} onInput={(e) => setTicks((e.target as HTMLInputElement).value)} />
              </Field>
            </>
          )}
          <div class="field wide">
            <span class="field-label">Un număr mai mare înseamnă<span class="field-hint">ca „Mai fin” de la „Data viitoare” să meargă în direcția bună</span></span>
            <div class="segmented" role="radiogroup" aria-label="Un număr mai mare înseamnă">
              {[false, true].map((finer) => (
                <button key={String(finer)} type="button" role="radio" aria-checked={higherIsFiner === finer} class={higherIsFiner === finer ? 'active' : ''} onClick={() => setHigherIsFiner(finer)}>
                  {finer ? 'Mai fin' : 'Mai grosier'}
                </button>
              ))}
            </div>
          </div>
          <Field label="Note" wide>
            <textarea rows={2} value={notes} onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)} placeholder="ex. zero calibrat cu pietrele lipite" />
          </Field>
        </div>
        {error && <p class="error" role="alert">{error}</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit"><Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează râșnița'}</button>
          {existing && !existing.archived && uses > 0 && (
            <>
              <button type="button" class="btn ghost block" onClick={() => void setArchived(true)}>Arhivează râșnița</button>
              <p class="small muted">Nu o mai folosești? În arhivă nu mai apare la preparate noi, iar {uses === 1 ? 'preparatul vechi o arată' : `cele ${deNum(uses)} preparate vechi o arată`} în continuare.</p>
            </>
          )}
          {existing && (existing.archived || uses === 0) && (
            <button type="button" class="btn danger block" onClick={remove}><Icon name="trash" size={18} /> {existing.archived ? 'Șterge definitiv' : 'Șterge râșnița'}</button>
          )}
        </div>
      </form>
    </div>
  );
}

export function MethodForm({ id, type: asked }: { id?: string; type?: string | null }) {
  const existing = id ? getState().methods.find((m) => m.id === id) : undefined;
  const [type, setType] = useState<MethodType>(existing?.type ?? (asked && Object.keys(METHOD_INFO).includes(asked) ? (asked as MethodType) : 'v60'));
  const [name, setName] = useState(existing?.name ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const d = existing?.defaults ?? methodInfo(type).defaults;
  const [dose, setDose] = useState(fmtNum(d.dose));
  const [water, setWater] = useState(fmtNum(d.water));
  const [yld, setYield] = useState(fmtNum(d.yield));
  const [time, setTime] = useState(d.time ? String(d.time) : '');
  const [temp, setTemp] = useState(fmtNum(d.temp));
  const [baskets, setBaskets] = useState<string[]>(existing?.baskets ?? []);
  const [newBasket, setNewBasket] = useState('');
  const [error, setError] = useState('');
  const info = methodInfo(type);

  const withNewBasket = (list: string[]) => {
    const b = newBasket.trim();
    return b && !list.some((x) => sameBasket(x, b)) ? [...list, b] : list;
  };
  const addBasket = () => {
    setBaskets(withNewBasket(baskets));
    setNewBasket('');
  };

  const pickType = (t: MethodType) => {
    setType(t);
    if (!existing) {
      const nd = methodInfo(t).defaults;
      setDose(fmtNum(nd.dose));
      setWater(fmtNum(nd.water));
      setYield(fmtNum(nd.yield));
      setTime(nd.time ? String(nd.time) : '');
      setTemp(fmtNum(nd.temp));
    }
  };

  const save = async (e: Event) => {
    e.preventDefault();
    const t = parseTime(time);
    if (time.trim() && t == null) return setError('Timpul nu e valid. Completează minutele și secundele.');
    // Pornim de la ce e acum în jurnal, ca să nu pierdem întreținerea (poate s-a schimbat între timp).
    const latest = existing ? getState().methods.find((x) => x.id === existing.id) ?? existing : undefined;
    const m: Method = {
      ...latest,
      id: existing?.id ?? uid(),
      type,
      name: name.trim() || info.label,
      notes: notes.trim(),
      defaults: {
        dose: num(dose) ?? undefined,
        water: info.water ? num(water) ?? undefined : undefined,
        yield: num(yld) ?? undefined,
        time: t ?? undefined,
        temp: num(temp) ?? undefined,
      },
      baskets: info.puck ? withNewBasket(baskets) : latest?.baskets,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await saveMethod(m);
    // Venit de la o rețetă primită: înapoi la ea.
    let after: { to?: string; type?: string } = {};
    try {
      after = JSON.parse(sessionStorage.getItem('afterMethod') ?? '{}');
    } catch {
      // nimic de reținut
    }
    sessionStorage.removeItem('afterMethod');
    go(!existing && after.type === m.type && after.to ? after.to : '/gear', true);
  };

  const uses = existing ? getState().brews.filter((b) => b.methodId === existing.id).length : 0;
  const own = existing?.recipes?.length ?? 0;
  const ownWord = own === 1 ? 'rețeta ta' : `cele ${deNum(own)} rețete ale tale`;
  // La espressor contează și întreținerea notată (decalcifieri, backflush).
  const cared = Boolean(existing?.care && Object.values(existing.care).some((t) => t?.last || t?.history?.length));
  const hasHistory = uses > 0 || own > 0 || cared;
  // „Cele 12 preparate, rețeta ta și istoricul întreținerii rămân în jurnal.”
  const keepLine = (() => {
    const parts = [uses > 0 && (uses === 1 ? 'preparatul vechi' : `cele ${deNum(uses)} preparate`), own > 0 && ownWord, cared && 'istoricul întreținerii'].filter(Boolean) as string[];
    const t = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} și ${parts[parts.length - 1]}` : parts.join('');
    const one = parts.length === 1 && uses <= 1 && own <= 1;
    return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)} ${one ? 'rămâne' : 'rămân'} în jurnal.` : '';
  })();

  const setArchived = async (on: boolean) => {
    const m = existing && getState().methods.find((x) => x.id === existing.id);
    if (!m) return;
    await saveMethod({ ...m, archived: on ? Date.now() : null });
    go('/gear', true);
  };

  const remove = async () => {
    if (!existing || uses > 0) return;
    const lost = [own > 0 && ownWord, cared && 'istoricul întreținerii'].filter(Boolean).join(' și ');
    if (!confirm(lost ? `Ștergi definitiv metoda, cu ${lost}?` : 'Ștergi metoda?')) return;
    await deleteMethod(existing.id);
    go('/gear', true);
  };

  return (
    <div class="page">
      <PageHeader title={existing ? 'Metodă' : 'Metodă nouă'} backTo="/gear" />
      {existing?.archived && <ArchivedNote since={existing.archived} what="Metoda" onRestore={() => void setArchived(false)} />}
      <form class="form" onSubmit={save}>
        <div class="field wide">
          <span class="field-label">Tip</span>
          <div class="chips wrap" role="radiogroup" aria-label="Tip metodă">
            {(Object.keys(METHOD_INFO) as MethodType[]).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={type === t} class={`chip${type === t ? ' active' : ''}`} onClick={() => pickType(t)}>
                {methodInfo(t).label}
              </button>
            ))}
          </div>
        </div>
        <div class="grid">
          <Field label="Nume" hint="cum apare în jurnal" wide>
            <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder={info.label} />
          </Field>
          <p class="small muted wide">Valorile de pornire pentru un preparat nou, când nu există încă unul cu aceeași cafea.</p>
          <Field label="Doză" hint="g"><input inputMode="decimal" value={dose} onInput={(e) => setDose((e.target as HTMLInputElement).value)} /></Field>
          {info.water && <Field label="Apă" hint="g"><input inputMode="decimal" value={water} onInput={(e) => setWater((e.target as HTMLInputElement).value)} /></Field>}
          <Field label="Yield" hint="g"><input inputMode="decimal" value={yld} onInput={(e) => setYield((e.target as HTMLInputElement).value)} /></Field>
          <Field label="Timp" wide><DurationInput value={time} onChange={setTime} /></Field>
          <Field label="Temperatură" hint="°C"><input inputMode="decimal" value={temp} onInput={(e) => setTemp((e.target as HTMLInputElement).value)} /></Field>
          <Field label="Note" wide>
            <textarea rows={2} value={notes} onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)} placeholder="ex. bloom 40 g, 3 turnări" />
          </Field>
        </div>
        {info.puck && (
          <div class="field wide baskets">
            <span class="field-label">Sitele tale<span class="field-hint">le alegi apoi la fiecare espresso</span></span>
            {baskets.length > 0 && (
              <ul class="basket-list">
                {baskets.map((b) => (
                  <li key={b}>
                    <span>{b}</span>
                    <button type="button" class="link-btn" aria-label={`Șterge sita ${b}`} onClick={() => setBaskets(baskets.filter((x) => x !== b))}>Șterge</button>
                  </li>
                ))}
              </ul>
            )}
            <div class="add-flavor">
              <input
                value={newBasket}
                placeholder="ex. IMS Competition 20 g"
                aria-label="Sită nouă"
                onInput={(e) => setNewBasket((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addBasket();
                  }
                }}
              />
              <button type="button" class="btn ghost small" disabled={!newBasket.trim()} onClick={addBasket}>Adaugă</button>
            </div>
          </div>
        )}
        {existing?.type === 'espresso' && type === 'espresso' && !existing.archived && (
          <a class="btn ghost block" href={`#/care/${existing.id}`}>Întreținere: decalcifiere, mentenanță, backflush</a>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit"><Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează metoda'}</button>
          {existing && !existing.archived && hasHistory && (
            <>
              <button type="button" class="btn ghost block" onClick={() => void setArchived(true)}>Arhivează metoda</button>
              <p class="small muted">
                În arhivă nu mai apare la preparate noi{existing.type === 'espresso' ? ' și nu mai are alarme de întreținere' : ''}.
                {' '}{keepLine}
              </p>
            </>
          )}
          {existing && uses === 0 && (existing.archived || !hasHistory) && (
            <button type="button" class="btn danger block" onClick={remove}><Icon name="trash" size={18} /> {existing.archived ? 'Șterge definitiv' : 'Șterge metoda'}</button>
          )}
          {existing?.archived && uses > 0 && (
            <p class="small muted">Are {uses === 1 ? 'un preparat' : `${deNum(uses)} preparate`} în jurnal, așa că rămâne în arhivă ca să le păstreze istoricul.</p>
          )}
        </div>
      </form>
    </div>
  );
}

import type { ComponentChildren } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { Chip, DurationInput, Field, Stepper } from '../../components';
import { clock, MILK_DRINKS, MILK_TYPES, sameBasket, valveLabel } from '../../methods';
import { nextSteps, suggestedGrind } from '../../nexttime';
import type { MethodType, NextTime } from '../../types';
import { fmtNum, num, parseTime } from '../../util';
import { newPour, valveFrom, type PourValues, type Values } from './values';

// Secțiunile formularului de preparat care apar doar la unele metode.

export type Upd = (k: keyof Values) => (val: string | boolean | null) => void;

/** Espresso: sita din portafiltru și WDT. */
export function PuckFields({ v, upd, options, methodName }: { v: Values; upd: Upd; options: string[]; methodName?: string }) {
  return (
    <div class="puck">
      <Field label="Sită" hint="din portafiltru" wide>
        <input value={v.basket} onInput={(e) => upd('basket')((e.target as HTMLInputElement).value)} placeholder="ex. IMS Competition 20 g" />
      </Field>
      {options.length > 0 ? (
        <div class="chips wrap basket-chips" role="group" aria-label="Sitele tale">
          {options.map((b) => (
            <Chip key={b} active={sameBasket(v.basket, b)} onClick={() => upd('basket')(sameBasket(v.basket, b) ? '' : b)}>{b}</Chip>
          ))}
        </div>
      ) : (
        <p class="small muted basket-hint">Scrie sita o dată și rămâne în lista ta. Lista o găsești și la Echipament, la {methodName ?? 'Espresso'}.</p>
      )}
      <div class="field wide">
        <span class="field-label">WDT<span class="field-hint">ai amestecat cafeaua cu acele?</span></span>
        <div class="segmented" role="radiogroup" aria-label="WDT">
          {[false, true].map((on) => (
            <button key={String(on)} type="button" role="radio" aria-checked={v.wdt === on} class={v.wdt === on ? 'active' : ''} onClick={() => upd('wdt')(v.wdt === on ? null : on)}>
              {on ? 'Cu WDT' : 'Fără WDT'}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** V60 Switch: când închizi și când deschizi supapa. */
/** Cât stă la infuzat: de când închizi supapa până o deschizi. Se ține minte ca moment al deschiderii. */
export const steepOf = (close: string, open: string): string => {
  const o = parseTime(open);
  return o == null ? '' : String(Math.max(0, o - (parseTime(close) ?? 0)));
};

/** Mutând închiderea, imersia rămâne la fel de lungă: se mută și deschiderea. */
export function moveClose(close: string, open: string, next: string): string {
  const steep = parseTime(steepOf(close, open));
  return steep == null ? open : String((parseTime(next) ?? 0) + steep);
}

export const openAfter = (close: string, steep: string): string => {
  const t = parseTime(steep);
  return t == null ? '' : String((parseTime(close) ?? 0) + t);
};

/** „Închizi la” și „Stă la infuzat”, la preparat și la rețetele tale. */
export function ValveTiming({ close, open, setClose, setOpen, children }: {
  close: string;
  open: string;
  setClose: (v: string) => void;
  setOpen: (v: string) => void;
  children?: ComponentChildren; // între cele două: ce torni cu supapa închisă
}) {
  const closeTo = (next: string) => {
    setOpen(moveClose(close, open, next));
    setClose(next);
  };
  return (
    <>
      <div class="field wide">
        <span class="field-label">Închizi la</span>
        <div class="valve-row">
          <DurationInput label="Închizi supapa la" value={close} onChange={closeTo} />
          <button type="button" class={`chip${close === '0' ? ' active' : ''}`} aria-pressed={close === '0'} onClick={() => closeTo(close === '0' ? '' : '0')}>
            De la început
          </button>
        </div>
      </div>
      {children}
      <div class="field wide">
        <span class="field-label">Stă la infuzat<span class="field-hint">de când închizi supapa până o deschizi</span></span>
        <DurationInput label="Cât stă la infuzat" value={steepOf(close, open)} onChange={(t) => setOpen(openAfter(close, t))} />
      </div>
    </>
  );
}

/** V60 Switch: când închizi supapa, ce torni cu ea închisă și cât stă la infuzat. */
export function ValveFields({ v, upd }: { v: Values; upd: Upd }) {
  const sum = valveLabel(valveFrom({ ...v, steepTemp: '' }));
  return (
    <div class="valve">
      <span class="field-label">Supapa<span class="field-hint">lasă gol dacă a stat deschisă tot timpul, ca la V60</span></span>
      <ValveTiming close={v.valveClose} open={v.valveOpen} setClose={upd('valveClose')} setOpen={upd('valveOpen')}>
        <Field label="Apă cu supapa închisă" hint="g, în afară de bloom">
          <Stepper label="apa turnată cu supapa închisă" value={v.valveWater} onInput={upd('valveWater')} step={10} unit="g" />
        </Field>
      </ValveTiming>
      {sum && <p class="small valve-sum">{sum}</p>}
      <Field label="Temperatura la imersie" hint="°C, dacă torni altă apă (ex. 70 la Kasuya)">
        <Stepper label="temperatura la imersie" value={v.steepTemp} onInput={upd('steepTemp')} step={1} unit="°C" />
      </Field>
    </div>
  );
}

/** V60 și Switch: bloom-ul, apoi fiecare turnare cu pauza dinainte, ca să le poți repeta. */
export function PourFields({ v, upd, setPours, valve }: {
  v: Values;
  upd: Upd;
  setPours: (f: (ps: PourValues[]) => PourValues[]) => void;
  valve: boolean;
}) {
  const water = num(v.water);
  const bloomNoted = Boolean(v.bloomWater.trim() || v.bloomTime.trim());
  // Când începe fiecare turnare (de la pornirea cronometrului) și cât ai turnat până atunci.
  let at: number | null = bloomNoted ? parseTime(v.bloomTime) : 0;
  let total = num(v.bloomWater) ?? 0;
  const rows = v.pours.map((p, i) => {
    const wait = parseTime(p.wait);
    if (i > 0) at = at != null && wait != null ? at + wait : null;
    total += num(p.water) ?? 0;
    return { at, total };
  });
  const immersion = valve ? num(v.valveWater) ?? 0 : 0;
  const poured = Math.round((total + immersion) * 100) / 100;

  const setPour = (id: string, k: 'water' | 'wait') => (val: string) => setPours((ps) => ps.map((p) => (p.id === id ? { ...p, [k]: val } : p)));
  const add = () => {
    const prev = v.pours[v.pours.length - 1];
    const left = water != null ? water - poured : null;
    const prevW = num(prev?.water ?? '');
    // Ca turnarea dinainte, dar nu mai mult decât a rămas din apă.
    const w = prevW != null ? (left != null && left > 0 && left < prevW ? left : prevW) : left != null && left > 0 ? left : null;
    setPours((ps) => [...ps, newPour(w == null ? '' : fmtNum(w), ps.length > 1 ? ps[ps.length - 1].wait : '')]);
  };

  return (
    <div class="pours">
      <span class="field-label">Turnări<span class="field-hint">ca să le repeți data viitoare</span></span>
      <div class="pour">
        <div class="pour-head">
          <b>Bloom</b>
          <span class="small muted">lasă gol dacă n-ai făcut</span>
        </div>
        <div class="pour-grid">
          <Field label="Apă" hint="g">
            <Stepper label="apa la bloom" value={v.bloomWater} onInput={upd('bloomWater')} step={5} unit="g" />
          </Field>
          <div class="field">
            <span class="field-label">Cât a durat</span>
            <DurationInput label="Cât a durat bloom-ul" value={v.bloomTime} onChange={upd('bloomTime')} />
          </div>
        </div>
      </div>
      {v.pours.map((p, i) => {
        const r = rows[i];
        const w = num(p.water);
        return (
          <div class="pour" key={p.id}>
            <div class="pour-head">
              <b>Turnarea {i + 1}</b>
              {r.at != null && <span class="small muted">la {clock(r.at)}</span>}
              <button type="button" class="pour-remove" aria-label={`Șterge turnarea ${i + 1}`} onClick={() => setPours((ps) => ps.filter((x) => x.id !== p.id))}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {/* Ca la bloom: apa în stânga, timpul în dreapta. */}
            <div class="pour-grid">
              <Field label="Apă" hint={w != null && r.total !== w ? `până la ${fmtNum(r.total)} g` : 'g'}>
                <Stepper label={`apa la turnarea ${i + 1}`} value={p.water} onInput={setPour(p.id, 'water')} step={5} unit="g" />
              </Field>
              {i > 0 && (
                <div class="field">
                  <span class="field-label">Pauză<span class="field-hint">de la turnarea {i}</span></span>
                  <DurationInput label={`Pauza dinainte de turnarea ${i + 1}`} value={p.wait} onChange={setPour(p.id, 'wait')} />
                </div>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" class="btn ghost small add-pour" onClick={add}>+ Adaugă o turnare</button>
      {poured > 0 && (
        <p class={`small pour-total${water != null && poured !== water ? ' off' : ''}`}>
          <span>
            Ai turnat {fmtNum(poured)} g{immersion ? ' cu imersia' : ''}
            {water != null && (poured === water ? ', cât ai la Apă' : `, la Apă ai ${fmtNum(water)} g`)}
          </span>
          {poured !== water && (
            <button type="button" class="link-btn" onClick={() => upd('water')(fmtNum(poured))}>Pune {fmtNum(poured)} g la Apă</button>
          )}
        </p>
      )}
    </div>
  );
}

/** Espresso: băutura cu lapte. */
export function MilkFields({ v, upd, pickDrink }: { v: Values; upd: Upd; pickDrink: (name: string) => void }) {
  return (
    <div class="milk">
      <div class="segmented" role="radiogroup" aria-label="Lapte">
        {[false, true].map((on) => (
          <button key={String(on)} type="button" role="radio" aria-checked={v.milkOn === on} class={v.milkOn === on ? 'active' : ''} onClick={() => upd('milkOn')(on)}>
            {on ? 'Cu lapte' : 'Fără lapte'}
          </button>
        ))}
      </div>
      {v.milkOn && (
        <>
          <div class="field">
            <span class="field-label">Băutură</span>
            <div class="chips wrap" role="group" aria-label="Băutură">
              {MILK_DRINKS.map((d) => (
                <Chip key={d.name} active={v.milkDrink === d.name} onClick={() => pickDrink(d.name)}>{d.name}</Chip>
              ))}
            </div>
          </div>
          <div class="field">
            <span class="field-label">Lapte</span>
            <div class="chips wrap" role="group" aria-label="Tip de lapte">
              {MILK_TYPES.map((t) => (
                <Chip key={t} active={v.milkType === t} onClick={() => upd('milkType')(v.milkType === t ? '' : t)}>{t}</Chip>
              ))}
            </div>
          </div>
          <Field label="Cantitate lapte" hint="ml">
            <Stepper label="cantitatea de lapte" value={v.milkAmount} onInput={upd('milkAmount')} step={10} unit="ml" inputMode="numeric" />
          </Field>
        </>
      )}
    </div>
  );
}

/** „Data viitoare”: ce schimbi la următorul preparat cu cafeaua asta. */
export function NextTimeField({ next, setNext, type, taste, valve }: {
  next: NextTime;
  setNext: Dispatch<StateUpdater<NextTime>>;
  type: MethodType;
  taste: number | null;
  valve: boolean;
}) {
  const pickNext = (k: 'grind' | 'dose' | 'out' | 'temp' | 'time' | 'steep') => (x: number) => setNext((n) => ({ ...n, [k]: n[k] === x ? undefined : x }));
  return (
    <div class="field wide next-time">
      <span class="field-label">Data viitoare<span class="field-hint">îți amintesc la următorul preparat cu cafeaua asta</span></span>
      <div class="next-rows">
        <NextRow label="Râșnire" value={next.grind} suggested={suggestedGrind(taste)} options={[[-1, 'Mai fin'], [1, 'Mai grosier']]} onPick={pickNext('grind')} />
        <NextRow label="Doză" value={next.dose} options={pm(nextSteps(type).dose, ' g')} onPick={pickNext('dose')} />
        <NextRow label={type === 'espresso' ? 'Yield' : 'Apă'} value={next.out} options={pm(nextSteps(type).out, ' g')} onPick={pickNext('out')} />
        <NextRow label="Temperatură" value={next.temp} options={pm(nextSteps(type).temp, '°C')} onPick={pickNext('temp')} />
        <NextRow label="Timp" value={next.time} options={pm(nextSteps(type).time, ' s')} onPick={pickNext('time')} />
        {valve && <NextRow label="Imersie" value={next.steep} options={pm(nextSteps(type).steep, ' s')} onPick={pickNext('steep')} />}
      </div>
      <input
        value={next.note ?? ''}
        placeholder="Altceva, ex. bloom 45 s"
        aria-label="Notă pentru data viitoare"
        onInput={(e) => {
          const note = (e.target as HTMLInputElement).value;
          setNext((n) => ({ ...n, note }));
        }}
      />
    </div>

  );
}

/** Perechea −/+ pentru un rând din „Data viitoare”. */
export const pm = (step: number, unit: string): [number, string][] => [[-step, `−${fmtNum(step)}${unit}`], [step, `+${fmtNum(step)}${unit}`]];

/** Un rând din „Data viitoare”: două variante, a doua atingere pe aceeași o anulează. */
export function NextRow({ label, value, options, suggested, onPick }: {
  label: string;
  value?: number;
  options: [number, string][];
  suggested?: number;
  onPick: (n: number) => void;
}) {
  return (
    <div class="next-row">
      <span class="next-label">{label}</span>
      <div class="segmented" role="radiogroup" aria-label={`Data viitoare: ${label.toLowerCase()}`}>
        {options.map(([n, text]) => {
          const hinted = suggested === n && value !== n;
          return (
            <button key={n} type="button" role="radio" aria-checked={value === n} class={`${value === n ? 'active' : ''}${hinted ? ' suggested' : ''}`} onClick={() => onPick(n)}>
              {text}
              {hinted && <small> · sugerat</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

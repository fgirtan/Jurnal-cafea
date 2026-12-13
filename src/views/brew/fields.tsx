import type { Dispatch, StateUpdater } from 'preact/hooks';
import { Chip, DurationInput, Field, Stepper } from '../../components';
import { MILK_DRINKS, MILK_TYPES, sameBasket, valveLabel } from '../../methods';
import { nextSteps, suggestedGrind } from '../../nexttime';
import type { MethodType, NextTime } from '../../types';
import { fmtNum } from '../../util';
import { valveFrom, type Values } from './values';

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
export function ValveFields({ v, upd }: { v: Values; upd: Upd }) {
  return (
    <div class="valve">
      <span class="field-label">Supapa<span class="field-hint">lasă gol dacă a stat deschisă tot timpul, ca la V60</span></span>
      <div class="field wide">
        <span class="field-label">Închizi la</span>
        <div class="valve-row">
          <DurationInput label="Închizi supapa la" value={v.valveClose} onChange={upd('valveClose')} />
          <button type="button" class={`chip${v.valveClose === '0' ? ' active' : ''}`} aria-pressed={v.valveClose === '0'} onClick={() => upd('valveClose')(v.valveClose === '0' ? '' : '0')}>
            De la început
          </button>
        </div>
      </div>
      <Field label="Deschizi la" wide>
        <DurationInput label="Deschizi supapa la" value={v.valveOpen} onChange={upd('valveOpen')} />
      </Field>
      {valveLabel(valveFrom({ ...v, steepTemp: '' })) && <p class="small valve-sum">{valveLabel(valveFrom({ ...v, steepTemp: '' }))}</p>}
      <Field label="Temperatura la imersie" hint="°C, dacă torni altă apă (ex. 70 la Kasuya)">
        <Stepper label="temperatura la imersie" value={v.steepTemp} onInput={upd('steepTemp')} step={1} unit="°C" />
      </Field>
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

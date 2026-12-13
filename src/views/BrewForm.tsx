import { useEffect, useRef, useState } from 'preact/hooks';
import { deleteBrew, getState, saveBrew, saveMethod, useData } from '../db';
import { Cherries, Chip, DurationInput, Empty, Field, Icon, PageHeader, Recipe, Stepper } from '../components';
import { back, go } from '../router';
import { FLAVORS, METHOD_INFO, MILK_DRINKS, MILK_TYPES, TASTE, dialInHint, sameBasket } from '../methods';
import type { Brew, Method } from '../types';
import { coffeeTitle, fmtNum, fromLocalInput, num, parseTime, shortDate, toLocalInput, uid } from '../util';
import { bestBrew } from './CoffeeDetail';
import { RecipeCard, RecipeSheet } from './Recipes';
import { findRecipe, recipeType, recipesFor, type BrewRecipe } from '../recipes';

interface Values {
  grinderId: string;
  grind: string;
  dose: string;
  water: string;
  yield: string;
  time: string;
  temp: string;
  milkOn: boolean;
  milkDrink: string;
  milkType: string;
  milkAmount: string;
  basket: string;
  wdt: boolean | null;
}

const s = (n: number | null | undefined) => (n == null ? '' : fmtNum(n));
const timeStr = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n)));

function valuesFrom(b: Brew): Values {
  return {
    grinderId: b.grinderId, grind: b.grind, dose: s(b.dose), water: s(b.water), yield: s(b.yield), time: timeStr(b.time), temp: s(b.temp),
    milkOn: Boolean(b.milk), milkDrink: b.milk?.drink ?? '', milkType: b.milk?.type ?? '', milkAmount: s(b.milk?.amount),
    basket: b.basket ?? '', wdt: b.wdt ?? null,
  };
}

/** Valorile rețetei peste cele propuse; râșnița și gradul rămân ale tale. */
function withRecipe(v: Values, r: BrewRecipe): Values {
  return {
    ...v,
    dose: s(r.dose),
    water: s(r.water),
    yield: s(r.yield),
    temp: r.temp === undefined ? v.temp : s(r.temp),
    time: r.time === undefined ? v.time : timeStr(r.time),
  };
}

/** Pornește de la ultima rețetă cu aceeași cafea și metodă, apoi de la ultima cu metoda, apoi de la valorile metodei. */
function suggestedValues(coffeeId: string, method: Method | undefined): Values {
  const { brews, grinders } = getState();
  const combo = brews.find((b) => b.coffeeId === coffeeId && b.methodId === method?.id);
  if (combo) return valuesFrom(combo);
  const sameMethod = brews.find((b) => b.methodId === method?.id);
  const d = method?.defaults ?? {};
  return {
    grinderId: sameMethod?.grinderId ?? brews[0]?.grinderId ?? grinders[0]?.id ?? '',
    grind: sameMethod?.grind ?? '',
    dose: s(d.dose),
    water: s(d.water),
    yield: s(d.yield),
    time: timeStr(d.time),
    temp: s(d.temp),
    milkOn: false,
    milkDrink: '',
    milkType: getState().brews.find((b) => b.milk?.type)?.milk?.type ?? '',
    milkAmount: '',
    // Filtrul și WDT rămân de obicei aceleași de la o cafea la alta.
    basket: sameMethod?.basket ?? '',
    wdt: sameMethod?.wdt ?? null,
  };
}

export function BrewForm({ id, query }: { id?: string; query: URLSearchParams }) {
  const { coffees, methods, grinders, brews } = useData();
  const existing = id ? brews.find((b) => b.id === id) : undefined;

  const [coffeeId, setCoffeeId] = useState(() => {
    if (existing) return existing.coffeeId;
    const q = query.get('coffee');
    if (q) return q;
    const last = brews.find((b) => coffees.some((c) => c.id === b.coffeeId && !c.finished));
    return last?.coffeeId ?? coffees.find((c) => !c.finished)?.id ?? '';
  });
  const [methodId, setMethodId] = useState(() => {
    if (existing) return existing.methodId;
    const q = query.get('method');
    if (q) return q;
    return brews.find((b) => b.coffeeId === coffeeId)?.methodId ?? brews[0]?.methodId ?? methods[0]?.id ?? '';
  });
  const method = methods.find((m) => m.id === methodId);
  const type = method?.type ?? 'other';
  const info = METHOD_INFO[type];

  const fromBrew = query.get('from') ? brews.find((b) => b.id === query.get('from')) : undefined;
  const queryRecipe = findRecipe(query.get('recipe'));
  const [v, setV] = useState<Values>(() => {
    if (existing) return valuesFrom(existing);
    const base = fromBrew ? valuesFrom(fromBrew) : suggestedValues(coffeeId, methods.find((m) => m.id === methodId));
    return queryRecipe ? withRecipe(base, queryRecipe) : base;
  });
  const [recipeId, setRecipeId] = useState<string | null>(() => existing?.recipe ?? queryRecipe?.id ?? fromBrew?.recipe ?? null);
  const recipe = findRecipe(recipeId);
  const [showRecipes, setShowRecipes] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [taste, setTaste] = useState<number | null>(existing?.taste ?? null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [date, setDate] = useState(toLocalInput(existing?.date ?? Date.now()));
  const dateTouched = useRef(false);
  const touched = useRef(Boolean(existing || query.get('from') || query.get('recipe')));
  const [error, setError] = useState('');

  const [flavors, setFlavors] = useState<string[]>(existing?.flavors ?? []);
  const [customFlavor, setCustomFlavor] = useState('');

  const upd = (k: keyof Values) => (val: string | boolean | null) => {
    touched.current = true;
    setV((x) => ({ ...x, [k]: val }));
  };

  // Alegerea băuturii propune cantitatea obișnuită de lapte, dacă nu ai scris tu alta.
  const pickDrink = (name: string) => {
    touched.current = true;
    setV((x) => {
      const drink = x.milkDrink === name ? '' : name;
      const wasDefault = !x.milkAmount || MILK_DRINKS.some((d) => String(d.ml) === x.milkAmount);
      const ml = MILK_DRINKS.find((d) => d.name === drink)?.ml;
      return { ...x, milkDrink: drink, milkAmount: wasDefault && ml ? String(ml) : x.milkAmount };
    });
  };

  const toggleFlavor = (f: string) => setFlavors((fs) => (fs.includes(f) ? fs.filter((x) => x !== f) : [...fs, f]));
  const addCustomFlavor = () => {
    const f = customFlavor.trim();
    if (f && !flavors.some((x) => x.toLowerCase() === f.toLowerCase())) setFlavors([...flavors, f]);
    setCustomFlavor('');
  };
  // Gusturile tale adăugate de mână rămân disponibile la preparatele următoare.
  const flavorOptions = [...new Set([...FLAVORS, ...brews.flatMap((b) => b.flavors ?? []), ...flavors])];
  // Sitele tale: lista espressorului, apoi ce ai mai scris la preparate (o dată fiecare, fără să conteze literele mari).
  const basketOptions = (() => {
    const seen = new Set<string>();
    return [...(method?.baskets ?? []), ...brews.filter((b) => b.methodId === methodId).map((b) => b.basket ?? '')].filter((x) => {
      const k = x.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  })();

  // La cafea sau metodă nouă, propune din nou valorile, dacă nu au fost modificate de mână.
  useEffect(() => {
    if (!touched.current) setV(suggestedValues(coffeeId, method));
  }, [coffeeId, methodId]);

  // O rețetă de V60 nu mai are sens dacă treci pe espresso.
  useEffect(() => {
    if (recipeId && recipeType(recipeId) !== type) setRecipeId(null);
  }, [type]);

  const pickRecipe = (r: BrewRecipe) => {
    touched.current = true;
    setV((x) => withRecipe(x, r));
    setRecipeId(r.id);
    setShowRecipes(false);
  };

  const activeCoffees = coffees.filter((c) => !c.finished || c.id === coffeeId);
  const combo = brews.filter((b) => b.coffeeId === coffeeId && b.methodId === methodId && b.id !== existing?.id);
  const last = combo[0];
  const best = bestBrew(combo);
  const grinder = grinders.find((g) => g.id === v.grinderId);

  if (coffees.length === 0) {
    return (
      <div class="page">
        <PageHeader title="Preparat nou" backTo="/" />
        <Empty title="Adaugă întâi o cafea">
          <p>Fiecare preparat ține de o cafea, ca să-i poți urmări istoricul.</p>
          <a class="btn primary" href="#/coffee/new">Adaugă o cafea</a>
        </Empty>
      </div>
    );
  }

  const save = async (e: Event) => {
    e.preventDefault();
    if (!coffeeId) return setError('Alege cafeaua.');
    if (!methodId) return setError('Alege metoda de preparare.');
    const t = parseTime(v.time);
    if (v.time.trim() && t == null) return setError('Timpul nu e valid. Completează minutele și secundele.');
    const brew: Brew = {
      id: existing?.id ?? uid(),
      // Câmpul are precizie de minut; dacă nu a fost modificat, păstrăm ora exactă (ordinea în jurnal).
      date: dateTouched.current ? fromLocalInput(date) : existing?.date ?? Date.now(),
      coffeeId,
      methodId,
      grinderId: v.grinderId,
      grind: v.grind.trim(),
      dose: num(v.dose),
      water: info.water ? num(v.water) : null,
      yield: num(v.yield),
      time: t,
      temp: num(v.temp),
      rating,
      taste,
      flavors,
      milk: info.milk && v.milkOn ? { drink: v.milkDrink, type: v.milkType, amount: num(v.milkAmount) } : null,
      basket: info.puck ? v.basket.trim() : '',
      wdt: info.puck ? v.wdt : null,
      recipe: recipeId,
      notes: notes.trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await saveBrew(brew);
    // O sită nouă scrisă aici intră în lista espressorului, ca s-o alegi data viitoare dintr-o apăsare.
    const fresh = getState().methods.find((m) => m.id === methodId);
    if (fresh && brew.basket && !(fresh.baskets ?? []).some((x) => sameBasket(x, brew.basket!))) {
      await saveMethod({ ...fresh, baskets: [...(fresh.baskets ?? []), brew.basket] });
    }
    if (existing) back('/');
    else go('/', true);
  };

  const remove = async () => {
    if (!existing || !confirm('Ștergi acest preparat?')) return;
    await deleteBrew(existing.id);
    back('/');
  };

  const useRecipe = (b: Brew) => {
    touched.current = true;
    setV(valuesFrom(b));
    setRecipeId(b.recipe ?? null);
  };

  const hint = dialInHint(taste, type);

  return (
    <div class="page">
      <PageHeader title={existing ? 'Preparat' : 'Preparat nou'} backTo="/" />
      <form class="form brew-form" onSubmit={save}>
        <Field label="Cafea" wide>
          <select value={coffeeId} onChange={(e) => setCoffeeId((e.target as HTMLSelectElement).value)}>
            {!coffeeId && <option value="">Alege cafeaua</option>}
            {activeCoffees.map((c) => (
              <option key={c.id} value={c.id}>{coffeeTitle(c)}</option>
            ))}
          </select>
        </Field>

        <div class="field wide">
          <span class="field-label">Metodă</span>
          <div class="chips wrap" role="group" aria-label="Metodă">
            {methods.map((m) => (
              <Chip key={m.id} active={m.id === methodId} onClick={() => setMethodId(m.id)}>{m.name}</Chip>
            ))}
          </div>
          {methods.length === 0 && <p class="small muted">Nu ai nicio metodă. <a href="#/gear">Adaugă una în Echipament.</a></p>}
          {recipesFor(type).length > 0 && (
            <button type="button" class="btn ghost small recipes-btn" onClick={() => setShowRecipes(true)}>
              <Icon name="journal" size={16} /> {recipe ? 'Altă rețetă' : `Rețete ${info.label} (${recipesFor(type).length})`}
            </button>
          )}
        </div>

        {recipe && (
          <div class="chosen-recipe">
            <span class="prev-label">Rețeta după care prepari</span>
            <RecipeCard r={recipe}>
              <button type="button" class="link-btn" onClick={() => setRecipeId(null)}>Fără rețetă</button>
            </RecipeCard>
          </div>
        )}
        {showRecipes && <RecipeSheet type={type} onPick={pickRecipe} onClose={() => setShowRecipes(false)} />}

        {(last || best) && (
          <div class="previous">
            {last && (
              <div class="prev-row">
                <div>
                  <span class="prev-label">Ultima dată, {shortDate(last.date)}</span>
                  <Recipe brew={last} method={method} />
                </div>
                <button type="button" class="btn small ghost" onClick={() => useRecipe(last)}>Folosește</button>
              </div>
            )}
            {best && best.id !== last?.id && (
              <div class="prev-row">
                <div>
                  <span class="prev-label">Cea mai bună <Cherries value={best.rating} /></span>
                  <Recipe brew={best} method={method} />
                </div>
                <button type="button" class="btn small ghost" onClick={() => useRecipe(best)}>Folosește</button>
              </div>
            )}
          </div>
        )}

        <div class="grid">
          <Field label="Râșniță" wide>
            <select value={v.grinderId} onChange={(e) => upd('grinderId')((e.target as HTMLSelectElement).value)}>
              <option value="">Fără râșniță / cafea măcinată</option>
              {grinders.map((g) => (
                <option key={g.id} value={g.id}>{g.name} ({g.type === 'manual' ? 'manuală' : 'electrică'})</option>
              ))}
            </select>
          </Field>
          <Field label="Grad de râșnire" hint={grinder?.scale || info.grindHint} wide>
            <Stepper label="gradul de râșnire" value={v.grind} onInput={upd('grind')} step={grinder?.step ?? 1} inputMode="decimal" />
          </Field>
          <Field label="Doză" hint="g cafea">
            <Stepper label="doza" value={v.dose} onInput={upd('dose')} step={0.5} unit="g" />
          </Field>
          {info.water && (
            <Field label="Apă" hint="g">
              <Stepper label="apa" value={v.water} onInput={upd('water')} step={10} unit="g" />
            </Field>
          )}
          <Field label={info.yieldLabel} hint={info.yieldHint}>
            <Stepper label="yield" value={v.yield} onInput={upd('yield')} step={type === 'espresso' ? 1 : 10} unit="g" />
          </Field>
          <Field label="Temperatură" hint="°C">
            <Stepper label="temperatura" value={v.temp} onInput={upd('temp')} step={1} unit="°C" />
          </Field>
          <Field label={info.timeLabel} wide>
            <Timer value={v.time} onChange={upd('time')} />
          </Field>
        </div>

        {info.puck && (
          <div class="puck">
            <Field label="Sită" hint="din portafiltru" wide>
              <input value={v.basket} onInput={(e) => upd('basket')((e.target as HTMLInputElement).value)} placeholder="ex. IMS Competition 20 g" />
            </Field>
            {basketOptions.length > 0 ? (
              <div class="chips wrap basket-chips" role="group" aria-label="Sitele tale">
                {basketOptions.map((b) => (
                  <Chip key={b} active={sameBasket(v.basket, b)} onClick={() => upd('basket')(sameBasket(v.basket, b) ? '' : b)}>{b}</Chip>
                ))}
              </div>
            ) : (
              <p class="small muted basket-hint">Scrie sita o dată și rămâne în lista ta. Lista o găsești și la Echipament, la {method?.name ?? 'Espresso'}.</p>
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
        )}

        {info.milk && (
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
        )}

        <div class="verdict">
          <div class="field wide">
            <span class="field-label">Nota</span>
            <Cherries value={rating} onChange={setRating} size="lg" />
          </div>
          <div class="field wide">
            <span class="field-label">Gust</span>
            <div class="chips wrap flavor-chips" role="group" aria-label="Gust">
              {flavorOptions.map((f) => (
                <Chip key={f} active={flavors.includes(f)} onClick={() => toggleFlavor(f)}>{f}</Chip>
              ))}
            </div>
            <div class="add-flavor">
              <input
                value={customFlavor}
                placeholder="Alt gust, ex. piersică"
                aria-label="Alt gust"
                onInput={(e) => setCustomFlavor((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomFlavor();
                  }
                }}
              />
              <button type="button" class="btn ghost small" disabled={!customFlavor.trim()} onClick={addCustomFlavor}>Adaugă</button>
            </div>
          </div>
          <div class="field wide">
            <span class="field-label">Echilibru</span>
            <div class="taste-scale" role="radiogroup" aria-label="Echilibru: acru sau amar">
              {TASTE.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={taste === t.value}
                  class={`t${t.value}${taste === t.value ? ' active' : ''}`}
                  onClick={() => setTaste(taste === t.value ? null : t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {hint && <p class="hint">{hint}</p>}
          </div>
          <Field label="Note" wide>
            <textarea rows={3} value={notes} onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)} placeholder="Ce ai simțit, ce schimbi data viitoare" />
          </Field>
          <Field label="Data și ora" wide>
            <input type="datetime-local" value={date} onInput={(e) => {
                dateTouched.current = true;
                setDate((e.target as HTMLInputElement).value);
              }} />
          </Field>
        </div>

        {error && <p class="error" role="alert">{error}</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit">
            <Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează preparatul'}
          </button>
          {existing && (
            <>
              <a class="btn ghost block" href={`#/brew/new?coffee=${existing.coffeeId}&method=${existing.methodId}&from=${existing.id}`}>
                <Icon name="repeat" size={18} /> Prepară din nou la fel
              </a>
              <button type="button" class="btn danger block" onClick={remove}>
                <Icon name="trash" size={18} /> Șterge preparatul
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

/** Cronometru pentru extracție: pornești când începe curgerea, oprești și timpul se scrie singur. */
function Timer({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const start = useRef(0);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((Date.now() - start.current) / 1000), 100);
    return () => clearInterval(t);
  }, [running]);

  const toggle = () => {
    if (running) {
      setRunning(false);
      const sec = Math.round((Date.now() - start.current) / 1000);
      onChange(String(sec));
    } else {
      start.current = Date.now();
      setElapsed(0);
      setRunning(true);
    }
  };

  const shown = running ? elapsed : null;
  return (
    <div class={`timer${running ? ' running' : ''}`}>
      {shown != null ? (
        <output class="timer-live" aria-live="off">
          {Math.floor(shown / 60)}:{(shown % 60).toFixed(1).padStart(4, '0')}
        </output>
      ) : (
        <DurationInput value={value} onChange={onChange} />
      )}
      <button type="button" class={`btn ${running ? 'danger' : 'ghost'}`} onClick={toggle}>
        {running ? 'Oprește' : 'Cronometru'}
      </button>
    </div>
  );
}

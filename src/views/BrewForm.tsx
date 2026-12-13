import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { deleteBrew, getState, saveBrew, saveMethod, useData } from '../db';
import { Cherries, Chip, DurationInput, Empty, Field, Icon, PageHeader, Recipe, Stepper } from '../components';
import { back, go } from '../router';
import { FLAVORS, methodInfo, MILK_DRINKS, MILK_TYPES, TASTE, clock, dialInHint, sameBasket, valveLabel } from '../methods';
import type { Brew, Method, MethodType, NextTime, Recipe as OwnRecipe, Valve } from '../types';
import { clock as timeOfDay, coffeeTitle, fmtNum, formatTime, fromLocalInput, num, parseTime, shortDate, toLocalInput, uid } from '../util';
import { clearDraft, loadDraft, saveDraft } from '../draft';
import { bestBrew } from './CoffeeDetail';
import { RecipeCard, RecipeSheet } from './Recipes';
import { allRecipesFor, findRecipe, grindText, isOwnRecipe, ownerOf, recipeType, type BrewRecipe } from '../recipes';
import { applyNext, cleanNext, nextLabels, nextSteps, suggestedGrind } from '../nexttime';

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
  valveClose: string; // secunde
  valveOpen: string; // secunde
  steepTemp: string;
}

const s = (n: number | null | undefined) => (n == null ? '' : fmtNum(n));
const timeStr = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n)));

function valuesFrom(b: Brew): Values {
  return {
    grinderId: b.grinderId, grind: b.grind, dose: s(b.dose), water: s(b.water), yield: s(b.yield), time: timeStr(b.time), temp: s(b.temp),
    milkOn: Boolean(b.milk), milkDrink: b.milk?.drink ?? '', milkType: b.milk?.type ?? '', milkAmount: s(b.milk?.amount),
    basket: b.basket ?? '', wdt: b.wdt ?? null,
    ...valveValues(b.valve),
  };
}

function valveValues(vl: Valve | null | undefined): Pick<Values, 'valveClose' | 'valveOpen' | 'steepTemp'> {
  return { valveClose: timeStr(vl?.close), valveOpen: timeStr(vl?.open), steepTemp: s(vl?.temp) };
}

/** Supapa din formular; null dacă n-ai notat nimic (a stat deschisă, ca la V60). */
function valveFrom(v: Values): Valve | null {
  const close = parseTime(v.valveClose);
  const open = parseTime(v.valveOpen);
  const temp = num(v.steepTemp);
  return close == null && open == null && temp == null ? null : { close, open, temp };
}

/** Valorile rețetei peste cele propuse. La cele incluse râșnița și gradul rămân ale tale; la ale tale vin din rețetă. */
function withRecipe(v: Values, r: BrewRecipe): Values {
  const ownGrinder = r.grinderId && getState().grinders.some((g) => g.id === r.grinderId && !g.archived);
  return {
    ...v,
    ...(ownGrinder ? { grinderId: r.grinderId!, grind: r.grindSetting ?? v.grind } : {}),
    dose: s(r.dose),
    water: s(r.water),
    yield: s(r.yield),
    temp: r.temp === undefined ? v.temp : s(r.temp),
    time: r.time === undefined ? v.time : timeStr(r.time),
    ...(r.valve === undefined ? {} : valveValues(r.valve)),
  };
}

const joinRo = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} și ${xs[xs.length - 1]}`);

/** Ce ai schimbat față de rețetă, ca „doza 20 → 18 g”. */
function recipeChanges(v: Values, r: BrewRecipe, type: MethodType, water: boolean): string[] {
  const out: string[] = [];
  const cmp = (what: string, now: number | null, was: number | null | undefined, fmt: (n: number) => string) => {
    if (was === undefined || now === (was ?? null)) return;
    out.push(`${what} ${was == null ? '—' : fmt(was)} → ${now == null ? '—' : fmt(now)}`);
  };
  const g = (n: number) => `${fmtNum(n)} g`;
  cmp('doza', num(v.dose), r.dose, g);
  if (type === 'espresso') cmp('yield-ul', num(v.yield), r.yield ?? null, g);
  else if (water) cmp('apa', num(v.water), r.water ?? null, g);
  cmp('temperatura', num(v.temp), r.temp, (n) => `${fmtNum(n)}°C`);
  cmp('timpul', parseTime(v.time), r.time, formatTime);
  if (r.valve !== undefined) {
    cmp('închiderea supapei', parseTime(v.valveClose), r.valve?.close ?? null, clock);
    cmp('deschiderea supapei', parseTime(v.valveOpen), r.valve?.open ?? null, clock);
    cmp('temperatura la imersie', num(v.steepTemp), r.valve?.temp ?? null, (n) => `${fmtNum(n)}°C`);
  }
  if (r.grinderId && r.grinderId !== v.grinderId) out.push('râșnița');
  else if (r.grindSetting && v.grind.trim() !== r.grindSetting) out.push(`râșnirea ${r.grindSetting} → ${v.grind.trim() || '—'}`);
  return out;
}

/** Pornește de la ultima rețetă cu aceeași cafea și metodă, apoi de la ultima cu metoda, apoi de la valorile metodei. */
function suggestedValues(coffeeId: string, method: Method | undefined): Values {
  const { brews, grinders } = getState();
  // O râșniță arhivată nu se mai propune: treapta ei nu spune nimic despre alta.
  const usable = (id: string | undefined) => (id && grinders.some((g) => g.id === id && !g.archived) ? id : undefined);
  const lastGrind = (grinderId: string) => brews.find((b) => b.methodId === method?.id && b.grinderId === grinderId)?.grind ?? '';
  const combo = brews.find((b) => b.coffeeId === coffeeId && b.methodId === method?.id);
  const sameMethod = brews.find((b) => b.methodId === method?.id);
  const grinderId = usable(sameMethod?.grinderId) ?? usable(brews[0]?.grinderId) ?? grinders.find((g) => !g.archived)?.id ?? '';
  if (combo) {
    const v = valuesFrom(combo);
    return usable(v.grinderId) || !v.grinderId ? v : { ...v, grinderId, grind: grinderId ? lastGrind(grinderId) : '' };
  }
  const d = method?.defaults ?? {};
  return {
    grinderId,
    grind: grinderId ? lastGrind(grinderId) : '',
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
    // Felul în care folosești supapa e de obicei același de la o cafea la alta.
    ...valveValues(sameMethod?.valve),
  };
}

type PlanState = { key: string; state: 'applied' | 'dismissed'; before?: Values; skipped?: string[] };

/** Ce păstrează ciorna (src/draft.ts). */
interface DraftData {
  coffeeId: string;
  methodId: string;
  v: Values;
  recipeId: string | null;
  rating: number;
  taste: number | null;
  notes: string;
  date: string | null; // doar dacă ai schimbat-o de mână
  flavors: string[];
  next: NextTime;
  plan: PlanState | null;
  timerStart: number | null;
}

export function BrewForm(props: { id?: string; query: URLSearchParams }) {
  // „Începe din nou” aruncă ciorna și pornește formularul de la zero.
  const [round, setRound] = useState(0);
  return (
    <BrewFormInner
      key={round}
      {...props}
      restart={() => {
        clearDraft();
        setRound((n) => n + 1);
      }}
    />
  );
}

function BrewFormInner({ id, query, restart }: { id?: string; query: URLSearchParams; restart: () => void }) {
  const { coffees, methods, grinders, brews } = useData();
  const existing = id ? brews.find((b) => b.id === id) : undefined;
  const route = id ?? 'new';
  const [draft] = useState(() => loadDraft<DraftData>(route, query.toString()));
  const d = draft?.data;

  const [coffeeId, setCoffeeId] = useState(() => {
    if (d) return d.coffeeId;
    if (existing) return existing.coffeeId;
    const q = query.get('coffee');
    if (q) return q;
    const last = brews.find((b) => coffees.some((c) => c.id === b.coffeeId && !c.finished));
    return last?.coffeeId ?? coffees.find((c) => !c.finished)?.id ?? '';
  });
  const [methodId, setMethodId] = useState(() => {
    if (d) return d.methodId;
    if (existing) return existing.methodId;
    const q = query.get('method');
    if (q) return q;
    // Metodele arhivate nu se mai propun la un preparat nou.
    const active = (mid: string) => methods.some((m) => m.id === mid && !m.archived);
    return brews.find((b) => b.coffeeId === coffeeId && active(b.methodId))?.methodId
      ?? brews.find((b) => active(b.methodId))?.methodId
      ?? methods.find((m) => !m.archived)?.id
      ?? '';
  });
  const method = methods.find((m) => m.id === methodId);
  const type = method?.type ?? 'other';
  const info = methodInfo(type);

  const fromBrew = query.get('from') ? brews.find((b) => b.id === query.get('from')) : undefined;
  const queryRecipe = findRecipe(query.get('recipe'));
  const [v, setV] = useState<Values>(() => {
    if (d) return d.v;
    if (existing) return valuesFrom(existing);
    const base = fromBrew ? valuesFrom(fromBrew) : suggestedValues(coffeeId, methods.find((m) => m.id === methodId));
    return queryRecipe ? withRecipe(base, queryRecipe) : base;
  });
  const [recipeId, setRecipeId] = useState<string | null>(() => (d ? d.recipeId : existing?.recipe ?? queryRecipe?.id ?? fromBrew?.recipe ?? null));
  const recipe = findRecipe(recipeId);
  const [showRecipes, setShowRecipes] = useState(false);
  const [rating, setRating] = useState(d ? d.rating : existing?.rating ?? 0);
  const [taste, setTaste] = useState<number | null>(d ? d.taste : existing?.taste ?? null);
  const [notes, setNotes] = useState(d ? d.notes : existing?.notes ?? '');
  const [date, setDate] = useState(d?.date ?? toLocalInput(existing?.date ?? Date.now()));
  const dateTouched = useRef(d?.date != null);
  const touched = useRef(Boolean(d || existing || query.get('from') || query.get('recipe')));
  const [error, setError] = useState('');

  const [flavors, setFlavors] = useState<string[]>(d ? d.flavors : existing?.flavors ?? []);
  const [customFlavor, setCustomFlavor] = useState('');

  // Ce schimbi data viitoare (se salvează pe preparat) și planul de data trecută (din ultimul preparat).
  const [next, setNext] = useState<NextTime>(d ? d.next : existing?.next ?? {});
  const pickNext = (k: 'grind' | 'dose' | 'out' | 'temp' | 'time' | 'steep') => (x: number) => setNext((n) => ({ ...n, [k]: n[k] === x ? undefined : x }));
  const [plan, setPlan] = useState<PlanState | null>(d?.plan ?? null);

  // Cronometrul pornit rămâne pornit și dacă aplicația a fost închisă între timp (cel mult 30 de minute).
  const [timerStart, setTimerStart] = useState<number | null>(() => (d?.timerStart && Date.now() - d.timerStart < 30 * 60_000 ? d.timerStart : null));

  // Ciorna se scrie după prima atingere în formular și se șterge când salvezi.
  const dirty = useRef(Boolean(draft));
  const draftStarted = useRef(draft?.startedAt ?? Date.now());
  // Imediat după randare (nu după desenare), ca să nu se piardă nimic dacă pleci repede.
  useLayoutEffect(() => {
    if (!dirty.current) return;
    saveDraft<DraftData>({
      route,
      query: query.toString(),
      startedAt: draftStarted.current,
      savedAt: Date.now(),
      data: { coffeeId, methodId, v, recipeId, rating, taste, notes, date: dateTouched.current ? date : null, flavors, next, plan, timerStart },
    });
  }, [coffeeId, methodId, v, recipeId, rating, taste, notes, date, flavors, next, plan, timerStart]);
  const markDirty = () => {
    if (!dirty.current) {
      dirty.current = true;
      draftStarted.current = Date.now();
    }
  };

  // „Rețeta mea”: schimbările față de rețetă se pot păstra ca rețetă a ta.
  const [keepRecipe, setKeepRecipe] = useState(false);
  const [recipeMode, setRecipeMode] = useState<'update' | 'new'>('update');
  const [recipeName, setRecipeName] = useState('');
  const [recipeSteps, setRecipeSteps] = useState('');
  const ownRecipe = isOwnRecipe(recipeId);
  useEffect(() => {
    setKeepRecipe(false);
    setRecipeMode('update');
    setRecipeName(recipe ? (ownRecipe ? recipe.name : `${recipe.name}, varianta mea`) : '');
    setRecipeSteps(recipe?.steps ?? '');
  }, [recipeId]);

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

  const lastPlan = !existing && last?.next ? cleanNext(last.next) : null;
  const planNow = plan?.key === last?.id ? plan : null;
  const planLabels = lastPlan ? nextLabels(lastPlan, type) : [];
  const applyPlan = () => {
    if (!lastPlan || !last) return;
    touched.current = true;
    const { values, skipped } = applyNext(v, lastPlan, type, info.water, grinder);
    setPlan({ key: last.id, state: 'applied', before: v, skipped });
    setV(values);
  };
  const undoPlan = () => {
    if (planNow?.before) setV(planNow.before);
    setPlan(null);
  };

  const changes = recipe ? recipeChanges(v, recipe, type, info.water) : [];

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
    const valve = info.valve ? valveFrom(v) : null;
    if (valve?.close != null && valve.open != null && valve.open <= valve.close) {
      return setError('Supapa se deschide după ce o închizi: verifică cele două momente.');
    }
    // Rețeta ta: o actualizezi pe cea după care ai preparat sau faci una nouă, pe metoda asta.
    let mine: OwnRecipe | null = null;
    let holderId = methodId;
    if (recipe && keepRecipe && changes.length) {
      const update = ownRecipe && recipeMode === 'update';
      if (update) holderId = ownerOf(recipe.id)?.id ?? methodId;
      mine = {
        id: update ? recipe.id : `my-${uid()}`,
        name: recipeName.trim() || recipe.name,
        dose: num(v.dose) ?? recipe.dose,
        ...(type === 'espresso' ? { yield: num(v.yield) ?? undefined } : info.water ? { water: num(v.water) ?? undefined } : {}),
        temp: num(v.temp),
        time: t,
        grind: grindText(grinder, v.grind) || recipe.grind,
        ...(v.grinderId ? { grinderId: v.grinderId } : {}),
        ...(v.grind.trim() ? { grindSetting: v.grind.trim() } : {}),
        steps: recipeSteps.trim(),
        ...(info.valve ? { valve } : {}),
        ...(ownRecipe ? (recipe.base ? { base: recipe.base } : {}) : { base: recipe.id }),
        createdAt: update ? recipe.createdAt ?? Date.now() : Date.now(),
      };
    }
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
      valve,
      recipe: mine?.id ?? recipeId,
      next: cleanNext(next),
      notes: notes.trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await saveBrew(brew);
    clearDraft();
    // O sită nouă scrisă aici intră în lista espressorului, ca s-o alegi data viitoare dintr-o apăsare.
    const fresh = getState().methods.find((m) => m.id === methodId);
    if (fresh && brew.basket && !(fresh.baskets ?? []).some((x) => sameBasket(x, brew.basket!))) {
      await saveMethod({ ...fresh, baskets: [...(fresh.baskets ?? []), brew.basket] });
    }
    const holder = mine && getState().methods.find((m) => m.id === holderId);
    if (mine && holder) {
      const list = holder.recipes ?? [];
      const r = mine;
      await saveMethod({ ...holder, recipes: list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r] });
    }
    if (existing) back('/');
    else go('/', true);
  };

  const remove = async () => {
    if (!existing || !confirm('Ștergi acest preparat?')) return;
    await deleteBrew(existing.id);
    clearDraft();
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
      {draft && (
        <div class="draft-note" role="status">
          <span>Am păstrat ce ai completat la {timeOfDay(draft.startedAt)}.</span>
          <button type="button" class="link-btn" onClick={restart}>Începe din nou</button>
        </div>
      )}
      <form class="form brew-form" onSubmit={save} onInputCapture={markDirty} onClickCapture={markDirty} onChangeCapture={markDirty}>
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
            {methods.filter((m) => !m.archived || m.id === methodId).map((m) => (
              <Chip key={m.id} active={m.id === methodId} onClick={() => setMethodId(m.id)}>{m.name}{m.archived ? ' (arhivată)' : ''}</Chip>
            ))}
          </div>
          {!methods.some((m) => !m.archived) && <p class="small muted">Nu ai nicio metodă. <a href="#/gear">Adaugă una în Echipament.</a></p>}
          {allRecipesFor(type, methods).length > 0 && (
            <button type="button" class="btn ghost small recipes-btn" onClick={() => setShowRecipes(true)}>
              <Icon name="journal" size={16} /> {recipe ? 'Altă rețetă' : `Rețete ${info.label} (${allRecipesFor(type, methods).length})`}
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

        {lastPlan && last && planNow?.state !== 'dismissed' && (
          <div class={`next-plan${planNow?.state === 'applied' ? ' applied' : ''}`} role="status">
            <span class="prev-label">
              {planNow?.state === 'applied' ? 'Am aplicat ce ți-ai propus data trecută' : `Data trecută (${shortDate(last.date)}) ți-ai propus`}
            </span>
            {planLabels.length > 0 && (
              <p class="next-items">{planLabels.map((l) => <span key={l}>{l}</span>)}</p>
            )}
            {lastPlan.note && <p class="next-note">„{lastPlan.note}”</p>}
            {planNow?.skipped && planNow.skipped.length > 0 && (
              <p class="small">Nu am putut schimba {joinRo(planNow.skipped)}: câmpul e gol sau nu e un număr. Schimbă-l tu.</p>
            )}
            <div class="next-actions">
              {planNow?.state === 'applied' ? (
                <button type="button" class="btn small ghost" onClick={undoPlan}>Anulează</button>
              ) : (
                <>
                  {planLabels.length > 0 && <button type="button" class="btn small primary" onClick={applyPlan}>Aplică</button>}
                  <button type="button" class="btn small ghost" onClick={() => setPlan({ key: last.id, state: 'dismissed' })}>
                    {planLabels.length > 0 ? 'Nu acum' : 'Am reținut'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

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
              {grinders.filter((g) => !g.archived || g.id === v.grinderId).map((g) => (
                <option key={g.id} value={g.id}>{g.name} ({g.archived ? 'arhivată' : g.type === 'manual' ? 'manuală' : 'electrică'})</option>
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
            <Timer value={v.time} onChange={upd('time')} startedAt={timerStart} onStart={setTimerStart} />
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

        {info.valve && (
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
          <div class="field wide next-time">
            <span class="field-label">Data viitoare<span class="field-hint">îți amintesc la următorul preparat cu cafeaua asta</span></span>
            <div class="next-rows">
              <NextRow label="Râșnire" value={next.grind} suggested={suggestedGrind(taste)} options={[[-1, 'Mai fin'], [1, 'Mai grosier']]} onPick={pickNext('grind')} />
              <NextRow label="Doză" value={next.dose} options={pm(nextSteps(type).dose, ' g')} onPick={pickNext('dose')} />
              <NextRow label={type === 'espresso' ? 'Yield' : 'Apă'} value={next.out} options={pm(nextSteps(type).out, ' g')} onPick={pickNext('out')} />
              <NextRow label="Temperatură" value={next.temp} options={pm(nextSteps(type).temp, '°C')} onPick={pickNext('temp')} />
              <NextRow label="Timp" value={next.time} options={pm(nextSteps(type).time, ' s')} onPick={pickNext('time')} />
              {info.valve && <NextRow label="Imersie" value={next.steep} options={pm(nextSteps(type).steep, ' s')} onPick={pickNext('steep')} />}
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

        {recipe && changes.length > 0 && (
          <div class="save-recipe">
            <button type="button" role="switch" aria-checked={keepRecipe} class="switch" onClick={() => setKeepRecipe(!keepRecipe)}>
              <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
              <span>{ownRecipe ? 'Păstrează schimbările în rețeta mea' : 'Salvează ca rețeta mea'}</span>
            </button>
            <p class="small muted">Față de „{recipe.name}” ai schimbat {joinRo(changes)}.</p>
            {keepRecipe && (
              <>
                {ownRecipe && (
                  <div class="segmented" role="radiogroup" aria-label="Unde păstrezi schimbările">
                    {(['update', 'new'] as const).map((m) => (
                      <button key={m} type="button" role="radio" aria-checked={recipeMode === m} class={recipeMode === m ? 'active' : ''} onClick={() => {
                          setRecipeMode(m);
                          if (m === 'new' && recipeName.trim() === recipe.name) setRecipeName(`${recipe.name}, altă variantă`);
                          if (m === 'update' && recipeName.trim() === `${recipe.name}, altă variantă`) setRecipeName(recipe.name);
                        }}>
                        {m === 'update' ? 'Actualizează rețeta' : 'Rețetă nouă'}
                      </button>
                    ))}
                  </div>
                )}
                <Field label="Numele rețetei" wide>
                  <input value={recipeName} onInput={(e) => setRecipeName((e.target as HTMLInputElement).value)} />
                </Field>
                <Field label="Pași" hint="cum o prepari" wide>
                  <textarea rows={4} value={recipeSteps} onInput={(e) => setRecipeSteps((e.target as HTMLTextAreaElement).value)} />
                </Field>
                <p class="small muted">O găsești la Rețete, sus, la „Rețetele mele”, cu valorile de azi și râșnița ta.</p>
              </>
            )}
          </div>
        )}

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

/** Perechea −/+ pentru un rând din „Data viitoare”. */
const pm = (step: number, unit: string): [number, string][] => [[-step, `−${fmtNum(step)}${unit}`], [step, `+${fmtNum(step)}${unit}`]];

/** Un rând din „Data viitoare”: două variante, a doua atingere pe aceeași o anulează. */
function NextRow({ label, value, options, suggested, onPick }: {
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

/** Cronometru pentru extracție: pornești când începe curgerea, oprești și timpul se scrie singur. */
function Timer({ value, onChange, startedAt, onStart }: {
  value: string;
  onChange: (v: string) => void;
  startedAt: number | null;
  onStart: (t: number | null) => void;
}) {
  const running = startedAt != null;
  const [elapsed, setElapsed] = useState(() => (startedAt ? (Date.now() - startedAt) / 1000 : 0));

  useEffect(() => {
    if (startedAt == null) return;
    const tick = () => setElapsed((Date.now() - startedAt) / 1000);
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [startedAt]);

  const toggle = () => {
    if (startedAt != null) {
      onChange(String(Math.round((Date.now() - startedAt) / 1000)));
      onStart(null);
    } else {
      setElapsed(0);
      onStart(Date.now());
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

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { deleteBrew, getState, saveBrew, saveMethod, useData } from '../db';
import { Cherries, Chip, Empty, Field, Icon, PageHeader, Recipe, Stepper } from '../components';
import { dialOf } from '../dial';
import { DialTape } from './brew/DialTape';
import { back, go } from '../router';
import { FLAVORS, methodInfo, MILK_DRINKS, TASTE, dialInHint, sameBasket } from '../methods';
import type { Brew, NextTime, Recipe as OwnRecipe } from '../types';
import { clock as timeOfDay, coffeeTitle, fromLocalInput, num, parseTime, shortDate, toLocalInput, uid } from '../util';
import { clearDraft, loadDraft, saveDraft } from '../draft';
import { bestBrew } from './CoffeeDetail';
import { RecipeCard, RecipeSheet } from './Recipes';
import { allRecipesFor, findRecipe, grindText, isOwnRecipe, ownerOf, recipeType, type BrewRecipe } from '../recipes';
import { applyNext, cleanNext, nextLabels } from '../nexttime';
import { joinRo, poursFrom, recipeChanges, recipePours, samePours, suggestedValues, valuesFrom, valveFrom, withPourDefaults, withRecipe, type PourValues, type Values } from './brew/values';
import { MilkFields, NextTimeField, PourFields, PuckFields, ValveFields } from './brew/fields';
import { Timer } from './brew/Timer';
import { guideRatio, guideSteps, guideText, scaleGuide } from '../guide';
import { ageText, bagState, leftText, roastAge } from '../stats';
import { recipeFromBrew, shareRecipe } from '../share';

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
    if (d) return withPourDefaults(d.v);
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
  const [note, setNote] = useState('');

  const [flavors, setFlavors] = useState<string[]>(d ? d.flavors : existing?.flavors ?? []);
  const [customFlavor, setCustomFlavor] = useState('');

  // Ce schimbi data viitoare (se salvează pe preparat) și planul de data trecută (din ultimul preparat).
  const [next, setNext] = useState<NextTime>(d ? d.next : existing?.next ?? {});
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

  // Când schimbi tu bloom-ul, o turnare sau apa de imersie, turnările nu mai urmează rețeta.
  const upd = (k: keyof Values) => (val: string | boolean | null) => {
    touched.current = true;
    setV((x) => ({ ...x, [k]: val, ...(k === 'bloomWater' || k === 'bloomTime' || k === 'valveWater' ? { poursAuto: false } : {}) }));
  };
  const setPours = (f: (ps: PourValues[]) => PourValues[]) => {
    touched.current = true;
    setV((x) => ({ ...x, pours: f(x.pours), poursAuto: false }));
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

  // Turnările luate din rețetă țin pasul cu apa și doza, până le schimbi tu.
  useLayoutEffect(() => {
    if (!v.poursAuto || !recipe) return;
    const got = recipePours(v, recipe);
    if (got && !samePours(got, v)) setV((x) => ({ ...x, ...got }));
  }, [v.water, v.dose, recipeId, v.poursAuto]);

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
  const dial = dialOf(grinder);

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

  // Vârsta cafelei în ziua preparatului și cât a mai rămas în pungă (doar la un preparat nou).
  const coffee = coffees.find((c) => c.id === coffeeId);
  const age = coffee ? roastAge(coffee.roastDate, dateTouched.current ? fromLocalInput(date) : existing?.date ?? Date.now()) : null;
  const bag = coffee && !existing && !coffee.finished ? bagState(coffee, brews) : null;
  const dose = num(v.dose);

  const changes = recipe ? recipeChanges(v, recipe, type, info.water) : [];
  // Ce îți spune cronometrul: pașii rețetei (cu gramele pentru apa ta), supapa și ținta de timp.
  const steps = guideSteps({
    recipe, type, valve: Boolean(info.valve), water: info.water ? v.water : '', dose: v.dose, out: v.yield, time: v.time,
    valveClose: v.valveClose, valveOpen: v.valveOpen, steepTemp: v.steepTemp,
    pours: info.pours ? poursFrom(v) : null, valveWater: v.valveWater,
  });

  if (coffees.length === 0) {
    return (
      <div class="page">
        <PageHeader title="Preparat nou" backTo="/" />
        <Empty title="Adaugă întâi o cafea">
          <p>Fiecare preparat ține de o cafea, ca să-i poți urmări istoricul.</p>
          {/* După ce adaugi cafeaua, revii aici (cu rețeta aleasă, dacă ai venit de la una). */}
          <a class="btn primary" href="#/coffee/new" onClick={() => sessionStorage.setItem('afterCoffee', location.hash)}>Adaugă o cafea</a>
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
      return setError('Supapa se deschide după ce o închizi: verifică cât stă la infuzat.');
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
        // Pașii cu timp merg cu rețeta, cu gramele pentru apa de azi.
        ...(guideText(recipe) ? { guide: scaleGuide(guideText(recipe), guideRatio(recipe, info.water ? v.water : '', v.dose)) } : {}),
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
      pours: info.pours ? poursFrom(v) : null,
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
  // Rețeta preparatului salvat (valorile de atunci), de trimis altcuiva.
  const shared = existing ? recipeFromBrew(existing, coffees.find((c) => c.id === existing.coffeeId), method, grinders.find((g) => g.id === existing.grinderId)) : null;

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
        {(age != null || bag) && (
          <p class="small muted coffee-facts">
            {age != null && <span>{ageText(age)}</span>}
            {age != null && bag && ' · '}
            {bag && (bag.empty || (dose != null && bag.left < dose)
              ? <span class="warn">{bag.empty ? 'punga ar trebui să fie goală' : `mai ai ${leftText(bag.left)}, mai puțin decât doza`}</span>
              : <span>mai ai {leftText(bag.left)} în pungă</span>)}
          </p>
        )}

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
          {dial ? (
            // Nu e <label>: o atingere pe cadran ar muta altfel focusul în căsuța de text.
            <div class="field wide">
              <span class="field-label">Grad de râșnire<span class="field-hint">trage cadranul ca pe butonul râșniței</span></span>
              <DialTape value={v.grind} onInput={upd('grind')} dial={dial} higherIsFiner={grinder?.higherIsFiner} />
              <Stepper label="gradul de râșnire" value={v.grind} onInput={upd('grind')} step={grinder?.step ?? 1} inputMode="decimal" wrap={dial.count} />
            </div>
          ) : (
            <Field label="Grad de râșnire" hint={grinder?.scale || info.grindHint} wide>
              <Stepper label="gradul de râșnire" value={v.grind} onInput={upd('grind')} step={grinder?.step ?? 1} inputMode="decimal" />
            </Field>
          )}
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
          <div class="field wide">
            <span class="field-label">{info.timeLabel}</span>
            <Timer value={v.time} onChange={upd('time')} startedAt={timerStart} onStart={setTimerStart} steps={steps} label={info.timeLabel} />
          </div>
        </div>

        {info.puck && <PuckFields v={v} upd={upd} options={basketOptions} methodName={method?.name} />}

        {info.pours && <PourFields v={v} upd={upd} setPours={setPours} valve={Boolean(info.valve)} />}

        {info.valve && <ValveFields v={v} upd={upd} />}

        {info.milk && <MilkFields v={v} upd={upd} pickDrink={pickDrink} />}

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
          <NextTimeField next={next} setNext={setNext} type={type} taste={taste} valve={Boolean(info.valve)} />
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
        {note && <p class="status done" role="status">{note}</p>}
        <div class="form-actions">
          <button class="btn primary block" type="submit">
            <Icon name="check" size={18} /> {existing ? 'Salvează modificările' : 'Salvează preparatul'}
          </button>
          {existing && (
            <>
              <a class="btn ghost block" href={`#/brew/new?coffee=${existing.coffeeId}&method=${existing.methodId}&from=${existing.id}`}>
                <Icon name="repeat" size={18} /> Prepară din nou la fel
              </a>
              {shared && (
                <button type="button" class="btn ghost block" onClick={() => void shareRecipe(shared, type, setNote)}>
                  Trimite rețeta unui prieten
                </button>
              )}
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

import { useState } from 'preact/hooks';
import { saveCoffee } from '../../db';
import { bagGrams, bagState, leftText } from '../../stats';
import type { Brew, Coffee } from '../../types';
import { deNum, fmtNum, num } from '../../util';

const brewsText = (n: number) => (n === 1 ? 'un preparat' : `${deNum(n)} preparate`);

/** Cât a mai rămas în pungă: gramajul (sau ultima cântărire) minus dozele notate de atunci. */
export function BagCard({ coffee, brews }: { coffee: Coffee; brews: Brew[] }) {
  const [weighing, setWeighing] = useState(false);
  const [grams, setGrams] = useState('');
  const [error, setError] = useState('');
  const bag = bagState(coffee, brews);
  if (!bag || coffee.finished) return null;

  const pct = Math.min(100, Math.round((bag.left / bag.start) * 100));
  const per = bag.per != null ? fmtNum(Math.round(bag.per * 2) / 2) : '';
  const from = bag.weighed ? `De la ultima cântărire (${fmtNum(bag.start)} g)` : `Din ${fmtNum(bag.start)} g`;
  const summary = bag.count
    ? `${from} ai folosit ${fmtNum(Math.round(bag.used))} g în ${brewsText(bag.count)}.`
    : `${from} n-ai folosit încă nimic.`;
  const more = bag.empty || bag.servings == null || !per ? ''
    : bag.servings === 1 ? ` Mai iese un preparat de ${per} g.` : ` Mai ies ~${deNum(bag.servings)} preparate de ${per} g.`;

  const weigh = async (e: Event) => {
    e.preventDefault();
    const g = num(grams);
    if (g == null || g < 0) return setError('Scrie câte grame mai ai, ex. 85.');
    await saveCoffee({ ...coffee, bag: { left: g, at: Date.now() } });
    setWeighing(false);
    setGrams('');
    setError('');
  };
  const fresh = bagGrams(coffee.weight);
  const newBag = () => fresh && saveCoffee({ ...coffee, bag: { left: fresh, at: Date.now() } });

  return (
    <section class={`bag${bag.empty ? ' empty' : bag.low ? ' low' : ''}`} aria-labelledby="bag-title">
      <div class="bag-head">
        <h2 id="bag-title" class="bag-title">Punga</h2>
        <span class="bag-left">{bag.empty ? 'ar trebui să fie goală' : `${leftText(bag.left)} rămase`}</span>
      </div>
      <div class="bag-meter" role="img" aria-label={`Mai ai ${leftText(bag.left)} din ${fmtNum(bag.start)} g`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <p class="small muted">{summary}{more}</p>

      {weighing ? (
        <form class="bag-weigh" onSubmit={weigh}>
          <label class="field">
            <span class="field-label">Câte grame mai ai?<span class="field-hint">cântărește doar cafeaua</span></span>
            <input inputMode="decimal" value={grams} onInput={(e) => setGrams((e.target as HTMLInputElement).value)} placeholder="ex. 85" />
          </label>
          {error && <p class="error" role="alert">{error}</p>}
          <div class="row">
            <button class="btn small primary" type="submit">Salvează</button>
            <button class="btn small ghost" type="button" onClick={() => setWeighing(false)}>Renunță</button>
          </div>
        </form>
      ) : bag.empty ? (
        <div class="row">
          <button class="btn small primary" type="button" onClick={() => saveCoffee({ ...coffee, finished: true })}>Am terminat punga</button>
          <button class="btn small ghost" type="button" onClick={() => setWeighing(true)}>Mai am cafea</button>
        </div>
      ) : (
        <div class="row">
          <button class="link-btn small" type="button" onClick={() => setWeighing(true)}>Am cântărit punga</button>
          {fresh && <button class="link-btn small" type="button" onClick={newBag}>Am deschis o pungă nouă</button>}
        </div>
      )}
    </section>
  );
}

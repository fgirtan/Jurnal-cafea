import { deleteCoffee, saveCoffee, useData } from '../db';
import { Cherries, Empty, Icon, PageHeader, ProcessTag, Recipe } from '../components';
import { go } from '../router';
import { daysSince, deNum, formatIsoDate, shortDate } from '../util';
import { milkLabel, poursLabel, puckLabel, tasteLabel, valveLabel } from '../methods';
import type { Brew } from '../types';
import { ageText, bagGrams, ratingByAge, roastAge } from '../stats';
import { BagCard } from './coffee/Bag';
import { AgeRatings } from './coffee/AgeRatings';
import { DialIn } from './coffee/DialIn';
import { recipeFromBrew, shareRecipe } from '../share';
import { useState } from 'preact/hooks';

/** Cea mai bună rețetă: nota cea mai mare, la egalitate cea mai recentă. */
export function bestBrew(brews: Brew[]): Brew | undefined {
  return brews.filter((b) => b.rating > 0).sort((a, b) => b.rating - a.rating || b.date - a.date)[0];
}

export function CoffeeDetail({ id }: { id: string }) {
  const { coffees, brews, methods, grinders } = useData();
  const coffee = coffees.find((c) => c.id === id);
  const [msg, setMsg] = useState('');

  if (!coffee) {
    return (
      <div class="page">
        <PageHeader title="Cafea" backTo="/coffees" />
        <Empty title="Cafeaua nu mai există">
          <a class="btn ghost" href="#/coffees">Înapoi la cafele</a>
        </Empty>
      </div>
    );
  }

  const mine = brews.filter((b) => b.coffeeId === id);
  const byMethod = methods
    .map((m) => ({ method: m, items: mine.filter((b) => b.methodId === m.id) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => b.items[0].date - a.items[0].date);
  const orphan = mine.filter((b) => !methods.some((m) => m.id === b.methodId));

  const days = daysSince(coffee.roastDate);
  const details: [string, string][] = [
    ['Origine', coffee.origin],
    ['Regiune', coffee.region],
    ['Producător', coffee.producer],
    ['Varietate', coffee.varietal],
    ['Prăjire', coffee.roastLevel],
    ['Prăjită', coffee.roastDate ? `${formatIsoDate(coffee.roastDate)}${days != null && days >= 0 ? `, acum ${days === 1 ? 'o zi' : `${deNum(days)} zile`}` : ''}` : ''],
    ['Altitudine', coffee.altitude],
    ['Gramaj', coffee.weight ? `${coffee.weight} g` : ''],
  ];

  const ages = ratingByAge(mine, [coffee]);
  const fresh = bagGrams(coffee.weight);
  const toggleFinished = () => saveCoffee({ ...coffee, finished: !coffee.finished });
  const remove = async () => {
    const n = mine.length;
    const msg = n ? `Ștergi cafeaua și cele ${deNum(n)} preparate ale ei? Nu se poate anula.` : 'Ștergi cafeaua? Nu se poate anula.';
    if (!confirm(msg)) return;
    await deleteCoffee(coffee.id);
    go('/coffees', true);
  };

  const row = (b: Brew) => {
    const method = methods.find((m) => m.id === b.methodId);
    const grinder = grinders.find((g) => g.id === b.grinderId);
    const age = roastAge(coffee.roastDate, b.date);
    const extra = [age != null ? ageText(age) : '', puckLabel(b), poursLabel(b.pours), valveLabel(b.valve), milkLabel(b.milk)].filter(Boolean);
    return (
      <li key={b.id}>
        <a class="history-row" href={`#/brew/${b.id}`}>
          <span class="h-date">{shortDate(b.date)}</span>
          <Recipe brew={b} method={method} grinderLabel={grinder?.name} />
          <span class="h-verdict">
            <Cherries value={b.rating} />
            {b.taste != null && b.taste !== 0 && <span class={`taste t${b.taste}`}>{tasteLabel(b.taste)}</span>}
            {b.flavors?.map((f) => <span key={f} class="flavor">{f}</span>)}
          </span>
          {extra.length > 0 && <span class="h-milk small muted">{extra.join(' · ')}</span>}
        </a>
      </li>
    );
  };

  return (
    <div class="page">
      <PageHeader
        title=""
        backTo="/coffees"
        action={
          <a class="icon-btn" href={`#/coffee/${coffee.id}/edit`} aria-label="Editează cafeaua">
            <Icon name="edit" />
          </a>
        }
      />

      <section class="coffee-hero">
        {coffee.photo && <img class="hero-photo" src={coffee.photo} alt="Punga de cafea" />}
        <div class="hero-text">
          {coffee.brand && <p class="hero-brand">{coffee.brand}</p>}
          <h1 class="hero-name">{coffee.name || coffee.origin || 'Cafea fără nume'}</h1>
          <ProcessTag process={coffee.process} />
          {coffee.finished && <p class="small muted">Marcată ca terminată</p>}
        </div>
      </section>

      {msg && <p class="status done" role="status">{msg}</p>}
      {coffee.tastingNotes && <p class="tasting">{coffee.tastingNotes}</p>}

      <dl class="details">
        {details.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {coffee.comments && <p class="comments">{coffee.comments}</p>}

      <BagCard coffee={coffee} brews={brews} />

      <a class="btn primary block" href={`#/brew/new?coffee=${coffee.id}`}>
        <Icon name="plus" size={18} /> Notează un preparat cu ea
      </a>

      <h2 class="section-title">Istoric</h2>
      {mine.length === 0 && <p class="muted">Încă nu ai preparat cafeaua asta. Rețetele apar aici grupate pe metodă.</p>}

      {byMethod.map(({ method, items }) => {
        const best = bestBrew(items);
        const grinder = best && grinders.find((g) => g.id === best.grinderId);
        return (
          <section key={method.id} class="method-history">
            <header>
              <h3>{method.name}</h3>
              <span class="muted small">{items.length === 1 ? '1 preparat' : `${deNum(items.length)} preparate`}</span>
            </header>
            {best && (
              <div class="best">
                <div class="best-head">
                  <span class="best-label">Cea mai bună rețetă</span>
                  <Cherries value={best.rating} />
                </div>
                <Recipe brew={best} method={method} grinderLabel={grinder?.name} />
                {grinder && <p class="small muted">{grinder.name}{best.temp ? `, ${best.temp} °C` : ''}</p>}
                {best.milk && <p class="small muted">{milkLabel(best.milk)}</p>}
                {(() => {
                  const r = recipeFromBrew(best, coffee, method, grinder);
                  return r && (
                    <button type="button" class="link-btn small best-share" onClick={() => void shareRecipe(r, method.type, setMsg)}>Trimite rețeta unui prieten</button>
                  );
                })()}
              </div>
            )}
            {items.length >= 3 && <DialIn brews={items} grinders={grinders} type={method.type} roastDate={coffee.roastDate} bestId={best?.id} />}
            <a class="btn ghost small" href={`#/brew/new?coffee=${coffee.id}&method=${method.id}&from=${(best ?? items[0]).id}`}>
              <Icon name="repeat" size={16} /> Prepară din nou {best ? 'după cea mai bună' : 'ca ultima dată'}
            </a>
            <ul class="history">{items.map(row)}</ul>
          </section>
        );
      })}
      {orphan.length > 0 && (
        <section class="method-history">
          <header><h3>Metode șterse</h3></header>
          <ul class="history">{orphan.map(row)}</ul>
        </section>
      )}

      {ages && (
        <section class="method-history">
          <AgeRatings rows={ages} title="Vârsta cafelei și nota" />
        </section>
      )}

      <div class="danger-zone">
        {coffee.finished && fresh != null && (
          <button type="button" class="btn ghost" onClick={() => saveCoffee({ ...coffee, finished: false, bag: { left: fresh, at: Date.now() } })}>
            Am luat o pungă nouă
          </button>
        )}
        <button type="button" class="btn ghost" onClick={toggleFinished}>
          {coffee.finished ? 'Mută înapoi la cafelele active' : 'Am terminat punga'}
        </button>
        <button type="button" class="btn danger" onClick={remove}>
          <Icon name="trash" size={18} /> Șterge cafeaua
        </button>
      </div>
    </div>
  );
}

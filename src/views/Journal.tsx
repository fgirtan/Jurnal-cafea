import { useState } from 'preact/hooks';
import { useData } from '../db';
import { Cherries, Chip, Empty, PageHeader, Recipe, SearchBox } from '../components';
import { clock, coffeeTitle, dayKey, dayLabel, deNum, matches } from '../util';
import { milkLabel, poursLabel, puckLabel, tasteLabel, valveLabel } from '../methods';
import { findRecipe } from '../recipes';
import type { Brew } from '../types';
import { ageText, roastAge } from '../stats';
import { MoveLocalBanner } from './MoveLocal';
import { CareBanner } from './Care';

// Jurnalul arată întâi cele mai noi preparate; restul, la cerere, ca pagina să rămână rapidă după luni de notițe.
const PAGE = 40;

export function Journal() {
  const { brews, coffees, methods, grinders } = useData();
  const [methodId, setMethodId] = useState(() => sessionStorage.getItem('journalMethod') ?? '');
  const [coffeeId, setCoffeeId] = useState(() => sessionStorage.getItem('journalCoffee') ?? '');

  const [limit, setLimitState] = useState(() => Number(sessionStorage.getItem('journalLimit')) || PAGE);
  const setLimit = (n: number) => {
    setLimitState(n);
    sessionStorage.setItem('journalLimit', String(n));
  };

  const setMethod = (id: string) => {
    setMethodId(id);
    sessionStorage.setItem('journalMethod', id);
    setLimit(PAGE);
  };
  const setCoffee = (id: string) => {
    setCoffeeId(id);
    sessionStorage.setItem('journalCoffee', id);
    setLimit(PAGE);
  };

  const [query, setQueryState] = useState(() => sessionStorage.getItem('journalQuery') ?? '');
  const setQuery = (v: string) => {
    setQueryState(v);
    sessionStorage.setItem('journalQuery', v);
    setLimit(PAGE);
  };
  const searching = query.trim() !== '';
  // Caută în cafea, metodă, râșniță, rețetă, gusturi, lapte și note.
  const hit = (b: Brew) => {
    if (!searching) return true;
    const c = coffees.find((x) => x.id === b.coffeeId);
    return matches(query, [
      coffeeTitle(c), c?.origin, c?.region, c?.process,
      methods.find((m) => m.id === b.methodId)?.name,
      grinders.find((g) => g.id === b.grinderId)?.name,
      findRecipe(b.recipe)?.name, b.flavors?.join(' '), b.milk?.drink, b.milk?.type, b.basket, b.notes, b.next?.note,
    ]);
  };

  const filtered = brews.filter((b) => (!methodId || b.methodId === methodId) && (!coffeeId || b.coffeeId === coffeeId) && hit(b));

  // Tăiem la capătul unei zile, ca o zi să nu apară pe jumătate.
  let cut = Math.min(limit, filtered.length);
  if (cut > 0 && cut < filtered.length) {
    const k = dayKey(filtered[cut - 1].date);
    while (cut < filtered.length && dayKey(filtered[cut].date) === k) cut++;
  }
  const rest = filtered.length - cut;

  const days: { key: number; items: Brew[] }[] = [];
  for (const b of filtered.slice(0, cut)) {
    const k = dayKey(b.date);
    const last = days[days.length - 1];
    if (last && last.key === k) last.items.push(b);
    else days.push({ key: k, items: [b] });
  }

  const usedMethods = methods.filter((m) => brews.some((b) => b.methodId === m.id));
  const usedCoffees = coffees.filter((c) => brews.some((b) => b.coffeeId === c.id));

  return (
    <div class="page">
      <PageHeader title="Jurnal" />
      <MoveLocalBanner />
      <CareBanner />

      {brews.length === 0 ? (
        coffees.length === 0 ? (
          <Empty title="Începe cu o cafea">
            <p>Adaugă punga pe care o ai acum, cu o poză sau de mână. Apoi notezi fiecare preparat și vezi ce rețetă a ieșit cel mai bine.</p>
            <a class="btn primary" href="#/coffee/new">Adaugă o cafea</a>
          </Empty>
        ) : (
          <Empty title="Niciun preparat notat">
            <p>Când faci o cafea, notează doza, râșnirea, timpul și yield-ul. Data viitoare pornești de la rețeta asta.</p>
            <a class="btn primary" href="#/brew/new">Notează primul preparat</a>
          </Empty>
        )
      ) : (
        <>
          <SearchBox value={query} onInput={setQuery} label="Caută în jurnal" placeholder="Caută: cafea, gust, notă…" />
          {searching && (
            <p class="small muted search-count" role="status">
              {filtered.length === 0 ? 'Niciun preparat găsit.' : filtered.length === 1 ? 'Un preparat găsit.' : `${deNum(filtered.length)} preparate găsite.`}
            </p>
          )}
          {usedMethods.length > 1 && (
            <div class="chips" role="group" aria-label="Filtrează după metodă">
              <Chip active={!methodId} onClick={() => setMethod('')}>Toate</Chip>
              {usedMethods.map((m) => (
                <Chip key={m.id} active={methodId === m.id} onClick={() => setMethod(methodId === m.id ? '' : m.id)}>
                  {m.name}
                </Chip>
              ))}
            </div>
          )}
          {usedCoffees.length > 1 && (
            <select class="filter-select" value={coffeeId} onChange={(e) => setCoffee((e.target as HTMLSelectElement).value)} aria-label="Filtrează după cafea">
              <option value="">Toate cafelele</option>
              {usedCoffees.map((c) => (
                <option key={c.id} value={c.id}>{coffeeTitle(c)}</option>
              ))}
            </select>
          )}

          {days.length === 0 && !searching && <p class="muted pad">Niciun preparat pentru filtrul ales.</p>}

          {days.map((d) => (
            <section key={d.key} class="day">
              <h2 class="day-label">{dayLabel(d.key)}</h2>
              <ul class="brew-list">
                {d.items.map((b) => {
                  const coffee = coffees.find((c) => c.id === b.coffeeId);
                  const method = methods.find((m) => m.id === b.methodId);
                  const grinder = grinders.find((g) => g.id === b.grinderId);
                  return (
                    <li key={b.id}>
                      <a class="brew-row" href={`#/brew/${b.id}`}>
                        <div class="brew-top">
                          <span class="brew-coffee">{coffeeTitle(coffee)}</span>
                          <span class="brew-time">{clock(b.date)}</span>
                        </div>
                        <div class="brew-meta">
                          <span class="method-name">{method?.name ?? 'Metodă ștearsă'}</span>
                          {grinder && <span>{grinder.name}</span>}
                          {puckLabel(b) && <span class="puck-tag">{puckLabel(b)}</span>}
                          {poursLabel(b.pours) && <span class="puck-tag">{poursLabel(b.pours)}</span>}
                          {valveLabel(b.valve) && <span class="puck-tag">{valveLabel(b.valve)}</span>}
                          {b.milk && <span class="milk-tag">{milkLabel(b.milk)}</span>}
                          {findRecipe(b.recipe) && <span class="recipe-tag">{findRecipe(b.recipe)!.name}</span>}
                          {coffee && roastAge(coffee.roastDate, b.date) != null && <span>{ageText(roastAge(coffee.roastDate, b.date)!)}</span>}
                        </div>
                        <Recipe brew={b} method={method} grinderLabel={grinder?.name} />
                        {(b.rating > 0 || b.taste != null || (b.flavors?.length ?? 0) > 0) && (
                          <div class="brew-verdict">
                            <Cherries value={b.rating} />
                            {b.taste != null && <span class={`taste t${b.taste}`}>{tasteLabel(b.taste)}</span>}
                            {b.flavors?.map((f) => <span key={f} class="flavor">{f}</span>)}
                          </div>
                        )}
                        {b.notes && <p class="brew-notes">{b.notes}</p>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {rest > 0 && (
            <button type="button" class="btn ghost block more-btn" onClick={() => setLimit(cut + PAGE * 2)}>
              Mai vechi ({rest === 1 ? 'încă un preparat' : `încă ${deNum(rest)} preparate`})
            </button>
          )}
        </>
      )}
    </div>
  );
}

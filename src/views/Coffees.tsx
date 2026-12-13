import { useState } from 'preact/hooks';
import { useData } from '../db';
import { Empty, Icon, PageHeader, ProcessTag, SearchBox } from '../components';
import { daysSince, deNum, matches } from '../util';
import type { Coffee } from '../types';
import { bagState, leftText, ratingByAge } from '../stats';
import { AgeRatings } from './coffee/AgeRatings';

export function Coffees() {
  const { coffees, brews } = useData();
  const [showFinished, setShowFinished] = useState(false);
  const [query, setQueryState] = useState(() => sessionStorage.getItem('coffeeQuery') ?? '');
  const setQuery = (v: string) => {
    setQueryState(v);
    sessionStorage.setItem('coffeeQuery', v);
  };
  const searching = query.trim() !== '';
  const hit = (c: Coffee) =>
    matches(query, [c.brand, c.name, c.origin, c.region, c.producer, c.process, c.varietal, c.roastLevel, c.tastingNotes, c.comments]);
  const active = coffees.filter((c) => !c.finished && hit(c)).reverse();
  const finished = coffees.filter((c) => c.finished && hit(c)).reverse();
  // La căutare, și cafelele terminate apar direct.
  const openFinished = showFinished || searching;

  // Din toate cafelele: la câte zile de la prăjire ți-au ieșit cele mai bune preparate.
  const ages = ratingByAge(brews, coffees, 6);
  const count = (id: string) => brews.filter((b) => b.coffeeId === id).length;

  const card = (c: Coffee) => {
    const days = daysSince(c.roastDate);
    const n = count(c.id);
    const bag = c.finished ? null : bagState(c, brews);
    return (
      <li key={c.id}>
        <a class="coffee-card" href={`#/coffee/${c.id}`}>
          <div class="coffee-thumb">
            {c.photo ? <img src={c.photo} alt="" loading="lazy" /> : <Icon name="bag" size={28} />}
          </div>
          <div class="coffee-body">
            <span class="coffee-brand">{c.brand || 'Fără prăjitorie'}</span>
            <span class="coffee-name">{c.name || c.origin || 'Cafea fără nume'}</span>
            <span class="coffee-sub">
              {c.name && c.origin && <span>{c.origin}</span>}
              <ProcessTag process={c.process} />
            </span>
            <span class="coffee-stats">
              {n === 0 ? 'Încă nepreparată' : n === 1 ? '1 preparat' : `${deNum(n)} preparate`}
              {days != null && days >= 0 && !c.finished && `, prăjită acum ${days === 1 ? 'o zi' : `${deNum(days)} zile`}`}
              {bag && (bag.empty ? ', punga ar trebui să fie goală' : `, ${leftText(bag.left)} rămase`)}
            </span>
          </div>
        </a>
      </li>
    );
  };

  return (
    <div class="page">
      <PageHeader
        title="Cafele"
        action={
          <a class="btn small primary" href="#/coffee/new">
            <Icon name="plus" size={18} /> Adaugă
          </a>
        }
      />
      {coffees.length === 0 ? (
        <Empty title="Nicio cafea adăugată">
          <p>Fă o poză etichetei de pe pungă și completez eu prăjitoria, originea și procesarea. Le poți corecta înainte să salvezi.</p>
          <a class="btn primary" href="#/coffee/new"><Icon name="camera" size={18} /> Fotografiază punga</a>
          <a class="btn ghost" href="#/coffee/new">Completează de mână</a>
        </Empty>
      ) : (
        <>
          <SearchBox value={query} onInput={setQuery} label="Caută în cafele" placeholder="Caută: prăjitorie, origine, gust…" />
          {searching && active.length + finished.length === 0 && <p class="muted pad" role="status">Nicio cafea pentru „{query.trim()}”.</p>}
          {!searching && active.length === 0 && <p class="muted pad">Toate cafelele sunt marcate ca terminate.</p>}
          <ul class="coffee-list">{active.map(card)}</ul>
          {finished.length > 0 && (
            <section class="finished">
              {searching ? (
                <h2 class="section-title">Terminate ({finished.length})</h2>
              ) : (
                <button class="link-btn" type="button" aria-expanded={showFinished} onClick={() => setShowFinished(!showFinished)}>
                  {showFinished ? 'Ascunde' : 'Arată'} cafelele terminate ({finished.length})
                </button>
              )}
              {openFinished && <ul class="coffee-list dim">{finished.map(card)}</ul>}
            </section>
          )}
          {ages && !searching && (
            <section class="method-history">
              <AgeRatings rows={ages} title="La ce vârstă îți place cafeaua" />
            </section>
          )}
        </>
      )}
    </div>
  );
}

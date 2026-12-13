import { useState } from 'preact/hooks';
import { useData } from '../db';
import { Empty, Icon, PageHeader, ProcessTag } from '../components';
import { daysSince, deNum } from '../util';
import type { Coffee } from '../types';

export function Coffees() {
  const { coffees, brews } = useData();
  const [showFinished, setShowFinished] = useState(false);
  const active = coffees.filter((c) => !c.finished).reverse();
  const finished = coffees.filter((c) => c.finished).reverse();

  const count = (id: string) => brews.filter((b) => b.coffeeId === id).length;

  const card = (c: Coffee) => {
    const days = daysSince(c.roastDate);
    const n = count(c.id);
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
          {active.length === 0 && <p class="muted pad">Toate cafelele sunt marcate ca terminate.</p>}
          <ul class="coffee-list">{active.map(card)}</ul>
          {finished.length > 0 && (
            <section class="finished">
              <button class="link-btn" type="button" aria-expanded={showFinished} onClick={() => setShowFinished(!showFinished)}>
                {showFinished ? 'Ascunde' : 'Arată'} cafelele terminate ({finished.length})
              </button>
              {showFinished && <ul class="coffee-list dim">{finished.map(card)}</ul>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

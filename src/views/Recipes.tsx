import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { useData } from '../db';
import { Chip, PageHeader } from '../components';
import { go } from '../router';
import { METHOD_INFO, OPTIONAL_METHODS, methodInfo } from '../methods';
import { recipeFacts, recipesFor, type BrewRecipe } from '../recipes';
import type { MethodType } from '../types';

const INTRO = 'Puncte de plecare. Râșnițele diferă, așa că gradul de râșnire îl alegi tu după descriere, apoi îl reglezi după gust.';

export function RecipeCard({ r, children }: { r: BrewRecipe; children?: ComponentChildren }) {
  return (
    <article class="recipe-card">
      <h3>{r.name}</h3>
      <p class="recipe-facts">
        {recipeFacts(r).map((f) => <span key={f}>{f}</span>)}
      </p>
      <p class="recipe-steps">{r.steps}</p>
      {children}
    </article>
  );
}

/** Lista de rețete peste formularul de preparat; alegerea completează câmpurile. */
export function RecipeSheet({ type, onPick, onClose }: { type: MethodType; onPick: (r: BrewRecipe) => void; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div class="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={panel}>
        <header class="sheet-head">
          <h2 id="sheet-title">Rețete {methodInfo(type).label}</h2>
          <button type="button" class="icon-btn" aria-label="Închide" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        <p class="small muted sheet-intro">{INTRO}</p>
        <div class="recipe-list">
          {recipesFor(type).map((r) => (
            <RecipeCard key={r.id} r={r}>
              <button type="button" class="btn small primary" onClick={() => onPick(r)}>Folosește</button>
            </RecipeCard>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Metodele care au rețete, în ordinea din formularul de metodă. */
const RECIPE_TYPES = (Object.keys(METHOD_INFO) as MethodType[]).filter((t) => recipesFor(t).length > 0);

/** Pagina cu toate rețetele, pe metode. */
export function RecipesPage({ type }: { type?: string }) {
  const { methods } = useData();
  const current = RECIPE_TYPES.includes(type as MethodType) ? (type as MethodType) : 'v60';
  const method = methods.find((m) => m.type === current);
  const label = methodInfo(current).label;

  return (
    <div class="page">
      <PageHeader title="Rețete" backTo="/gear" />
      <div class="chips" role="group" aria-label="Metodă">
        {RECIPE_TYPES.map((t) => (
          <Chip key={t} active={t === current} onClick={() => go(`/recipes/${t}`, true)}>{methodInfo(t).label}</Chip>
        ))}
      </div>
      <p class="small muted">{INTRO}</p>
      {!method && (
        <p class="status">
          <span>
            {OPTIONAL_METHODS.includes(current) ? `Ai un ${label}? ` : `Nu ai metoda ${label} în echipament. `}
            <a href={`#/method/new?type=${current}`}>{OPTIONAL_METHODS.includes(current) ? 'Adaugă-l în Echipament' : 'Adaug-o în Echipament'}</a> ca să prepari după aceste rețete.
          </span>
        </p>
      )}
      <div class="recipe-list">
        {recipesFor(current).map((r) => (
          <RecipeCard key={r.id} r={r}>
            {method && (
              <a class="btn small primary" href={`#/brew/new?method=${method.id}&recipe=${r.id}`}>Prepară</a>
            )}
          </RecipeCard>
        ))}
      </div>
    </div>
  );
}

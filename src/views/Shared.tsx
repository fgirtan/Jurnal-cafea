import { getState, saveMethod, useData } from '../db';
import { Empty, Icon, PageHeader } from '../components';
import { go } from '../router';
import { methodInfo } from '../methods';
import { ownRecipes } from '../recipes';
import { formatClock, guideSteps } from '../guide';
import { unpackRecipe } from '../share';
import { fmtNum, uid } from '../util';
import { RecipeCard } from './Recipes';

const t = (n: number | null | undefined) => (n == null ? '' : String(n));

/** O rețetă primită pe link: o vezi, o păstrezi la rețetele tale sau prepari direct după ea. */
export function SharedRecipe({ query }: { query: URLSearchParams }) {
  const { methods } = useData();
  const got = unpackRecipe(query.get('r'));

  if (!got) {
    return (
      <div class="page">
        <PageHeader title="Rețetă primită" backTo="/" />
        <Empty title="Linkul nu e întreg">
          <p>Rețeta nu a putut fi citită. Roagă-l pe cel care ți-a trimis-o s-o trimită din nou.</p>
          <a class="btn ghost" href="#/recipes">Vezi rețetele incluse</a>
        </Empty>
      </div>
    );
  }

  const { type, recipe } = got;
  const info = methodInfo(type);
  const holder = methods.find((m) => m.type === type && !m.archived) ?? methods.find((m) => m.type === type);
  // Aceeași rețetă, deja păstrată (ai deschis linkul a doua oară).
  const same = ownRecipes(type, methods).find(
    (x) => x.name === recipe.name && x.dose === recipe.dose && (x.water ?? null) === (recipe.water ?? null) && (x.yield ?? null) === (recipe.yield ?? null) && x.steps === recipe.steps,
  );
  const steps = guideSteps({
    recipe, type, valve: Boolean(info.valve), water: t(recipe.water), dose: fmtNum(recipe.dose), out: t(recipe.yield), time: t(recipe.time),
    valveClose: t(recipe.valve?.close), valveOpen: t(recipe.valve?.open), steepTemp: t(recipe.valve?.temp),
  });

  const keep = async (brew: boolean) => {
    if (!holder) return;
    let id = same?.id;
    if (!id) {
      const h = getState().methods.find((m) => m.id === holder.id) ?? holder;
      const mine = { ...recipe, id: `my-${uid()}`, createdAt: Date.now() };
      await saveMethod({ ...h, recipes: [...(h.recipes ?? []), mine] });
      id = mine.id;
    }
    go(brew ? `/brew/new?method=${holder.id}&recipe=${id}` : `/recipes/${type}`, true);
  };

  return (
    <div class="page">
      <PageHeader title="Rețetă primită" backTo="/" />
      <p class="small muted">Cineva ți-a trimis o rețetă de {info.label}. O poți păstra la rețetele tale și o poți schimba după gustul tău.</p>
      <div class="recipe-list">
        <RecipeCard r={recipe} />
      </div>
      {steps.length > 1 && (
        <section class="guide shared-guide">
          <span class="guide-title">Pașii cu timp, pentru cronometru</span>
          <ol class="guide-list">
            {steps.map((s, i) => (
              <li key={i}><span class="guide-at">{formatClock(s.at)}</span><span>{s.lines.join(' · ')}</span></li>
            ))}
          </ol>
        </section>
      )}

      {holder ? (
        <div class="form-actions">
          {same && <p class="status" role="status">O ai deja la rețetele tale, ca „{same.name}”.</p>}
          <button type="button" class="btn primary block" onClick={() => void keep(true)}>
            <Icon name="plus" size={18} /> {same ? 'Prepară după ea' : 'Salvează și prepară'}
          </button>
          {!same && (
            <button type="button" class="btn ghost block" onClick={() => void keep(false)}>Doar salvează la rețetele mele</button>
          )}
        </div>
      ) : (
        <div class="status">
          <span>
            Rețetele tale stau pe metodă și nu ai {info.label} în echipament.{' '}
            <a href={`#/method/new?type=${type}`} onClick={() => sessionStorage.setItem('afterMethod', JSON.stringify({ to: location.hash, type }))}>Adaugă {info.label}</a>, apoi revii aici.
          </span>
        </div>
      )}
    </div>
  );
}

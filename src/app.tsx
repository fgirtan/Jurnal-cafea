import { useData } from './db';
import { useRoute } from './router';
import { Icon } from './components';
import { Journal } from './views/Journal';
import { Coffees } from './views/Coffees';
import { CoffeeForm } from './views/CoffeeForm';
import { CoffeeDetail } from './views/CoffeeDetail';
import { BrewForm } from './views/BrewForm';
import { Gear, GrinderForm, MethodForm } from './views/Gear';
import { Settings } from './views/Settings';
import { RecipeForm, RecipesPage } from './views/Recipes';
import { CarePage } from './views/Care';
import { SharedRecipe } from './views/Shared';
import { Auth, NewPassword } from './views/Auth';
import { useSession } from './session';
import { useEffect } from 'preact/hooks';
import { shrinkPhotosSoon } from './photos';

export function App() {
  const session = useSession();
  const { ready, coffees } = useData();
  const { path, query } = useRoute();
  useEffect(() => {
    if (ready) shrinkPhotosSoon();
  }, [ready, coffees]);
  if (session.phase === 'error') {
    return (
      <main>
        <p class="status error" role="alert">
          Jurnalul nu a putut fi deschis pe acest dispozitiv ({session.message}). Dacă folosești navigarea privată, deschide aplicația într-o fereastră normală.
        </p>
      </main>
    );
  }
  if (session.phase === 'auth') return <Auth key={session.notice} notice={session.notice} />;
  if (session.phase === 'user' && session.recovering) return <NewPassword />;
  if (session.phase === 'loading' || !ready) return <div class="loading" aria-busy="true" />;

  const [a, b, c] = path;
  let view;
  let tab = a ?? '';
  if (!a) view = <Journal />;
  else if (a === 'brew') view = <BrewForm key={`${b}?${query}`} id={b === 'new' ? undefined : b} query={query} />;
  else if (a === 'coffees') view = <Coffees />;
  else if (a === 'coffee' && b === 'new') view = <CoffeeForm key="new" />;
  else if (a === 'coffee' && c === 'edit') view = <CoffeeForm key={b} id={b} />;
  else if (a === 'coffee' && b) view = <CoffeeDetail id={b} />;
  else if (a === 'gear') view = <Gear />;
  else if (a === 'grinder') view = <GrinderForm key={b} id={b === 'new' ? undefined : b} />;
  else if (a === 'method') view = <MethodForm key={`${b}?${query}`} id={b === 'new' ? undefined : b} type={query.get('type')} />;
  else if (a === 'settings') view = <Settings />;
  else if (a === 'recipes') view = <RecipesPage type={b} />;
  else if (a === 'recipe') view = <RecipeForm key={`${b}?${query}`} id={b === 'new' ? undefined : b} query={query} />;
  else if (a === 'care') view = <CarePage key={b} id={b} />;
  else if (a === 'shared') view = <SharedRecipe key={query.toString()} query={query} />;
  else view = <Journal />;

  if (a === 'coffee') tab = 'coffees';
  if (a === 'grinder' || a === 'method' || a === 'recipes' || a === 'recipe' || a === 'care' || a === 'shared') tab = 'gear';

  return (
    <>
      <main>{view}</main>
      <nav class="tabbar" aria-label="Navigare">
        <a href="#/" class={tab === '' ? 'active' : ''} aria-current={tab === '' ? 'page' : undefined}>
          <Icon name="journal" />
          <span>Jurnal</span>
        </a>
        <a href="#/coffees" class={tab === 'coffees' ? 'active' : ''} aria-current={tab === 'coffees' ? 'page' : undefined}>
          <Icon name="bag" />
          <span>Cafele</span>
        </a>
        <a href="#/brew/new" class={`brew-cta${tab === 'brew' ? ' active' : ''}`} aria-label="Notează un preparat">
          <span class="cta-disc"><Icon name="plus" size={26} /></span>
          <span>Prepară</span>
        </a>
        <a href="#/gear" class={tab === 'gear' ? 'active' : ''} aria-current={tab === 'gear' ? 'page' : undefined}>
          <Icon name="grinder" />
          <span>Echipament</span>
        </a>
        <a href="#/settings" class={tab === 'settings' ? 'active' : ''} aria-current={tab === 'settings' ? 'page' : undefined}>
          <Icon name="settings" />
          <span>Setări</span>
        </a>
      </nav>
    </>
  );
}

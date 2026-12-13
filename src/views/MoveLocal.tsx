import { useEffect, useState } from 'preact/hooks';
import { localJournalSummary, moveLocalJournalIntoAccount, type LocalSummary } from '../db';
import { useSession } from '../session';
import { syncNow, useSyncStatus } from '../sync';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Oferă mutarea în cont a jurnalului notat pe acest telefon înainte de cont. */
export function MoveLocalBanner() {
  const session = useSession();
  const { initialDone } = useSyncStatus();
  const [summary, setSummary] = useState<LocalSummary | null>(null);
  const [state, setState] = useState<'ask' | 'moving' | 'done' | 'error'>('ask');
  const [error, setError] = useState('');
  const userId = session.phase === 'user' ? session.userId : '';

  useEffect(() => {
    if (!userId || !initialDone || sessionStorage.getItem('moveLater')) return;
    let live = true;
    localJournalSummary()
      .then((s) => live && setSummary(s))
      .catch(() => {});
    return () => void (live = false);
  }, [userId, initialDone]);

  if (!summary || !userId) return null;

  if (state === 'done') {
    return (
      <div class="status done banner" role="status">
        <p>Gata, jurnalul de pe acest telefon e acum în contul tău.</p>
        <button class="link-btn" type="button" onClick={() => setSummary(null)}>Închide</button>
      </div>
    );
  }

  const parts = [
    summary.coffees && plural(summary.coffees, 'cafea', 'cafele'),
    summary.grinders && plural(summary.grinders, 'râșniță', 'râșnițe'),
    summary.brews && plural(summary.brews, 'preparat', 'preparate'),
  ].filter(Boolean);

  const move = async () => {
    setState('moving');
    try {
      await moveLocalJournalIntoAccount();
      setState('done');
      void syncNow();
    } catch (err) {
      setError((err as Error)?.message ?? String(err));
      setState('error');
    }
  };

  const later = () => {
    sessionStorage.setItem('moveLater', '1');
    setSummary(null);
  };

  return (
    <div class="status banner" role="region" aria-label="Jurnal fără cont">
      <div>
        <p>
          <b>Pe acest telefon ai un jurnal notat fără cont</b>: {parts.join(', ')}. Îl muți în contul tău? Apoi îl vezi pe orice telefon
          intri în cont.
        </p>
        {state === 'error' && <p class="error">Mutarea n-a mers: {error}</p>}
        <div class="row">
          <button class="btn primary small" type="button" disabled={state === 'moving'} onClick={move}>
            {state === 'moving' ? 'Se mută…' : 'Mută în cont'}
          </button>
          <button class="btn ghost small" type="button" disabled={state === 'moving'} onClick={later}>Mai târziu</button>
        </div>
      </div>
    </div>
  );
}

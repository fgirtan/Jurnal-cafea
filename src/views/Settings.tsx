import { useRef, useState } from 'preact/hooks';
import { exportBackup, importBackup, useData, wipeAll } from '../db';
import { Field, PageHeader } from '../components';
import { DEFAULT_MODEL, MODELS, getApiKey, getModel, setApiKey } from '../extract/settings';
import { appUrl, cloudEnabled } from '../supabase';
import { goToSignIn, signOut, useSession } from '../session';
import { syncNow, useSyncStatus, type SyncStatus } from '../sync';
import { clock, dayLabel, deNum } from '../util';

const changes = (n: number) => (n === 1 ? 'o modificare' : `${deNum(n)} modificări`);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function syncLine(s: SyncStatus): string {
  if (s.phase === 'syncing') return 'Se sincronizează…';
  if (s.phase === 'offline') {
    return s.pending ? `Fără internet. ${cap(changes(s.pending))} se ${s.pending === 1 ? 'trimite' : 'trimit'} când revii online.` : 'Fără internet momentan.';
  }
  if (s.phase === 'error') return `Sincronizarea n-a mers: ${s.error}`;
  if (s.pending) return `${cap(changes(s.pending))} în curs de trimitere.`;
  if (s.lastSync) return `Totul e salvat în cont. Ultima sincronizare: ${dayLabel(s.lastSync).toLowerCase()}, ${clock(s.lastSync)}.`;
  return '';
}

/** Meniul de partajare al telefonului; unde nu există, copiază linkul. */
async function shareApp(say: (m: string) => void) {
  const url = appUrl();
  const text = 'Jurnal de cafea: îți notezi cafelele, rețetele și fiecare preparat.';
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Jurnal de cafea', text, url });
    } catch {
      // Ai închis meniul: nimic de făcut.
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    say(`Am copiat linkul: ${url}`);
  } catch {
    say(`Linkul aplicației: ${url}`);
  }
}

function Account() {
  const session = useSession();
  const sync = useSyncStatus();
  const [busy, setBusy] = useState(false);

  if (session.phase === 'local') {
    return (
      <section class="settings-block">
        <h2 class="section-title">Cont</h2>
        <p>
          Folosești aplicația fără cont, așa că jurnalul e doar pe acest telefon. Cu un cont îl găsești pe orice telefon, iar
          ce notezi nu apare la alți utilizatori. Ce ai notat până acum poți muta în cont după ce intri.
        </p>
        <button class="btn primary" type="button" onClick={() => void goToSignIn()}>Intră în cont sau creează unul</button>
      </section>
    );
  }
  if (session.phase !== 'user') return null;

  const leave = async () => {
    const warn = sync.pending
      ? `Ai ${changes(sync.pending)} care nu au ajuns încă în cont, pentru că nu e internet. Dacă ieși acum, se pierd. Ieși oricum?`
      : 'Ieși din cont? Jurnalul rămâne salvat în cont, iar de pe acest telefon se șterge copia lui.';
    if (!confirm(warn)) return;
    setBusy(true);
    await signOut();
  };

  const line = syncLine(sync);
  return (
    <section class="settings-block">
      <h2 class="section-title">Cont</h2>
      <p>
        Ești în cont ca <b class="account-email">{session.email}</b>.
      </p>
      {line && (
        <p class={`small sync-line ${sync.phase}`} role="status">
          {sync.phase === 'syncing' && <span class="spinner" aria-hidden="true" />}
          {line}
        </p>
      )}
      <div class="row">
        <button class="btn ghost" type="button" disabled={sync.phase === 'syncing'} onClick={() => void syncNow()}>Sincronizează acum</button>
        <button class="btn ghost" type="button" disabled={busy} onClick={leave}>Ieși din cont</button>
      </div>
    </section>
  );
}

export function Settings() {
  const { coffees, brews, grinders } = useData();
  const session = useSession();
  const inAccount = session.phase === 'user';
  const [key, setKey] = useState(getApiKey());
  const [model, setModel] = useState(getModel());
  const [msg, setMsg] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const saveKey = (e: Event) => {
    e.preventDefault();
    const k = key.trim();
    setApiKey(k);
    localStorage.setItem('model', model || DEFAULT_MODEL);
    setMsg(k ? 'Cheia a fost salvată pe acest telefon.' : 'Cheia a fost ștearsă. Pozele se citesc offline.');
  };

  const download = () => {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jurnal-cafea-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    localStorage.setItem('lastBackup', String(Date.now()));
    setMsg('Backup descărcat.');
  };

  const restore = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!confirm(inAccount ? 'Înlocuiești tot jurnalul din cont cu cel din backup?' : 'Înlocuiești tot jurnalul de pe acest telefon cu cel din backup?')) return;
    try {
      await importBackup(JSON.parse(await file.text()));
      setMsg('Backup restaurat.');
    } catch (err) {
      setMsg((err as Error).message || 'Fișierul nu a putut fi citit.');
    }
  };

  const wipe = async () => {
    const where = inAccount ? 'din cont, de pe toate dispozitivele' : 'de pe acest telefon';
    if (!confirm(`Ștergi toate cafelele, râșnițele, metodele și preparatele ${where}?`)) return;
    if (!confirm('Sigur? Fără un backup, datele nu mai pot fi recuperate.')) return;
    await wipeAll();
    setMsg('Jurnalul a fost golit.');
  };

  const lastBackup = Number(localStorage.getItem('lastBackup') ?? 0);

  return (
    <div class="page">
      <PageHeader title="Setări" />

      {msg && <p class="status done" role="status">{msg}</p>}

      {cloudEnabled && <Account />}

      <section class="settings-block">
        <h2 class="section-title">Citirea etichetelor</h2>
        <p>
          Fără cheie, textul de pe pungă se recunoaște direct pe telefon. Funcționează offline, dar greșește la fonturi decorative.
          Cu o cheie Claude, poza e trimisă la Anthropic și câmpurile ies mult mai corect. O citire costă 1–3 cenți cu Opus, mai puțin cu Sonnet sau Haiku.
        </p>
        <form class="form" onSubmit={saveKey}>
          <Field label="Cheie API Claude" hint="opțional" wide>
            <input type="password" autocomplete="off" value={key} onInput={(e) => setKey((e.target as HTMLInputElement).value)} placeholder="sk-ant-…" />
          </Field>
          <Field label="Model" wide>
            <select value={model} onChange={(e) => setModel((e.target as HTMLSelectElement).value)}>
              {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </Field>
          <p class="small muted">
            Cheia o creezi în <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">consola Claude</a>. Rămâne doar
            în acest browser{inAccount ? ', pentru contul tău, și se șterge când ieși din cont' : ''}. Pleacă numai spre Anthropic, odată cu poza.
          </p>
          <button class="btn primary" type="submit">Salvează</button>
        </form>
      </section>

      <section class="settings-block">
        <h2 class="section-title">Backup</h2>
        <p>
          {inAccount ? 'Jurnalul e salvat în cont' : 'Jurnalul stă doar pe acest telefon'}: {coffees.length} {coffees.length === 1 ? 'cafea' : 'cafele'},{' '}
          {grinders.length} {grinders.length === 1 ? 'râșniță' : 'râșnițe'}, {brews.length} {brews.length === 1 ? 'preparat' : 'preparate'}.
          {inAccount
            ? ' Poți descărca oricând o copie într-un fișier.'
            : ' Descarcă din când în când un backup, ca să nu pierzi nimic dacă schimbi telefonul.'}
        </p>
        {lastBackup > 0 && <p class="small muted">Ultimul backup: {new Date(lastBackup).toLocaleDateString('ro-RO')}</p>}
        <div class="row">
          <button class="btn ghost" type="button" onClick={download}>Descarcă backup</button>
          <button class="btn ghost" type="button" onClick={() => fileInput.current?.click()}>Restaurează din fișier</button>
        </div>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={restore} />
      </section>

      <section class="settings-block">
        <h2 class="section-title">Instalare</h2>
        <p>
          Pe iPhone: Safari, butonul de partajare, apoi Adaugă pe ecranul principal. Pe Android: Chrome, meniul cu trei puncte, apoi Instalează aplicația.
          După instalare, aplicația merge și fără internet.
        </p>
        <p>Trimite aplicația și altcuiva: își face contul lui, cu jurnalul lui, sau o folosește fără cont.</p>
        <button class="btn ghost" type="button" onClick={() => void shareApp(setMsg)}>Trimite linkul aplicației</button>
      </section>

      <section class="settings-block">
        <button class="btn danger" type="button" onClick={wipe}>Șterge tot jurnalul</button>
      </section>
    </div>
  );
}

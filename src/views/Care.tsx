import { useEffect, useState } from 'preact/hooks';
import { saveMethod, useData } from '../db';
import { Empty, Icon, PageHeader } from '../components';
import { go } from '../router';
import { useSession } from '../session';
import {
  CARE, DEFAULT_ALARM_TIME, daysSinceDay, daysWord, dueDay, dueItems, espressoMachines, markDone, periodLabel, presetLabel,
  setLast, status, taskOf, todayIso, withTask, type CareInfo,
} from '../care';
import { PushError, disablePush, enablePush, pushState, refreshPush, setBadge, testPush, type PushState } from '../push';
import type { Method } from '../types';
import { formatIsoDate } from '../util';

const dayMonth = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long' });
const short = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' });
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** „azi”, „mâine”, „pe 11 februarie” */
function whenText(iso: string): string {
  const d = daysSinceDay(iso);
  if (d === 0) return 'azi';
  if (d === -1) return 'mâine';
  return `pe ${dayMonth.format(dateOf(iso))}`;
}

/** Momentul alarmei a trecut? (data + ora) */
const alarmPassed = (dueAt: string | null) => dueAt != null && Date.parse(dueAt) <= Date.now();

export function CarePage({ id }: { id?: string }) {
  const { methods } = useData();
  const session = useSession();
  const userId = session.phase === 'user' ? session.userId : null;
  const machines = espressoMachines(methods);
  const method = machines.find((m) => m.id === id) ?? machines[0];

  const [push, setPush] = useState<PushState | 'checking'>('checking');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    void pushState(userId).then((s) => live && setPush(s));
    if (userId) void refreshPush(userId).catch(() => {});
    return () => void (live = false);
  }, [userId]);

  useEffect(() => setBadge(dueItems(methods).length), [methods]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      if (text) setMessage({ text });
    } catch (err) {
      setMessage({ text: err instanceof PushError ? err.message : `Nu a mers: ${(err as Error)?.message ?? err}`, error: true });
    } finally {
      setBusy(false);
      setPush(await pushState(userId));
    }
  };

  const enable = () =>
    run(async () => {
      if (!userId) return;
      await enablePush(userId);
      return 'Gata. Apasă „Trimite o alarmă de probă” ca să vezi cum sună.';
    });
  const disable = () => run(async () => void (userId && (await disablePush(userId))));
  const test = () =>
    run(async () => {
      const { sent, failed } = await testPush();
      if (!sent) throw new PushError(failed ? 'Serverul n-a putut trimite alarma. Oprește și pornește din nou alarmele pe acest telefon.' : 'Serverul nu știe încă de acest telefon. Pornește alarmele din nou.');
      return sent === 1 ? 'Trimisă. Ar trebui să apară în câteva secunde.' : `Trimisă pe ${sent} dispozitive. Ar trebui să apară în câteva secunde.`;
    });

  if (!method) {
    return (
      <div class="page">
        <PageHeader title="Întreținere" backTo="/gear" />
        <Empty title="Niciun espressor">
          <p>Întreținerea ține de metoda Espresso. Adaug-o în Echipament și revino aici.</p>
          <a class="btn primary" href="#/method/new">Adaugă o metodă</a>
        </Empty>
      </div>
    );
  }

  const anyAlarm = CARE.some((c) => method.care?.[c.kind]?.alarm);

  return (
    <div class="page care-page">
      <PageHeader title="Întreținere" backTo="/gear" />
      {machines.length > 1 ? (
        <div class="chips" role="group" aria-label="Espressor">
          {machines.map((m) => (
            <button key={m.id} type="button" class={`chip${m.id === method.id ? ' active' : ''}`} aria-pressed={m.id === method.id} onClick={() => go(`/care/${m.id}`, true)}>
              {m.name}
            </button>
          ))}
        </div>
      ) : (
        <p class="muted care-machine">{method.name}</p>
      )}

      <AlarmPanel state={push} busy={busy} message={message} anyAlarm={anyAlarm} onEnable={enable} onDisable={disable} onTest={test} />

      {CARE.map((info) => (
        <CareCard key={`${method.id}:${info.kind}`} method={method} info={info} onAlarmOn={() => push === 'off' && enable()} />
      ))}
    </div>
  );
}

function AlarmPanel({ state, busy, message, anyAlarm, onEnable, onDisable, onTest }: {
  state: PushState | 'checking';
  busy: boolean;
  message: { text: string; error?: boolean } | null;
  anyAlarm: boolean;
  onEnable: () => void;
  onDisable: () => void;
  onTest: () => void;
}) {
  if (state === 'checking') return <div class="alarm-panel" aria-busy="true" />;
  let body;
  if (state === 'local') {
    body = <p>Alarmele care sună cu aplicația închisă au nevoie de cont: serverul le trimite. Fără cont, vezi aici și în Jurnal când e timpul.</p>;
  } else if (state === 'ios-install') {
    body = (
      <p>
        <b>Pe iPhone, alarmele sună doar din aplicația de pe ecranul principal.</b> În Safari apasă Partajează, apoi „Adaugă pe ecranul principal”, și deschide
        Cafea de acolo.
      </p>
    );
  } else if (state === 'unsupported') {
    body = <p>Browserul acesta nu poate primi notificări. Vezi în Jurnal când e timpul.</p>;
  } else if (state === 'denied') {
    body = <p><b>Notificările sunt blocate pentru aplicație.</b> Permite-le din setările telefonului (Notificări, la Cafea), apoi revino aici.</p>;
  } else if (state === 'off') {
    body = (
      <>
        <p>{anyAlarm ? <b>Alarmele nu sunt pornite pe acest telefon.</b> : 'Alarmele nu sunt pornite pe acest telefon.'} Sună chiar dacă aplicația e închisă.</p>
        <button type="button" class="btn primary small" disabled={busy} onClick={onEnable}>
          {busy ? 'Se pornește…' : 'Pornește alarmele pe acest telefon'}
        </button>
      </>
    );
  } else {
    body = (
      <>
        <p class="alarm-on"><Icon name="check" size={18} /> Alarmele sună pe acest telefon.</p>
        <div class="row">
          <button type="button" class="btn ghost small" disabled={busy} onClick={onTest}>{busy ? 'Se trimite…' : 'Trimite o alarmă de probă'}</button>
          <button type="button" class="link-btn" disabled={busy} onClick={onDisable}>Oprește pe acest telefon</button>
        </div>
      </>
    );
  }
  return (
    <div class={`alarm-panel ${state}`} role="region" aria-label="Alarme pe acest telefon">
      {body}
      {message && <p class={message.error ? 'error' : 'alarm-msg'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </div>
  );
}

function CareCard({ method, info, onAlarmOn }: { method: Method; info: CareInfo; onAlarmOn: () => void }) {
  const t = taskOf(method, info.kind);
  const st = status(t);
  const today = todayIso();
  const due = dueDay(t);
  const since = t.last ? daysSinceDay(t.last) : null;
  const save = (m: Method) => void saveMethod(m);
  const update = (patch: Partial<typeof t>) => save(withTask(method, info.kind, { ...t, ...patch }));

  const [custom, setCustom] = useState(String(t.every));
  useEffect(() => setCustom(String(t.every)), [t.every]);
  const commitCustom = (v: string) => {
    setCustom(v);
    const n = Number(v);
    if (Number.isInteger(n) && n >= 1 && n <= 999 && n !== t.every) update({ every: n });
  };

  const toggleAlarm = () => {
    const on = !t.alarm;
    update({ alarm: on });
    if (on) onAlarmOn();
  };

  const headingId = `care-${info.kind}`;
  return (
    <section class={`care-card ${st.tone}`} aria-labelledby={headingId}>
      <header class="care-head">
        <h2 id={headingId}>{info.label}</h2>
        <span class={`care-status ${st.tone}`}>{st.text}</span>
      </header>

      <div class="care-done">
        <label class="field">
          <span class="field-label">{info.done}</span>
          <input type="date" max={today} value={t.last ?? ''} onChange={(e) => save(setLast(method, info.kind, (e.target as HTMLInputElement).value))} />
        </label>
        <button type="button" class="btn primary" disabled={t.last === today} onClick={() => save(markDone(method, info.kind))}>
          <Icon name="check" size={18} /> {t.last === today ? 'Făcut azi' : 'Am făcut azi'}
        </button>
      </div>
      <p class="small muted care-when">
        {t.last
          ? [since != null && since > 0 ? `Acum ${daysWord(since)}` : since === 0 ? 'Azi' : '', due ? `${info.next} ${whenText(due)}` : ''].filter(Boolean).join(', ') + '.'
          : info.none}
      </p>

      <div class="field">
        <span class="field-label">La fiecare<span class="field-hint">{periodLabel(t.every)}</span></span>
        <div class="chips wrap care-presets" role="radiogroup" aria-label={`Cât de des: ${info.label}`}>
          {info.presets.map((d) => (
            <button key={d} type="button" role="radio" aria-checked={t.every === d} class={`chip${t.every === d ? ' active' : ''}`} onClick={() => update({ every: d })}>
              {presetLabel(d)}
            </button>
          ))}
          <label class={`care-custom${info.presets.includes(t.every) ? '' : ' active'}`}>
            <input type="text" inputMode="numeric" pattern="[0-9]*" value={custom} aria-label={`Altă perioadă în zile: ${info.label}`}
              onInput={(e) => commitCustom((e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 3))}
              onBlur={() => setCustom(String(t.every))} />
            <span>zile</span>
          </label>
        </div>
      </div>

      <div class="care-alarm">
        <button type="button" role="switch" aria-checked={t.alarm} class="switch" onClick={toggleAlarm}>
          <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
          <span>Alarmă</span>
        </button>
        {t.alarm && (
          <label class="care-time">
            <span>la ora</span>
            <input type="time" value={t.at || DEFAULT_ALARM_TIME} onChange={(e) => {
              const v = (e.target as HTMLInputElement).value;
              if (/^\d{2}:\d{2}$/.test(v)) update({ at: v });
            }} />
          </label>
        )}
      </div>
      {t.alarm && (
        <p class="small muted care-alarm-text">
          {!due
            ? `Pune data ${info.dateOf} ca să știu când să sune.`
            : alarmPassed(t.dueAt)
              ? `Termenul a trecut: sună la câteva minute după ce pornești alarma, apoi zilnic la ${t.at || DEFAULT_ALARM_TIME}, până bifezi.`
              : `Sună ${whenText(due)} la ${t.at || DEFAULT_ALARM_TIME}, apoi în fiecare zi la aceeași oră, până bifezi.`}
        </p>
      )}

      {t.history.length > 0 && (
        <p class="small muted care-history">Înainte: {t.history.slice(0, 6).map((d) => short.format(dateOf(d))).join(' · ')}</p>
      )}
      <p class="small care-about">{info.about}</p>
      {t.last && t.last > today && <p class="error">Data e în viitor: {formatIsoDate(t.last)}.</p>}
    </section>
  );
}

/** În Jurnal: ce e de făcut azi sau a rămas în urmă la espressor, cu bifat dintr-o apăsare. */
export function CareBanner() {
  const { methods } = useData();
  const items = dueItems(methods);
  useEffect(() => setBadge(items.length), [items.length]);
  if (!items.length) return null;
  const several = espressoMachines(methods).length > 1;
  return (
    <div class="status banner care-banner" role="region" aria-label="Întreținere espressor">
      <p><b>Întreținere espressor</b></p>
      <ul>
        {items.map((it) => (
          <li key={`${it.method.id}:${it.info.kind}`}>
            <span>
              {it.info.label}
              {several && <span class="muted"> · {it.method.name}</span>}{' '}
              <span class={`care-status ${it.days < 0 ? 'late' : 'due'}`}>{it.days < 0 ? `întârziat ${daysWord(it.days)}` : 'azi'}</span>
            </span>
            <button type="button" class="btn ghost small" onClick={() => void saveMethod(markDone(it.method, it.info.kind))}>
              <Icon name="check" size={16} /> Am făcut
            </button>
          </li>
        ))}
      </ul>
      <a class="link-btn" href={`#/care/${items[0].method.id}`}>Vezi întreținerea</a>
    </div>
  );
}

/** În Echipament: starea pe scurt, pentru fiecare espressor. */
export function CareSummary() {
  const { methods } = useData();
  const machines = espressoMachines(methods);
  if (!machines.length) return null;
  return (
    <section class="gear-section">
      <header class="gear-head">
        <h2 class="section-title">Întreținere espressor</h2>
      </header>
      <ul class="gear-list">
        {machines.map((m) => (
          <li key={m.id}>
            <a class="gear-row care-row" href={`#/care/${m.id}`}>
              <span class="gear-name">{m.name}</span>
              <span class="care-lines">
                {CARE.map((info) => {
                  const t = m.care?.[info.kind];
                  const st = t ? status(t) : null;
                  return (
                    <span key={info.kind}>
                      {info.label}
                      {t?.alarm && <span class="bell" role="img" aria-label="cu alarmă"><Icon name="bell" size={14} /></span>}
                      <span class={`care-status ${st?.tone ?? 'none'}`}>{st && st.tone !== 'none' ? st.text.toLowerCase() : 'nenotat'}</span>
                    </span>
                  );
                })}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

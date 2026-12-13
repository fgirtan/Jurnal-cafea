import { useEffect, useRef, useState } from 'preact/hooks';
import { DurationInput } from '../../components';
import { formatClock, type GuideStep } from '../../guide';
import { formatTime } from '../../util';

const SOUND_KEY = 'guideSound';

/** Ultimul pas ajuns (sau -1 dacă primul e mai târziu). */
const reached = (steps: GuideStep[], t: number) => {
  let i = -1;
  while (i + 1 < steps.length && steps[i + 1].at <= t) i++;
  return i;
};

type AudioCtor = typeof AudioContext;

/** Un „bip” scurt și blând; contextul audio se pornește la apăsarea pe Cronometru (cerința browserelor). */
function beep(ctx: AudioContext) {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.3);
}

/** Ecranul rămâne aprins cât merge cronometrul (unde browserul permite). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const get = async () => {
      try {
        const l = await navigator.wakeLock.request('screen');
        if (alive) lock = l;
        else void l.release();
      } catch {
        // Fără baterie sau fără permisiune: cronometrul merge oricum.
      }
    };
    // Lumina se pierde când pleci din aplicație; o cerem din nou la întoarcere.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && alive) void get();
    };
    void get();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}

/**
 * Cronometru pentru extracție: pornești când începe curgerea (sau prima turnare), oprești și timpul se scrie singur.
 * Cu pași (rețetă, supapă, țintă), îți arată ce faci acum și ce urmează, cu vibrație și sunet la fiecare pas.
 */
export function Timer({ value, onChange, startedAt, onStart, steps, label }: {
  value: string;
  onChange: (v: string) => void;
  startedAt: number | null;
  onStart: (t: number | null) => void;
  steps: GuideStep[];
  label: string;
}) {
  const running = startedAt != null;
  const [elapsed, setElapsed] = useState(() => (startedAt ? (Date.now() - startedAt) / 1000 : 0));
  const [sound, setSoundState] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (startedAt == null) return;
    const tick = () => setElapsed((Date.now() - startedAt) / 1000);
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [startedAt]);

  useWakeLock(running);

  const unlockAudio = () => {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return;
    try {
      audio.current ??= new Ctor();
      void audio.current.resume();
    } catch {
      audio.current = null;
    }
  };

  const setSound = (on: boolean) => {
    setSoundState(on);
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    if (on && running) unlockAudio();
  };

  // Semnal doar pentru pașii ajunși cât te uiți: nu pentru cei trecuți cât aplicația a stat închisă.
  const current = running ? reached(steps, elapsed) : -1;
  const fired = useRef<number | null>(null);
  useEffect(() => {
    if (!running) {
      fired.current = null;
      return;
    }
    if (fired.current == null) {
      fired.current = current;
      return;
    }
    if (current > fired.current) {
      fired.current = current;
      navigator.vibrate?.([120, 60, 120]);
      if (sound && audio.current) beep(audio.current);
    }
  }, [running, current]);

  const toggle = () => {
    if (startedAt != null) {
      onChange(String(Math.round((Date.now() - startedAt) / 1000)));
      onStart(null);
    } else {
      if (sound) unlockAudio();
      setElapsed(0);
      onStart(Date.now());
    }
  };

  const now = current >= 0 ? steps[current] : undefined;
  const next = running ? steps[current + 1] : undefined;
  const guided = steps.length > 0;

  return (
    <div class="timer-block">
      <div class={`timer${running ? ' running' : ''}`}>
        {running ? (
          <output class="timer-live" aria-live="off">
            {Math.floor(elapsed / 60)}:{(elapsed % 60).toFixed(1).padStart(4, '0')}
          </output>
        ) : (
          <DurationInput label={label} value={value} onChange={onChange} />
        )}
        <button type="button" class={`btn ${running ? 'danger' : 'ghost'}`} onClick={toggle}>
          {running ? 'Oprește' : 'Cronometru'}
        </button>
      </div>

      {running && guided && (
        <div class="guide-now">
          <p class="guide-step" aria-live="polite">
            {now ? now.lines.map((l) => <span key={l}>{l}</span>) : <span class="muted">Primul pas la {formatClock(steps[0].at)}</span>}
          </p>
          {next ? (
            <p class="guide-next">
              <span class="guide-in">în {formatTime(Math.max(1, Math.ceil(next.at - elapsed)))}</span>
              <span>{next.lines.join(' · ')}</span>
            </p>
          ) : (
            <p class="guide-next muted">Ultimul pas. Oprește cronometrul când ai terminat.</p>
          )}
        </div>
      )}

      {guided && (steps.length > 1 || running) && (
        <div class="guide">
          <div class="guide-head">
            <span class="guide-title">{running ? 'Pașii' : 'Pașii cu timp'}</span>
            <button type="button" class="link-btn small" aria-pressed={sound} onClick={() => setSound(!sound)}>
              {sound ? 'Sunet pornit' : 'Fără sunet'}
            </button>
          </div>
          <ol class="guide-list">
            {steps.map((s, i) => (
              <li key={`${s.at}-${i}`} class={running ? (i < current ? 'done' : i === current ? 'now' : '') : ''} aria-current={running && i === current ? 'step' : undefined}>
                <span class="guide-at">{formatClock(s.at)}</span>
                <span>{s.lines.join(' · ')}</span>
              </li>
            ))}
          </ol>
          {!running && (
            <p class="small muted">Pornește cronometrul la prima turnare. La fiecare pas telefonul vibrează{sound ? ' și sună' : ''}, iar ecranul rămâne aprins.</p>
          )}
        </div>
      )}
    </div>
  );
}

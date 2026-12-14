import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import type { Brew, Method } from './types';
import { methodInfo, ratio } from './methods';
import { fmtNum, formatTime, parseTime } from './util';
import { back } from './router';

type IconName = 'journal' | 'bag' | 'grinder' | 'settings' | 'plus' | 'camera' | 'image' | 'back' | 'edit' | 'trash' | 'repeat' | 'check' | 'bell';

const PATHS: Record<IconName, string> = {
  journal: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M10 8h5M10 12h5',
  bag: 'M7 3h10l1 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7zM6 7h12M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  grinder: 'M7 10h10l-1.5 10h-7zM9 10V7h6v3M12 7V4M12 4h5',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4',
  plus: 'M12 5v14M5 12h14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.5a1.5 1.5 0 1 0 0-.01',
  back: 'M15 5l-7 7 7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  repeat: 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4',
  check: 'M5 12.5l4.5 4.5L19 7',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
};

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function PageHeader({ title, backTo, action }: { title: string; backTo?: string; action?: ComponentChildren }) {
  return (
    <header class={`page-header${backTo ? ' sub' : ''}`}>
      {backTo && (
        <button class="icon-btn" type="button" onClick={() => back(backTo)} aria-label="Înapoi">
          <Icon name="back" />
        </button>
      )}
      {/* Fără titlu (pagina cafelei își are titlul mai jos): fără un h1 gol pentru cititoarele de ecran. */}
      {title ? <h1>{title}</h1> : <span class="page-header-gap" />}
      {action && <div class="header-action">{action}</div>}
    </header>
  );
}

/** Nota preparatului, desenată ca boabe de cafea (cireșe). */
export function Cherries({ value, onChange, size = 'sm' }: { value: number; onChange?: (v: number) => void; size?: 'sm' | 'lg' }) {
  const items = [1, 2, 3, 4, 5];
  if (!onChange) {
    if (!value) return null;
    return (
      <span class={`cherries ${size}`} role="img" aria-label={`Nota ${value} din 5`}>
        {items.map((i) => <Cherry key={i} filled={i <= value} />)}
      </span>
    );
  }
  return (
    <div class={`cherries ${size} input`} role="radiogroup" aria-label="Nota">
      {items.map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === value}
          aria-label={`${i} din 5`}
          onClick={() => onChange(i === value ? 0 : i)}
        >
          <Cherry filled={i <= value} />
        </button>
      ))}
    </div>
  );
}

function Cherry({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 20 20" class={filled ? 'on' : 'off'} aria-hidden="true">
      <ellipse cx="10" cy="11" rx="7" ry="7.6" />
      <path d="M10 4.2c-1.6 2.4-1.6 9.4 0 13.6" fill="none" />
      <path d="M10 3.6c.6-1.4 1.8-2.2 3.2-2.4" fill="none" />
    </svg>
  );
}

/** Rețeta pe un rând: doza → yield, raport, timp, râșniță. */
export function Recipe({ brew, method, grinderLabel }: { brew: Brew; method?: Method; grinderLabel?: string }) {
  const type = method?.type ?? 'other';
  const info = methodInfo(type);
  const out = type === 'espresso' ? brew.yield : info.water ? brew.water ?? brew.yield : brew.yield;
  const r = ratio(brew, type);
  return (
    <div class="recipe">
      {brew.dose != null && (
        <span class="r-main">
          <b>{fmtNum(brew.dose)}</b>
          <small>g</small>
          {out != null && (
            <>
              <span class="r-arrow" aria-label="la">→</span>
              <b>{fmtNum(out)}</b>
              <small>g</small>
            </>
          )}
        </span>
      )}
      {brew.time != null && (
        <span class="r-item">
          <b>{formatTime(brew.time).replace(' s', '')}</b>
          {brew.time < 60 && <small>s</small>}
        </span>
      )}
      {brew.grind && (
        <span class="r-item grind" title={grinderLabel}>
          <small>râșnire</small>
          <b>{brew.grind}</b>
        </span>
      )}
      {r && <span class="r-ratio">{r}</span>}
    </div>
  );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ComponentChildren; wide?: boolean }) {
  return (
    <label class={`field${wide ? ' wide' : ''}`}>
      <span class="field-label">
        {label}
        {hint && <span class="field-hint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** Câmp numeric cu butoane − / + mari, bune pentru o mână ocupată. */
export function Stepper({
  value, onInput, step = 1, unit, inputMode = 'decimal', label, placeholder, wrap,
}: {
  value: string;
  onInput: (v: string) => void;
  step?: number;
  /** Pe un cadran care se rotește: după wrap − pas vine iar 0. */
  wrap?: number;
  unit?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
  label: string;
  placeholder?: string;
}) {
  const bump = (dir: 1 | -1) => {
    const n = Number(value.replace(',', '.'));
    const base = value.trim() === '' || Number.isNaN(n) ? Number(placeholder ?? 0) || 0 : n;
    const raw = base + dir * step;
    const next = Math.round((wrap ? ((raw % wrap) + wrap) % wrap : Math.max(0, raw)) * 100) / 100;
    onInput(String(next));
  };
  return (
    <div class="stepper">
      <button type="button" onClick={() => bump(-1)} aria-label={`Scade ${label}`}>−</button>
      <div class="stepper-input">
        <input
          type="text"
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          aria-label={label}
          onInput={(e) => onInput((e.target as HTMLInputElement).value)}
        />
        {unit && <span class="unit">{unit}</span>}
      </div>
      <button type="button" onClick={() => bump(1)} aria-label={`Crește ${label}`}>+</button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <p class="empty-title">{title}</p>
      {children}
    </div>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ComponentChildren }) {
  return (
    <button type="button" class={`chip${active ? ' active' : ''}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

const PROCESS_TONE: [RegExp, string][] = [
  [/anaerob|carbonic|experimental|ferment|infus/i, 'experimental'],
  [/honey/i, 'honey'],
  [/natural/i, 'natural'],
  [/wash|hulled/i, 'washed'],
];

export function ProcessTag({ process }: { process: string }) {
  if (!process) return null;
  const tone = PROCESS_TONE.find(([re]) => re.test(process))?.[1] ?? 'other';
  return <span class={`process ${tone}`}>{process}</span>;
}

/** Durată în două căsuțe, minute și secunde, ca să meargă cu tastatura numerică (fără „:").
 *  `value` și `onChange` folosesc secunde ca text ("150"); se acceptă și "2:30" la intrare. */
export function DurationInput({ value, onChange, label = 'Durată' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const split = (v: string): [string, string] => {
    const t = parseTime(v);
    if (t == null) return ['', ''];
    const m = Math.floor(t / 60);
    return [m ? String(m) : '', String(t % 60)];
  };
  const [[min, sec], setParts] = useState<[string, string]>(() => split(value));
  const total = (m: string, s: string): number | null => {
    if (m.trim() === '' && s.trim() === '') return null;
    return (Number(m) || 0) * 60 + (Number(s) || 0);
  };

  // Valoarea se poate schimba din afară (cronometru, „Folosește", altă metodă).
  // Înainte de desenare, ca să nu apară un cadru cu valoarea veche.
  useLayoutEffect(() => {
    if (parseTime(value) !== total(min, sec)) setParts(split(value));
  }, [value]);

  const update = (m: string, s: string) => {
    const clean = (x: string) => x.replace(/\D/g, '').slice(0, 3);
    const [cm, cs] = [clean(m), clean(s)];
    setParts([cm, cs]);
    const t = total(cm, cs);
    onChange(t == null ? '' : String(t));
  };

  return (
    <div class="duration" role="group" aria-label={label}>
      <label>
        <input type="text" inputMode="numeric" pattern="[0-9]*" value={min} placeholder="0" aria-label="Minute"
          onInput={(e) => update((e.target as HTMLInputElement).value, sec)} />
        <span>min</span>
      </label>
      <label>
        <input type="text" inputMode="numeric" pattern="[0-9]*" value={sec} placeholder="0" aria-label="Secunde"
          onInput={(e) => update(min, (e.target as HTMLInputElement).value)}
          onBlur={() => Number(sec) >= 60 && setParts(split(String(total(min, sec))))} />
        <span>s</span>
      </label>
    </div>
  );
}

/** Câmp de căutare cu buton de golire. */
export function SearchBox({ value, onInput, label, placeholder }: { value: string; onInput: (v: string) => void; label: string; placeholder: string }) {
  return (
    <div class="search" role="search">
      <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5 20 20" />
      </svg>
      <input type="search" value={value} aria-label={label} placeholder={placeholder} enterKeyHint="search"
        onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
      {value && (
        <button type="button" class="search-clear" aria-label="Golește căutarea" onClick={() => onInput('')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}
    </div>
  );
}

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Dial } from '../../types';
import { wrapDial } from '../../dial';

const PX = 64; // pixeli de la un număr la următorul
const H = 78;

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Gradația butonului râșniței, desfăcută într-o bandă: o tragi stânga–dreapta cum rotești butonul,
 * iar gradul e numărul de sub reper. Numerele cresc spre dreapta, ca sus pe buton; banda trece de
 * la ultimul număr iar la 0. Cu tastatura, săgețile mută reperul cu o diviziune, Page Up/Down cu un număr.
 */
export function DialTape({ value, onInput, dial, higherIsFiner }: {
  value: string;
  onInput: (v: string) => void;
  dial: Dial;
  higherIsFiner?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth || 320);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const unit = 1 / dial.divisions;
  const parsed = Number(value.replace(',', '.'));
  const has = value.trim() !== '' && Number.isFinite(parsed);
  const cur = has ? wrapDial(parsed, dial) : 0;
  const snap = (x: number) => wrapDial(Math.round(x / unit) * unit, dial);

  // În timpul tragerii, banda urmează degetul; gradul se rotunjește la diviziune.
  const [live, setLive] = useState<number | null>(null);
  const grab = useRef<{ id: number; x: number; from: number; moved: boolean } | null>(null);
  const pos = live ?? cur;

  const set = (x: number) => {
    const next = snap(x);
    if (!has || next !== cur) onInput(fmt(next));
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    grab.current = { id: e.pointerId, x: e.clientX, from: pos, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) < 4) return;
    g.moved = true;
    // Trasă spre dreapta, banda aduce sub reper numerele din stânga (mai mici).
    const raw = g.from - dx / PX;
    setLive(raw);
    set(raw);
  };
  const up = (e: PointerEvent) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    setLive(null);
    // O atingere fără tragere alege diviziunea atinsă.
    if (!g.moved && e.type === 'pointerup') {
      const r = box.current?.getBoundingClientRect();
      if (r) set(g.from + (e.clientX - r.left - r.width / 2) / PX);
    }
  };

  const key = (e: KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowRight: unit, ArrowUp: unit, ArrowLeft: -unit, ArrowDown: -unit, PageUp: 1, PageDown: -1 };
    if (e.key in steps) set(cur + steps[e.key]);
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(dial.count - unit);
    else return;
    e.preventDefault();
  };

  // Doar diviziunile care se văd (plus una de fiecare parte).
  const mid = width / 2;
  const span = mid / PX + 1;
  const first = Math.floor((pos - span) / unit);
  const last = Math.ceil((pos + span) / unit);
  const ticks = [];
  for (let k = first; k <= last; k++) {
    const x = mid + (k * unit - pos) * PX;
    const major = ((k % dial.divisions) + dial.divisions) % dial.divisions === 0;
    const n = (((Math.round(k * unit) % dial.count) + dial.count) % dial.count);
    ticks.push(
      <g key={k}>
        <line class={major ? 'major' : ''} x1={x} x2={x} y1={14} y2={major ? 42 : 27} />
        {major && <text x={x} y={64}>{n}</text>}
      </g>,
    );
  }

  const coarse = higherIsFiner ? 'right' : 'left';
  return (
    <div class="dial">
      <div class="dial-dir" aria-hidden="true">
        <span>{coarse === 'left' ? '← Mai grosier' : '← Mai fin'}</span>
        <span>{coarse === 'left' ? 'Mai fin →' : 'Mai grosier →'}</span>
      </div>
      <div
        ref={box}
        class={`dial-tape${has ? '' : ' unset'}`}
        role="slider"
        tabIndex={0}
        aria-label="Cadranul râșniței"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={dial.count - unit}
        aria-valuenow={cur}
        aria-valuetext={has ? String(cur).replace('.', ',') : 'nesetat'}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden="true">
          {ticks}
          <path class="dial-mark" d={`M${mid - 7} 0 H${mid + 7} L${mid} 10 Z`} />
          <line class="dial-mark" x1={mid} x2={mid} y1={8} y2={46} />
        </svg>
      </div>
    </div>
  );
}

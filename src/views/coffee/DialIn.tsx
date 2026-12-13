import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Brew, Grinder, MethodType } from '../../types';
import { methodInfo } from '../../methods';
import { ageText, roastAge } from '../../stats';
import { fmtNum, formatTime, shortDate } from '../../util';

/**
 * Cum ai reglat o cafea pe o metodă: râșnirea, timpul și nota, de la un preparat la altul.
 * Trei grafice mici aliniate pe aceleași preparate (nu o axă dublă), fiecare cu scara lui.
 * Atingerea (sau săgețile) alege un preparat; tabelul arată aceleași valori fără grafic.
 */

const PAD_L = 40; // cifrele axei
const PAD_R = 48; // ultima valoare, scrisă la capăt
const PLOT_H = 56;
const PAD_Y = 8;

interface Row {
  key: string;
  title: string;
  values: (number | null)[];
  fmt: (n: number) => string;
  domain?: [number, number];
}

/** Treapta de râșnire ca număr („24”, „2.5”); altfel null (ex. „mediu-fin”). */
const grindNumber = (g: string) => {
  const t = g.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || 320);
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function DialIn({ brews, grinders, type, roastDate, bestId }: {
  brews: Brew[]; // cele mai noi primele, ca în istoric
  grinders: Grinder[];
  type: MethodType;
  roastDate: string;
  bestId?: string;
}) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const pts = [...brews].reverse(); // de la primul la ultimul
  const n = pts.length;
  // Treptele se compară doar pe aceeași râșniță: cea de la ultimul preparat.
  const grinder = grinders.find((g) => g.id === brews[0]?.grinderId);
  const grindTitle = `Râșnire${grinder ? `, ${grinder.name}${grinder.scale ? ` (${grinder.scale})` : ''}` : ''}`;
  const rows: Row[] = [
    { key: 'grind', title: grindTitle, values: pts.map((b) => (b.grinderId === brews[0]?.grinderId ? grindNumber(b.grind) : null)), fmt: fmtNum },
    { key: 'time', title: methodInfo(type).timeLabel, values: pts.map((b) => b.time), fmt: formatTime },
    { key: 'rating', title: 'Nota', values: pts.map((b) => b.rating || null), fmt: (v: number) => `${v} din 5`, domain: [1, 5] as [number, number] },
  ].filter((r) => r.values.filter((v) => v != null).length >= 2);
  if (rows.length === 0 || n < 2) return null;

  const plotW = Math.max(60, width - PAD_L - PAD_R);
  const x = (i: number) => PAD_L + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const nearest = (px: number) => Math.max(0, Math.min(n - 1, Math.round(((px - PAD_L) / plotW) * (n - 1))));
  const best = bestId ? pts.findIndex((b) => b.id === bestId) : -1;

  const pick = (e: PointerEvent) => {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect();
    setActive(nearest(e.clientX - box.left));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : -1;
      setActive((a) => (a == null ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, a + d))));
    } else if (e.key === 'Escape') setActive(null);
  };

  const sel = active != null ? pts[active] : null;
  const age = (b: Brew) => roastAge(roastDate, b.date);
  const val = (r: Row, i: number) => (r.values[i] == null ? '—' : r.fmt(r.values[i]!));

  return (
    <div class="dialin" ref={ref}>
      <div class="dialin-head">
        <h4 class="dialin-title">Cum ai reglat</h4>
        <button type="button" class="link-btn small" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Arată graficul' : 'Arată tabelul'}</button>
      </div>

      {table ? (
        <div class="dialin-table-wrap">
          <table class="dialin-table">
            <thead>
              <tr>
                <th scope="col">Data</th>
                {roastDate && <th scope="col">Zile</th>}
                {rows.map((r) => <th key={r.key} scope="col">{r.key === 'grind' ? 'Râșnire' : r.title}</th>)}
              </tr>
            </thead>
            <tbody>
              {pts.map((b, i) => (
                <tr key={b.id} class={i === best ? 'top' : ''}>
                  <th scope="row">{shortDate(b.date)}{i === best && <span class="sr-only"> (cea mai bună)</span>}</th>
                  {roastDate && <td>{age(b) ?? '—'}</td>}
                  {rows.map((r) => <td key={r.key}>{val(r, i)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <p class="dialin-readout" aria-live="polite">
            {sel ? (
              <>
                <span>{shortDate(sel.date)}{age(sel) != null && `, ${ageText(age(sel)!)}`}{active === best && ', cea mai bună'}</span>
                {rows.map((r) => (
                  <span key={r.key}><b>{val(r, active!)}</b>{r.key === 'grind' ? ` ${grinder?.scale || 'la râșniță'}` : ''}</span>
                ))}
              </>
            ) : (
              <span class="muted">Atinge graficul ca să vezi un preparat.</span>
            )}
          </p>
          <div
            class="dialin-plots"
            tabIndex={0}
            role="group"
            aria-label={`Reglarea pe ${n} preparate. Săgețile stânga și dreapta trec de la un preparat la altul.`}
            onKeyDown={onKey}
            onBlur={() => setActive(null)}
          >
            {rows.map((r) => {
              const vs = r.values.filter((v): v is number => v != null);
              let [lo, hi] = r.domain ?? [Math.min(...vs), Math.max(...vs)];
              if (lo === hi) {
                lo -= 1;
                hi += 1;
              }
              const y = (v: number) => PAD_Y + PLOT_H - ((v - lo) / (hi - lo)) * PLOT_H;
              const idx = r.values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
              const d = idx.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.values[i]!).toFixed(1)}`).join(' ');
              const last = idx[idx.length - 1];
              const first = r.values[idx[0]]!;
              const end = r.values[last]!;
              const h = PLOT_H + PAD_Y * 2;
              return (
                <div class="dialin-row" key={r.key}>
                  <span class="dialin-row-title">{r.title}</span>
                  <svg width={width} height={h} role="img" aria-label={`${r.title}: de la ${r.fmt(first)} la ${r.fmt(end)}`}
                    onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
                    <line class="grid" x1={PAD_L} x2={PAD_L + plotW} y1={y(hi)} y2={y(hi)} />
                    <line class="grid" x1={PAD_L} x2={PAD_L + plotW} y1={y(lo)} y2={y(lo)} />
                    <text class="tick" x={PAD_L - 6} y={y(hi) + 4} text-anchor="end">{r.fmt(hi).replace(' din 5', '')}</text>
                    <text class="tick" x={PAD_L - 6} y={y(lo) + 4} text-anchor="end">{r.fmt(lo).replace(' din 5', '')}</text>
                    {active != null && <line class="crosshair" x1={x(active)} x2={x(active)} y1={PAD_Y - 4} y2={PAD_Y + PLOT_H + 4} />}
                    <path class="series" d={d} />
                    {idx.map((i) => (
                      <circle key={i} class={`dot${i === best ? ' best' : ''}${i === active ? ' on' : ''}`} cx={x(i)} cy={y(r.values[i]!)} r={i === active || i === best ? 5 : 4} />
                    ))}
                    <text class="end" x={x(last) + 9} y={y(end) + 4}>{r.fmt(end).replace(' din 5', '')}</text>
                    <rect class="hit" x={0} y={0} width={width} height={h} />
                  </svg>
                </div>
              );
            })}
            <div class="dialin-axis" style={{ paddingLeft: `${PAD_L}px`, paddingRight: `${PAD_R}px` }}>
              <span>{shortDate(pts[0].date)}</span>
              <span>{n} preparate</span>
              <span>{shortDate(pts[n - 1].date)}</span>
            </div>
          </div>
          {best >= 0 && <p class="small muted dialin-legend"><span class="dot-key" aria-hidden="true" /> cea mai bună notă</p>}
        </>
      )}
    </div>
  );
}

import { deNum } from '../../util';
import type { AgeRow } from '../../stats';

const avgText = (n: number) => n.toFixed(1).replace('.', ',');

/** Nota medie pe vârsta cafelei: un rând pe perioadă, cu bară și cifră; cea mai bună e scrisă, nu doar colorată. */
export function AgeRatings({ rows, title }: { rows: AgeRow[]; title: string }) {
  const best = rows.reduce((a, b) => (b.avg > a.avg || (b.avg === a.avg && b.count > a.count) ? b : a));
  return (
    <section class="age-ratings">
      <h3 class="age-title">{title}</h3>
      <ul class="meter-list">
        {rows.map((r) => (
          <li key={r.label} class={r === best ? 'top' : ''}>
            <span class="ml-name">
              {r.label}
              {r === best && <span class="ml-best"> · cea mai bună</span>}
            </span>
            <span class="ml-bar" aria-hidden="true"><span style={{ width: `${(r.avg / 5) * 100}%` }} /></span>
            <span class="ml-val">
              <span aria-hidden="true">{avgText(r.avg)}<span class="ml-n"> ({r.count})</span></span>
              <span class="sr-only">nota medie {avgText(r.avg)} din 5, {r.count === 1 ? 'un preparat' : `${deNum(r.count)} preparate`}</span>
            </span>
          </li>
        ))}
      </ul>
      <p class="small muted">Nota medie, după câte zile trecuseră de la prăjire în ziua preparatului. În paranteză, câte preparate.</p>
    </section>
  );
}

import { motion } from 'motion/react';
import { cn } from '../../../components/ui/cn';
import { spring } from '../../../design/motion';
import { energy, mmiColor } from './science';

const RUNGS = [4, 5, 6, 7, 8, 9] as const;
const BOX = 200;

/**
 * Nested squares with true area ratios: the big square is your earthquake,
 * the next is one magnitude smaller (1/32 of the energy), the speck is two
 * smaller (1/1,000).
 */
export function EnergyLadder({
  magnitude,
  onMagnitude,
}: {
  magnitude: number;
  onMagnitude: (m: number) => void;
}) {
  const m = Math.round(magnitude * 10) / 10;
  const squares = [0, 1, 2].map((k) => ({
    k,
    m: Math.round((m - k) * 10) / 10,
    side: BOX * Math.sqrt(1 / energy.ratio(m, m - k)),
  }));
  const familiar = energy.familiar(m);

  return (
    <section
      aria-labelledby="mi-energy"
      className="grid gap-5 rounded-xl bg-surface-raised p-4 shadow-hairline sm:grid-cols-[auto_1fr] sm:p-5"
    >
      <div className="flex items-end gap-4">
        <svg
          viewBox={`0 0 ${BOX} ${BOX}`}
          className="size-36 shrink-0 sm:size-44"
          role="img"
          aria-label={`Energy compared by area: magnitude ${squares[0]!.m.toFixed(1)} is the large square, magnitude ${squares[1]!.m.toFixed(1)} is a square 1/32 its area, and magnitude ${squares[2]!.m.toFixed(1)} is a speck 1/1,000 its area.`}
        >
          {squares.map((s) => (
            <motion.rect
              key={s.k}
              x={0}
              initial={false}
              animate={{ y: BOX - s.side, width: s.side, height: s.side }}
              transition={spring.soft}
              rx={s.k === 0 ? 10 : 3}
              fill={mmiColor(s.k === 0 ? 7 : s.k === 1 ? 9 : 10)}
              fillOpacity={s.k === 0 ? 0.22 : 0.9}
              stroke={mmiColor(7)}
              strokeOpacity={s.k === 0 ? 0.7 : 0}
              strokeWidth={s.k === 0 ? 2 : 0}
            />
          ))}
        </svg>
        <ul className="flex flex-col gap-2 pb-1 text-xs text-ink-3 sm:hidden">
          <LadderKey m={squares[0]!.m} note="this quake" />
          <LadderKey m={squares[1]!.m} note="1/32 of the energy" />
          <LadderKey m={squares[2]!.m} note="1/1,000" />
        </ul>
      </div>

      <div className="min-w-0">
        <p className="label">Energy ladder</p>
        <h3 id="mi-energy" className="mt-1 text-lg font-semibold tracking-tight text-ink">
          Each whole step is about 32 times the energy
        </h3>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-2">
          A magnitude <span className="num">{m.toFixed(1)}</span> releases about 32 times the energy
          of a <span className="num">{(m - 1).toFixed(1)}</span> and about 1,000 times the energy of
          a <span className="num">{(m - 2).toFixed(1)}</span>. The squares are drawn to true area.
          The shaking does not grow that fast: each step makes the waves on a seismogram about 10
          times taller.
        </p>
        <ul className="mt-3 hidden gap-5 text-xs text-ink-3 sm:flex">
          <LadderKey m={squares[0]!.m} note="this quake" />
          <LadderKey m={squares[1]!.m} note="1/32 of the energy" />
          <LadderKey m={squares[2]!.m} note="1/1,000, the speck" />
        </ul>
        <p className="mt-3 text-sm text-ink-2">
          <span className="font-medium text-ink">About {energy.tnt(m)}</span>
          {familiar ? `, ${familiar}.` : '.'}
        </p>
        <div
          className="mt-3 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Jump to a whole magnitude"
        >
          {RUNGS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onMagnitude(r)}
              aria-pressed={Math.abs(m - r) < 0.05}
              className={cn(
                'num duration-fast rounded-md px-2.5 py-1 text-xs font-semibold shadow-hairline transition-colors',
                Math.abs(m - r) < 0.05
                  ? 'bg-active text-ink'
                  : 'text-ink-3 hover:bg-hover hover:text-ink',
              )}
            >
              M{r}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function LadderKey({ m, note }: { m: number; note: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className="num font-semibold text-ink-2">M{m.toFixed(1)}</span>
      <span>{note}</span>
    </li>
  );
}

import { Car, Home, Play, RotateCcw, TreeDeciduous, Truck, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { NumberTicker } from '../../../components/ui/NumberTicker';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import type { ObjectId } from './Scene';
import { DamagePhotos } from './DamagePhotos';
import { Scene3D } from './Scene3D';
import {
  damageFor,
  EF_COLORS,
  EF_LEVELS,
  levelFor,
  RATED_TORNADOES_2007_2025,
  SURVEY_NOTES,
  violentShares,
  windRange,
  YEARS_COUNTED,
  type EfRating,
} from './science';

const STEPS: Step<EfRating>[] = EF_LEVELS.map((l) => ({
  value: l.rating,
  label: l.rating,
  caption: l.mphMax ? `${l.mphMin} to ${l.mphMax}` : '201+',
  color: EF_COLORS[l.index]!,
}));

const OBJECTS: Array<{ id: ObjectId; label: string; icon: ReactNode }> = [
  { id: 'house', label: 'Frame house', icon: <Home className="size-4" /> },
  { id: 'mobileHome', label: 'Mobile home', icon: <Truck className="size-4" /> },
  { id: 'tree', label: 'Hardwood tree', icon: <TreeDeciduous className="size-4" /> },
  { id: 'car', label: 'Car', icon: <Car className="size-4" /> },
  { id: 'pole', label: 'Power pole', icon: <Zap className="size-4" /> },
];

const WARNING_COPY: Record<'weak' | 'strong' | 'violent', string> = {
  weak: 'A standard tornado warning. Most warnings are for weak tornadoes like this, but any tornado can kill, so the advice is the same: take shelter.',
  strong:
    'When radar or spotters confirm a strong tornado, a warning can carry the "considerable" damage tag, also called a Particularly Dangerous Situation.',
  violent:
    'The "catastrophic" tag, a Tornado Emergency, is reserved for a confirmed violent tornado heading into a populated area.',
};

export default function EfScaleModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [rating, setRating] = useState<EfRating>(levelFor(focus).rating);
  const [passKey, setPassKey] = useState(() => (reduced ? 0 : 1));
  const [passing, setPassing] = useState(!reduced);
  const [highlight, setHighlight] = useState<ObjectId | null>(null);
  const level = levelFor(rating);
  const damage = damageFor(level.index);
  const color = EF_COLORS[level.index]!;
  const violent = violentShares();

  const replay = () => {
    setPassKey((k) => k + 1);
    setPassing(true);
  };
  // Each new rating replays the pass on an intact block.
  const changeRating = (r: EfRating) => {
    setRating(r);
    if (!reduced) replay();
  };

  const sceneLabel = `${rating} tornado. ${OBJECTS.map((o) => `${o.label}: ${SURVEY_NOTES[o.id][damage[o.id]]}`).join(' ')}`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        Nobody can measure the wind inside a tornado as it hits a town. Instead, after the storm,
        survey teams walk the path and read the damage. A roof here, a snapped tree there: each one
        tells them roughly how fast the wind must have been. Drag the scale and watch what each
        rating does to the same block.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <Stage
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between">
                  <span
                    className="num rounded-lg px-2.5 py-1 text-md font-semibold text-[#0b0714] shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]"
                    style={{ background: color }}
                  >
                    {rating}
                  </span>
                  <AnimatePresence>
                    {passing && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="rounded-full bg-black/40 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur"
                      >
                        Tornado passing
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <div className="pointer-events-auto flex justify-start">
                  <button
                    type="button"
                    onClick={replay}
                    disabled={passing || reduced}
                    className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-40"
                  >
                    {passKey >= 1 ? (
                      <RotateCcw className="size-4" aria-hidden />
                    ) : (
                      <Play className="size-4" aria-hidden />
                    )}
                    {reduced
                      ? 'Animation off (reduced motion)'
                      : passKey >= 1
                        ? 'Run it again'
                        : 'Watch it pass'}
                  </button>
                </div>
              </div>
            }
          >
            <Scene3D
              rating={level.index}
              damage={damage}
              passKey={passKey}
              reducedMotion={reduced}
              highlight={highlight}
              onPassEnd={() => setPassing(false)}
            />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={rating}
            onChange={changeRating}
            label="Enhanced Fujita rating"
            className="mt-4"
          />
          <p className="mt-1 text-center text-2xs text-ink-3">Estimated 3 second gusts, mph</p>
        </div>

        <aside className="flex flex-col gap-5">
          <div>
            <AnimatePresence mode="wait">
              <motion.div
                key={rating}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.25, ease: ease.outExpo }}
              >
                <p className="text-sm font-medium" style={{ color }}>
                  {level.strength === 'weak'
                    ? 'Weak'
                    : level.strength === 'strong'
                      ? 'Strong'
                      : 'Violent'}{' '}
                  tornado
                </p>
                <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
                  {level.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{level.summary}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Readout label="Estimated gusts" value={windRange(level)} unit="mph" size="md" />
            <Readout label="In km/h" value={windRange(level, 'kmh')} unit="km/h" size="md" />
          </div>

          {level.index === 3 && (
            <Fact title="See the room still standing?" tone="accent">
              In many EF3 homes a small interior room survives. That is the reason behind the
              shelter advice: get to an interior room on the lowest floor, away from windows, so the
              most walls stand between you and the wind.
            </Fact>
          )}
          <div>
            <p className="label">What surveyors see</p>
            <ul className="mt-2 flex flex-col">
              {OBJECTS.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onPointerEnter={() => setHighlight(o.id)}
                    onPointerLeave={() => setHighlight(null)}
                    onFocus={() => setHighlight(o.id)}
                    onBlur={() => setHighlight(null)}
                    className={cn(
                      'duration-fast flex w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors',
                      highlight === o.id ? 'bg-hover' : 'hover:bg-hover',
                    )}
                  >
                    <span className="mt-0.5 text-ink-3">{o.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{o.label}</span>
                      <span className="block text-xs text-ink-3">
                        {SURVEY_NOTES[o.id][damage[o.id]]}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <DamagePhotos rating={rating} color={color} />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_1fr]">
        <Fact title="How often">
          <p>
            <span className="num text-xl font-semibold text-ink">
              <NumberTicker
                value={level.share}
                format={(n) => (n < 1 ? n.toFixed(2) : n.toFixed(1))}
              />
              %
            </span>{' '}
            of US tornadoes from 2007 to 2025 were rated {rating}:{' '}
            <span className="num">{level.count.toLocaleString('en-US')}</span> of{' '}
            <span className="num">{RATED_TORNADOES_2007_2025.toLocaleString('en-US')}</span>, about{' '}
            <span className="num">
              {Math.max(1, Math.round(level.count / YEARS_COUNTED)).toLocaleString('en-US')}
            </span>{' '}
            a year.
          </p>
          {level.example && <p className="mt-2 text-xs text-ink-3">{level.example}</p>}
        </Fact>

        <Fact title="Rare, but responsible for most deaths">
          <ShareChart selected={level.index} />
          <p className="mt-2 text-xs text-ink-3">
            EF4 and EF5 tornadoes were <span className="num">{violent.share.toFixed(2)}%</span> of
            tornadoes but caused <span className="num">{Math.round(violent.deathShare)}%</span> of
            tornado deaths.
          </p>
        </Fact>

        <Fact title="In warnings and forecasts">
          <p>{WARNING_COPY[level.strength]}</p>
          <p className="mt-2 text-xs text-ink-3">
            Since March 2026 the Storm Prediction Center also draws Conditional Intensity Groups. In
            a CIG2 area, about 30% of tornadoes that form have been EF2 or stronger, compared with
            7% outside any group.
          </p>
        </Fact>
      </div>

      <Fact title="Why the wind speeds are estimates" tone="accent">
        The EF scale is a damage scale. Surveyors match what they find against 28 damage indicators
        (from barns and houses to schools, towers, and trees), each with degrees of damage tied to a
        likely wind speed. A strong tornado that crosses only open fields can be rated low simply
        because there was little to damage.
      </Fact>
    </div>
  );
}

/** Share of tornadoes vs share of deaths by rating. Same unit (%), one shared scale. */
function ShareChart({ selected }: { selected: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = 55;
  const active = hover ?? selected;
  return (
    <div className="mt-1">
      <div className="mb-2 flex items-center gap-4 text-2xs text-ink-3" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-ink-3" /> Share of tornadoes
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-status-critical" /> Share of deaths
        </span>
      </div>
      <table className="w-full border-separate border-spacing-y-1 text-xs">
        <caption className="sr-only">
          Share of US tornadoes and of tornado deaths by EF rating, 2007 to 2025
        </caption>
        <tbody>
          {EF_LEVELS.map((l) => (
            <tr
              key={l.rating}
              onPointerEnter={() => setHover(l.index)}
              onPointerLeave={() => setHover(null)}
              className={cn('duration-fast transition-opacity', active !== l.index && 'opacity-55')}
            >
              <th scope="row" className="num w-9 pr-2 text-left font-semibold text-ink-2">
                {l.rating}
              </th>
              <td className="py-0.5">
                <div className="flex flex-col gap-[3px]">
                  <Bar value={l.share} max={max} className="bg-ink-3" />
                  <Bar value={l.deathShare} max={max} className="bg-status-critical" />
                </div>
              </td>
              <td className="num w-24 pl-2 text-right text-ink-3">
                <span className="text-ink-2">
                  {l.share < 1 ? l.share.toFixed(2) : l.share.toFixed(1)}%
                </span>
                {' · '}
                <span className="text-ink">{l.deathShare.toFixed(1)}%</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bar({ value, max, className }: { value: number; max: number; className: string }) {
  return (
    <span className="block h-1.5 rounded-full bg-active">
      <motion.span
        className={cn('block h-full rounded-full', className)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(1.5, (value / max) * 100)}%` }}
        transition={{ duration: 0.8, ease: ease.outExpo }}
      />
    </span>
  );
}

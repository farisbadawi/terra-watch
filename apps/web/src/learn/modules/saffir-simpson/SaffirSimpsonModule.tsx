import { House, Sailboat, TreePalm, UtilityPole, Waves, Wind } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { Slider } from '../../../components/ui/Slider';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene } from './Scene';
import {
  damageFor,
  DEATHS_BY_CAUSE,
  DEATHS_PERIOD,
  levelFor,
  STORM_COLORS,
  STORM_LEVELS,
  SURGE_MAX_FT,
  surgeNote,
  UPDATE_2024,
  waterShare,
  windRange,
  type StormClass,
} from './science';

const STEPS: Step<StormClass>[] = STORM_LEVELS.map((l) => ({
  value: l.id,
  label: l.short,
  caption:
    l.mphMin == null
      ? `up to ${l.mphMax}`
      : l.mphMax == null
        ? `${l.mphMin}+`
        : `${l.mphMin} to ${l.mphMax}`,
  color: STORM_COLORS[l.index]!,
}));

const HOUSE_NOTES = [
  'The house rides it out with no wind damage.',
  'The house rides it out with no wind damage.',
  'Shingles, siding, and the gutter are torn loose.',
  'Major roof and siding damage.',
  'Roof decking and the gable end are ripped away.',
  'Most of the roof structure and a wall are gone.',
  'Total roof failure and wall collapse.',
];

const TREE_NOTES = [
  'Palms and the oak bend in the wind.',
  'Palms and the oak bend in the wind.',
  'A large branch snaps off the oak.',
  'The shallowly rooted oak is uprooted.',
  'The oak is down and a palm snaps.',
  'Most trees are snapped or uprooted.',
  'Most trees are snapped or uprooted.',
];

const POWER_NOTES = [
  'Lines sway, the power stays on.',
  'Lines sway, the power stays on.',
  'A line is down and the power is out.',
  'All lines are down: near-total power loss.',
  'All lines are down: near-total power loss.',
  'The pole is snapped. Outages last weeks or longer.',
  'The pole is snapped. Outages last weeks or longer.',
];

function initialState(focus: string | undefined): { storm: StormClass; surge: number } {
  const f = focus?.trim().toLowerCase();
  if (f === 'surge' || f === 'storm-surge') return { storm: '1', surge: 9 };
  return { storm: levelFor(focus).id, surge: 0 };
}

export default function SaffirSimpsonModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [initial] = useState(() => initialState(focus));
  const [storm, setStorm] = useState<StormClass>(initial.storm);
  const [surge, setSurge] = useState(initial.surge);
  const level = levelFor(storm);
  const damage = damageFor(level.index);
  const color = STORM_COLORS[level.index]!;
  const note = surgeNote(surge);

  const sceneLabel = `${level.name}, maximum sustained winds ${windRange(level)} mph, blowing onshore. ${HOUSE_NOTES[level.index]} ${
    damage.outage ? 'The power is out.' : 'The lights are still on.'
  } ${surge > 0 ? `Storm surge: ${surge} feet of water above the ground around the house.` : 'No storm surge.'}`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        The number on a hurricane, from 1 to 5, measures one thing: its strongest sustained wind.
        Drag the scale to see what each category&apos;s wind does to the same stretch of coast. Then
        raise the storm surge. The category leaves it out, yet water, not wind, causes most
        hurricane deaths.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          <Stage
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="num rounded-lg px-2.5 py-1 text-md font-semibold text-[#04161a] shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]"
                      style={{ background: color }}
                    >
                      {level.index >= 2 ? `Category ${level.id}` : level.name}
                    </span>
                    {level.major && (
                      <span className="rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur">
                        Major
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium text-white/90 backdrop-blur">
                    <Wind className="size-3.5" aria-hidden />
                    <span className="num">{windRange(level)} mph</span>
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <AnimatePresence>
                    {surge > 0 && (
                      <motion.span
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-hazard-flood/25 px-2.5 py-1 text-xs font-medium text-white shadow-[inset_0_0_0_1px_rgb(91_177_254/0.45)] backdrop-blur"
                      >
                        <Waves className="size-3.5" aria-hidden />
                        Storm surge <span className="num">{surge} ft</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            }
          >
            <Scene
              index={level.index}
              windMph={level.sceneMph}
              damage={damage}
              surgeFt={surge}
              reducedMotion={reduced}
            />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={storm}
            onChange={setStorm}
            label="Storm strength on the Saffir-Simpson scale"
            className="mt-4"
          />
          <p className="mt-1 text-center text-2xs text-ink-3">
            Maximum sustained wind, 1 minute average, mph
          </p>

          <section
            aria-labelledby="ss-surge"
            className="mt-5 rounded-xl bg-surface-raised p-4 shadow-hairline"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 id="ss-surge" className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Waves className="size-4 text-hazard-flood" aria-hidden /> Storm surge
              </h3>
              <p className="text-xs text-ink-3">
                A separate dial: the category does not include it
              </p>
            </div>
            <Slider
              label="Water above ground"
              value={surge}
              min={0}
              max={SURGE_MAX_FT}
              step={1}
              onChange={setSurge}
              format={(v) => `${v} ft`}
              className="mt-3"
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={note.title}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.22, ease: ease.outExpo }}
                className="mt-3"
              >
                <p className="text-sm font-medium text-ink">{note.title}</p>
                <p className="mt-0.5 text-sm text-ink-2">{note.body}</p>
              </motion.div>
            </AnimatePresence>
          </section>
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={storm}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="text-sm font-medium" style={{ color }}>
                {level.major
                  ? 'Major hurricane'
                  : level.index >= 2
                    ? 'Hurricane'
                    : 'Below hurricane strength'}
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{level.name}</h3>
              <p className="mt-2 text-sm font-medium text-ink-2">{level.headline}</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {level.damage.map((d) => (
                  <li key={d} className="flex gap-2.5 text-sm leading-relaxed text-ink-2">
                    <span
                      aria-hidden
                      className="mt-[0.55em] size-1.5 shrink-0 rounded-full"
                      style={{ background: color }}
                    />
                    {d}
                  </li>
                ))}
              </ul>
              {level.index >= 2 && (
                <p className="mt-2 text-2xs text-ink-3">
                  Damage text: NOAA National Hurricane Center.
                </p>
              )}
            </motion.div>
          </AnimatePresence>
          <div className="grid grid-cols-3 gap-3">
            <Readout label="Sustained" value={windRange(level)} unit="mph" size="md" />
            <Readout label="In knots" value={windRange(level, 'kt')} unit="kt" size="md" />
            <Readout label="In km/h" value={windRange(level, 'kmh')} unit="km/h" size="md" />
          </div>
          <div>
            <p className="label">In this scene</p>
            <ul className="mt-2 flex flex-col">
              {[
                {
                  icon: <House className="size-4" />,
                  label: 'Frame house',
                  note: HOUSE_NOTES[level.index]!,
                },
                {
                  icon: <TreePalm className="size-4" />,
                  label: 'Trees',
                  note: TREE_NOTES[level.index]!,
                },
                {
                  icon: <UtilityPole className="size-4" />,
                  label: 'Power',
                  note: POWER_NOTES[level.index]!,
                },
                {
                  icon: <Sailboat className="size-4" />,
                  label: 'Boats',
                  note:
                    surge > 0
                      ? `The surge lifts them ${surge} ft over the land and carries them inland.`
                      : 'Riding out the waves at the dock.',
                },
              ].map((row) => (
                <li key={row.label} className="flex items-start gap-3 px-2 py-2">
                  <span className="mt-0.5 text-ink-3" aria-hidden>
                    {row.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{row.label}</span>
                    <span className="block text-xs text-ink-3">{row.note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Fact title="What the number leaves out" tone="accent">
            The scale rates wind only. NHC is explicit that it does not account for storm surge,
            rainfall flooding, or tornadoes, and that hurricanes of every category can produce all
            three.
          </Fact>
        </aside>
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr]">
        <Fact title="What actually kills in hurricanes">
          <DeathsChart highlight={surge > 0 ? 'surge' : 'wind'} />
          <p className="mt-2 text-xs text-ink-3">
            U.S. deaths caused directly by Atlantic tropical cyclones, {DEATHS_PERIOD}. About{' '}
            <span className="num">{Math.round(waterShare() / 10) * 10}%</span> involved water. An
            update through 2024 finds rain flooding now leads, at{' '}
            <span className="num">{UPDATE_2024.freshwater}%</span>, ahead of surge at{' '}
            <span className="num">{UPDATE_2024.surge}%</span>.
          </p>
        </Fact>
        <Fact title="The deadliest storms are not always the strongest">
          <p>
            Of the <span className="num">10</span> deadliest U.S. tropical cyclones from 1963 to
            2012, only <span className="num">3</span> were major hurricanes.{' '}
            <span className="num">6</span> were tropical storms or Category 1 hurricanes. A weak
            wind rating is no reason to stay in a surge zone.
          </p>
        </Fact>
        <Fact title="Sustained wind, not gusts">
          <p>
            The category comes from the highest wind averaged over one minute, measured 10 m (33
            feet) up with nothing blocking it. Gusts can be stronger still. Category 3 and above,
            winds of <span className="num">111</span> mph or more, are called major hurricanes.
          </p>
        </Fact>
      </div>

      <Fact title="Why surge is so destructive" tone="accent">
        Storm surge is the abnormal rise of the sea driven by a storm, above the predicted tide.
        Water weighs about 1,700 pounds per cubic yard, and waves pound on top of it. Stronger winds
        push more water, but the storm&apos;s size, its forward speed, the angle it hits the coast,
        and the slope of the sea floor all matter too, so the category alone cannot tell you how
        high the water will rise. When a storm threatens, NHC&apos;s Potential Storm Surge Flooding
        Map shows where water could reach more than 1, 3, 6, or 9 feet above ground.
      </Fact>
    </div>
  );
}

/** Share of deaths by cause. One unit (%), one scale; water causes in the flood color. */
function DeathsChart({ highlight }: { highlight: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const active = hover ?? highlight;
  const max = 50;
  return (
    <div className="mt-1">
      <div className="mb-2 flex items-center gap-4 text-2xs text-ink-3" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-hazard-flood" /> Water
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-ink-3" /> Wind and other
        </span>
      </div>
      <table className="w-full border-separate border-spacing-y-1 text-xs">
        <caption className="sr-only">
          Share of U.S. direct deaths from Atlantic tropical cyclones by cause, {DEATHS_PERIOD}
        </caption>
        <tbody>
          {DEATHS_BY_CAUSE.map((c) => (
            <tr
              key={c.id}
              onPointerEnter={() => setHover(c.id)}
              onPointerLeave={() => setHover(null)}
              className={cn('duration-fast transition-opacity', active !== c.id && 'opacity-60')}
            >
              <th scope="row" className="w-36 pr-2 text-left font-medium text-ink-2">
                {c.label}
                {c.id === 'wind' && (
                  <span className="block text-2xs font-normal text-ink-3">
                    what the category measures
                  </span>
                )}
              </th>
              <td className="py-0.5">
                <span className="block h-2 rounded-full bg-active">
                  <motion.span
                    className={cn(
                      'block h-full rounded-full',
                      c.water ? 'bg-hazard-flood' : 'bg-ink-3',
                    )}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(2, (c.share / max) * 100)}%` }}
                    transition={{ duration: 0.8, ease: ease.outExpo }}
                  />
                </span>
              </td>
              <td className="num w-10 pl-2 text-right font-semibold text-ink">{c.share}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

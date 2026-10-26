import { ArrowRight, Car, PersonStanding, Truck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene } from './Scene';
import {
  CAR_NOTES,
  carState,
  DEPTH_COLORS,
  DEPTHS,
  displacedPerFoot,
  NWS,
  parseFocus,
  PERSON_NOTES,
  personState,
  relativePush,
  SMALL_CAR,
  TRUCK_NOTES,
  truckState,
  VEHICLE_DROWNING_SHARE,
  type Current,
} from './science';

type DepthValue = `${number}`;

const STEPS: Step<DepthValue>[] = DEPTHS.map((d, i) => ({
  value: String(d.inches) as DepthValue,
  label: d.label,
  caption: d.inches === 0 ? '0 cm' : `${d.cm} cm`,
  color: DEPTH_COLORS[i]!,
}));

const CURRENT_OPTIONS = [
  { value: 'still', label: 'Still water' },
  { value: 'moving', label: 'Moving water' },
] as const satisfies readonly { value: Current; label: string }[];

const RULES = [
  {
    inches: NWS.knocksOverAdult,
    depth: '6 inches',
    text: 'of fast-moving water can knock over an adult',
  },
  {
    inches: NWS.carriesAwayMostCars,
    depth: '12 inches',
    text: 'of rushing water can carry away most cars',
  },
  {
    inches: NWS.carriesAwayTrucks,
    depth: '2 feet',
    text: 'of rushing water can carry away SUVs and trucks',
  },
] as const;

export default function FloodDepthModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [initial] = useState(() => parseFocus(focus));
  const [depth, setDepth] = useState<DepthValue>(String(initial.inches) as DepthValue);
  const [current, setCurrent] = useState<Current>(initial.current);
  const inches = Number(depth);
  const step = DEPTHS.find((d) => d.inches === inches) ?? DEPTHS[0]!;
  const color = DEPTH_COLORS[DEPTHS.indexOf(step)]!;
  // What happens follows the water: when it rises, people and cars react once it
  // has reached the new depth; when it drops, they react straight away.
  const [settled, setSettled] = useState(() => (reduced ? inches : 0));
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(inches), inches > settled && !reduced ? 1100 : 0);
    return () => window.clearTimeout(id);
  }, [inches, settled, reduced]);
  const person = personState(settled, current);
  const car = carState(settled, current);
  const truck = truckState(settled, current);

  const rows: Array<{ icon: ReactNode; label: string; note: string; danger: boolean }> = [
    {
      icon: <PersonStanding className="size-4" />,
      label: 'Person on foot',
      note: PERSON_NOTES[person](current, inches),
      danger: person === 'swept',
    },
    {
      icon: <Car className="size-4" />,
      label: 'Car',
      note: CAR_NOTES[car](current),
      danger: car === 'swept' || car === 'floating',
    },
    {
      icon: <Truck className="size-4" />,
      label: 'Pickup truck',
      note: TRUCK_NOTES[truck](current),
      danger: truck === 'swept',
    },
  ];

  const sceneLabel =
    inches === 0
      ? 'A dry street at night with a person, a car, and a pickup truck.'
      : `A flooded street with ${step.label} (${step.cm} cm) of ${current} water. ${rows.map((r) => `${r.label}: ${r.note}`).join(' ')}`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        Floodwater rarely looks dangerous. It is often shallow, and you cannot see how fast it is
        moving or what is under it. Raise the water, then switch it from still to moving, and see
        how little it takes to sweep away a person, a car, and even a truck.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          <Stage
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="num rounded-lg px-2.5 py-1 text-md font-semibold text-[#06101c] shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]"
                    style={{ background: color }}
                  >
                    {inches === 0 ? 'Dry' : `${step.label} · ${step.cm} cm`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium text-white/90 backdrop-blur">
                    {current === 'moving' ? (
                      <>
                        Moving water <ArrowRight className="size-3.5" aria-hidden />
                      </>
                    ) : (
                      'Still water'
                    )}
                  </span>
                </div>
                <div className="flex justify-end">
                  <AnimatePresence>
                    {(person === 'swept' || car === 'swept' || truck === 'swept') && (
                      <motion.span
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        className="rounded-full bg-status-critical/85 px-2.5 py-1 text-2xs font-semibold tracking-wide text-white uppercase backdrop-blur"
                      >
                        Swept away
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            }
          >
            <Scene
              inches={inches}
              current={current}
              person={person}
              car={car}
              truck={truck}
              reducedMotion={reduced}
            />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={depth}
            onChange={setDepth}
            label="Water depth over the road"
            className="mt-4"
          />
          <p className="mt-1 text-center text-2xs text-ink-3">Water depth over the road</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <span className="label">The water is</span>
            <SegmentedControl
              value={current}
              options={CURRENT_OPTIONS}
              onChange={setCurrent}
              label="Current"
            />
          </div>
        </div>

        <aside className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            <Readout
              label="Depth"
              value={inches === 0 ? '0' : step.label.replace(/ (in|ft)$/, '')}
              unit={inches === 0 ? 'in' : step.label.endsWith('ft') ? 'ft' : 'in'}
              size="md"
            />
            <Readout label="In centimeters" value={step.cm} unit="cm" size="md" />
          </div>
          <div>
            <p className="label">What happens</p>
            <ul className="mt-2 flex flex-col">
              {rows.map((r) => (
                <li key={r.label} className="flex items-start gap-3 px-2 py-2">
                  <span
                    className={cn('mt-0.5', r.danger ? 'text-status-critical' : 'text-ink-3')}
                    aria-hidden
                  >
                    {r.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{r.label}</span>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={r.note}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="block text-xs text-ink-3"
                      >
                        {r.note}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <Fact title="Turn Around Don't Drown" tone="accent">
            <p>The National Weather Service rule of thumb for moving water:</p>
            <ul className="mt-2 flex flex-col gap-1">
              {RULES.map((rule) => {
                const active = current === 'moving' && inches >= rule.inches;
                return (
                  <li key={rule.inches}>
                    <button
                      type="button"
                      onClick={() => {
                        setDepth(String(rule.inches) as DepthValue);
                        setCurrent('moving');
                      }}
                      className={cn(
                        'duration-fast flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover',
                        active && 'bg-hover',
                      )}
                    >
                      <span
                        className={cn(
                          'num w-[4.5rem] shrink-0 font-semibold',
                          active ? 'text-ink' : 'text-ink-2',
                        )}
                      >
                        {rule.depth}
                      </span>
                      <span className="text-ink-2">{rule.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-ink-3">
              Tap a line to try it. If a road is flooded, turn around.
            </p>
          </Fact>
        </aside>
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Fact title="Most flood drownings happen in vehicles">
          <p>
            {VEHICLE_DROWNING_SHARE} of all flood-related drownings happen when a vehicle is driven
            into hazardous flood water. Many of those cars are swept downstream. The road under the
            water may also have collapsed, and at night flood dangers are even harder to see.
          </p>
        </Fact>
        <Fact title="Why moving water is so strong">
          <PushChart />
          <p className="mt-2">
            The push of moving water grows with the square of its speed. Cars float, too: for every
            foot water rises up its body, a small car pushes aside about{' '}
            <span className="num">{displacedPerFoot().toLocaleString('en-US')}</span> pounds of
            water, more than the{' '}
            <span className="num">{SMALL_CAR.weightLb.toLocaleString('en-US')}</span> pounds the car
            weighs. Once it floats, nothing holds it to the road.
          </p>
        </Fact>
        <Fact title="Flash flood or river flood?">
          <Hydrograph />
          <p className="mt-2">
            A flash flood starts within about six hours of heavy rain, or of a dam or levee failing,
            and can rise in minutes. A river flood builds as water from a wide area drains into a
            river, until it rises above flood stage. Most U.S. flood deaths come from flash floods.
          </p>
        </Fact>
      </div>

      <Fact title="Terra Watch is not a warning system" tone="warn">
        For flood watches and warnings, follow your local National Weather Service office and
        emergency officials. If you are told to move to higher ground, go right away, and never
        drive or walk into floodwater.
      </Fact>
    </div>
  );
}

/** Twice the speed, four times the push. One unit (relative push), one scale. */
function PushChart() {
  const rows = [1, 2, 3];
  const max = relativePush(3);
  return (
    <table className="mt-1 w-full border-separate border-spacing-y-1 text-xs">
      <caption className="sr-only">
        Relative push of moving water at one, two, and three times the speed
      </caption>
      <thead>
        <tr className="text-2xs text-ink-3">
          <th scope="col" className="w-16 pb-1 text-left font-medium">
            Speed
          </th>
          <th scope="col" className="pb-1 text-left font-medium">
            Push on anything in its way
          </th>
          <th scope="col" className="w-8" />
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r}>
            <th scope="row" className="num text-left font-semibold text-ink-2">
              {r}x
            </th>
            <td>
              <span className="block h-2 rounded-full bg-active">
                <motion.span
                  className="block h-full rounded-full bg-hazard-flood"
                  initial={{ width: 0 }}
                  whileInView={{ width: `${(relativePush(r) / max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, ease: ease.outExpo }}
                />
              </span>
            </td>
            <td className="num pl-2 text-right font-semibold text-ink">{relativePush(r)}x</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Schematic: water level over time after heavy rain. Not to scale. */
function Hydrograph() {
  const flash = 'M8 78 C30 78 34 14 50 14 C64 14 70 60 96 70 C120 76 160 78 268 78';
  const river = 'M8 78 C60 78 90 70 130 52 C160 38 180 34 200 34 C226 34 244 50 268 62';
  return (
    <figure className="mt-1">
      <svg
        viewBox="0 0 276 96"
        className="w-full"
        role="img"
        aria-label="Schematic: a flash flood rises and falls within hours of heavy rain, a river flood rises slowly to a later, broader crest."
      >
        <line x1="8" x2="268" y1="80" y2="80" stroke="var(--color-line-strong)" />
        <line
          x1="62"
          x2="62"
          y1="8"
          y2="80"
          stroke="var(--color-line-strong)"
          strokeDasharray="3 3"
        />
        <text x="66" y="12" fontSize="9" fill="var(--color-ink-3)">
          about 6 hours
        </text>
        <path
          d={river}
          fill="none"
          stroke="var(--color-ink-3)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d={flash}
          fill="none"
          stroke="var(--color-hazard-flood)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <text
          x="72"
          y="42"
          fontSize="9.5"
          fontWeight="600"
          fill="var(--color-hazard-flood)"
          textAnchor="start"
        >
          Flash flood
        </text>
        <text
          x="202"
          y="28"
          fontSize="9.5"
          fontWeight="600"
          fill="var(--color-ink-2)"
          textAnchor="middle"
        >
          River flood
        </text>
        <text x="8" y="93" fontSize="9" fill="var(--color-ink-3)">
          Heavy rain
        </text>
        <text x="268" y="93" fontSize="9" fill="var(--color-ink-3)" textAnchor="end">
          Time, not to scale
        </text>
      </svg>
    </figure>
  );
}

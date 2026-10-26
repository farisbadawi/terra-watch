import { FastForward, Play, RotateCcw, SkipForward } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ease } from '../../../design/motion';
import { useIsDesktop, usePrefersReducedMotion } from '../../../lib/hooks';
import { useAppStore } from '../../../state/store';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Fact, Readout, Stage, StepSlider, useFrame, useInView, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene } from './Scene';
import {
  BELOW_COLOR,
  BELOW_COLOR_LIGHT,
  CATEGORIES,
  DAY1_ISSUANCES_UTC,
  HAZARD_LABEL,
  MAX_CIG,
  PROBABILITY_LEVELS,
  PROB_RAMP,
  PROB_RAMP_LIGHT,
  RADIUS_MILES,
  TORNADO_INTENSITY,
  asFrequency,
  categoryDef,
  circleAreaSqMi,
  clampCig,
  convert,
  likelyRange,
  parseFocus,
  representative,
  shortFrequency,
  snapProbability,
  type Category,
  type Cig,
  type Hazard,
} from './science';
import { DayRunner } from './simulation';

type Status = 'idle' | 'running' | 'done';

const HAZARD_OPTIONS = [
  { value: 'tornado', label: 'Tornado' },
  { value: 'wind', label: 'Wind' },
  { value: 'hail', label: 'Hail' },
] as const satisfies readonly { value: Hazard; label: string }[];

/** What "an event within 25 miles" means for each hazard, in plain words. */
const EVENT_SENTENCE: Record<Hazard, string> = {
  tornado: 'a tornado touches down',
  wind: 'damaging wind (gusts of 58 mph or more) strikes',
  hail: 'hail 1 inch across or larger falls',
};

const HAZARD_PLURAL: Record<Hazard, string> = {
  tornado: 'tornadoes',
  wind: 'wind reports',
  hail: 'hail reports',
};

/** A day that did not count, in the day grid. */
const MISS_FILL = 'color-mix(in oklab, var(--color-ink-3) 45%, transparent)';

const CIG_NAME = (cig: Cig) => (cig === 0 ? 'No intensity area' : `Intensity level ${cig}`);

const rampColor = (ramp: readonly string[], i: number, count: number) =>
  ramp[Math.round((i * (ramp.length - 1)) / Math.max(1, count - 1))]!;

export default function SpcOutlooksModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const desktop = useIsDesktop();
  const light = useAppStore((s) => s.theme) === 'light';
  const [initial] = useState(() => parseFocus(focus));
  const [hazard, setHazard] = useState<Hazard>(initial.hazard);
  const [probability, setProbability] = useState(initial.probability);
  const [cig, setCig] = useState<Cig>(initial.cig);
  const [runner] = useState(
    () =>
      new DayRunner(
        initial.probability > 0
          ? { target: 100, probability: initial.probability, instant: reduced }
          : undefined,
      ),
  );
  const [status, setStatus] = useState<Status>(() =>
    initial.probability > 0 ? (reduced ? 'done' : 'running') : 'idle',
  );
  const [totals, setTotals] = useState(() => ({ days: runner.results.length, hits: runner.hits }));
  const [target, setTarget] = useState(100);

  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage);
  useFrame(
    (dt) => {
      if (runner.tick(dt)) {
        setStatus('done');
        setTotals({ days: runner.results.length, hits: runner.hits });
      }
    },
    status === 'running' && inView,
  );

  const run = (days: number, p: number) => {
    setTarget(days);
    if (p <= 0) {
      runner.clear();
      setStatus('idle');
      setTotals({ days: 0, hits: 0 });
      return;
    }
    runner.begin(days, p, reduced);
    if (reduced) {
      setStatus('done');
      setTotals({ days: runner.results.length, hits: runner.hits });
    } else setStatus('running');
  };

  const skip = () => {
    runner.finish(true);
    setStatus('done');
    setTotals({ days: runner.results.length, hits: runner.hits });
  };

  const changeProbability = (p: number) => {
    setProbability(p);
    setCig((c) => clampCig(hazard, p, c));
    run(100, p);
  };

  const changeHazard = (h: Hazard) => {
    const p = snapProbability(h, probability);
    setHazard(h);
    setProbability(p);
    setCig((c) => clampCig(h, p, c));
    run(100, p);
  };

  const chooseCategory = (category: Category) => {
    const s = representative(category, hazard);
    setHazard(s.hazard);
    setCig(s.cig);
    if (s.probability !== probability || s.hazard !== hazard) {
      setProbability(s.probability);
      run(100, s.probability);
    }
  };

  const levels = PROBABILITY_LEVELS[hazard];
  const levelIndex = levels.indexOf(probability);
  const rings = levelIndex + 1;
  // The scene keeps its own dark palette; the slider follows the app theme.
  const colors = levels.map((_, i) => rampColor(PROB_RAMP, i, levels.length));
  const uiColors = light
    ? levels.map((_, i) => rampColor(PROB_RAMP_LIGHT, i, levels.length))
    : colors;
  const currentColor = levelIndex >= 0 ? colors[levelIndex]! : BELOW_COLOR;
  const label = HAZARD_LABEL[hazard];
  const conversion = convert(hazard, probability, cig);
  const shown: Category | null =
    conversion.kind === 'category'
      ? conversion.category
      : conversion.kind === 'below'
        ? 'TSTM'
        : null;

  const steps: Step<string>[] = [
    {
      value: '0',
      label: `<${levels[0]}%`,
      caption: 'No line',
      color: light ? BELOW_COLOR_LIGHT : BELOW_COLOR,
    },
    ...levels.map((l, i) => ({
      value: String(l),
      label: `${l}%`,
      caption: shortFrequency(l),
      color: uiColors[i]!,
    })),
  ];

  const below = probability <= 0;
  const [lo, hi] = likelyRange(probability, target);
  const sceneLabel = below
    ? `Map with no ${label.name.toLowerCase()} probability line at your location: below ${levels[0]}%. ${CIG_NAME(cig)}.`
    : `Map of a ${probability}% ${label.name.toLowerCase()} probability area with you inside it and a 25 mile circle around you. ${CIG_NAME(cig)}. ${
        status === 'running'
          ? 'Simulated days are running.'
          : totals.days > 0
            ? `After ${totals.days} simulated days, ${label.event} came within 25 miles on ${totals.hits} of them (${Math.round((totals.hits / totals.days) * 100)}%).`
            : ''
      }`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        Every day the Storm Prediction Center maps the chance of tornadoes, damaging wind, and large
        hail across the US. Each number has a precise meaning: the chance that one happens within 25
        miles of a point. That is easier to feel than to read, so put yourself on the map and live
        through a hundred days with the same forecast.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div ref={stage}>
          <Stage
            aspect={desktop ? 16 / 9 : 4 / 3}
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="num inline-flex items-baseline gap-1.5 rounded-lg px-2.5 py-1 text-md font-semibold text-[#0b1020] shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]"
                      style={{ background: below ? '#c7cfdd' : currentColor }}
                    >
                      {below ? `Under ${levels[0]}%` : `${probability}%`}
                      <span className="text-xs font-medium opacity-75">{label.name}</span>
                    </span>
                    {cig > 0 && (
                      <span className="rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/90 uppercase backdrop-blur">
                        Intensity level {cig}
                      </span>
                    )}
                  </div>
                  <AnimatePresence>
                    {status !== 'idle' && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="num rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/90 uppercase backdrop-blur"
                      >
                        Day <LiveCount runner={runner} kind="days" /> of{' '}
                        {target.toLocaleString('en-US')}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  {below ? (
                    <p className="max-w-sm rounded-xl bg-black/55 px-3 py-2 text-xs text-white/90 backdrop-blur-md sm:px-3.5 sm:py-2.5 sm:text-sm">
                      Below {levels[0]}%, SPC draws no {label.name.toLowerCase()} line. That does
                      not mean zero, just less likely than the lowest line.
                    </p>
                  ) : status === 'running' ? (
                    <OverlayButton onClick={skip} icon={<SkipForward className="size-4" />}>
                      Skip to the end
                    </OverlayButton>
                  ) : (
                    <>
                      <OverlayButton
                        onClick={() => run(100, probability)}
                        icon={
                          totals.days > 0 ? (
                            <RotateCcw className="size-4" />
                          ) : (
                            <Play className="size-4" />
                          )
                        }
                      >
                        {totals.days > 0 ? 'Run 100 new days' : 'Run 100 days'}
                      </OverlayButton>
                      <OverlayButton
                        onClick={() => run(1000, probability)}
                        icon={<FastForward className="size-4" />}
                        quiet
                      >
                        1,000 days
                      </OverlayButton>
                    </>
                  )}
                </div>
              </div>
            }
          >
            <Scene
              hazard={hazard}
              rings={rings}
              ringColors={colors}
              ringLabels={levels.map((l) => `${l}%`)}
              cig={cig}
              runner={runner}
              live={status === 'running'}
              reducedMotion={reduced}
            />
          </Stage>
          <StepSlider
            steps={steps}
            value={String(probability)}
            onChange={(v) => changeProbability(Number(v))}
            label={`${label.name} probability within 25 miles`}
            className="mt-4"
          />
          <p className="mt-1 text-center text-2xs text-ink-3">
            Chance of {label.event} within {RADIUS_MILES} miles of a point
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <SegmentedControl
            label="Hazard"
            value={hazard}
            options={HAZARD_OPTIONS}
            onChange={changeHazard}
            stretch
          />
          <AnimatePresence mode="wait">
            <motion.div
              key={`${hazard}-${probability}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="text-sm font-medium text-ink-2">{label.name} probability</p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
                {below ? (
                  <>No line drawn here</>
                ) : (
                  <>
                    <span className="num">{probability}%</span> means {asFrequency(probability)}
                  </>
                )}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">
                {below ? (
                  <>
                    SPC&apos;s lowest {label.name.toLowerCase()} line is {levels[0]}%. Outside it
                    the chance is lower, and the map is quiet for this hazard. Pick a probability to
                    run the days.
                  </>
                ) : (
                  <>
                    On days with a forecast like this, {EVENT_SENTENCE[hazard]} within 25 miles of a
                    given spot on roughly <span className="num">{probability}</span> of every{' '}
                    <span className="num">100</span> days. On the rest, nothing reaches you. Watch
                    the circle and count. Gray marks are {HAZARD_PLURAL[hazard]} elsewhere: they
                    happen, but not near you.
                  </>
                )}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="grid grid-cols-3 gap-3">
            <Readout label="Days" value={<LiveCount runner={runner} kind="days" />} size="md" />
            <Readout
              label="Within 25 mi"
              value={<LiveCount runner={runner} kind="hits" />}
              size="md"
            />
            <Readout label="Share" value={<LiveCount runner={runner} kind="share" />} size="md" />
          </div>

          <div className="rounded-lg bg-surface-raised p-3.5 shadow-hairline">
            <div className="flex items-center justify-between gap-3">
              <p className="label">Each square is one day</p>
              <div className="flex items-center gap-3 text-2xs text-ink-3" aria-hidden>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] bg-ink" /> Within 25 mi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px]" style={{ background: MISS_FILL }} /> Not
                  near you
                </span>
              </div>
            </div>
            <DayGrid runner={runner} size={target} />
            <ShareLine runner={runner} probability={probability} />
            {!below && (
              <p className="mt-2 text-xs text-ink-3">
                Chance alone moves the count around. With a {probability}% forecast, runs of{' '}
                {target.toLocaleString('en-US')} days usually land between{' '}
                <span className="num">{lo.toLocaleString('en-US')}</span> and{' '}
                <span className="num">{hi.toLocaleString('en-US')}</span>.
              </p>
            )}
          </div>
        </aside>
      </div>

      <section aria-labelledby="spc-category" className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-4">
          <div>
            <h3 id="spc-category" className="text-lg font-semibold tracking-tight text-ink">
              From forecast to category
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
              The colored categories on weather maps come from these probabilities. Since March 2026
              SPC also adds an intensity level, its Conditional Intensity Groups (CIG). They answer
              a different question: if {label.event} does happen, how strong is it likely to be?
            </p>
          </div>
          <SegmentedControl
            label="Intensity level"
            value={String(cig)}
            options={Array.from({ length: MAX_CIG[hazard] + 1 }, (_, c) => ({
              value: String(c),
              label: c === 0 ? 'None' : `CIG${c}`,
              ariaLabel: CIG_NAME(c as Cig),
            }))}
            onChange={(v) => setCig(Number(v) as Cig)}
            stretch
          />
          <Equation
            probability={probability}
            hazardName={label.name}
            cig={cig}
            conversion={conversion}
            lowest={levels[0]!}
          />
          {hazard === 'tornado' ? (
            <IntensityBars cig={cig} onChoose={setCig} />
          ) : (
            <Fact title={`Intensity for ${label.name.toLowerCase()}`}>
              SPC publishes the breakdown for tornadoes. For {label.name.toLowerCase()} the idea is
              the same: a higher level means{' '}
              {hazard === 'wind' ? 'stronger gusts' : 'bigger stones'} are more likely if storms do
              produce it. The significant threshold is {label.significant}.
            </Fact>
          )}
        </div>
        <CategoryLadder
          active={shown}
          below={conversion.kind === 'below'}
          onChoose={chooseCategory}
        />
      </section>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Fact title="Why a 25 mile circle?">
          <p>
            The chance of severe weather at one exact point is tiny. A circle with a{' '}
            <span className="num">25</span> mile radius covers about{' '}
            <span className="num">
              {(Math.round(circleAreaSqMi() / 10) * 10).toLocaleString('en-US')}
            </span>{' '}
            square miles, so even a day that counts usually means the storm passed miles from your
            street.
          </p>
        </Fact>
        <Fact title="Compared with a normal day">
          <p>
            SPC&apos;s own example: a <span className="num">30%</span> tornado area over northwest
            Texas and southwest Oklahoma in mid May, where the usual chance on a day that time of
            year is about <span className="num">1.5%</span>. That forecast says the risk is roughly{' '}
            <span className="num">20</span> times normal.
          </p>
        </Fact>
        <Fact title="Significant severe" className="md:col-span-2 xl:col-span-1">
          <p>Intensity levels point at the most damaging events, which SPC defines as:</p>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-ink-3">
            {(['tornado', 'wind', 'hail'] as const).map((h) => (
              <li key={h} className="flex justify-between gap-3">
                <span className="text-ink-2">{HAZARD_LABEL[h].name}</span>
                <span className="text-right">{HAZARD_LABEL[h].significant}</span>
              </li>
            ))}
          </ul>
        </Fact>
      </div>

      <Fact title="A forecaster's best estimate, updated all day" tone="accent">
        SPC calls these subjective probabilities: the forecaster&apos;s best estimate of the chance.
        The highest values are used rarely, in some years not at all. The Day 1 outlook is issued
        five times a day (at {DAY1_ISSUANCES_UTC.join(', ')}), so check the latest one. Terra Watch
        never makes forecasts of its own; the simulation above only acts out what the numbers mean.
      </Fact>
    </div>
  );
}

function OverlayButton({
  children,
  icon,
  onClick,
  disabled,
  quiet,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors disabled:opacity-40',
        quiet ? 'bg-black/30 hover:bg-white/15' : 'bg-white/12 hover:bg-white/20',
      )}
    >
      <span aria-hidden>{icon}</span>
      {children}
    </button>
  );
}

/** A number that follows the simulation directly, without re-rendering the module. */
function LiveCount({ runner, kind }: { runner: DayRunner; kind: 'days' | 'hits' | 'share' }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const paint = () => {
      const el = ref.current;
      if (!el) return;
      const days = runner.results.length;
      el.textContent =
        kind === 'days'
          ? days.toLocaleString('en-US')
          : kind === 'hits'
            ? runner.hits.toLocaleString('en-US')
            : days
              ? `${((runner.hits / days) * 100).toFixed(days >= 1000 ? 1 : 0)}%`
              : '0%';
    };
    paint();
    return runner.subscribe({ onDay: paint, onReset: paint });
  }, [runner, kind]);
  return (
    <span ref={ref} className="num">
      0
    </span>
  );
}

/** One square per simulated day, filled as the days run. */
function DayGrid({ runner, size }: { runner: DayRunner; size: number }) {
  const cols = size > 100 ? 50 : 20;
  const rows = Math.ceil(size / cols);
  const cell = size > 100 ? 6 : 15;
  const gap = size > 100 ? 1.5 : 3;
  const cells = useRef<(SVGRectElement | null)[]>([]);

  useLayoutEffect(() => {
    const paint = (i: number, hit: boolean | null) => {
      const el = cells.current[i];
      if (!el) return;
      el.style.fill = hit == null ? 'transparent' : hit ? 'var(--color-ink)' : MISS_FILL;
      el.style.stroke = hit == null ? 'var(--color-line-strong)' : 'transparent';
    };
    const repaint = () => {
      for (let i = 0; i < size; i++) paint(i, runner.results[i] ?? null);
    };
    repaint();
    return runner.subscribe({ onDay: (i, hit) => paint(i, hit), onReset: repaint });
  }, [runner, size]);

  return (
    <svg
      viewBox={`-1 -1 ${cols * (cell + gap) - gap + 2} ${rows * (cell + gap) - gap + 2}`}
      className="mt-3 w-full"
      aria-hidden
    >
      {Array.from({ length: size }, (_, i) => (
        <rect
          key={i}
          ref={(el) => {
            cells.current[i] = el;
          }}
          x={(i % cols) * (cell + gap)}
          y={Math.floor(i / cols) * (cell + gap)}
          width={cell}
          height={cell}
          rx={size > 100 ? 1 : 2.5}
          strokeWidth={size > 100 ? 0.6 : 1}
          style={{ fill: 'transparent', stroke: 'var(--color-line-strong)' }}
        />
      ))}
    </svg>
  );
}

/** The running share of days that counted, settling toward the forecast probability. */
function ShareLine({ runner, probability }: { runner: DayRunner; probability: number }) {
  const W = 300;
  const H = 56;
  const max = Math.min(100, Math.max(probability * 2, probability + 12));
  const y = (share: number) => H - Math.min(1, share / max) * H;
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);

  useLayoutEffect(() => {
    let d = '';
    let hits = 0;
    const point = (i: number, hit: boolean) => {
      if (hit) hits++;
      const x = ((i + 1) / Math.max(1, runner.target)) * W;
      const yy = y(((hits / (i + 1)) * 100) as number);
      d += `${d ? ' L' : 'M'}${x.toFixed(1)} ${yy.toFixed(1)}`;
      path.current?.setAttribute('d', d);
      dot.current?.setAttribute('cx', x.toFixed(1));
      dot.current?.setAttribute('cy', yy.toFixed(1));
      dot.current?.setAttribute('opacity', '1');
    };
    const reset = () => {
      d = '';
      hits = 0;
      path.current?.setAttribute('d', '');
      dot.current?.setAttribute('opacity', '0');
      runner.results.forEach((hit, i) => point(i, hit));
    };
    reset();
    return runner.subscribe({ onDay: (i, hit) => point(i, hit), onReset: reset });
    // `y` only depends on probability, listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner, probability]);

  if (probability <= 0) return null;
  const targetY = y(probability);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H + 4}`} className="h-14 w-full overflow-visible" aria-hidden>
        <line
          x1="0"
          x2={W}
          y1={targetY}
          y2={targetY}
          stroke="var(--color-accent)"
          strokeWidth="1"
          strokeDasharray="4 4"
          opacity="0.8"
        />
        <path
          ref={path}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth="1.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle ref={dot} r="2.6" fill="var(--color-ink)" opacity="0" />
      </svg>
      <div className="mt-1 flex justify-between text-2xs text-ink-3">
        <span>Running share of days that counted</span>
        <span className="text-accent-text">Forecast: {probability}%</span>
      </div>
    </div>
  );
}

function Equation({
  probability,
  hazardName,
  cig,
  conversion,
  lowest,
}: {
  probability: number;
  hazardName: string;
  cig: Cig;
  conversion: ReturnType<typeof convert>;
  lowest: number;
}) {
  const chip =
    'rounded-md bg-surface-raised px-2.5 py-1 text-sm font-medium text-ink shadow-hairline';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(chip, 'num')}>
          {probability > 0 ? `${probability}%` : `Under ${lowest}%`} {hazardName.toLowerCase()}
        </span>
        <span className="text-ink-3" aria-hidden>
          +
        </span>
        <span className={chip}>{CIG_NAME(cig)}</span>
        <span className="text-ink-3" aria-hidden>
          =
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={conversion.kind === 'category' ? conversion.category : conversion.kind}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2, ease: ease.outExpo }}
            className={cn(
              'num rounded-md px-2.5 py-1 text-sm font-semibold',
              conversion.kind !== 'category' && 'bg-surface-raised text-ink-2 shadow-hairline',
            )}
            style={
              conversion.kind === 'category'
                ? {
                    background: categoryDef(conversion.category).fill,
                    color: '#0b1020',
                    boxShadow: `inset 0 0 0 1px ${categoryDef(conversion.category).stroke}`,
                  }
                : undefined
            }
          >
            {conversion.kind === 'category'
              ? `${categoryDef(conversion.category).level} ${conversion.category} · ${categoryDef(conversion.category).name}`
              : conversion.kind === 'below'
                ? 'No severe category'
                : 'Not used'}
          </motion.span>
        </AnimatePresence>
      </div>
      <p className="text-xs text-ink-3" role="status">
        {conversion.kind === 'unused'
          ? 'SPC does not use this combination. Intensity areas this strong come with higher probabilities.'
          : conversion.kind === 'below'
            ? `From ${hazardName.toLowerCase()} alone, the most this area can be is TSTM. Wind or hail forecasts could still raise it.`
            : `SPC's category draws on the tornado, wind, and hail forecasts together. This is the ${hazardName.toLowerCase()} part.`}
      </p>
    </div>
  );
}

/** If a tornado happens, how strong? SPC's intensity distributions by level. */
function IntensityBars({ cig, onChoose }: { cig: Cig; onChoose: (c: Cig) => void }) {
  return (
    <div className="rounded-lg bg-surface-raised p-3.5 shadow-hairline">
      <p className="text-sm font-semibold text-ink">If a tornado happens, how strong is it?</p>
      <div
        className="mt-2 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-ink-3"
        aria-hidden
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-active shadow-hairline" /> EF0 to EF1
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-hazard-tornado/55" /> EF2
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-[2px] bg-hazard-tornado" /> EF3 and up
        </span>
      </div>
      <table className="w-full border-separate border-spacing-y-1.5 text-xs">
        <caption className="sr-only">
          Share of tornadoes rated EF2 or stronger and EF3 or stronger, by intensity level, from 20
          years of SPC data
        </caption>
        <thead>
          <tr className="text-2xs text-ink-3">
            <th scope="col" className="w-16 pr-2 text-left font-medium">
              <span className="sr-only">Intensity level</span>
            </th>
            <th scope="col">
              <span className="sr-only">Chart</span>
            </th>
            <th scope="col" className="num w-12 text-right font-medium">
              EF2+
            </th>
            <th scope="col" className="num w-12 text-right font-medium">
              EF3+
            </th>
          </tr>
        </thead>
        <tbody>
          {TORNADO_INTENSITY.map((t) => {
            const active = t.cig === cig;
            return (
              <tr
                key={t.cig}
                onClick={() => onChoose(t.cig)}
                className={cn(
                  'duration-fast cursor-pointer transition-opacity',
                  !active && 'opacity-55 hover:opacity-80',
                )}
              >
                <th scope="row" className="w-16 pr-2 text-left font-medium text-ink-2">
                  {t.cig === 0 ? 'No area' : `CIG${t.cig}`}
                </th>
                <td className="py-0.5">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-active">
                    <motion.span
                      className="block h-full bg-hazard-tornado"
                      initial={false}
                      animate={{ width: `${t.ef3plus}%` }}
                    />
                    <motion.span
                      className="block h-full bg-hazard-tornado/55"
                      initial={false}
                      animate={{ width: `${t.ef2plus - t.ef3plus}%` }}
                    />
                  </div>
                </td>
                <td className="num w-12 text-right text-ink">
                  {t.approx.ef2plus ? '~' : ''}
                  {t.ef2plus}%
                </td>
                <td className="num w-12 text-right text-ink">
                  {t.approx.ef3plus ? '~' : ''}
                  {t.ef3plus}%
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-3">
        Share of tornadoes in SPC&apos;s 20 year sample. With no area drawn, only{' '}
        <span className="num">7%</span> were EF2 or stronger. In CIG3 areas, about{' '}
        <span className="num">40%</span> were.
      </p>
    </div>
  );
}

function CategoryLadder({
  active,
  below,
  onChoose,
}: {
  active: Category | null;
  below: boolean;
  onChoose: (c: Category) => void;
}) {
  return (
    <div>
      <p className="label">The six levels</p>
      <ul className="mt-2 flex flex-col gap-1">
        {[...CATEGORIES].reverse().map((c) => {
          const on = c.id === active;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onChoose(c.id)}
                className={cn(
                  'duration-fast flex w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors',
                  on ? 'bg-hover' : 'hover:bg-hover',
                )}
                style={on ? { boxShadow: `inset 0 0 0 1px ${c.stroke}` } : undefined}
              >
                <span
                  className="num mt-0.5 flex h-7 w-11 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-[#0b1020]"
                  style={{ background: c.fill, boxShadow: `inset 0 0 0 1px ${c.stroke}` }}
                >
                  {c.level ?? 'T'}
                </span>
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span className="text-sm font-medium text-ink">{c.name}</span>
                    <span className="num text-2xs font-medium tracking-wide text-ink-3">
                      {c.id}
                    </span>
                    {on && below && c.id === 'TSTM' && (
                      <span className="text-2xs text-ink-3">at most</span>
                    )}
                  </span>
                  <span className="block text-xs text-ink-3">{c.summary}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

import { Check, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useMemo, useRef, useState } from 'react';
import { ease } from '../../../design/motion';
import { useMediaQuery, usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { Fact, useFrame, useInView } from '../../kit';
import { supercellFeatures, type Box } from './field';
import { RadarView } from './RadarView';
import { project, type View } from './render';
import {
  beamHeightKm,
  beamWidthKm,
  CHECKLIST,
  checklistDone,
  FT_PER_KM,
  KM_PER_MILE,
  SCAN_MINUTES,
  STORM_MINUTES,
  type ChecklistStep,
  type Product,
  type SectionId,
} from './science';
import { newStormField, stormAt, sweepStorm } from './storm';
import { clockText, PRODUCT_NAME } from './labels';
import { Chip, PlayButton, ProductSwitch, ScaleBar, SectionHeader } from './ui';

const ROI: Box = { x0: 22, y0: 12, x1: 52, y1: 37 };
const START = 18;
const PLAY_RATE = 1.5;

const WARNED = CHECKLIST.find((s) => s.id === 'warning')!.at;
const CONFIRMED = CHECKLIST.find((s) => s.id === 'debris')!.at;

function anchorFor(step: ChecklistStep, minute: number): [number, number] {
  const f = supercellFeatures(stormAt(minute));
  if (step.id === 'inflow') return f.notch;
  if (step.id === 'hook') return f.pendant;
  return f.tornado;
}

export function TogetherSection({ id, index }: { id: SectionId; index: number }) {
  const reduced = usePrefersReducedMotion();
  const wide = useMediaQuery('(min-width: 768px)');
  const [minute, setMinute] = useState(START);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<Product>('dbz');
  const [picked, setPicked] = useState<ChecklistStep['id'] | null>(null);
  const field = useMemo(() => newStormField(), []);
  const version = useMemo(() => {
    sweepStorm(field, minute);
    return field.version;
  }, [field, minute]);
  const ref = useRef<HTMLDivElement>(null);
  const panels = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const clock = useRef({ t: minute, sinceDraw: 0 });

  useFrame((dt) => {
    const c = clock.current;
    c.t = Math.min(STORM_MINUTES, c.t + dt * PLAY_RATE);
    c.sinceDraw += dt;
    if (c.sinceDraw >= 1 / 30 || c.t >= STORM_MINUTES) {
      c.sinceDraw = 0;
      setMinute(Math.round(c.t * 20) / 20);
    }
    if (c.t >= STORM_MINUTES) setPlaying(false);
  }, playing && inView);

  const done = checklistDone(minute);
  const current = [...CHECKLIST].reverse().find((s) => minute >= s.at) ?? null;
  const focus = CHECKLIST.find((s) => s.id === picked) ?? current;
  const atEnd = minute >= STORM_MINUTES;

  const jump = (step: ChecklistStep) => {
    setPlaying(false);
    setPicked(step.id);
    setMinute(step.at + 0.5);
    setTab(step.product);
    // Bring the radar back into view so the jump is visible.
    const el = panels.current;
    if (el && el.getBoundingClientRect().top < 0) {
      el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    }
  };

  const onPlay = () => {
    setPicked(null);
    if (reduced) {
      setMinute(atEnd ? START : Math.min(STORM_MINUTES, minute + SCAN_MINUTES));
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    clock.current = { t: atEnd ? START : minute, sinceDraw: 1 };
    if (atEnd) setMinute(START);
    setPlaying(true);
  };

  const alert =
    minute >= CONFIRMED
      ? {
          tone: 'critical' as const,
          title: 'Tornado Warning',
          tag: 'Tornado observed: debris on radar',
        }
      : minute >= WARNED
        ? { tone: 'critical' as const, title: 'Tornado Warning', tag: 'Radar indicated rotation' }
        : {
            tone: 'none' as const,
            title: 'No warning yet',
            tag: 'Forecasters are watching the storm',
          };

  const ringFor = (product: Product) => (view: View) => {
    if (!focus || focus.product !== product) return null;
    if (focus.id === 'warning' && product !== 'vel') return null;
    const [x, y] = project(view, ...anchorFor(focus, minute));
    return (
      <motion.circle
        key={focus.id}
        cx={x}
        cy={y}
        initial={{ r: 26, opacity: 0 }}
        animate={{ r: 15, opacity: 1 }}
        transition={{ duration: 0.45, ease: ease.outExpo }}
        fill="none"
        stroke="white"
        strokeWidth={1.6}
        strokeDasharray="4 3"
      />
    );
  };

  const products: Product[] = wide ? ['dbz', 'vel', 'cc'] : [tab];
  const describe = `Minute ${Math.floor(minute)}. ${done} of ${CHECKLIST.length} signs so far${current ? `, most recently: ${current.title}` : ''}. ${alert.title}${alert.tone === 'critical' ? `, ${alert.tag}` : ''}.`;

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="How forecasters know a tornado is coming">
        Forecasters watch all three views side by side and look for signs that stack up in order.
        Play the last 22 minutes of the storm, or jump to each sign. Notice that the warning goes
        out before anyone can see a tornado.
      </SectionHeader>

      <div ref={ref} className="mt-5">
        <div
          ref={panels}
          className="mb-3 flex scroll-mt-4 flex-wrap items-center justify-between gap-3"
        >
          <AlertStrip alert={alert} />
          {!wide && <ProductSwitch value={tab} onChange={setTab} />}
        </div>
        <div className={cn('grid gap-3', wide && 'grid-cols-3')}>
          {products.map((p, i) => (
            <div key={p}>
              <RadarView
                field={field}
                version={version}
                product={p}
                roi={ROI}
                aspect={1.12}
                label={i === 0 ? `${PRODUCT_NAME[p]}. ${describe}` : PRODUCT_NAME[p]}
                overlay={ringFor(p)}
                className={cn(
                  'transition-shadow duration-300',
                  focus?.product === p &&
                    'shadow-[0_0_0_2px_var(--color-hazard-tornado),0_10px_30px_-12px_rgb(0_0_0/0.6)]',
                )}
              >
                <div className="flex h-full flex-col justify-between p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Chip>
                      {PRODUCT_NAME[p] === 'Correlation coefficient' ? 'CC' : PRODUCT_NAME[p]}
                    </Chip>
                    {i === 0 && <Chip className="num">{clockText(minute)}</Chip>}
                  </div>
                  {i === 0 && (
                    <div>
                      <PlayButton
                        playing={playing}
                        atEnd={atEnd}
                        reduced={reduced}
                        onClick={onPlay}
                        idleLabel="Play"
                      />
                    </div>
                  )}
                </div>
              </RadarView>
              <ScaleBar product={p} className="mt-2" />
            </div>
          ))}
        </div>
        <ConsoleTimeline
          minute={minute}
          onChange={(m) => {
            setPlaying(false);
            setPicked(null);
            setMinute(m);
          }}
        />

        <div className="mt-5 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <ol className="flex flex-col gap-1.5" aria-label="The signs, in order">
            {CHECKLIST.map((s, i) => {
              const on = minute >= s.at;
              const isFocus = focus?.id === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => jump(s)}
                    aria-current={isFocus ? 'step' : undefined}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors',
                      isFocus ? 'bg-hover shadow-hairline' : 'hover:bg-hover',
                    )}
                  >
                    <span
                      className={cn(
                        'num mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                        on
                          ? s.id === 'warning' || s.id === 'debris'
                            ? 'bg-status-critical text-white'
                            : 'bg-ink text-canvas'
                          : 'bg-active text-ink-3',
                      )}
                    >
                      {on ? <Check className="size-3.5" aria-label="Seen" /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className={cn('text-sm font-semibold', on ? 'text-ink' : 'text-ink-2')}
                        >
                          {s.title}
                        </span>
                        <span className="num shrink-0 text-xs text-ink-3">
                          minute {s.at} ·{' '}
                          {s.product === 'cc' ? 'CC' : PRODUCT_NAME[s.product].toLowerCase()}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-sm text-ink-3">{s.body}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-3">
            <Fact title="The beam climbs as it goes" tone="warn">
              <BeamDiagram />
            </Fact>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <Fact title="Not every hook or couplet makes a tornado">
            NSSL says a tornado vortex signature does not guarantee a tornado, though it strongly
            raises the odds. Many rotating storms never produce one, which is why forecasters weigh
            how strong, how tight, and how lasting the rotation is.
          </Fact>
          <Fact title="Some tornadoes hide">
            Rain can wrap around a tornado so no one can see it, and storms in lines or far from a
            radar may never show a clean hook. Radar is one tool; trained spotters and reports are
            another.
          </Fact>
          <Fact title="Follow the official warning" tone="accent">
            This storm is simulated, and Terra Watch is not a warning system. In real life, act on
            Tornado Warnings from the National Weather Service, NOAA Weather Radio, Wireless
            Emergency Alerts, and local media, not on your own read of a radar app.
          </Fact>
        </div>
      </div>
    </section>
  );
}

function AlertStrip({
  alert,
}: {
  alert: { tone: 'critical' | 'none'; title: string; tag: string };
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={alert.tag}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: ease.outExpo }}
        role="status"
        className={cn(
          'flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg py-1.5 pr-3 pl-2 text-sm',
          alert.tone === 'critical'
            ? 'bg-[#ff5a5a] text-[#1a0505]'
            : 'bg-surface-raised text-ink-2 shadow-hairline',
        )}
      >
        <TriangleAlert
          className={cn('size-4', alert.tone === 'critical' ? '' : 'text-ink-3')}
          aria-hidden
        />
        <span className="font-semibold">{alert.title}</span>
        <span
          className={cn('text-xs', alert.tone === 'critical' ? 'text-[#1a0505]/75' : 'text-ink-3')}
        >
          {alert.tag}
        </span>
      </motion.div>
    </AnimatePresence>
  );
}

function ConsoleTimeline({ minute, onChange }: { minute: number; onChange: (m: number) => void }) {
  const id = useId();
  const pct = ((minute - START) / (STORM_MINUTES - START)) * 100;
  const pos = (m: number) => `calc(8px + (100% - 16px) * ${(m - START) / (STORM_MINUTES - START)})`;
  return (
    <div className="mt-4">
      <label htmlFor={id} className="sr-only">
        Minute in the storm
      </label>
      <input
        id={id}
        type="range"
        min={START}
        max={STORM_MINUTES}
        step={0.5}
        value={minute}
        aria-valuetext={`Minute ${Math.floor(minute)}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="tw-slider w-full"
        style={{ '--fill': `${pct}%` } as React.CSSProperties}
      />
      <div className="relative h-6" aria-hidden>
        {CHECKLIST.map((s, i) => (
          <span
            key={s.id}
            className={cn(
              'num absolute top-0.5 inline-flex size-4 -translate-x-1/2 items-center justify-center rounded-full text-[10px] font-semibold',
              minute >= s.at
                ? s.id === 'warning' || s.id === 'debris'
                  ? 'bg-status-critical text-white'
                  : 'bg-ink text-canvas'
                : 'bg-active text-ink-3',
            )}
            style={{ left: pos(s.at) }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <div className="num flex justify-between text-2xs text-ink-3" aria-hidden>
        <span>minute {START}</span>
        <span>minute {STORM_MINUTES}</span>
      </div>
    </div>
  );
}

/** A side view of the 0.5 degree beam: how high it is, and how wide, at a distance. */
function BeamDiagram() {
  const id = useId();
  const [miles, setMiles] = useState(60);
  const W = 320;
  const H = 150;
  const maxMi = 150;
  const maxKm = 5;
  const x = (mi: number) => 14 + (mi / maxMi) * (W - 24);
  const y = (km: number) => H - 18 - (km / maxKm) * (H - 30);
  const km = miles * KM_PER_MILE;
  const center = beamHeightKm(km, 0.5);
  const top = beamHeightKm(km, 1);
  const bottom = beamHeightKm(km, 0);
  const width = beamWidthKm(km);
  const pts = (elev: number) =>
    Array.from({ length: 31 }, (_, i) => {
      const mi = (i / 30) * maxMi;
      return `${x(mi).toFixed(1)},${y(Math.min(maxKm + 1, beamHeightKm(mi * KM_PER_MILE, elev))).toFixed(1)}`;
    });
  const upper = pts(1);
  const lower = pts(0).reverse();
  const overshoot = bottom > 1;
  const ft = (k: number) => (Math.round((k * FT_PER_KM) / 100) * 100).toLocaleString('en-US');
  return (
    <div className="mt-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Side view of the lowest radar beam. ${miles} miles out its center is about ${ft(center)} feet up and it is ${ft(width)} feet wide${overshoot ? ', passing entirely over the lowest kilometer of the storm' : ''}.`}
      >
        <defs>
          <linearGradient id={`${id}-beam`} x1="0" x2="1">
            <stop offset="0" stopColor="#8ab4ff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#8ab4ff" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        {/* Lowest kilometer, where tornadoes live. */}
        <rect x={14} y={y(1)} width={W - 24} height={y(0) - y(1)} fill="rgb(180 99 250 / 0.1)" />
        <text x={W - 12} y={y(1) - 4} textAnchor="end" className="fill-ink-3 text-[9px]">
          lowest 3,300 ft
        </text>
        <polygon points={[...upper, ...lower].join(' ')} fill={`url(#${id}-beam)`} />
        <line x1={14} y1={y(0)} x2={W - 10} y2={y(0)} className="stroke-ink-3" strokeWidth={1} />
        {[0, 50, 100, 150].map((mi) => (
          <text
            key={mi}
            x={x(mi)}
            y={H - 4}
            textAnchor={mi === 0 ? 'start' : mi === 150 ? 'end' : 'middle'}
            className="num fill-ink-3 text-[9px]"
          >
            {mi} mi
          </text>
        ))}
        <circle cx={14} cy={y(0)} r={3.5} className="fill-ink" />
        {/* The storm under study. */}
        <g transform={`translate(${x(miles)} 0)`}>
          <line
            y1={y(0)}
            y2={y(maxKm)}
            className="stroke-ink-2"
            strokeDasharray="2 3"
            strokeWidth={1}
          />
          <path
            d={`M -3 ${y(0)} L 3 ${y(0)} L 7 ${y(1.1)} L -7 ${y(1.1)} Z`}
            className="fill-hazard-tornado"
            opacity={0.85}
          />
          <line x1={-8} x2={8} y1={y(center)} y2={y(center)} stroke="#8ab4ff" strokeWidth={1.5} />
          <line x1={0} x2={0} y1={y(top)} y2={y(bottom)} stroke="#8ab4ff" strokeWidth={1} />
        </g>
      </svg>
      <div className="mt-2 flex items-center gap-3">
        <label htmlFor={id} className="label shrink-0">
          Storm distance
        </label>
        <input
          id={id}
          type="range"
          min={5}
          max={maxMi}
          step={5}
          value={miles}
          aria-valuetext={`${miles} miles`}
          onChange={(e) => setMiles(Number(e.target.value))}
          className="tw-slider flex-1"
          style={{ '--fill': `${((miles - 5) / (maxMi - 5)) * 100}%` } as React.CSSProperties}
        />
        <output htmlFor={id} className="num w-12 text-right text-xs text-ink">
          {miles} mi
        </output>
      </div>
      <p className="mt-2 text-sm text-ink-2" aria-live="polite">
        <span className="num">{miles}</span> miles out, the beam center is about{' '}
        <span className="num font-medium text-ink">{ft(center)}</span> feet up and the beam is{' '}
        <span className="num font-medium text-ink">{ft(width)}</span> feet wide.{' '}
        {overshoot
          ? 'It passes entirely over the lowest kilometer, so rotation near the ground can go unseen.'
          : 'It still reaches into the lowest kilometer of the storm.'}
      </p>
      <p className="mt-1 text-xs text-ink-3">
        JetStream: the beam spreads about 1,000 feet every 10 miles, and at 100 miles it is nearly 2
        miles wide.
      </p>
    </div>
  );
}

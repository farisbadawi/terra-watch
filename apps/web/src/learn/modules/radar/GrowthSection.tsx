import { AnimatePresence, motion } from 'motion/react';
import { useId, useMemo, useRef, useState } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { Fact, useFrame, useInView } from '../../kit';
import { supercellFeatures } from './field';
import { RadarView } from './RadarView';
import { project, type View } from './render';
import {
  MILESTONES,
  milestoneAt,
  SCAN_MINUTES,
  STORM_MINUTES,
  type Milestone,
  type SectionId,
} from './science';
import { GROWTH_ROI, newStormField, stormAt, sweepStorm } from './storm';
import { clockText } from './labels';
import { Chip, PlayButton, ScaleBar, SectionHeader } from './ui';

/** Simulated minutes per real second while playing. */
const PLAY_RATE = 2.1;

interface Callout {
  id: string;
  label: string;
  from: number;
  to?: number;
  point: (f: ReturnType<typeof supercellFeatures>) => [number, number];
  /** Label direction on screen. */
  dx: number;
  dy: number;
}

const CALLOUTS: Callout[] = [
  { id: 'cell', label: 'New cell', from: 0, to: 7, point: (f) => f.core, dx: -0.9, dy: -0.8 },
  { id: 'core', label: 'Core', from: 7, to: 13, point: (f) => f.core, dx: -1, dy: -0.8 },
  { id: 'hail', label: 'Hail core', from: 13, point: (f) => f.hail, dx: -1.15, dy: -0.55 },
  { id: 'flank', label: 'Forward flank', from: 17, point: (f) => f.flank, dx: 0.35, dy: -1.1 },
  { id: 'notch', label: 'Inflow notch', from: 22, point: (f) => f.notch, dx: 1.2, dy: 0.15 },
  {
    id: 'pendant',
    label: 'Rain wrapping',
    from: 27,
    to: 32,
    point: (f) => f.pendant,
    dx: -1,
    dy: 0.85,
  },
  { id: 'hook', label: 'Hook echo', from: 32, point: (f) => f.pendant, dx: -1.05, dy: 0.8 },
  { id: 'tornado', label: 'Tornado here', from: 37, point: (f) => f.tornado, dx: 0.45, dy: 1.15 },
];

export function GrowthSection({
  id,
  index,
  initialMinute,
}: {
  id: SectionId;
  index: number;
  initialMinute: number;
}) {
  const reduced = usePrefersReducedMotion();
  const [minute, setMinute] = useState(initialMinute);
  const [playing, setPlaying] = useState(false);
  const field = useMemo(() => newStormField(), []);
  const version = useMemo(() => {
    sweepStorm(field, minute);
    return field.version;
  }, [field, minute]);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const clock = useRef({ t: minute, sinceDraw: 0 });

  useFrame((dt) => {
    const c = clock.current;
    c.t = Math.min(STORM_MINUTES, c.t + dt * PLAY_RATE);
    c.sinceDraw += dt;
    // The radar redraws about 30 times a second: plenty, and half the work.
    if (c.sinceDraw >= 1 / 30 || c.t >= STORM_MINUTES) {
      c.sinceDraw = 0;
      setMinute(Math.round(c.t * 20) / 20);
    }
    if (c.t >= STORM_MINUTES) setPlaying(false);
  }, playing && inView);

  const atEnd = minute >= STORM_MINUTES;
  const onPlay = () => {
    if (reduced) {
      const next = atEnd
        ? 0
        : Math.min(STORM_MINUTES, (Math.floor(minute / SCAN_MINUTES) + 1) * SCAN_MINUTES);
      setMinute(next);
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    clock.current = { t: atEnd ? 0 : minute, sinceDraw: 1 };
    if (atEnd) setMinute(0);
    setPlaying(true);
  };

  const scrub = (m: number) => {
    setPlaying(false);
    setMinute(m);
  };

  const ms = milestoneAt(minute);
  const features = supercellFeatures(stormAt(minute));
  const label = `Minute ${Math.floor(minute)} of the storm's life. ${ms.title}. ${ms.body}`;

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="Watch a storm grow a hook">
        Here is one storm over 40 minutes, scan by scan, from its first raindrops to a tornado. The
        shape tells forecasters what the storm is doing inside: where air rushes in, where rain
        falls, and where it starts to spin.
      </SectionHeader>

      <div ref={ref} className="mt-5 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <RadarView
            field={field}
            version={version}
            product="dbz"
            roi={GROWTH_ROI}
            narrowAspect={1}
            live
            label={playing ? `Playing the storm's life. Now: ${ms.title}.` : label}
            overlay={(view) => <CalloutLines view={view} minute={minute} features={features} />}
            htmlOverlay={(view) => (
              <CalloutLabels view={view} minute={minute} features={features} />
            )}
          >
            <div className="flex h-full flex-col justify-between p-3">
              <div className="flex items-start justify-between gap-2">
                <Chip className="num">
                  {clockText(minute)}
                  <span className="text-white/60">minute {Math.floor(minute)}</span>
                </Chip>
                <Chip>Reflectivity</Chip>
              </div>
              <div className="flex items-end justify-between">
                <PlayButton
                  playing={playing}
                  atEnd={atEnd}
                  reduced={reduced}
                  onClick={onPlay}
                  idleLabel={minute === 0 ? 'Watch it grow' : 'Play'}
                />
              </div>
            </div>
          </RadarView>
          <ScaleBar product="dbz" className="mt-3" />
          <TimeScrubber minute={minute} onChange={scrub} />
        </div>

        <aside className="flex flex-col gap-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={ms.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
              aria-live="polite"
            >
              <p className="num text-sm font-medium text-hazard-tornado">
                Minute {ms.at} · {clockText(ms.at)}
              </p>
              <h4 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{ms.title}</h4>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{ms.body}</p>
            </motion.div>
          </AnimatePresence>
          <ol className="flex flex-col" aria-label="What forms, and when">
            {MILESTONES.map((m) => (
              <MilestoneRow key={m.id} m={m} minute={minute} onPick={() => scrub(m.at)} />
            ))}
          </ol>
        </aside>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <Fact title="Why the hook matters">
          Rain gets pulled around the storm&apos;s rotating updraft and the downdraft behind it, and
          draws the spiral on radar. NSSL calls a hook often associated with a mesocyclone and a
          sign of favorable conditions for a tornado. It is a clue, not proof: many hooks never
          produce one.
        </Fact>
        <Fact title="One scan every few minutes">
          In severe weather the radar tilts through 14 angles in about 4 and a half minutes, so a
          real radar loop jumps from scan to scan. Here the storm grows smoothly, but its speckle
          changes once per scan, just like the real thing.
        </Fact>
      </div>
    </section>
  );
}

function MilestoneRow({ m, minute, onPick }: { m: Milestone; minute: number; onPick: () => void }) {
  const done = minute >= m.at;
  const current = milestoneAt(minute).id === m.id;
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-current={current ? 'step' : undefined}
        className={cn(
          'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover',
          current ? 'text-ink' : done ? 'text-ink-2' : 'text-ink-3',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-full transition-colors',
            current ? 'bg-hazard-tornado' : done ? 'bg-ink-2' : 'bg-active',
          )}
        />
        <span className="flex-1">{m.title}</span>
        <span className="num text-xs text-ink-3">{m.at} min</span>
      </button>
    </li>
  );
}

function TimeScrubber({ minute, onChange }: { minute: number; onChange: (m: number) => void }) {
  const id = useId();
  const pct = (minute / STORM_MINUTES) * 100;
  return (
    <div className="mt-3">
      <label htmlFor={id} className="sr-only">
        Minutes since the storm&apos;s first echo
      </label>
      <div className="relative">
        <input
          id={id}
          type="range"
          min={0}
          max={STORM_MINUTES}
          step={0.5}
          value={minute}
          aria-valuetext={`Minute ${Math.floor(minute)}: ${milestoneAt(minute).title}`}
          onChange={(e) => onChange(Number(e.target.value))}
          className="tw-slider relative z-10 w-full"
          style={{ '--fill': `${pct}%` } as React.CSSProperties}
        />
        <div className="pointer-events-none relative -mt-1 h-5" aria-hidden>
          {MILESTONES.map((m) => (
            <span
              key={m.id}
              className={cn(
                'absolute top-0 h-1.5 w-px',
                minute >= m.at ? 'bg-ink-2' : 'bg-line-strong',
              )}
              style={{ left: `calc(8px + (100% - 16px) * ${m.at / STORM_MINUTES})` }}
            />
          ))}
          <span className="num absolute top-1.5 left-0 text-2xs text-ink-3">0 min</span>
          <span className="num absolute top-1.5 right-0 text-2xs text-ink-3">40 min</span>
        </div>
      </div>
    </div>
  );
}

const visible = (c: Callout, minute: number) => minute >= c.from && (c.to == null || minute < c.to);

function placed(view: View, minute: number, features: ReturnType<typeof supercellFeatures>) {
  const narrow = view.w < 520;
  const len = narrow ? 30 : 46;
  let list = CALLOUTS.filter((c) => visible(c, minute));
  // On a phone only the newest feature gets a label, so nothing piles up.
  if (narrow) list = list.slice(-1);
  return list.map((c) => {
    const [ax, ay] = project(view, ...c.point(features));
    const n = Math.hypot(c.dx, c.dy);
    // Keep labels on screen: a long label hanging off the edge is no help.
    const lx = Math.max(56, Math.min(view.w - 56, ax + (c.dx / n) * len));
    // The top row holds the clock and product chips, so labels stay below it.
    // Labels that sit above their line keep clear of the chips along the top edge.
    const ly = Math.max(c.dy < -0.3 ? 82 : 56, Math.min(view.h - 22, ay + (c.dy / n) * len));
    return { c, ax, ay, lx, ly };
  });
}

function CalloutLines({
  view,
  minute,
  features,
}: {
  view: View;
  minute: number;
  features: ReturnType<typeof supercellFeatures>;
}) {
  return (
    <AnimatePresence>
      {placed(view, minute, features).map(({ c, ax, ay, lx, ly }) => (
        <motion.g
          key={c.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <line x1={ax} y1={ay} x2={lx} y2={ly} stroke="rgb(0 0 0 / 0.6)" strokeWidth={3} />
          <line x1={ax} y1={ay} x2={lx} y2={ly} stroke="white" strokeWidth={1.2} />
          <circle
            cx={ax}
            cy={ay}
            r={c.id === 'tornado' ? 7 : 5}
            fill="none"
            stroke="rgb(0 0 0 / 0.6)"
            strokeWidth={3.5}
          />
          <circle
            cx={ax}
            cy={ay}
            r={c.id === 'tornado' ? 7 : 5}
            fill="none"
            stroke="white"
            strokeWidth={1.5}
          />
        </motion.g>
      ))}
    </AnimatePresence>
  );
}

function CalloutLabels({
  view,
  minute,
  features,
}: {
  view: View;
  minute: number;
  features: ReturnType<typeof supercellFeatures>;
}) {
  return (
    <AnimatePresence>
      {placed(view, minute, features).map(({ c, lx, ly }) => (
        <motion.span
          key={c.id}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.3, ease: ease.outExpo }}
          className={cn(
            'absolute rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shadow-[0_4px_14px_-4px_rgb(0_0_0/0.7)]',
            c.id === 'tornado'
              ? 'bg-white text-[#0b0c0f]'
              : 'bg-[rgb(8_9_12/0.82)] text-white backdrop-blur',
          )}
          style={{
            left: lx,
            top: ly,
            translate: `${c.dx < -0.3 ? '-100%' : c.dx > 0.3 ? '0%' : '-50%'} ${c.dy < -0.3 ? '-100%' : c.dy > 0.3 ? '0%' : '-50%'}`,
          }}
        >
          {c.label}
        </motion.span>
      ))}
    </AnimatePresence>
  );
}

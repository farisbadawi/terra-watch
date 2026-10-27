import { Move } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ease } from '../../../design/motion';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Switch } from '../../../components/ui/Switch';
import { Fact } from '../../kit';
import {
  createField,
  measureCouplet,
  sweep,
  VORTEX,
  VortexModel,
  vortexSearchRadius,
  type Box,
  type VortexSize,
} from './field';
import { bearingText } from './labels';
import { RadarView, type RadarPointer } from './RadarView';
import { project, type View } from './render';
import {
  beamHeightKm,
  beamWidthKm,
  classifyCouplet,
  FT_PER_KM,
  KT_PER_MS,
  kmToMiles,
  radialComponent,
  rankine,
  rotationalVelocity,
  type SectionId,
} from './science';
import { Chip, ScaleBar, SectionHeader } from './ui';

const ROI: Box = { x0: -44, y0: -27.5, x1: 44, y1: 27.5 };
const MAX_KM = 44;
const MIN_KM = 5;

const SIZE_OPTIONS = [
  { value: 'broad', label: 'Broad rotation' },
  { value: 'tight', label: 'Tornado sized' },
] as const satisfies readonly { value: VortexSize; label: string }[];

const PRESETS: Array<{ label: string; at: [number, number] }> = [
  { label: 'North', at: [0, 17] },
  { label: 'East', at: [24, 0] },
  { label: 'South', at: [0, -17] },
  { label: 'West', at: [-24, 0] },
  { label: 'Nearby', at: [6, 5] },
  { label: 'Far out', at: [34, -10] },
];

function clampPos(x: number, y: number): [number, number] {
  const r = Math.hypot(x, y);
  if (r < 1e-6) return [MIN_KM, 0];
  const k = r > MAX_KM ? MAX_KM / r : r < MIN_KM ? MIN_KM / r : 1;
  return [
    Math.max(ROI.x0 + 3, Math.min(ROI.x1 - 3, x * k)),
    Math.max(ROI.y0 + 3, Math.min(ROI.y1 - 3, y * k)),
  ];
}

const ft = (km: number) => Math.round((km * FT_PER_KM) / 100) * 100;

/** A box around the vortex for the close up: about 10 or 5 miles across. */
const closeUp = ([x, y]: [number, number], size: VortexSize): Box => {
  const h = size === 'broad' ? 8 : 4;
  return { x0: x - h, y0: y - h, x1: x + h, y1: y + h };
};

export function VelocitySection({ id, index }: { id: SectionId; index: number }) {
  const [at, setAt] = useState<[number, number]>([14, 12]);
  const [size, setSize] = useState<VortexSize>('broad');
  const [showWind, setShowWind] = useState(true);
  const [dragging, setDragging] = useState(false);
  const field = useMemo(() => createField(62), []);
  const version = useMemo(() => {
    sweep(field, new VortexModel({ at, size, ccw: true, seed: 17 }), 1);
    return field.version;
  }, [field, at, size]);
  const handle = useRef<HTMLButtonElement>(null);

  const couplet = useMemo(
    () => measureCouplet(field, at[0], at[1], vortexSearchRadius(size)),
    // version tracks the sweep that filled the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
  const range = Math.hypot(at[0], at[1]);
  const vr = rotationalVelocity(couplet.inbound, couplet.outbound);
  const kind = classifyCouplet(vr, couplet.separationKm, range);
  const trueKt = VORTEX[size].vmax * KT_PER_MS;
  const gateToGate = couplet.separationKm <= beamWidthKm(range) * 2.6;

  const onPointer = (p: RadarPointer) => {
    if (p.type === 'down') {
      p.event.currentTarget.setPointerCapture?.(p.event.pointerId);
      setDragging(true);
      setAt(clampPos(p.x, p.y));
    } else if (p.type === 'move' && dragging) {
      setAt(clampPos(p.x, p.y));
    } else if (p.type === 'up' || p.type === 'leave') {
      setDragging(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 6 : 2;
    const d: Record<string, [number, number]> = {
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    setAt(([x, y]) => clampPos(x + v[0], y + v[1]));
  };

  const where = bearingText(at[0], at[1]);
  const label = `Velocity. A ${size === 'broad' ? 'broad, mesocyclone sized' : 'small, tornado sized'} counterclockwise vortex sits ${where} of the radar. The radar sees green, wind toward it, on the vortex's left as seen from the radar, and red, wind away, on its right: strongest toward ${Math.abs(Math.round(couplet.inbound))} knots, strongest away ${Math.round(couplet.outbound)} knots, ${kmToMiles(couplet.separationKm).toFixed(1)} miles apart.`;

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="Seeing the wind spin">
        Doppler radar also measures how fast the air is moving, but only one part of it: the part
        blowing <span className="font-medium text-[#3ee05a]">toward the radar (green)</span> or{' '}
        <span className="font-medium text-[#ff4d4d]">away from it (red)</span>. Wind crossing the
        beam reads as zero. So a spinning storm shows up as green beside red. Drag the spin around
        the radar and watch what the radar actually sees.
      </SectionHeader>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <RadarView
            field={field}
            version={version}
            product="vel"
            roi={ROI}
            narrowAspect={1}
            label={label}
            onPointer={onPointer}
            cursor={dragging ? 'grabbing' : 'crosshair'}
            probe={!dragging}
            overlay={(view) => (
              <BeamOverlay view={view} at={at} size={size} showWind={showWind} couplet={couplet} />
            )}
            htmlOverlay={(view) => {
              const [px, py] = project(view, at[0], at[1]);
              return (
                <button
                  ref={handle}
                  type="button"
                  onKeyDown={onKey}
                  aria-label={`Move the spinning air. Now ${where} of the radar. Use the arrow keys, add Shift for bigger steps.`}
                  className="pointer-events-auto absolute flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full outline-offset-4 active:cursor-grabbing"
                  style={{ left: px, top: py }}
                >
                  <span className="sr-only">Drag or use arrow keys</span>
                </button>
              );
            }}
          >
            <div className="flex h-full flex-col justify-between p-3">
              <div className="flex items-start justify-between gap-2">
                <Chip>Velocity</Chip>
                <Chip className="hidden sm:inline-flex">
                  <Move className="size-3.5" aria-hidden /> Drag the spin anywhere
                </Chip>
              </div>
              <div
                className={cn(
                  'absolute w-[36%] max-w-[250px] min-w-[124px] overflow-hidden rounded-lg shadow-[0_0_0_1px_rgb(255_255_255/0.3),0_10px_30px_-8px_rgb(0_0_0/0.8)]',
                  // The corner farthest from the spin, so the close up never hides it.
                  at[0] > 0 ? 'left-3' : 'right-3',
                  at[1] > 0 ? 'bottom-3' : 'top-14',
                )}
              >
                <RadarView
                  field={field}
                  version={version}
                  product="vel"
                  roi={closeUp(at, size)}
                  aspect={1}
                  probe={false}
                  bare
                  label="Close up of the rotation"
                  className="rounded-none shadow-none"
                />
                <span className="absolute top-1.5 left-1.5 rounded bg-[rgb(8_9_12/0.75)] px-1.5 py-0.5 text-2xs font-medium whitespace-nowrap text-white/85">
                  Close up
                  <span className="num text-white/60"> {size === 'broad' ? '10' : '5'} mi</span>
                </span>
              </div>
            </div>
          </RadarView>
          <ScaleBar product="vel" className="mt-3" />

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            <SegmentedControl
              value={size}
              onChange={setSize}
              options={SIZE_OPTIONS}
              label="Size of the rotation"
              size="sm"
            />
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <Switch checked={showWind} onChange={setShowWind} label="Show the true wind" />
              True wind
            </label>
          </div>
          <div
            className="mt-3 flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Move the spin"
          >
            <span className="mr-1 text-xs text-ink-3">Put it</span>
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setAt(clampPos(...p.at))}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-ink-2 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Reading
              label="Toward the radar"
              value={Math.abs(Math.round(couplet.inbound))}
              unit="kt"
              swatch="#02fc02"
            />
            <Reading
              label="Away from the radar"
              value={Math.round(couplet.outbound)}
              unit="kt"
              swatch="#fe0000"
            />
            <Reading
              label="Rotational velocity"
              value={Math.round(vr)}
              unit="kt"
              hint="Average of the two"
            />
            <Reading
              label="Peaks apart"
              value={kmToMiles(couplet.separationKm).toFixed(1)}
              unit="mi"
              hint={
                kind !== 'tight'
                  ? 'Spread out'
                  : gateToGate
                    ? 'Side by side: gate to gate'
                    : 'Close together'
              }
            />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={kind + size}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: ease.outExpo }}
              className={cn(
                'rounded-lg p-3.5 text-sm',
                kind === 'tight'
                  ? 'bg-status-critical/10 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-critical)_40%,transparent)]'
                  : 'bg-surface-raised shadow-hairline',
              )}
              aria-live="polite"
            >
              <p className="font-semibold text-ink">
                {kind === 'tight'
                  ? 'A tight couplet'
                  : kind === 'broad'
                    ? 'Broad rotation'
                    : 'Weak rotation'}
              </p>
              <p className="mt-1 text-ink-2">
                {kind === 'tight'
                  ? 'Bright green right next to bright red, in neighboring beams. Forecasters call this gate to gate shear: intense rotation packed into a small space. It is what forecasters look for when a tornado is forming or on the ground, though it does not guarantee one.'
                  : kind === 'broad'
                    ? 'Green and red pair up, but miles apart. This is a mesocyclone: the storm is rotating, which is worth watching closely, but the spin is spread out.'
                    : 'The radar is barely seeing the spin from here.'}
              </p>
            </motion.div>
          </AnimatePresence>
          <div className="rounded-lg bg-surface-raised p-3.5 text-sm shadow-hairline">
            <p className="font-semibold text-ink">What the beam is doing here</p>
            <p className="mt-1 text-ink-2">
              <span className="num">{Math.round(kmToMiles(range))}</span> miles out, the lowest beam
              is about{' '}
              <span className="num">{ft(beamHeightKm(range)).toLocaleString('en-US')}</span> feet up
              and <span className="num">{ft(beamWidthKm(range)).toLocaleString('en-US')}</span> feet
              wide.
              {size === 'tight' &&
                (vr < trueKt * 0.72
                  ? ` The vortex is narrower than that, so the radar averages it away: the real winds reach about ${Math.round(trueKt)} knots, but it reads ${Math.round(vr)}.`
                  : ` Close in, the beam is narrow enough to resolve most of the ${Math.round(trueKt)} knot winds.`)}
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <Fact title="Green on the left, red on the right">
          Stand at the radar and look toward a storm spinning counterclockwise, the way most
          supercells turn in the Northern Hemisphere. Air coming toward you is always on the left
          and air going away is on the right, wherever the storm sits.
        </Fact>
        <Fact title="Zero runs along the beam">
          Air crossing the beam has no part moving toward or away from the radar, so it reads as
          zero. In a spinning storm that gray line runs straight out from the radar through the
          center, splitting green from red.
        </Fact>
        <Fact title="Always less than the real wind">
          The radar only measures the part of the wind along its beam, so a reading is never faster
          than the true wind. It matches only where the wind blows straight toward or away from the
          radar.
        </Fact>
      </div>
    </section>
  );
}

function Reading({
  label,
  value,
  unit,
  hint,
  swatch,
}: {
  label: string;
  value: number | string;
  unit: string;
  hint?: string;
  swatch?: string;
}) {
  return (
    <div className="rounded-lg bg-surface-raised p-3 shadow-hairline">
      <p className="label flex items-center gap-1.5">
        {swatch && (
          <span className="size-2 rounded-full" style={{ background: swatch }} aria-hidden />
        )}
        {label}
      </p>
      <p className="mt-1 flex items-baseline gap-1">
        <span className="num text-xl font-semibold tracking-tight text-ink">{value}</span>
        <span className="text-sm text-ink-3">{unit}</span>
      </p>
      {hint && <p className="mt-0.5 text-2xs text-ink-3">{hint}</p>}
    </div>
  );
}

/** The beam line through the vortex, the true wind around it, and the measured peaks. */
function BeamOverlay({
  view,
  at,
  size,
  showWind,
  couplet,
}: {
  view: View;
  at: [number, number];
  size: VortexSize;
  showWind: boolean;
  couplet: ReturnType<typeof measureCouplet>;
}) {
  const [sx, sy] = project(view, 0, 0);
  const [px, py] = project(view, at[0], at[1]);
  const r = Math.hypot(at[0], at[1]);
  const ux = at[0] / r;
  const uy = at[1] / r;
  const [ex, ey] = project(view, at[0] + ux * 14, at[1] + uy * 14);
  const ring = size === 'broad' ? VORTEX.broad.coreKm * 1.15 : 2.4;
  const ringPx = ring / view.k;
  const arrows = [];
  if (showWind) {
    const v = VORTEX[size];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dx = Math.cos(a) * ring;
      const dy = Math.sin(a) * ring;
      // Show the tight vortex's wind on its broader parent ring, scaled for legibility.
      const [u, w] = size === 'broad' ? rankine(dx, dy, v.coreKm, v.vmax) : rankine(dx, dy, 3, 9);
      const radial = radialComponent(u, w, at[0] + dx, at[1] + dy);
      const speed = Math.hypot(u, w) || 1;
      const frac = radial / speed;
      const color = frac < -0.35 ? '#02fc02' : frac > 0.35 ? '#ff3b3b' : '#d0d0d0';
      const [ax, ay] = project(view, at[0] + dx, at[1] + dy);
      const len = 16;
      const bx = ax + (u / speed) * len;
      const by = ay - (w / speed) * len;
      arrows.push({ ax, ay, bx, by, color, i });
    }
  }
  const [ix, iy] = project(view, ...couplet.inAt);
  const [ox, oy] = project(view, ...couplet.outAt);
  return (
    <g>
      <defs>
        {['#02fc02', '#ff3b3b', '#d0d0d0'].map((c) => (
          <marker
            key={c}
            id={`radar-arrow-${c.slice(1)}`}
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" fill={c} />
          </marker>
        ))}
      </defs>
      <line
        x1={sx}
        y1={sy}
        x2={ex}
        y2={ey}
        stroke="rgb(255 255 255 / 0.5)"
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      <text
        x={sx + (px - sx) * 0.45}
        y={sy + (py - sy) * 0.45 - 6}
        fill="rgb(255 255 255 / 0.75)"
        fontSize={10}
        fontWeight={600}
        textAnchor="middle"
        style={{ paintOrder: 'stroke', stroke: 'rgb(8 9 12 / 0.85)', strokeWidth: 3 }}
      >
        beam
      </text>
      <circle
        cx={px}
        cy={py}
        r={ringPx}
        fill="none"
        stroke="rgb(255 255 255 / 0.28)"
        strokeWidth={1}
      />
      {arrows.map((a) => (
        <line
          key={a.i}
          x1={a.ax}
          y1={a.ay}
          x2={a.bx}
          y2={a.by}
          stroke={a.color}
          strokeWidth={2}
          markerEnd={`url(#radar-arrow-${a.color.slice(1)})`}
          style={{ filter: 'drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9))' }}
        />
      ))}
      <circle cx={ix} cy={iy} r={4} fill="none" stroke="white" strokeWidth={1.5} />
      <circle cx={ox} cy={oy} r={4} fill="none" stroke="white" strokeWidth={1.5} />
      <g
        transform={`translate(${px} ${py})`}
        style={{ filter: 'drop-shadow(0 0 2px rgb(0 0 0 / 0.9))' }}
      >
        {/* A grab ring that leaves the couplet itself visible; the arcs turn counterclockwise. */}
        <circle
          r={17}
          fill="none"
          stroke="white"
          strokeOpacity={0.9}
          strokeWidth={1.4}
          strokeDasharray="20 6.7"
        />
        <path d="M 14.6 -9.6 L 20 -5.1 L 13.4 -2.7 Z" fill="white" />
        <path d="M -14.6 9.6 L -20 5.1 L -13.4 2.7 Z" fill="white" />
      </g>
    </g>
  );
}

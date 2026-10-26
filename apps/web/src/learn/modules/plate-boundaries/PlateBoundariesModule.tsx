import { Activity, ArrowLeftRight, Flame } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Fact, Readout, Stage } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { boundaryX, depthToY, FX0, FX1, FY1, KM, SY, VIEW_H, VIEW_W, type Layer } from './geometry';
import { PlateScene } from './PlateScene';
import {
  ARC_SLAB_DEPTH_KM,
  BOUNDARIES,
  DEPTH_COLORS,
  KINDS,
  parseFocus,
  RING_OF_FIRE_SHARE,
  slabXAtDepth,
  type BoundaryKind,
} from './science';

const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

const LAYERS: Array<{
  id: Layer;
  label: string;
  icon: ReactNode;
  text: (k: BoundaryKind) => string;
}> = [
  {
    id: 'motion',
    label: 'How the plates move',
    icon: <ArrowLeftRight className="size-4" />,
    text: (k) => BOUNDARIES[k].motion,
  },
  {
    id: 'quakes',
    label: 'Where earthquakes happen',
    icon: <Activity className="size-4" />,
    text: (k) => BOUNDARIES[k].quakes,
  },
  {
    id: 'volcanoes',
    label: 'Volcanoes',
    icon: <Flame className="size-4" />,
    text: (k) => BOUNDARIES[k].volcanoes,
  },
];

interface SceneLabel {
  text: string;
  x: number;
  y: number;
  tone?: 'ink' | 'warm' | 'cool';
  align?: 'center' | 'left';
}

function labelsFor(kind: BoundaryKind): SceneLabel[] {
  const bx = boundaryX(kind);
  if (kind === 'divergent')
    return [
      { text: 'Mid-ocean ridge', x: bx + 70, y: SY - 72 },
      { text: 'Ocean plate', x: FX0 + 120, y: SY + 26 },
      { text: 'Ocean plate', x: FX1 - 120, y: SY + 26 },
      { text: 'Hot rock rising', x: bx + 110, y: depthToY(170), tone: 'warm' },
      { text: 'Mantle', x: FX0 + 150, y: depthToY(420) },
    ];
  if (kind === 'transform')
    return [
      { text: 'Fault', x: bx + 70, y: SY - 72 },
      { text: 'This side slides away from you', x: bx - 170, y: SY + 66 },
      { text: 'This side slides toward you', x: bx + 170, y: SY + 66 },
      { text: 'Mantle', x: FX0 + 150, y: depthToY(420) },
    ];
  const arcX = bx + slabXAtDepth(ARC_SLAB_DEPTH_KM) * KM;
  return [
    { text: 'Trench', x: bx - 24, y: SY - 72 },
    { text: 'Volcanic arc', x: arcX + 92, y: SY - 94, tone: 'warm' },
    { text: 'Ocean plate', x: FX0 + 110, y: SY + 22 },
    { text: 'Continental plate', x: FX1 - 120, y: SY + 22 },
    { text: 'Sinking slab', x: bx + slabXAtDepth(420) * KM - 80, y: depthToY(420) },
    { text: 'Water from the slab melts rock', x: arcX + 150, y: depthToY(150), tone: 'cool' },
    { text: 'Mantle', x: FX0 + 110, y: depthToY(420) },
  ];
}

export default function PlateBoundariesModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [kind, setKind] = useState<BoundaryKind>(() => parseFocus(focus));
  const [highlight, setHighlight] = useState<Layer | null>(null);
  const b = BOUNDARIES[kind];

  const label = `${b.name} boundary, cut open. ${b.definition} ${b.motion} Earthquakes: ${b.quakes} Volcanoes: ${b.volcanoes}`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        Earth&apos;s outer shell is broken into plates that slowly pull apart, collide, or slide
        past each other. What happens at their edges decides where earthquakes strike and where
        volcanoes rise. Pick a boundary and look inside.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <Stage
            label={label}
            overlay={
              <div className="absolute inset-0">
                {[
                  { d: 100, text: '100 km' },
                  { d: 300, text: '300 km' },
                  { d: 700, text: '700 km' },
                ].map((t) => (
                  <span
                    key={t.d}
                    className="num absolute -translate-y-full text-[9px] whitespace-nowrap text-white/60 sm:text-[10px]"
                    style={{ left: pct(FX1 + 6, VIEW_W), top: pct(depthToY(t.d) - 4, VIEW_H) }}
                  >
                    {t.text}
                  </span>
                ))}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={kind}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="absolute inset-0"
                  >
                    {labelsFor(kind).map((l) => (
                      <span
                        key={l.text + l.x}
                        className={cn(
                          'absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap backdrop-blur-sm sm:text-2xs',
                          l.tone === 'warm'
                            ? 'text-[#ffc89a]'
                            : l.tone === 'cool'
                              ? 'text-[#a9d8ff]'
                              : 'text-white/90',
                          // Small screens keep only the essentials.
                          (l.text === 'Mantle' || l.text.startsWith('Water')) && 'max-sm:hidden',
                        )}
                        style={{ left: pct(l.x, VIEW_W), top: pct(l.y, VIEW_H) }}
                      >
                        {l.text}
                      </span>
                    ))}
                  </motion.div>
                </AnimatePresence>
                <div
                  className="absolute flex -translate-y-full flex-col gap-1 rounded-lg bg-black/45 px-2.5 py-2 text-[10px] text-white/80 backdrop-blur-sm max-sm:hidden sm:text-2xs"
                  style={{ left: pct(FX0 + 10, VIEW_W), top: pct(FY1 - 10, VIEW_H) }}
                >
                  {(
                    [
                      ['shallow', 'Shallow, under 70 km'],
                      ['intermediate', '70 to 300 km'],
                      ['deep', 'Deep, 300 to 700 km'],
                    ] as const
                  ).map(([k, text]) => (
                    <span key={k} className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: DEPTH_COLORS[k] }}
                      />
                      {text}
                    </span>
                  ))}
                </div>
              </div>
            }
          >
            <PlateScene kind={kind} highlight={highlight} reducedMotion={reduced} />
          </Stage>
          <SegmentedControl
            value={kind}
            onChange={setKind}
            label="Plate boundary type"
            stretch
            className="mt-4"
            options={KINDS.map((k) => ({ value: k, label: BOUNDARIES[k].name }))}
          />
          <p className="mt-2 text-xs text-ink-3">
            Depths in the cut face are to scale, the same for all three boundaries. Mountains and
            volcanoes are exaggerated so you can see them.
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={kind}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="text-sm font-medium text-hazard-earthquake">{b.tagline}</p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
                {b.name} boundary
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{b.definition}</p>
            </motion.div>
          </AnimatePresence>

          <div className="grid grid-cols-2 gap-3">
            <Readout
              label="Deepest earthquakes"
              value={`about ${b.deepestKm}`}
              unit="km"
              size="md"
            />
            <Readout
              label="Volcanoes"
              value={
                kind === 'transform'
                  ? 'Rare'
                  : kind === 'divergent'
                    ? 'Along the ridge'
                    : 'In an arc'
              }
              size="md"
            />
          </div>

          <div>
            <p className="label">What to look for</p>
            <ul className="mt-2 flex flex-col">
              {LAYERS.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onPointerEnter={() => setHighlight(l.id)}
                    onPointerLeave={() => setHighlight(null)}
                    onFocus={() => setHighlight(l.id)}
                    onBlur={() => setHighlight(null)}
                    className={cn(
                      'duration-fast flex w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors',
                      highlight === l.id ? 'bg-hover' : 'hover:bg-hover',
                    )}
                  >
                    <span className="mt-0.5 text-ink-3">{l.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{l.label}</span>
                      <span className="block text-xs leading-relaxed text-ink-3">
                        {l.text(kind)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <section aria-labelledby="pb-examples">
        <p className="label" id="pb-examples">
          Real examples
        </p>
        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {KINDS.map((k) => {
            const ex = BOUNDARIES[k].example;
            const active = k === kind;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                aria-pressed={active}
                className={cn(
                  'duration-base flex flex-col items-start justify-start rounded-lg p-3.5 text-left text-sm transition-colors',
                  active
                    ? 'bg-accent-soft shadow-[inset_0_0_0_1px_var(--color-accent-line)]'
                    : 'bg-surface-raised shadow-hairline hover:bg-hover',
                )}
              >
                <span className="label">{BOUNDARIES[k].name}</span>
                <span className="mt-1 block font-semibold text-ink">{ex.name}</span>
                <span className="block text-xs text-ink-3">{ex.where}</span>
                <span className="mt-2 flex flex-col gap-1.5 text-ink-2">
                  {ex.facts.map((f) => (
                    <span key={f} className="block">
                      {f}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-3">
        <Fact title="Why deep earthquakes need a sinking plate">
          <p>
            Deep down, the mantle is too hot for most rock to break suddenly. A sinking ocean slab
            is cold compared with the mantle around it, so faults inside it stay brittle. That is
            how earthquakes happen as deep as about 700 km, and only in subduction zones.
          </p>
        </Fact>
        <Fact title="The Ring of Fire">
          <p>
            The rim of the Pacific Ocean is the world&apos;s greatest earthquake belt. About{' '}
            <span className="num font-medium text-ink">{RING_OF_FIRE_SHARE}%</span> of the
            planet&apos;s largest earthquakes happen along it, including at the Japan Trench.
          </p>
        </Fact>
        <Fact title="Nobody can predict earthquakes" tone="accent">
          <p>
            Knowing where the boundaries are tells us where earthquakes are likely, not when. No
            scientist has ever predicted a major earthquake, and the USGS does not expect to be able
            to in the foreseeable future.
          </p>
        </Fact>
      </div>
    </div>
  );
}

import { HAZARDS, type HazardGroup, type HazardType } from '@terra/shared';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { ease } from '../../design/motion';
import { useSpcOutlook } from '../../data/queries';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardGlyph } from '../ui/HazardGlyph';

const LEGEND_KEY = 'terra-watch:legend-open';

const GROUPS: Array<{ group: HazardGroup; hazard: HazardType; label: string }> = [
  { group: 'earthquakes', hazard: 'earthquake', label: 'Earthquakes' },
  { group: 'tornadoes', hazard: 'tornado', label: 'Severe storms' },
  { group: 'storms', hazard: 'tropical-cyclone', label: 'Cyclones' },
  { group: 'fires', hazard: 'wildfire', label: 'Wildfires' },
  { group: 'volcanoes', hazard: 'volcano', label: 'Volcanoes' },
  { group: 'floods', hazard: 'flood', label: 'Floods' },
  { group: 'other', hazard: 'other', label: 'Other' },
];

/** Same ramp as the globe's fire layer, low to intense radiative power. */
const FIRE_RAMP = ['#b8361a', '#e8661a', '#ff9a3c', '#ffd27a', '#fff2cf'];

function readOpen(): boolean {
  try {
    return localStorage.getItem(LEGEND_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Marker key. Only lists what the current toggles can draw, and mirrors how the globe draws it. */
export function Legend({ forceCollapsed = false }: { forceCollapsed?: boolean }) {
  const mode = useAppStore((s) => s.mode);
  const layers = useAppStore((s) => s.layers);
  const outlook = useSpcOutlook(layers.outlook);
  const [open, setOpenState] = useState(() => readOpen());
  const setOpen = (update: (open: boolean) => boolean) =>
    setOpenState((prev) => {
      const next = update(prev);
      try {
        localStorage.setItem(LEGEND_KEY, next ? '1' : '0');
      } catch {
        /* storage unavailable: the choice just is not remembered */
      }
      return next;
    });
  const pro = mode === 'meteorologist';
  const expanded = open && !forceCollapsed;
  const shown = GROUPS.filter((g) => layers.groups[g.group]);
  const severe = layers.groups.tornadoes || layers.groups.floods || layers.groups.storms;
  const categorical = layers.outlook ? (outlook.data?.categorical ?? []) : [];

  return (
    <motion.div
      layout
      transition={{ duration: 0.26, ease: ease.outExpo }}
      className={cn('glass rounded-lg text-xs', expanded ? 'w-60' : 'w-auto')}
    >
      <button
        type="button"
        aria-expanded={expanded}
        disabled={forceCollapsed}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left disabled:cursor-default"
      >
        <span className="label">Legend</span>
        <ChevronDown
          className={cn(
            'duration-base size-3.5 text-ink-3 transition-transform',
            !expanded && '-rotate-90',
          )}
          aria-hidden
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: ease.outExpo }}
            className="overflow-hidden"
          >
            <div className="flex max-h-[min(58vh,520px)] flex-col gap-3 overflow-y-auto px-3 pb-3">
              {shown.length > 0 && (
                <ul className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                  {shown.map((g) => {
                    const meta = HAZARDS[g.hazard];
                    return (
                      <li key={g.group} className="flex items-center gap-1.5 text-ink-2">
                        <HazardGlyph
                          glyph={meta.glyph}
                          color={`var(${meta.colorToken})`}
                          className="size-3.5"
                        />
                        <span className="truncate">{g.label}</span>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Group>
                <Row
                  icon={<Pulse />}
                  text={pro ? 'Under 1 h old, or ongoing' : 'New or still happening'}
                />
                <Row
                  icon={<Ripple />}
                  text={pro ? 'Severity High or Extreme' : 'Strong or dangerous'}
                />
                <Row
                  icon={<Dot size={8} faded />}
                  text={pro ? 'Opacity decays with age' : 'Older events fade out'}
                />
                <Row
                  icon={<ClusterDot />}
                  text={pro ? 'Cluster of minor events' : 'Group of smaller events'}
                />
                {layers.groups.earthquakes && (
                  <Row
                    icon={<Sizes />}
                    text={pro ? 'Quake size scales with magnitude' : 'Bigger dot, bigger quake'}
                  />
                )}
              </Group>

              {severe && (
                <Group>
                  {layers.warnings && (
                    <Row
                      icon={<Outline solid />}
                      text={pro ? 'Warning polygon (NWS)' : 'Warning: act now'}
                    />
                  )}
                  {layers.watches && (
                    <Row icon={<Outline />} text={pro ? 'Watch area' : 'Watch: be ready'} />
                  )}
                  <Row
                    icon={<Outline emergency solid />}
                    text={
                      pro ? 'Tornado or flash flood emergency' : 'Emergency: rare, life threatening'
                    }
                  />
                  {layers.groups.storms && (
                    <Row
                      icon={<Cone />}
                      text={
                        pro ? 'NHC cone, ~67% of track errors' : 'Where the storm center may go'
                      }
                    />
                  )}
                </Group>
              )}

              {layers.groups.fires && layers.detections && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-ink-2">
                    {pro ? 'FIRMS fire radiative power' : 'Satellite fire detections'}
                  </p>
                  <div
                    className="h-1.5 rounded-full"
                    style={{ background: `linear-gradient(90deg, ${FIRE_RAMP.join(', ')})` }}
                    aria-hidden
                  />
                  <div className="num flex justify-between text-2xs text-ink-3">
                    <span>{pro ? '1 MW' : 'Small'}</span>
                    <span>{pro ? '1,500+ MW' : 'Intense'}</span>
                  </div>
                </div>
              )}

              {categorical.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-ink-2">SPC Day 1 outlook</p>
                  <div
                    className="flex gap-0.5"
                    role="list"
                    aria-label="Outlook categories, lowest to highest"
                  >
                    {categorical.map((f) => (
                      <span
                        key={f.label}
                        role="listitem"
                        title={f.label2}
                        className="flex flex-1 flex-col items-center gap-1"
                      >
                        <span
                          className="h-2 w-full rounded-[3px]"
                          style={{ background: f.fill, boxShadow: `inset 0 0 0 1px ${f.stroke}` }}
                        />
                        <span className="num text-2xs text-ink-3">{f.label}</span>
                      </span>
                    ))}
                  </div>
                  {(outlook.data?.cig.tornado.length ?? 0) > 0 && (
                    <Row icon={<Hatch />} text="Hatched: higher end tornado potential" />
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="hairline-t flex flex-col gap-1.5 pt-2.5">{children}</div>;
}

function Row({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5 text-ink-2">
      <span className="flex size-6 shrink-0 items-center justify-center">{icon}</span>
      {text}
    </div>
  );
}

const glow = 'var(--globe-hazard-earthquake)';

function Dot({ size, faded, color = glow }: { size: number; faded?: boolean; color?: string }) {
  return (
    <span
      className="rounded-full"
      style={{
        width: size,
        height: size,
        opacity: faded ? 0.45 : 1,
        background: `radial-gradient(circle, #fff 0%, ${color} 45%, ${color} 70%)`,
        boxShadow: `0 0 ${size * 0.9}px ${size * 0.25}px color-mix(in oklab, ${color} 55%, transparent)`,
      }}
    />
  );
}

function Sizes() {
  return (
    <span className="flex items-center gap-0.5">
      <Dot size={4} />
      <Dot size={6} />
      <Dot size={9} />
    </span>
  );
}

function Pulse() {
  return (
    <span className="relative flex size-6 items-center justify-center">
      <span
        className="absolute size-5 rounded-full border motion-safe:animate-ping"
        style={{ borderColor: glow }}
      />
      <Dot size={7} />
    </span>
  );
}

function Ripple() {
  return (
    <span className="relative flex size-6 items-center justify-center">
      <span
        className="absolute size-6 rounded-full border opacity-40"
        style={{ borderColor: glow }}
      />
      <span
        className="absolute size-4 rounded-full border opacity-70"
        style={{ borderColor: glow }}
      />
      <Dot size={7} />
    </span>
  );
}

function ClusterDot() {
  return (
    <span
      className="num flex size-5 items-center justify-center rounded-full bg-[#0b0f1a] text-[9px] font-semibold text-[#f4f6fb]"
      style={{
        boxShadow: `inset 0 0 0 1.5px ${glow}, 0 0 8px color-mix(in oklab, ${glow} 60%, transparent)`,
      }}
    >
      12
    </span>
  );
}

function Outline({ solid, emergency }: { solid?: boolean; emergency?: boolean }) {
  const c = emergency ? '#ff4dd8' : 'var(--globe-hazard-tornado)';
  return (
    <span
      className="h-3.5 w-5 rounded-[3px]"
      style={{
        border: `${solid ? 2 : 1.5}px ${solid ? 'solid' : 'dashed'} ${c}`,
        background: `color-mix(in oklab, ${c} ${solid ? 26 : 8}%, transparent)`,
        boxShadow: solid ? `0 0 6px color-mix(in oklab, ${c} 60%, transparent)` : undefined,
      }}
    />
  );
}

function Cone() {
  return (
    <svg viewBox="0 0 22 14" className="h-3.5 w-5" aria-hidden>
      <path
        d="M2 7 L20 1.5 Q21.5 7 20 12.5 Z"
        fill="color-mix(in oklab, var(--globe-hazard-cyclone) 22%, transparent)"
        stroke="#fff"
        strokeOpacity="0.6"
        strokeDasharray="2 2"
      />
      <circle cx="3" cy="7" r="2" fill="var(--globe-hazard-cyclone)" />
    </svg>
  );
}

function Hatch() {
  return (
    <span
      className="h-3.5 w-5 rounded-[3px]"
      style={{
        background: 'repeating-linear-gradient(45deg, #0a0c12 0 2px, transparent 2px 5px)',
        boxShadow: 'inset 0 0 0 1px var(--color-line-strong)',
      }}
    />
  );
}

import { ArrowUp, Pause, Play, RotateCcw, Satellite } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Slider } from '../../../components/ui/Slider';
import { Fact, Readout, Stage } from '../../kit';
import type { LearnModuleProps } from '../../types';
import {
  CELL_M,
  compassName,
  DRYNESS,
  DRYNESS_ORDER,
  GRID_H,
  GRID_W,
  hillHeight,
  type Dryness,
  type FireConditions,
} from './science';
import { DEFAULT_IGNITION, PALETTE, useFireSim, type SatelliteView } from './useFireSim';
import { WindCompass } from './WindCompass';

const SATELLITE_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'viirs', label: 'VIIRS 375 m' },
  { value: 'modis', label: 'MODIS 1 km' },
] as const satisfies readonly { value: SatelliteView; label: string }[];

const DRYNESS_OPTIONS = DRYNESS_ORDER.map((d) => ({ value: d, label: DRYNESS[d].label }));

const rgb = (c: readonly number[]) => `rgb(${c.join(' ')})`;

const legendFor = (dryness: Dryness) => {
  const pal = PALETTE[dryness];
  return [
    { label: 'Grass', swatch: rgb(pal.grass) },
    { label: 'Shrubs', swatch: rgb(pal.shrub) },
    { label: 'Forest', swatch: rgb(pal.forest.map((v) => v * 0.8)) },
    {
      label: 'Lake and road: no fuel',
      swatch: 'linear-gradient(135deg, #24465e 50%, #96826a 50%)',
    },
    { label: 'Burned', swatch: '#2c2826' },
  ];
};

function focusSettings(focus: string | undefined): {
  satellite: SatelliteView;
} {
  const f = focus?.toLowerCase();
  if (f === 'modis') return { satellite: 'modis' };
  if (f === 'frp' || f === 'viirs' || f === 'satellite') return { satellite: 'viirs' };
  return { satellite: 'off' };
}

const formatHa = (ha: number) =>
  ha === 0 ? '0' : ha < 10 ? ha.toFixed(1) : Math.round(ha).toLocaleString('en-US');

export default function WildfireModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [windMph, setWindMph] = useState(15);
  const [windFrom, setWindFrom] = useState(270);
  const [slope, setSlope] = useState(20);
  const [dryness, setDryness] = useState<Dryness>('very-dry');
  const [paused, setPaused] = useState(false);
  const [satellite, setSatellite] = useState<SatelliteView>(() => focusSettings(focus).satellite);

  const conditions = useMemo<FireConditions>(
    () => ({ windMph, windFromDeg: windFrom, slopeDeg: slope, dryness }),
    [windMph, windFrom, slope, dryness],
  );
  const { canvasRef, stats, ignite, reset, cursor, setCursor, hideCursor } = useFireSim({
    conditions,
    paused,
    satellite,
    reducedMotion: reduced,
  });

  // Light the first fire on open, once, so the map is alive straight away.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    ignite(DEFAULT_IGNITION.x, DEFAULT_IGNITION.y);
  }, [ignite]);

  const surface = useRef<HTMLDivElement>(null);
  const cellAt = (e: PointerEvent) => {
    const rect = surface.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * GRID_W - 0.5,
      y: ((e.clientY - rect.top) / rect.height) * GRID_H - 0.5,
    };
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 6 : 2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      setCursor(cursor.x + move[0], cursor.y + move[1]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      ignite(cursor.x, cursor.y);
    }
  };

  const windName = compassName(windFrom);
  const towardName = compassName(windFrom + 180);
  const hillM = Math.round(hillHeight(slope));
  const status = stats.running
    ? windMph > 0
      ? `The fire is burning and runs fastest toward the ${towardName}${slope > 0 ? ', and up the hill' : ''}.`
      : `The fire is burning${slope > 0 ? ' and runs fastest up the hill' : ' and spreads evenly'}.`
    : stats.started
      ? `The fire is out after burning about ${formatHa(stats.burnedHa)} hectares.`
      : 'No fire yet.';
  const stageLabel = `Fire spread map, a simplified model, seen from above. Wind ${windMph > 0 ? `from the ${windName} at ${windMph} mph` : 'calm'}, a hill with ${slope} degree slopes, ${DRYNESS[dryness].label.toLowerCase()} fuel. ${status}`;

  const detectionCount = satellite === 'modis' ? stats.modis : stats.viirs;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        A wildfire spreads one patch of fuel at a time, as heat from the flames dries and lights
        whatever is next to them. Wind, slope, and how dry the plants are decide how fast that
        happens and in which direction. Set the conditions, then click the map to light a fire and
        watch it run.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          <Stage
            aspect={GRID_W / GRID_H}
            label={stageLabel}
            overlay={
              <>
                <div
                  ref={surface}
                  tabIndex={0}
                  role="application"
                  aria-label="Fire map. Arrow keys move the cursor, hold Shift to move faster, Enter lights a fire."
                  aria-describedby="wildfire-status"
                  onPointerDown={(e) => {
                    const c = cellAt(e);
                    setCursor(c.x, c.y, e.pointerType === 'mouse');
                    ignite(c.x, c.y);
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    const c = cellAt(e);
                    setCursor(c.x, c.y);
                  }}
                  onPointerLeave={() => {
                    if (document.activeElement !== surface.current) hideCursor();
                  }}
                  onFocus={() => setCursor(cursor.x, cursor.y)}
                  onBlur={hideCursor}
                  onKeyDown={onKeyDown}
                  className="pointer-events-auto absolute inset-0 cursor-crosshair rounded-xl focus-visible:outline-offset-[-3px]"
                />
                <p id="wildfire-status" className="sr-only">
                  {status}
                </p>
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur">
                      Simplified model
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 py-1 pr-2.5 pl-2 text-xs font-medium text-white/90 backdrop-blur">
                      {windMph > 0 ? (
                        <>
                          <ArrowUp
                            aria-hidden
                            className="duration-base size-3.5 transition-transform"
                            style={{ transform: `rotate(${windFrom + 180}deg)` }}
                          />
                          <span className="num">{windMph} mph</span>
                          <span className="hidden text-white/60 sm:inline">
                            from the {windName}
                          </span>
                        </>
                      ) : (
                        'Calm'
                      )}
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div className="pointer-events-auto flex gap-2">
                      <OverlayButton
                        onClick={() => setPaused((p) => !p)}
                        disabled={reduced || !stats.running}
                        label={paused ? 'Resume' : 'Pause'}
                      >
                        {paused ? (
                          <Play className="size-4" aria-hidden />
                        ) : (
                          <Pause className="size-4" aria-hidden />
                        )}
                      </OverlayButton>
                      <OverlayButton onClick={reset} disabled={!stats.started} label="Clear">
                        <RotateCcw className="size-4" aria-hidden />
                      </OverlayButton>
                    </div>
                    {satellite !== 'off' ? (
                      <span className="mb-7 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium text-white/90 backdrop-blur sm:mb-8">
                        <Satellite className="size-3.5" aria-hidden />
                        <span className="num">{detectionCount}</span>
                        {satellite === 'modis' ? 'MODIS' : 'VIIRS'}{' '}
                        {detectionCount === 1 ? 'detection' : 'detections'}
                      </span>
                    ) : (
                      <span />
                    )}
                  </div>
                </div>
                <ScaleBar />
              </>
            }
          >
            <canvas ref={canvasRef} className="block h-full w-full" />
          </Stage>

          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="label inline-flex items-center gap-1.5">
                <Satellite className="size-3.5" aria-hidden /> Satellite view
              </span>
              <SegmentedControl
                value={satellite}
                options={SATELLITE_OPTIONS}
                onChange={setSatellite}
                label="Satellite pixel grid"
                size="sm"
              />
            </div>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-2xs text-ink-3" aria-label="Map key">
              {legendFor(dryness).map((l) => (
                <li key={l.label} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-[3px] shadow-hairline"
                    style={{ background: l.swatch }}
                  />
                  {l.label}
                </li>
              ))}
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{
                    background: 'radial-gradient(circle, #ffe39a 0%, #ff7a1f 60%, #c2300c 100%)',
                  }}
                />
                Burning
              </li>
            </ul>
          </div>
          <p className="mt-2 text-2xs text-ink-3">
            {reduced
              ? 'Reduced motion is on, so each fire jumps straight to its final burn scar. Change the wind or slope to see the scar redraw.'
              : 'Click anywhere on the map to light another fire. With the keyboard, focus the map, move with the arrow keys, and press Enter.'}
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <div>
            <p className="label">Wind</p>
            <div className="mt-2 flex items-center gap-4">
              <WindCompass value={windFrom} onChange={setWindFrom} speed={windMph} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">
                  {windMph > 0 ? `From the ${windName}` : 'Calm'}
                </p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {windMph > 0
                    ? `Pushes flames and heat toward the ${towardName}, onto fresh fuel.`
                    : 'With no wind, the fire spreads at the same pace every way on flat ground.'}
                </p>
              </div>
            </div>
            <Slider
              label="Speed"
              value={windMph}
              min={0}
              max={40}
              step={5}
              onChange={setWindMph}
              format={(v) => `${v} mph`}
              className="mt-3 [&_output]:w-14 [&_output]:whitespace-nowrap"
            />
          </div>

          <div>
            <p className="label">Slope</p>
            <Slider
              label="Hill"
              value={slope}
              min={0}
              max={30}
              step={5}
              onChange={setSlope}
              format={(v) => `${v}°`}
              className="mt-2"
            />
            <p className="mt-1 text-xs text-ink-3">
              {slope === 0
                ? 'Flat ground. Turn it up to raise the hill in the middle of the map.'
                : `The hill rises about ${hillM} m. Fire usually climbs a slope faster than it spreads on flat ground, and creeps back down slowly.`}
            </p>
          </div>

          <div>
            <p className="label">Fuel dryness</p>
            <SegmentedControl
              value={dryness}
              options={DRYNESS_OPTIONS}
              onChange={setDryness}
              label="Fuel dryness"
              size="sm"
              stretch
              className="mt-2"
            />
            <p className="mt-2 text-xs text-ink-3">{DRYNESS[dryness].note}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-raised p-3.5 shadow-hairline">
            <Readout label="Burned" value={formatHa(stats.burnedHa)} unit="ha" size="md" />
            <Readout label="On fire now" value={formatHa(stats.burningHa)} unit="ha" size="md" />
            <Readout label="VIIRS pixels" value={stats.viirs} hint="375 m, with fire" size="md" />
            <Readout label="MODIS pixels" value={stats.modis} hint="1 km, with fire" size="md" />
          </div>
          <p className="-mt-2 text-2xs text-ink-3">
            The map is 3 by 1.75 km, in {CELL_M} m squares. One hectare is 100 by 100 m.
          </p>
        </aside>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Fact title="The fire triangle">
          <div className="flex items-start gap-3">
            <FireTriangle />
            <p>
              Fire needs heat, fuel, and oxygen. Take away any one and it goes out. Crews cut fire
              lines down to bare soil to starve a fire of fuel, while water and retardant cool it
              and smother it. On the map, the lake and the road have no fuel, so the fire stops
              there.
            </p>
          </div>
        </Fact>
        <Fact title="Fuel, weather, and the lay of the land">
          <p>
            Firefighters size up a fire by its fuels, the weather, and the topography. Moisture is
            the most important thing about fuel: heat has to boil the water off before plants can
            burn. Wind brings fresh oxygen and pushes the flames onto new fuel. And fire usually
            moves faster uphill than on flat ground or downhill.
          </p>
        </Fact>
        <Fact title="What a satellite fire detection is">
          <p>
            Satellites spot fires by their heat. NASA&apos;s FIRMS maps detections from VIIRS, with
            pixels about <span className="num">375</span> m across, and MODIS, about{' '}
            <span className="num">1</span> km. A detection marks the center of a pixel with at least
            one fire in it. The fire could fill the pixel or be a small hot spot, so the dot does
            not show its size.
          </p>
          <p className="mt-2 text-xs text-ink-3">
            Each of these satellites passes over most places about twice a day. Some hot spots are
            not wildfires at all: gas flares, volcanoes, and industrial sites show up too.
          </p>
        </Fact>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Fact title="Fire radiative power (FRP)" tone="accent">
          <p>
            Each detection also carries an FRP value: the rate of radiant heat given off by all the
            fires in that pixel, measured in megawatts. Bigger, hotter fires give off more, so FRP
            helps compare how intensely fires are burning. It also depends on where the fire sits
            inside the pixel, so treat it as a guide rather than a precise reading.
          </p>
        </Fact>
        <Fact title="A teaching model, not a forecast" tone="warn">
          <p>
            Real fires respond to far more than three settings, and fire behavior specialists use
            much more detailed tools. This sandbox only shows the direction of each effect. Terra
            Watch never predicts where a fire will go. If a fire is near you, follow evacuation
            orders from local officials.
          </p>
        </Fact>
      </div>
    </div>
  );
}

function OverlayButton({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-40"
    >
      {children}
      {label}
    </button>
  );
}

/** 500 m on the map, drawn to scale. */
function ScaleBar() {
  return (
    <div
      className="pointer-events-none absolute right-3 bottom-3 flex flex-col items-center sm:right-4 sm:bottom-4"
      style={{ width: `${(500 / (GRID_W * CELL_M)) * 100}%` }}
      aria-hidden
    >
      <span className="block h-1.5 w-full border-x-2 border-b-2 border-white/80" />
      <span className="num mt-0.5 text-2xs font-medium text-white/85 [text-shadow:0_1px_2px_rgb(0_0_0/0.7)]">
        500 m
      </span>
    </div>
  );
}

/** Heat, fuel, oxygen: three sides, one fire. */
function FireTriangle() {
  return (
    <svg viewBox="-12 0 144 98" className="w-24 shrink-0" aria-hidden>
      <path
        d="M60 10 L100 80 L20 80 Z"
        fill="none"
        stroke="var(--color-line-strong)"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M60 34 C70 46 72 56 66 64 C64 58 60 56 58 54 C58 60 54 64 52 66 C46 58 50 46 60 34 Z"
        fill="var(--color-hazard-wildfire)"
        opacity="0.9"
      />
      <text x="35" y="48" fontSize="11" fill="var(--color-ink-2)" fontWeight="600" textAnchor="end">
        Oxygen
      </text>
      <text x="85" y="48" fontSize="11" fill="var(--color-ink-2)" fontWeight="600">
        Heat
      </text>
      <text
        x="60"
        y="96"
        fontSize="11"
        fill="var(--color-ink-2)"
        fontWeight="600"
        textAnchor="middle"
      >
        Fuel
      </text>
    </svg>
  );
}

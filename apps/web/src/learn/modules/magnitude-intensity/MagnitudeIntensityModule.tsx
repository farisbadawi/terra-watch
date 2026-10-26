import { Play, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { Slider } from '../../../components/ui/Slider';
import { Fact, Readout, Stage } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { EnergyLadder } from './EnergyLadder';
import { clampPin, epicentralKm, TOWNS, type Point } from './map';
import { MapOverlay, MapScene } from './MapScene';
import { RoomScene } from './RoomScene';
import {
  caveatsFor,
  DEFAULT_SCENARIO,
  DEPTH_EXPLANATIONS,
  depthClass,
  depthFromSlider,
  energy,
  hypocentralKm,
  intensityAt,
  intensityBands,
  intensityLabel,
  intensityLevel,
  intensitySigma,
  MAGNITUDE_RANGE,
  mmiColor,
  mmiInk,
  NOTICE,
  parseFocus,
  roman,
  roomFor,
  scenarioForLevel,
  sliderFromDepth,
} from './science';

/** Where to drop the pin for a given distance: down and to the right of the epicenter. */
const placeAt = (km: number): Point => {
  const a = (-22 * Math.PI) / 180;
  return clampPin({ x: Math.cos(a) * km, y: Math.sin(a) * km });
};

function initialScenario(focus: string | undefined) {
  const f = parseFocus(focus);
  const depthKm = f.depthKm ?? DEFAULT_SCENARIO.depthKm;
  let magnitude = f.magnitude ?? DEFAULT_SCENARIO.magnitude;
  let pin = placeAt(DEFAULT_SCENARIO.epicentralKm);
  if (f.mmi != null) {
    const s = scenarioForLevel(f.mmi, magnitude, depthKm);
    magnitude = s.magnitude;
    pin = placeAt(s.epicentralKm);
  }
  return { magnitude, depthKm, pin };
}

const DEPTH_WORD = {
  shallow: 'Shallow',
  intermediate: 'Intermediate depth',
  deep: 'Deep',
} as const;

export default function MagnitudeIntensityModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [start] = useState(() => initialScenario(focus));
  const [magnitude, setMagnitude] = useState(start.magnitude);
  const [depthKm, setDepthKm] = useState(start.depthKm);
  const [pin, setPin] = useState<Point>(start.pin);
  const [quakeKey, setQuakeKey] = useState(() => (reduced ? 0 : 1));
  const [playing, setPlaying] = useState(!reduced);
  const [poke, setPoke] = useState({ key: 0, hold: 1.4 });
  // During a replay the room stays intact until the waves reach your pin.
  const [arrived, setArrived] = useState(reduced);

  const bands = useMemo(() => intensityBands(magnitude, depthKm), [magnitude, depthKm]);
  const epi = epicentralKm(pin);
  const rhyp = hypocentralKm(epi, depthKm);
  const mmi = intensityAt(magnitude, epi, depthKm);
  const level = intensityLevel(mmi);
  const sigma = intensitySigma(rhyp);
  const low = intensityLevel(mmi - sigma);
  const high = intensityLevel(mmi + sigma);
  const color = mmiColor(level);
  const caveats = caveatsFor(magnitude, rhyp);
  const dClass = depthClass(depthKm);

  const nudge = () => setPoke((p) => ({ key: p.key + 1, hold: 1.4 }));
  const movePin = (p: Point) => {
    setPin(p);
    nudge();
  };
  const changeMagnitude = (m: number) => {
    setMagnitude(
      Math.round(Math.max(MAGNITUDE_RANGE.min, Math.min(MAGNITUDE_RANGE.max, m)) * 10) / 10,
    );
    nudge();
  };
  const play = () => {
    setQuakeKey((k) => k + 1);
    setPlaying(true);
    setArrived(false);
  };

  const towns = TOWNS.map((t) => {
    const l = intensityLevel(intensityAt(magnitude, epicentralKm(t), depthKm));
    return `${t.name}, ${Math.round(epicentralKm(t))} km away: ${roman(l)}`;
  }).join('; ');
  const mapLabel = `Map of a magnitude ${magnitude.toFixed(1)} earthquake ${depthKm} km deep. You are ${Math.round(epi)} km from the epicenter and ${Math.round(rhyp)} km from the source underground. Typical shaking where you are: intensity ${roman(level)}, ${intensityLabel(level).toLowerCase()}. ${towns}.`;
  const pinLabel = `Your location: ${Math.round(epi)} km from the epicenter, intensity ${roman(level)}. Drag it, or use the arrow keys to move it. Hold Shift to move faster, Home to return to the epicenter.`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        Every earthquake gets one magnitude: a single number for how big it was at the source. But
        nobody feels a magnitude. What you feel is the intensity, the shaking where you are, and it
        is different at every spot. Move the pin and watch the same earthquake feel completely
        different.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <Stage
            aspect={16 / 10}
            label={mapLabel}
            overlay={
              <>
                <MapOverlay
                  bands={bands}
                  magnitude={magnitude}
                  depthKm={depthKm}
                  pin={pin}
                  onPin={movePin}
                  pinLabel={pinLabel}
                />
                <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3 sm:p-4">
                  <span className="num rounded-lg bg-black/55 px-2.5 py-1 text-sm font-semibold text-white shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)] backdrop-blur-md sm:text-md">
                    M{magnitude.toFixed(1)}
                    <span className="ml-1.5 text-xs font-medium text-white/70 sm:text-sm">
                      {depthKm} km deep
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={play}
                    disabled={playing || reduced}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-sm"
                  >
                    {quakeKey >= 1 ? (
                      <RotateCcw className="size-4" aria-hidden />
                    ) : (
                      <Play className="size-4" aria-hidden />
                    )}
                    {reduced
                      ? 'Animation off (reduced motion)'
                      : playing
                        ? 'Waves spreading'
                        : 'Play the earthquake'}
                  </button>
                </div>
              </>
            }
          >
            <MapScene
              bands={bands}
              depthKm={depthKm}
              pin={pin}
              onPin={movePin}
              quakeKey={quakeKey}
              reducedMotion={reduced}
              onArrive={() => {
                setArrived(true);
                setPoke((p) => ({ key: p.key + 1, hold: 1.6 + 0.8 * (magnitude - 4) }));
              }}
              onWavesDone={() => {
                setPlaying(false);
                setArrived(true);
              }}
            />
          </Stage>
          <p className="mt-2 text-xs text-ink-3">
            Drag the pin or tap the map. Arrow keys move the pin too. Rings show the typical
            shaking; time is sped up for the waves.
          </p>

          <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <div>
              <Slider
                label="Magnitude"
                value={magnitude}
                min={MAGNITUDE_RANGE.min}
                max={MAGNITUDE_RANGE.max}
                step={0.1}
                onChange={changeMagnitude}
                format={(v) => v.toFixed(1)}
              />
              <p className="mt-1 text-xs text-ink-3">
                {energy.magnitudeClass(magnitude)} earthquake. One number, measured from
                seismograms.
              </p>
            </div>
            <div>
              <Slider
                label="Depth"
                value={sliderFromDepth(depthKm)}
                min={0}
                max={1}
                step={0.005}
                onChange={(p) => {
                  setDepthKm(depthFromSlider(p));
                  nudge();
                }}
                format={(p) => `${depthFromSlider(p)} km`}
                className="[&_output]:w-14"
              />
              <p className="mt-1 text-xs text-ink-3">
                {DEPTH_WORD[dClass]}. Deeper sources are farther from everyone on the surface.
              </p>
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={level}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: ease.outExpo }}
            >
              <p className="label">Shaking where you are</p>
              <div className="mt-1.5 flex items-center gap-3">
                <span
                  className="num rounded-lg px-2.5 py-0.5 text-xl font-semibold"
                  style={{ background: color, color: mmiInk(level) }}
                >
                  {roman(level)}
                </span>
                <h3 className="text-xl font-semibold tracking-tight text-ink">
                  {intensityLabel(level)}
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{NOTICE[level]}</p>
            </motion.div>
          </AnimatePresence>

          <Stage
            aspect={4 / 3}
            label={`A living room where you are, at intensity ${roman(level)}. ${NOTICE[level]}`}
          >
            <RoomScene
              mmi={mmi}
              room={roomFor(playing && !arrived ? 1 : level)}
              pokeKey={poke.key}
              holdSeconds={poke.hold}
              reducedMotion={reduced}
            />
          </Stage>

          <div className="grid grid-cols-3 gap-3">
            <Readout
              label="Epicenter"
              value={Math.round(epi)}
              unit="km"
              size="md"
              hint="straight above the source"
            />
            <Readout
              label="Source"
              value={Math.round(rhyp)}
              unit="km"
              size="md"
              hint="through the ground"
            />
            <Readout
              label="Likely range"
              value={low === high ? roman(level) : `${roman(low)} to ${roman(high)}`}
              size="md"
              hint="depends on the ground"
            />
          </div>
          {caveats.map((c) => (
            <Fact key={c.kind} title="Outside the model's data" tone="warn">
              {c.text}
            </Fact>
          ))}
        </aside>
      </div>

      <EnergyLadder magnitude={magnitude} onMagnitude={changeMagnitude} />

      <div className="grid gap-3 md:grid-cols-3">
        <Fact title="One magnitude, many intensities">
          <p>
            Magnitude is a single value worked out from seismograms. Intensity is read from what
            people feel and what happens to buildings, so it changes from place to place. Right now
            the towns on the map feel{' '}
            {TOWNS.map((t, i) => (
              <span key={t.id}>
                <span className="num font-medium text-ink">
                  {roman(intensityLevel(intensityAt(magnitude, epicentralKm(t), depthKm)))}
                </span>
                {i < TOWNS.length - 2 ? ', ' : i === TOWNS.length - 2 ? ', and ' : ''}
              </span>
            ))}{' '}
            from the same earthquake.
          </p>
        </Fact>
        <Fact title="Why depth matters">
          <p>{DEPTH_EXPLANATIONS[dClass]}</p>
        </Fact>
        <Fact title="Nobody can predict earthquakes" tone="accent">
          <p>
            Neither the USGS nor any other scientists have ever predicted a major earthquake. What
            scientists can do is estimate the chance of a significant earthquake in an area within a
            certain number of years, so communities can prepare.
          </p>
        </Fact>
      </div>

      <Fact title="Where these numbers come from">
        <p>
          The rings use an intensity prediction equation by Allen, Wald and Worden (2012), one of
          the shaking models built into the USGS ShakeMap software. It was fitted to past
          earthquakes of magnitude 5.0 to 7.9 within 300 km, and it gives the typical value. Soft
          ground, hills, and the way a fault breaks can make the real shaking at one spot a level or
          more higher or lower.
        </p>
      </Fact>
    </div>
  );
}

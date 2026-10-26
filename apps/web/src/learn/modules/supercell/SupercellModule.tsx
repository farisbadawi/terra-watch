import { ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { Slider } from '../../../components/ui/Slider';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene } from './Scene';
import {
  CAPE,
  DEFAULTS,
  LEVEL_LABEL,
  levelOf,
  MESOCYCLONE_MILES,
  MODE_COPY,
  organizedSpin,
  rotationStrength,
  SHEAR,
  STAGE_COLORS,
  STAGES,
  stageFor,
  stormMode,
  TORNADO_DRAWN_FROM,
  updraftLevel,
  updraftStrength,
  type StageId,
} from './science';

const STEPS: Step<StageId>[] = STAGES.map((s) => ({
  value: s.id,
  label: String(s.index + 1),
  caption: s.name,
  color: STAGE_COLORS[s.index]!,
}));

/** How long each step holds while the story plays. */
const STEP_MS = 4200;

/** What the picture shows at each step, for the scene's accessible label. */
const SCENE_COPY: Record<StageId, string> = {
  ingredients:
    'A small cumulus cloud over the plains. Moist air hugs the ground, a cold front lies to the west, and wind arrows grow longer with height.',
  shear:
    'A tube of air rolls on its side near the ground, under wind that gets faster with height.',
  tilt: 'The updraft lifts the middle of the tube into an arch. One leg spins counterclockwise, the other clockwise.',
  mesocyclone:
    'A towering storm with an anvil. Its updraft rotates counterclockwise above a lowering wall cloud, fed by warm inflow near the ground.',
  rfd: 'Cool, dry air sinks behind the updraft and wraps around the rotation near the ground, opening a clear slot beside the wall cloud.',
  tornado: 'A tornado spins up from the ground beneath the wall cloud.',
};

const STATUS: Record<StageId, string> = {
  ingredients: 'Before the storm',
  shear: 'Spin on its side',
  tilt: 'Spin tips upright',
  mesocyclone: 'Rotating updraft',
  rfd: 'Downdraft wraps in',
  tornado: 'Tornado',
};

const STAGE_FACT: Record<StageId, { title: string; body: ReactNode }> = {
  ingredients: {
    title: 'Three build a storm, four can make it spin',
    body: 'Any thunderstorm needs moisture, rising unstable air, and something to lift it. When forecasters look for storms that could make tornadoes, they add the fourth ingredient: wind shear.',
  },
  shear: {
    title: 'Direction counts too',
    body: 'Shear can be a change in direction as well as speed. In one NOAA example, the wind near the ground blows from the southwest at 5 mph, while at 5,000 feet it blows from the southeast at 25 mph.',
  },
  tilt: {
    title: 'Why the counterclockwise side matters',
    body: 'Most supercells drift to the right of the winds steering them, and these right movers spin counterclockwise. Storms that drift to the left usually do not last as long.',
  },
  mesocyclone: {
    title: 'Why forecasters watch supercells',
    body: 'A supercell is built around one long lived rotating updraft that can keep going for several hours. Supercells produce the vast majority of long lived strong and violent tornadoes.',
  },
  rfd: {
    title: 'Still being worked out',
    body: 'One leading idea is that temperature differences across the edge of this wrapping downdraft help a tornado form. Computer models show tornadoes can form without them too, so the details are still debated.',
  },
  tornado: {
    title: 'Counterclockwise, usually',
    body: 'Most tornadoes in the Northern Hemisphere spin counterclockwise, the same way as the mesocyclone above them. A few spin the other way.',
  },
};

export default function SupercellModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [stageId, setStageId] = useState<StageId>(() => stageFor(focus).id);
  const [shear, setShear] = useState<number>(DEFAULTS.shear);
  const [cape, setCape] = useState<number>(DEFAULTS.cape);
  const [playing, setPlaying] = useState(false);

  const stage = STAGES.find((s) => s.id === stageId) ?? stageFor(undefined);
  const last = stage.index === STAGES.length - 1;
  const color = STAGE_COLORS[stage.index]!;
  const mode = stormMode(shear, cape);
  const rotation = rotationStrength(shear, cape);
  const level = levelOf(rotation);
  const updraft = updraftStrength(cape);
  // Mirrors the scene: with too little organized spin it draws no mesocyclone or tornado.
  const spin = organizedSpin(shear, cape);
  const spinning = spin > 0.15;
  const tornadoDrawn = spin >= TORNADO_DRAWN_FROM;

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      const next = STAGES[stage.index + 1];
      if (next) setStageId(next.id);
      if (!next || next.index === STAGES.length - 1) setPlaying(false);
    }, STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, stage.index]);

  const choose = (id: StageId) => {
    setPlaying(false);
    setStageId(id);
  };

  const onPlay = () => {
    if (reduced) {
      // No animation: step forward one stage per press instead.
      choose(STAGES[(stage.index + 1) % STAGES.length]!.id);
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    if (last) setStageId(STAGES[0]!.id);
    setPlaying(true);
  };

  const weak = (stage.index >= 3 && !spinning) || (stage.id === 'tornado' && !tornadoDrawn);
  const status = mode === 'no-storm' ? 'No updraft' : weak ? 'Too little spin' : STATUS[stage.id];

  const sceneText =
    mode === 'no-storm' && stage.index >= 2
      ? 'Clear air over the plains. With no instability, no storm grows.'
      : stage.index >= 3 && !spinning
        ? 'A storm grows, but with this little spin its updraft does not organize into a rotating supercell.'
        : stage.id === 'tornado' && !tornadoDrawn
          ? 'The storm rotates, but only weakly, and no tornado forms here.'
          : SCENE_COPY[stage.id];

  const sceneLabel = `Step ${stage.index + 1} of ${STAGES.length}: ${stage.title}. ${sceneText} Wind shear ${shear} knots, instability ${cape.toLocaleString('en-US')} joules per kilogram, rotation ${LEVEL_LABEL[level].toLowerCase()}.`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        A simple thunderstorm grows and dies within an hour or so. A supercell can keep going for
        hours, because its updraft rotates. That spin starts long before the storm, in winds that
        change with height. Step through how it happens, then change the ingredients and watch the
        rotation respond.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <Stage
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-lg bg-black/45 py-1 pr-2.5 pl-1 text-sm font-semibold text-white shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)] backdrop-blur-md">
                    <span
                      className={cn(
                        'num inline-flex size-6 items-center justify-center rounded-md text-sm',
                        stage.index >= 2 ? 'text-[#0b0714]' : 'text-white',
                      )}
                      style={{ background: color }}
                    >
                      {stage.index + 1}
                    </span>
                    {stage.name}
                  </span>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={status}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="rounded-full bg-black/40 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur"
                    >
                      {status}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <button
                    type="button"
                    onClick={onPlay}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    {reduced ? (
                      <ChevronRight className="size-4" aria-hidden />
                    ) : playing ? (
                      <Pause className="size-4" aria-hidden />
                    ) : last ? (
                      <RotateCcw className="size-4" aria-hidden />
                    ) : (
                      <Play className="size-4" aria-hidden />
                    )}
                    {reduced
                      ? 'Next step'
                      : playing
                        ? 'Pause'
                        : last
                          ? 'Watch it again'
                          : stage.index === 0
                            ? 'Watch it form'
                            : 'Play from here'}
                  </button>
                  <Legend stage={stage.id} spinning={spinning && mode !== 'no-storm'} />
                </div>
              </div>
            }
          >
            <Scene stage={stage.id} shear={shear} cape={cape} reducedMotion={reduced} />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={stage.id}
            onChange={choose}
            label="Step in the life of a supercell"
            className="mt-4"
          />
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={stage.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="text-sm font-medium text-hazard-tornado">
                Step {stage.index + 1} of {STAGES.length}
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
                {stage.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{stage.summary}</p>
            </motion.div>
          </AnimatePresence>

          <section
            aria-labelledby="supercell-ingredients"
            className="rounded-xl bg-surface-raised p-4 shadow-hairline"
          >
            <h4 id="supercell-ingredients" className="label">
              Change the ingredients
            </h4>
            <div className="mt-3 flex flex-col gap-1">
              <Slider
                label="Shear"
                value={shear}
                min={SHEAR.min}
                max={SHEAR.max}
                step={SHEAR.step}
                onChange={setShear}
                format={(v) => `${v} kt`}
              />
              <p className="text-xs text-ink-3">
                Change in wind from the ground to about 6 km up. Supercells are commonly associated
                with {SHEAR.supercellFrom} to {SHEAR.supercellTo} knots or more.
              </p>
            </div>
            <div className="mt-3 flex flex-col gap-1">
              <Slider
                label="CAPE"
                value={cape}
                min={CAPE.min}
                max={CAPE.max}
                step={CAPE.step}
                onChange={setCape}
                format={(v) => v.toLocaleString('en-US')}
              />
              <p className="text-xs text-ink-3">
                Instability: energy for rising air, in joules per kilogram. On thunderstorm days it
                often tops {CAPE.common.toLocaleString('en-US')}.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Readout
                label="Updraft"
                value={LEVEL_LABEL[updraftLevel(cape)]}
                size="md"
                hint={<Meter value={updraft} className="bg-ink-2" label="Updraft strength" />}
              />
              <Readout
                label="Rotation"
                value={LEVEL_LABEL[level]}
                size="md"
                hint={
                  <Meter value={rotation} className="bg-hazard-tornado" label="Rotation strength" />
                }
              />
            </div>
            <AnimatePresence mode="wait">
              <motion.p
                key={mode}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="mt-3 text-sm text-ink-2"
                aria-live="polite"
              >
                <span className="font-semibold text-ink">{MODE_COPY[mode].title}. </span>
                {MODE_COPY[mode].body}
              </motion.p>
            </AnimatePresence>
            <p className="mt-2 text-2xs text-ink-3">
              A teaching model, not a forecast tool: spin grows with shear times the updraft, and
              the updraft with the square root of CAPE. Real storms depend on much more.
            </p>
          </section>

          <Fact
            title={STAGE_FACT[stage.id].title}
            tone={stage.id === 'tornado' ? 'accent' : 'neutral'}
          >
            {STAGE_FACT[stage.id].body}
          </Fact>
        </aside>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_1fr]">
        <Fact title="Most supercells never make one">
          <TornadicShare />
          <p className="mt-2">
            As few as 20 percent of supercells produce tornadoes, according to NOAA&apos;s National
            Severe Storms Laboratory. Why one storm does and its neighbor does not is still an open
            question.
          </p>
        </Fact>

        <Fact title="The rotation dwarfs the tornado">
          <MesoScale />
          <p className="mt-2">
            A mesocyclone is typically {MESOCYCLONE_MILES.min} to {MESOCYCLONE_MILES.max} miles
            across, and it can be spinning 20 to 60 minutes before a tornado forms. The tornado is a
            very small extension of that larger rotation.
          </p>
        </Fact>

        <Fact title="Built from the ground up">
          Tornadoes do not really touch down. The air inside a forming tornado rises, and mobile
          radar studies show supercell tornadoes spin up very fast from the ground upward.
        </Fact>
      </div>

      <Fact title="Not every tornado needs a supercell" tone="accent">
        Supercells make most of the strongest, longest lived tornadoes, but nearly 20 percent of
        tornadoes come from lines of storms called quasi-linear convective systems (QLCS). They
        often strike late at night or early in the morning and tend to be weaker and shorter lived,
        and researchers are working on better ways to detect them.
      </Fact>
    </div>
  );
}

function Meter({ value, className, label }: { value: number; className: string; label: string }) {
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="mt-1.5 block h-1.5 w-full rounded-full bg-active"
    >
      <motion.span
        className={cn('block h-full rounded-full', className)}
        initial={false}
        animate={{ width: `${Math.max(2, value * 100)}%` }}
        transition={{ duration: 0.5, ease: ease.outExpo }}
      />
    </span>
  );
}

/** Ten supercells, two of them tornadic: "as few as 20 percent". */
function TornadicShare() {
  return (
    <div className="mt-1 flex flex-col gap-1.5" aria-hidden>
      <div className="flex gap-1">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn(
              'size-3.5 rounded-full',
              i < 2 ? 'bg-hazard-tornado' : 'bg-active shadow-hairline',
            )}
          />
        ))}
      </div>
      <span className="num text-xs text-ink-3">as few as 2 in 10</span>
    </div>
  );
}

/** A 2 to 6 mile mesocyclone next to a tornado. Not drawn to scale for any one storm. */
function MesoScale() {
  return (
    <svg viewBox="0 0 240 92" className="mt-1 h-auto w-full max-w-[280px]" aria-hidden>
      <circle
        cx="56"
        cy="46"
        r="40"
        fill="none"
        stroke="currentColor"
        className="text-hazard-tornado"
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
      <circle cx="56" cy="46" r="2.4" className="fill-ink" />
      <text x="110" y="34" className="fill-ink-2 text-[11px] font-medium">
        Mesocyclone
      </text>
      <text x="110" y="49" className="num fill-ink-3 text-[11px]">
        {MESOCYCLONE_MILES.min} to {MESOCYCLONE_MILES.max} miles across
      </text>
      <text x="110" y="72" className="fill-ink-2 text-[11px] font-medium">
        Tornado: the dot, far smaller
      </text>
    </svg>
  );
}

function Legend({ stage, spinning }: { stage: StageId; spinning: boolean }) {
  const index = STAGES.findIndex((s) => s.id === stage);
  const items = [
    { color: '#eef5ff', text: 'Spinning air', show: index >= 1 && index <= 3 },
    { color: '#ffc27a', text: 'Warm, moist inflow', show: index >= 3 },
    { color: '#9cc1f2', text: 'Cool, dry downdraft', show: index >= 4 && spinning },
  ].filter((i) => i.show);
  if (!items.length) return null;
  return (
    <div className="hidden flex-col items-end gap-1 sm:flex" aria-hidden>
      {items.map((i) => (
        <span
          key={i.text}
          className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-0.5 text-2xs font-medium text-white/85 backdrop-blur"
        >
          <span className="size-1.5 rounded-full" style={{ background: i.color }} />
          {i.text}
        </span>
      ))}
    </div>
  );
}

import { Play, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { ALTITUDE_TICKS, JET_LABEL_TOP } from './geometry';
import { VolcanoScene } from './VolcanoScene';
import {
  columnRange,
  levelFor,
  OLYMPIC_POOL_M3,
  parseFocus,
  tangible,
  VEI_COLORS,
  VEI_LEVELS,
  veiInk,
  volumeRange,
  VOLUME_MARKERS,
  type Vei,
} from './science';

const CAPTIONS = ['tiny', '0.00001', '0.001', '0.01', '0.1', '1', '10', '100', '1,000+'];

const STEPS: Step<string>[] = VEI_LEVELS.map((l) => ({
  value: String(l.vei),
  label: String(l.vei),
  caption: CAPTIONS[l.vei],
  color: VEI_COLORS[l.vei]!,
}));

const STRATOSPHERE = {
  none: 'No',
  possible: 'Possibly',
  definite: 'Yes',
  significant: 'Yes, a lot',
} as const;

export default function VeiModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [vei, setVei] = useState<Vei>(() => parseFocus(focus));
  const [eruptKey, setEruptKey] = useState(0);
  const level = levelFor(vei);
  const color = VEI_COLORS[vei]!;

  const label = `A volcano erupting at VEI ${vei}, ${level.description.toLowerCase()}. ${level.style} Erupted volume ${volumeRange(level)}; column height ${columnRange(level)}.`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        The Volcanic Explosivity Index rates eruptions from 0 to 8 by how much ash and rock they
        blast out and how high the eruption column climbs. Each step up means about ten times more
        material. Slide it and watch the eruption grow.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <Stage
            label={label}
            overlay={
              <div className="absolute inset-0">
                {ALTITUDE_TICKS.map((t) => (
                  <span
                    key={t.km}
                    className="num absolute left-2 -translate-y-1/2 text-[10px] text-white/55 sm:left-3 sm:text-2xs"
                    style={{ top: t.top }}
                  >
                    {t.km} km
                  </span>
                ))}
                <span
                  className="absolute right-3 -translate-y-full pb-1 text-[10px] text-white/70 sm:text-2xs"
                  style={{ top: JET_LABEL_TOP }}
                >
                  Most jets fly above about 9 km
                </span>
                <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                  <div className="flex items-start justify-between">
                    <span
                      className="num ml-10 rounded-lg px-2.5 py-1 text-md font-semibold shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)] sm:ml-12"
                      style={{ background: color, color: veiInk(vei) }}
                    >
                      VEI {vei}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEruptKey((k) => k + 1)}
                      disabled={reduced}
                      className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-sm"
                    >
                      {eruptKey > 0 ? (
                        <RotateCcw className="size-4" aria-hidden />
                      ) : (
                        <Play className="size-4" aria-hidden />
                      )}
                      {reduced ? 'Animation off (reduced motion)' : 'Erupt again'}
                    </button>
                  </div>
                  <span className="self-start rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/80 uppercase backdrop-blur">
                    Heights compressed
                  </span>
                </div>
              </div>
            }
          >
            <VolcanoScene vei={vei} eruptKey={eruptKey} reducedMotion={reduced} />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={String(vei)}
            onChange={(v) => setVei(Number(v) as Vei)}
            label="Volcanic Explosivity Index"
            className="mt-4"
          />
          <p className="mt-1 hidden text-center text-2xs text-ink-3 sm:block">
            Erupted volume, cubic kilometers, at least
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={vei}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="text-sm font-medium" style={{ color }}>
                {level.description}
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">VEI {vei}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{level.style}</p>
            </motion.div>
          </AnimatePresence>
          <div className="grid grid-cols-2 gap-3">
            <Readout label="Ash and rock" value={volumeRange(level)} size="md" />
            <Readout label="Column height" value={columnRange(level)} size="md" />
            <Readout
              label="Into the stratosphere"
              value={STRATOSPHERE[level.stratosphere]}
              size="md"
            />
          </div>
          <p className="text-sm text-ink-2">{tangible(level)}</p>
          <Fact title="How often">
            <p>{level.frequency}</p>
          </Fact>
          {level.example && (
            <Fact title={level.example.title} tone="accent">
              <p>{level.example.detail}</p>
            </Fact>
          )}
        </aside>
      </div>

      <VolumeScale vei={vei} onPick={setVei} />

      <div className="grid gap-3 md:grid-cols-3">
        <Fact title="What the VEI leaves out">
          <p>
            The VEI rates explosions, mostly from the volume of ash and rock thrown out. Lava does
            not count, so a long lava eruption can rate low. It also does not measure the sulfur gas
            that cools the climate, or how many people are harmed: some of the most destructive
            eruptions were not especially large.
          </p>
        </Fact>
        <Fact title="A tall plume is not a high VEI">
          <p>
            In January 2022, Hunga Tonga-Hunga Haʻapai sent a plume 58 km high, likely the highest
            in the satellite record. It was still given VEI 5, a preliminary value, because the VEI
            depends mainly on volume.
          </p>
        </Fact>
        <Fact title="Warnings, not predictions" tone="accent">
          <p>
            Most volcanoes give warning signs before they erupt, such as more frequent felt
            earthquakes and swelling ground, and observatories watch for them. Those signs do not
            reveal how big an eruption will be, and they can fade with no eruption at all. Terra
            Watch does not forecast eruptions; follow your local volcano observatory.
          </p>
        </Fact>
      </div>
    </div>
  );
}

/** Erupted volume on a log scale, ten times per tick, with real eruptions marked. */
function VolumeScale({ vei, onPick }: { vei: Vei; onPick: (v: Vei) => void }) {
  const lo = 3;
  const hi = 13;
  const at = (m3: number) => ((Math.log10(Math.max(m3, 10 ** lo)) - lo) / (hi - lo)) * 100;
  const marks = [{ label: 'Olympic pool', m3: OLYMPIC_POOL_M3 }, ...VOLUME_MARKERS];
  return (
    <section
      aria-labelledby="vei-scale"
      className="rounded-xl bg-surface-raised p-4 shadow-hairline sm:p-5"
    >
      <p className="label">Ejecta volume, log scale</p>
      <h3 id="vei-scale" className="mt-1 text-lg font-semibold tracking-tight text-ink">
        Every tick is ten times more
      </h3>
      <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">
        An Olympic pool holds at least {OLYMPIC_POOL_M3.toLocaleString('en-US')} m³. A VEI 8 throws
        out over a trillion cubic meters: a cube of ash more than 10 km on each side.
      </p>

      <div className="relative mt-12 mb-10 hidden sm:block">
        {marks.map((m, i) => (
          <span
            key={m.label}
            className={cn(
              'absolute bottom-full flex flex-col',
              at(m.m3) > 85
                ? '-translate-x-full items-end'
                : at(m.m3) < 8
                  ? 'items-start'
                  : '-translate-x-1/2 items-center',
            )}
            style={{ left: `${at(m.m3)}%`, marginBottom: i % 2 ? 26 : 6 }}
          >
            <span className="text-2xs whitespace-nowrap text-ink-2">{m.label}</span>
            <span className="mt-0.5 h-2 w-px bg-ink-3" />
          </span>
        ))}
        <div
          className="flex h-4 overflow-hidden rounded-full"
          role="group"
          aria-label="Pick a VEI on the volume scale"
        >
          {VEI_LEVELS.map((l) => {
            const start = at(Math.max(l.minM3, 10 ** lo));
            const end = l.maxM3 == null ? 100 : at(l.maxM3);
            return (
              <button
                key={l.vei}
                type="button"
                onClick={() => onPick(l.vei)}
                aria-label={`VEI ${l.vei}: ${volumeRange(l)}`}
                aria-pressed={l.vei === vei}
                className="duration-base h-full transition-opacity"
                style={{
                  width: `${end - start}%`,
                  background: VEI_COLORS[l.vei],
                  opacity: l.vei === vei ? 1 : 0.5,
                }}
              />
            );
          })}
        </div>
        {VEI_LEVELS.map((l) => {
          const start = at(Math.max(l.minM3, 10 ** lo));
          const end = l.maxM3 == null ? 100 : at(l.maxM3);
          return (
            <span
              key={l.vei}
              className={cn(
                'num absolute top-5 -translate-x-1/2 text-xs font-semibold',
                l.vei === vei ? 'text-ink' : 'text-ink-3',
              )}
              style={{ left: `${(start + end) / 2}%` }}
            >
              {l.vei}
            </span>
          );
        })}
        {[
          { e: 3, t: '1,000 m³' },
          { e: 6, t: '1 million m³' },
          { e: 9, t: '1 km³' },
          { e: 12, t: '1,000 km³' },
        ].map((t) => (
          <span
            key={t.e}
            className={cn(
              'num absolute top-10 text-2xs whitespace-nowrap text-ink-3',
              t.e > lo ? '-translate-x-1/2' : '',
            )}
            style={{ left: `${((t.e - lo) / (hi - lo)) * 100}%` }}
          >
            {t.t}
          </span>
        ))}
      </div>

      <ul className="mt-4 grid gap-2 text-xs text-ink-2 sm:hidden">
        {marks.map((m) => (
          <li key={m.label} className="flex justify-between gap-3">
            <span>{m.label}</span>
            <span className="num text-ink-3">
              {m.m3 < 1e8
                ? `${m.m3.toLocaleString('en-US')} m³`
                : `${(m.m3 / 1e9).toLocaleString('en-US')} km³`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

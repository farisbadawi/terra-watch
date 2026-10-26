import {
  Activity,
  ArrowUpRight,
  ExternalLink,
  Mountain,
  Play,
  RotateCcw,
  Volume2,
  Waves,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { NumberTicker } from '../../../components/ui/NumberTicker';
import { Slider } from '../../../components/ui/Slider';
import { Fact, Readout, Stage } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { probeAnchor } from './geometry';
import { TsunamiScene } from './TsunamiScene';
import {
  CHILE_1960,
  COMPARISONS,
  depthFromSlider,
  heightFactor,
  kmhToMph,
  parseFocus,
  REFERENCE_DEPTH,
  sliderFromDepth,
  speedKmh,
  speedMph,
  speedVerdict,
  wavelengthFactor,
} from './science';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const times = (n: number) =>
  n >= 10 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '');

function region(depthM: number): string {
  if (depthM >= 3000) return 'Open ocean';
  if (depthM >= 200) return 'Continental slope';
  if (depthM >= 30) return 'Continental shelf';
  return 'Close to shore';
}

export default function TsunamiModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const [depth, setDepth] = useState(() => parseFocus(focus).depthM ?? REFERENCE_DEPTH);
  const [runKey, setRunKey] = useState(() => (reduced ? 0 : 1));
  const [running, setRunning] = useState(!reduced);

  const kmh = speedKmh(depth);
  const mph = speedMph(depth);
  const taller = heightFactor(depth);
  const longer = wavelengthFactor(depth);
  const anchor = probeAnchor(depth);

  const replay = () => {
    setRunKey((k) => k + 1);
    setRunning(true);
  };

  const label = `Cross-section of the ocean from the open sea to a beach town, not to scale. The probe is in ${fmt(depth)} meters of water, where a tsunami travels about ${fmt(kmh)} km/h (${fmt(mph)} mph). ${taller >= 1 ? `It is about ${times(taller)} times taller than in ${fmt(REFERENCE_DEPTH)} meters of water.` : `It is lower than in ${fmt(REFERENCE_DEPTH)} meters of water.`}`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        A tsunami is not a giant surfing wave. It moves the whole ocean, from the surface to the sea
        floor, and its speed depends only on how deep the water is. Out at sea it is low and as fast
        as a jet; near the coast it slows down and piles up. Drag the depth and watch.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <Stage
            label={label}
            overlay={
              <>
                <span
                  className="num absolute -translate-x-1/2 translate-y-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-white/90 backdrop-blur-sm sm:text-2xs"
                  style={anchor}
                  aria-hidden
                >
                  {fmt(depth)} m
                </span>
                <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-black/45 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur">
                      Not to scale
                    </span>
                    <button
                      type="button"
                      onClick={replay}
                      disabled={running || reduced}
                      className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-sm"
                    >
                      {runKey >= 1 ? (
                        <RotateCcw className="size-4" aria-hidden />
                      ) : (
                        <Play className="size-4" aria-hidden />
                      )}
                      {reduced
                        ? 'Animation off (reduced motion)'
                        : running
                          ? 'Wave on its way'
                          : 'Send another wave'}
                    </button>
                  </div>
                </div>
              </>
            }
          >
            <TsunamiScene
              probeDepth={depth}
              onProbe={(d) => setDepth(depthFromSlider(sliderFromDepth(d)))}
              runKey={runKey}
              reducedMotion={reduced}
              onRunEnd={() => setRunning(false)}
            />
          </Stage>
          <p className="mt-2 text-xs text-ink-3">
            Depths are squeezed and wave heights exaggerated so the whole trip fits. Speeds are
            real, and the wave crosses the picture at a pace proportional to them.
          </p>
          <Slider
            label="Ocean depth"
            value={sliderFromDepth(depth)}
            min={0}
            max={1}
            step={0.002}
            onChange={(p) => setDepth(depthFromSlider(p))}
            format={(p) => `${fmt(depthFromSlider(p))} m`}
            className="mt-4 [&_output]:w-16"
          />
          <SpeedCompare kmh={kmh} />
        </div>

        <aside className="flex flex-col gap-5">
          <div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={region(depth)}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.2, ease: ease.outExpo }}
                className="text-sm font-medium text-hazard-flood"
              >
                {region(depth)}, {fmt(depth)} m deep
              </motion.p>
            </AnimatePresence>
            <p className="mt-1 flex items-baseline gap-2">
              <NumberTicker
                value={kmh}
                className="text-2xl font-semibold tracking-tight text-ink"
              />
              <span className="num text-md text-ink-3">km/h</span>
              <span className="num text-md text-ink-2">
                <NumberTicker value={mph} /> mph
              </span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{speedVerdict(depth)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Readout
              label="Wave height"
              value={taller >= 1 ? `${times(taller)}×` : `${taller.toFixed(2)}×`}
              size="md"
              hint={`compared with ${fmt(REFERENCE_DEPTH)} m deep`}
            />
            <Readout
              label="Wavelength"
              value={longer >= 1 ? `${times(longer)}×` : `1/${times(1 / longer)}`}
              size="md"
              hint="the wave bunches up"
            />
          </div>

          <Fact title="Why it slows down and grows">
            <p>
              The speed is the square root of gravity times the depth, so four times shallower means
              half as fast. As the front slows, the water behind keeps arriving and piles up: the
              wave gets shorter and taller. By Green&apos;s law, its height grows with one over the
              fourth root of the depth.
            </p>
          </Fact>
          <Fact title="What NOAA says">
            <p>
              In the deep ocean a tsunami is rarely more than about 1 meter (3 feet) high, and its
              wavelength can be hundreds of miles. At the shore most tsunamis slow to the speed of a
              car, about 30 to 50 km/h (20 to 30 mph).
            </p>
          </Fact>
        </aside>
      </div>

      <TravelTime />

      <section aria-labelledby="ts-signs">
        <p className="label">Natural warning signs</p>
        <h3 id="ts-signs" className="mt-1 text-lg font-semibold tracking-tight text-ink">
          Nature may warn you before any official alert can
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Sign icon={<Activity className="size-4" />} title="Strong or long shaking">
            You are near the coast and feel an earthquake that is strong, or that goes on for a long
            time.
          </Sign>
          <Sign icon={<Waves className="size-4" />} title="The sea pulls back">
            The ocean suddenly recedes, showing the sea floor, reefs, and fish, like a very low
            tide. Or it rises fast.
          </Sign>
          <Sign icon={<Volume2 className="size-4" />} title="A loud roar">
            A roar from the ocean, like a train or an airplane.
          </Sign>
          <Fact
            tone="warn"
            title={
              <span className="inline-flex items-center gap-2">
                <Mountain className="size-4" aria-hidden /> Go now
              </span>
            }
          >
            Head to high ground or inland, as far from the water as you can. Do not wait for an
            official warning or instructions.
          </Fact>
        </div>
      </section>

      <Fact title="Terra Watch is not a warning system" tone="accent">
        <p>
          Official tsunami alerts for the United States come from the National and Pacific Tsunami
          Warning Centers. Check{' '}
          <a
            href="https://www.tsunami.gov"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-accent-text underline-offset-2 hover:underline"
          >
            tsunami.gov <ExternalLink className="size-3" aria-hidden />
          </a>{' '}
          and follow local officials. Elsewhere, follow your national warning service.
        </p>
      </Fact>
    </div>
  );
}

function Sign({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Fact
      title={
        <span className="inline-flex items-center gap-2">
          <span className="text-hazard-flood">{icon}</span>
          {title}
        </span>
      }
    >
      {children}
    </Fact>
  );
}

/** The tsunami at this depth against familiar speeds, on one linear scale. */
function SpeedCompare({ kmh }: { kmh: number }) {
  const max = 1000;
  const rows = [
    { id: 'tsunami', label: 'Tsunami here', detail: 'at this depth', kmh, accent: true },
    ...COMPARISONS.map((c) => ({ ...c, accent: false })),
  ];
  return (
    <div className="mt-5 rounded-xl bg-surface-raised p-4 shadow-hairline">
      <p className="label">Compared with familiar speeds</p>
      <table className="mt-2 w-full border-separate border-spacing-y-1.5 text-xs">
        <caption className="sr-only">Speeds in km/h and mph on one scale</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="w-28 pr-3 text-left align-middle font-normal sm:w-40">
                <span
                  className={cn('block font-medium', r.accent ? 'text-hazard-flood' : 'text-ink-2')}
                >
                  {r.label}
                </span>
                <span className="block text-2xs text-ink-3">{r.detail}</span>
              </th>
              <td className="align-middle">
                <span className="block h-2 rounded-full bg-active">
                  <motion.span
                    className={cn(
                      'block h-full rounded-full',
                      r.accent ? 'bg-hazard-flood' : 'bg-ink-3',
                    )}
                    initial={false}
                    animate={{ width: `${Math.max(1.2, (Math.min(r.kmh, max) / max) * 100)}%` }}
                    transition={{ duration: 0.5, ease: ease.outExpo }}
                  />
                </span>
              </td>
              <td className="num w-28 pl-3 text-right align-middle text-ink-2 sm:w-32">
                <span className="text-ink">{fmt(r.kmh)}</span> km/h
                <span className="block text-2xs text-ink-3">{fmt(kmhToMph(r.kmh))} mph</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The 1960 Chile tsunami's arrival times across the Pacific. */
function TravelTime() {
  const span = 24;
  return (
    <section
      aria-labelledby="ts-1960"
      className="rounded-xl bg-surface-raised p-4 shadow-hairline sm:p-5"
    >
      <p className="label">A real crossing</p>
      <h3 id="ts-1960" className="mt-1 text-lg font-semibold tracking-tight text-ink">
        {CHILE_1960.date}: a magnitude {CHILE_1960.magnitude} earthquake in Chile sends waves across
        the Pacific
      </h3>
      <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">
        The waves reached Hilo, Hawaii, about {CHILE_1960.arrivals[0].hours} hours after the
        earthquake and killed {CHILE_1960.hawaiiDeaths} people there. About{' '}
        {CHILE_1960.arrivals[1].hours} hours after it, they struck Japan, on the far side of the
        ocean, and killed more than a hundred more. Distance buys time, which is why warning centers
        can alert far away coasts hours ahead.
      </p>
      <div
        className="relative mt-5 mb-1 h-16"
        role="img"
        aria-label="Timeline: earthquake at 0 hours, Hawaii at about 15 hours, Japan at about 22 hours."
      >
        <div className="absolute inset-x-0 top-7 h-1.5 rounded-full bg-active" />
        <motion.div
          className="absolute top-7 left-0 h-1.5 rounded-full bg-hazard-flood"
          initial={{ width: 0 }}
          whileInView={{ width: `${(CHILE_1960.arrivals[1].hours / span) * 100}%` }}
          viewport={{ once: true }}
          transition={{ duration: 2.2, ease: ease.outQuart }}
        />
        {[0, 6, 12, 18, 24].map((h) => (
          <span
            key={h}
            className={cn(
              'num absolute top-11 text-2xs whitespace-nowrap text-ink-3',
              h === 0 ? '' : h === span ? '-translate-x-full' : '-translate-x-1/2',
            )}
            style={{ left: `${(h / span) * 100}%` }}
          >
            {h} h
          </span>
        ))}
        {[
          { h: 0, label: 'Earthquake, Chile' },
          ...CHILE_1960.arrivals.map((a) => ({ h: a.hours, label: a.place })),
        ].map((m, i) => (
          <span key={m.label}>
            <span
              className={cn(
                'absolute top-0 text-2xs font-medium whitespace-nowrap text-ink',
                i === 0 ? '' : '-translate-x-1/2',
              )}
              style={{ left: `${(m.h / span) * 100}%` }}
            >
              {m.label}
            </span>
            <span
              className={cn(
                'absolute top-[23px] size-3 rounded-full bg-hazard-flood shadow-[0_0_0_3px_var(--color-surface-solid)]',
                i === 0 ? '' : '-translate-x-1/2',
              )}
              style={{ left: `${(m.h / span) * 100}%` }}
            />
          </span>
        ))}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
        <ArrowUpRight className="size-3.5" aria-hidden />
        At {fmt(speedKmh(REFERENCE_DEPTH))} km/h in {fmt(REFERENCE_DEPTH)} m of water, a tsunami
        covers about {fmt(Math.round((speedKmh(REFERENCE_DEPTH) * 15) / 100) * 100)} km in 15 hours.
      </p>
    </section>
  );
}

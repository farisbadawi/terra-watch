import { AlertTriangle, Pause, Play, ShieldCheck, Siren } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ease, spring } from '../../../design/motion';
import { useMediaQuery, usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { useAppStore } from '../../../state/store';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene } from './Scene';
import {
  fallBandFor,
  fallSpeedText,
  FALL_BANDS,
  formatSize,
  HAIL_RAMP,
  HAIL_RAMP_LIGHT,
  HAIL_SIZES,
  hailById,
  poundsAndOunces,
  RECORD,
  SEVERE_SINCE,
  SEVERITY_LABEL,
  severityFor,
  sizeFor,
  sizeT,
  type FallBand,
  type HailId,
  type Severity,
} from './science';

const stepsFor = (ramp: readonly string[]): Step<HailId>[] =>
  HAIL_SIZES.map((s, i) => ({
    value: s.id,
    label: s.label,
    // Read out by assistive tech with the label; hidden visually (16 steps leave no room).
    caption: `${s.name}, ${formatSize(s)} inches`,
    color: ramp[i]!,
  }));

const SEVERITY_STYLE: Record<Severity, { className: string; icon: typeof AlertTriangle }> = {
  'not-severe': { className: 'text-ink-3', icon: ShieldCheck },
  severe: { className: 'text-severity-2 light:text-severity-3', icon: AlertTriangle },
  significant: { className: 'text-severity-4', icon: Siren },
};

export default function HailSizeModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  const roomy = useMediaQuery('(min-width: 640px)');
  const [id, setId] = useState<HailId>(() => sizeFor(focus).id);
  const [paused, setPaused] = useState(false);
  const theme = useAppStore((s) => s.theme);
  const uiRamp = theme === 'light' ? HAIL_RAMP_LIGHT : HAIL_RAMP;
  const steps = useMemo(() => stepsFor(uiRamp), [uiRamp]);
  const size = hailById(id);
  const index = HAIL_SIZES.indexOf(size);
  const color = HAIL_RAMP[index]!;
  const compare = id === 'record' ? hailById('softball') : size;
  const severity = severityFor(size.inches);
  const band: FallBand = fallBandFor(size.inches) ?? FALL_BANDS.typical;
  const SeverityIcon = SEVERITY_STYLE[severity].icon;

  const sceneLabel = `${size.name} hail, ${formatSize(size)} inches (${formatSize(size, 'cm')} centimeters) across, drawn beside ${
    compare.id === size.id ? `a ${size.name.toLowerCase()}` : 'a softball'
  } at the same scale on a ruler. ${SEVERITY_LABEL[severity]}. Expected fall speed ${fallSpeedText(band)} miles per hour.${
    reduced ? '' : paused ? ' Falling hail paused.' : ' Hail is falling in the background.'
  }`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        When people report hail, they compare it to things they know: a penny, a golf ball, a
        softball. The National Weather Service turns those comparisons into real sizes with a simple
        chart. Slide through it to hold each hailstone up to its object, and watch how much faster
        the big ones fall.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <Stage
            aspect={roomy ? 16 / 10 : 4 / 3}
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="num rounded-lg px-2.5 py-1 text-md font-semibold text-[#06121c] shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]"
                      style={{ background: color }}
                    >
                      {size.label} in
                    </span>
                    <span className="text-sm font-medium text-white/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.6)]">
                      {size.name}
                    </span>
                  </div>
                  <span className="num rounded-full bg-black/40 px-2.5 py-1 text-2xs font-medium tracking-wide text-white/85 uppercase backdrop-blur">
                    {band.overMph ? 'Can top 100 mph' : `Falls ${fallSpeedText(band)} mph`}
                  </span>
                </div>
                {!reduced && (
                  <div className="pointer-events-auto flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      aria-label={paused ? 'Play falling hail' : 'Pause falling hail'}
                      className="inline-flex size-9 items-center justify-center rounded-full bg-white/12 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20"
                    >
                      {paused ? (
                        <Play className="size-4" aria-hidden />
                      ) : (
                        <Pause className="size-4" aria-hidden />
                      )}
                    </button>
                  </div>
                )}
              </div>
            }
          >
            <Scene
              size={size}
              compare={compare}
              index={index}
              reducedMotion={reduced}
              paused={paused}
              compact={!roomy}
            />
          </Stage>
          <StepSlider
            steps={steps}
            value={id}
            onChange={setId}
            label="Hail size"
            className="mt-4 [&_.text-2xs]:hidden max-sm:[&_.text-sm]:text-xs max-sm:[&_.text-sm]:tracking-tight"
          />
          <p className="mt-1 text-center text-2xs text-ink-3">
            Diameter in inches, from the NWS hail size chart
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p
                className={cn(
                  'inline-flex items-center gap-1.5 text-sm font-medium',
                  SEVERITY_STYLE[severity].className,
                )}
              >
                <SeverityIcon className="size-4" aria-hidden />
                {SEVERITY_LABEL[severity]} hail
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{size.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{size.note}</p>
            </motion.div>
          </AnimatePresence>

          <div className="grid grid-cols-2 gap-3">
            <Readout
              label="Diameter"
              value={formatSize(size)}
              unit="in"
              hint={`${formatSize(size, 'cm')} cm`}
              size="md"
            />
            <Readout
              label={band.overMph ? 'Possible fall speed' : 'Expected fall speed'}
              value={fallSpeedText(band)}
              unit="mph"
              hint={`${fallSpeedText(band, 'kmh')} km/h, NSSL estimate`}
              size="md"
            />
          </div>

          <SeverityScale inches={size.inches} />

          <div>
            <p className="label">Pick by name</p>
            <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5">
              {HAIL_SIZES.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={s.id === id}
                  onClick={() => setId(s.id)}
                  className={cn(
                    'duration-fast flex items-center gap-2 rounded-md px-2 py-1 text-left text-sm transition-colors',
                    s.id === id ? 'bg-active text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink',
                  )}
                >
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: uiRamp[i] }}
                  />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="num text-xs text-ink-3">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_1fr]">
        <Fact title="Why 1 inch?">
          <p>
            Until 2010, a storm needed hail of <span className="num">¾</span> inch (penny size) for
            a severe thunderstorm warning. That line came from a 1952 study of hail hitting
            airplanes flying 200 to 300 mph. Since {SEVERE_SINCE}, warnings across the US use{' '}
            <span className="num">1</span> inch (quarter size), because research found that
            significant damage to property does not happen until hail reaches at least that size.
          </p>
          <p className="mt-2 text-xs text-ink-3">
            The wind threshold, 58 mph, stayed the same. Hail of <span className="num">¾</span> inch
            or larger still goes into the official storm records.
          </p>
        </Fact>

        <Fact title="The biggest hailstone in the US">
          <RecordChart />
          <p className="mt-2">
            Found by {RECORD.finder} after a storm in {RECORD.place} on {RECORD.date}:{' '}
            <span className="num font-semibold text-ink">{RECORD.diameterIn.toFixed(1)}</span>{' '}
            inches across,{' '}
            <span className="num font-semibold text-ink">{RECORD.circumferenceIn.toFixed(2)}</span>{' '}
            inches around, and <span className="num font-semibold text-ink">{RECORD.weightLb}</span>{' '}
            pounds (<span className="num">{poundsAndOunces(RECORD.weightLb).pounds}</span> pound,{' '}
            <span className="num">{poundsAndOunces(RECORD.weightLb).ounces}</span> ounces).
          </p>
          <p className="mt-2 text-xs text-ink-3">
            A power outage let it melt a little before the NWS measured it. The 2003 Aurora,
            Nebraska stone keeps the record for distance around, 18.75 inches.
          </p>
        </Fact>

        <Fact title="How a hailstone grows">
          <p>
            Hail starts as a raindrop carried high by a storm&apos;s updraft, where it freezes. It
            grows as supercooled water drops hit it and freeze on. Fast freezing traps air bubbles
            and makes cloudy ice; slow freezing lets them escape and leaves clear ice. It falls when
            the updraft can no longer hold its weight.
          </p>
          <p className="mt-2 text-xs text-ink-3">
            The layers come from changing conditions as a stone drifts near the updraft, not simply
            from bouncing up and down. A supercell&apos;s rotating updraft is extra strong, so it
            can hold stones up longer and grow them bigger.
          </p>
        </Fact>
      </div>

      <Fact title="Measure it if you can" tone="accent">
        The NWS says comparisons to objects &quot;may not be accurate&quot;: softballs alone range
        from 3.50 to 5.09 inches. When it is safe to go out, measure the largest stone with a ruler
        and report it, for example through NSSL&apos;s free mPING app. Reports like these help NSSL
        improve the radar tools that detect hail.
      </Fact>
    </div>
  );
}

/** Log scale from pea size to the record, with the NWS and SPC lines marked. */
function SeverityScale({ inches }: { inches: number }) {
  const pos = sizeT(inches) * 100;
  const severeAt = sizeT(1) * 100;
  const sigAt = sizeT(2) * 100;
  const zones: { key: Severity; from: number; to: number; color: string; label: string }[] = [
    {
      key: 'not-severe',
      from: 0,
      to: severeAt,
      color: 'var(--color-severity-0)',
      label: 'Not severe',
    },
    { key: 'severe', from: severeAt, to: sigAt, color: 'var(--color-severity-2)', label: 'Severe' },
    {
      key: 'significant',
      from: sigAt,
      to: 100,
      color: 'var(--color-severity-4)',
      label: 'Significant',
    },
  ];
  const current = severityFor(inches);
  return (
    <div>
      <p className="label">Where it sits</p>
      <div className="relative mt-3 h-2" aria-hidden>
        {zones.map((z) => (
          <span
            key={z.key}
            className="duration-base absolute top-0 h-full rounded-full transition-opacity"
            style={{
              left: `calc(${z.from}% + ${z.from ? 2 : 0}px)`,
              width: `calc(${z.to - z.from}% - ${z.from ? 2 : 0}px)`,
              background: z.color,
              opacity: z.key === current ? 1 : 0.35,
            }}
          />
        ))}
        <motion.span
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-[0_0_0_3px_var(--color-surface-strong)]"
          animate={{ left: `${pos}%` }}
          transition={spring.snappy}
        />
      </div>
      <div className="relative mt-2 h-4 text-2xs text-ink-3">
        {zones.map((z) => (
          <span
            key={z.key}
            className={cn('absolute top-0 truncate', z.key === current && 'font-medium text-ink-2')}
            style={{ left: `${z.from}%`, width: `${z.to - z.from}%` }}
          >
            {z.label}
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-3">
        NWS: severe at <span className="num">1</span> inch. SPC: significant at{' '}
        <span className="num">2</span> inches.
      </p>
    </div>
  );
}

/** The record next to the previous record and a softball, to scale. */
function RecordChart() {
  const items = [
    { label: 'Vivian, 2010', inches: RECORD.diameterIn, strong: true },
    { label: 'Aurora, 2003', inches: RECORD.previous.diameter.inches, strong: false },
    { label: 'Softball', inches: 4, strong: false },
  ];
  const box = RECORD.diameterIn + 0.2;
  return (
    <div
      className="mt-1 grid grid-cols-3 gap-2"
      role="img"
      aria-label="To scale: the 8.0 inch Vivian hailstone, the 7.0 inch Aurora hailstone, and a 4.0 inch softball"
    >
      {items.map((it) => (
        <div key={it.label} className="flex flex-col items-center">
          <svg viewBox={`0 0 ${box} ${box}`} className="h-16 w-16" aria-hidden>
            <circle
              cx={box / 2}
              cy={box - 0.1 - it.inches / 2}
              r={it.inches / 2}
              fill={it.strong ? 'var(--color-ink-3)' : 'none'}
              fillOpacity={it.strong ? 0.35 : 0}
              stroke={it.strong ? 'var(--color-ink)' : 'var(--color-ink-3)'}
              strokeWidth="0.09"
              strokeDasharray={it.strong ? undefined : '0.22 0.22'}
            />
          </svg>
          <span className={cn('mt-1 text-center text-2xs text-ink-3', it.strong && 'text-ink-2')}>
            <span className="num">{it.inches.toFixed(1)} in</span>
            <br />
            {it.label}
          </span>
        </div>
      ))}
    </div>
  );
}

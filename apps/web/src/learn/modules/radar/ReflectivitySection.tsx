import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ease } from '../../../design/motion';
import { cn } from '../../../components/ui/cn';
import { Fact } from '../../kit';
import { CompositeModel, createField, ShowerModel, SupercellModel, sweep, type Box } from './field';
import { RadarView } from './RadarView';
import { DBZ_BANDS, DBZ_COLORS, dbzBand, formatRainRate, type SectionId } from './science';
import { Chip, DbzScrubber, SectionHeader } from './ui';

const ROI: Box = { x0: -27, y0: -24, x1: 51, y1: 25 };

/** A mature supercell to the northeast and a cluster of showers to the southwest. */
function buildScene() {
  return new CompositeModel([
    new SupercellModel({
      start: [22, 6],
      headingDeg: 56,
      speed: 0,
      minute: 40,
      seed: 23,
      environment: true,
    }),
    new ShowerModel({ at: [-11, -13], headingDeg: 64, seed: 9 }),
  ]);
}

export function ReflectivitySection({ id, index }: { id: SectionId; index: number }) {
  const [selected, setSelected] = useState<number | null>(null);
  const field = useMemo(() => createField(80), []);
  const version = useMemo(() => {
    sweep(field, buildScene(), 3);
    return field.version;
  }, [field]);

  // How much of the scan's echo falls in each 5 dBZ step.
  const shares = useMemo(() => {
    const counts = new Map<number, number>();
    let total = 0;
    for (const v of field.dbz) {
      if (!(v >= 5)) continue;
      total++;
      const step = Math.min(75, Math.floor(v / 5) * 5);
      counts.set(step, (counts.get(step) ?? 0) + 1);
    }
    return { counts, total };
    // version tracks the sweep that filled the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const color = selected == null ? null : DBZ_COLORS.find((c) => c.dbz === selected);
  const band = selected == null ? null : dbzBand(selected);
  const share =
    selected == null || shares.total === 0
      ? 0
      : ((shares.counts.get(selected) ?? 0) / shares.total) * 100;

  const label =
    selected == null
      ? 'Reflectivity scan of a supercell thunderstorm northeast of the radar, with a red and magenta core and a hook at its southwest end, and a cluster of showers with yellow and orange centers to the southwest. Faint blue speckles surround the radar site.'
      : `Only the ${color?.name} pixels, ${selected} to ${selected + 5} dBZ, are lit: ${band?.label.toLowerCase()}. They make up ${share < 1 ? 'under 1' : Math.round(share)} percent of the echo in this scan.`;

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="What the colors mean">
        The colors on a radar map show{' '}
        <strong className="font-semibold text-ink">reflectivity</strong>: how much of the
        radar&apos;s pulse bounces back, measured in dBZ. More and bigger targets send back more
        energy, so the colors climb from blue through green, yellow, and red to magenta, purple, and
        white. Pick a color on the scale to light up everywhere it appears.
      </SectionHeader>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <RadarView
            field={field}
            version={version}
            product="dbz"
            roi={ROI}
            label={label}
            narrowAspect={1}
            live
            highlight={selected == null ? null : [selected, selected + 5]}
          >
            <div className="flex h-full items-start justify-between p-3">
              <Chip>Reflectivity, lowest scan</Chip>
              {color && (
                <Chip className="num">
                  <span className="size-2.5 rounded-[3px]" style={{ background: color.color }} />
                  {selected} to {selected! + 5} dBZ
                </Chip>
              )}
            </div>
          </RadarView>
          <DbzScrubber value={selected} onChange={setSelected} className="mt-4" />
          <div className="mt-1.5 flex min-h-7 items-center justify-between gap-3">
            <p className="text-xs text-ink-3">
              Drag along the scale or use the arrow keys. Point at the radar to read any pixel.
            </p>
            {selected != null && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-ink-2 shadow-hairline hover:bg-hover hover:text-ink"
              >
                Show all colors
              </button>
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <AnimatePresence mode="wait" initial={false}>
            {selected == null || !band || !color ? (
              <motion.div
                key="all"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.25, ease: ease.outExpo }}
              >
                <p className="label">The five bands</p>
                <ul className="mt-2 flex flex-col gap-1">
                  {DBZ_BANDS.map((b) => {
                    const first = DBZ_COLORS.find((c) => c.dbz === b.from)!;
                    const last = [...DBZ_COLORS].reverse().find((c) => c.dbz < (b.to ?? 99))!;
                    return (
                      <li key={b.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(b.id === 'extreme' ? 65 : b.from)}
                          className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-hover"
                        >
                          <span
                            aria-hidden
                            className="h-6 w-8 shrink-0 rounded-[5px]"
                            style={{
                              background: `linear-gradient(90deg, ${first.color}, ${last.color})`,
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-ink">{b.label}</span>
                            <span className="num block text-xs text-ink-3">
                              {b.to ? `${b.from} to ${b.to} dBZ` : `${b.from} dBZ and up`}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            ) : (
              <motion.div
                key={selected}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: ease.outExpo }}
              >
                <p className="flex items-center gap-2 text-sm font-medium text-ink-2">
                  <span
                    aria-hidden
                    className="size-3 rounded-[4px] shadow-[0_0_0_1px_rgb(0_0_0/0.3)]"
                    style={{ background: color.color }}
                  />
                  <span className="num">
                    {selected} to {selected + 5} dBZ
                  </span>
                  <span className="text-ink-3">{color.name}</span>
                </p>
                <h4 className="mt-1 text-xl font-semibold tracking-tight text-ink">{band.label}</h4>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{band.plain}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <dt className="label">Rain rate, roughly</dt>
                    <dd className="mt-1 text-md font-semibold text-ink">
                      {formatRainRate(selected)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label">Share of this scan</dt>
                    <dd className="num mt-1 text-md font-semibold text-ink">
                      {share < 1 ? 'under 1' : Math.round(share)}%
                      <span className="text-sm font-normal text-ink-3"> of the echo</span>
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-ink-3">
                  Rain rates are JetStream&apos;s rough guide, in inches per hour, not totals. Hail
                  throws them off, because hailstones return far more energy than the rain they
                  bring.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <Fact title="Look near the radar" tone="accent">
            The faint blue and cyan speckles around the radar site are not rain. On warm days the
            radar picks up insects in clear air, plus bits of the ground right around the site.
            Light them up with the 5 and 10 dBZ colors.
          </Fact>
        </aside>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <Fact title={<IconTitle icon={<PulseIcon />}>A pulse and an echo</IconTitle>}>
          The radar fires a short pulse of microwaves and listens for what bounces back. More energy
          back means a higher dBZ. Drop size matters a lot, which is why JetStream warns that radar
          does not measure rainfall directly: it estimates it.
        </Fact>
        <Fact title={<IconTitle icon={<HailIcon />}>Hail is the loudest echo</IconTitle>}>
          Hailstones are huge next to raindrops, so they light up the top of the scale: magenta,
          purple, even white. JetStream reads 65 dBZ and up as extremely heavy precipitation,
          including hail.
        </Fact>
        <Fact title={<IconTitle icon={<BirdIcon />}>Bugs and birds count too</IconTitle>}>
          Radar sees anything in the air. Insects show up as faint speckle, and NWS offices watch
          rings of birds burst out of their roosts just before sunrise. One is hiding in the game at
          the end.
        </Fact>
      </div>
    </section>
  );
}

function IconTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn('inline-flex size-6 items-center justify-center rounded-md bg-active')}>
        {icon}
      </span>
      {children}
    </span>
  );
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 text-ink-2" aria-hidden>
      <circle cx="3" cy="8" r="1.6" fill="currentColor" />
      <path
        d="M6 4.5a5 5 0 0 1 0 7M9 2.5a8 8 0 0 1 0 11M12 1a10.5 10.5 0 0 1 0 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HailIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
      <circle cx="5" cy="6" r="2.6" fill="#f800fd" />
      <circle cx="10.5" cy="9.5" r="3.2" fill="#9854c6" />
      <circle cx="5.5" cy="12" r="1.6" fill="#fdfdfd" />
    </svg>
  );
}

function BirdIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 text-[#45b8f2]" aria-hidden>
      <path
        d="M1.5 7c2-1.6 3.6-1.6 5 .4 1.4-2 3-2 5-.4M7 12c1.2-1 2.2-1 3 .2 .8-1.2 1.8-1.2 3-.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

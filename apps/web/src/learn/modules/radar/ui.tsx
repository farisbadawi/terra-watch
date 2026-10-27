import { ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { PRODUCT_GRADIENT, PRODUCT_NAME, PRODUCT_SHORT } from './labels';
import { DBZ_BANDS, DBZ_COLORS, type Product, type SectionId } from './science';

export function SectionHeader({
  id,
  index,
  title,
  children,
}: {
  id: SectionId;
  index: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <header className="max-w-3xl">
      <p className="flex items-center gap-2 text-sm font-medium text-hazard-tornado">
        <span className="num inline-flex size-5 items-center justify-center rounded-md bg-hazard-tornado/15 text-xs">
          {index + 1}
        </span>
        Part {index + 1} of 6
      </p>
      <h3
        id={`radar-${id}-title`}
        className="mt-1.5 text-xl font-semibold tracking-tight text-balance text-ink"
      >
        {title}
      </h3>
      <div className="mt-2 text-base leading-relaxed text-pretty text-ink-2">{children}</div>
    </header>
  );
}

export function ProductSwitch({
  value,
  onChange,
  label = 'Radar product',
  products = ['dbz', 'vel', 'cc'],
  className,
}: {
  value: Product;
  onChange: (p: Product) => void;
  label?: string;
  products?: readonly Product[];
  className?: string;
}) {
  return (
    <SegmentedControl
      value={value}
      onChange={onChange}
      label={label}
      size="sm"
      className={className}
      options={products.map((p) => ({
        value: p,
        ariaLabel: PRODUCT_NAME[p],
        label: (
          <>
            <span
              aria-hidden
              className="h-2 w-3 rounded-[2px]"
              style={{ background: PRODUCT_GRADIENT[p] }}
            />
            {PRODUCT_SHORT[p]}
          </>
        ),
      }))}
    />
  );
}

/** A compact color key under a radar panel. */
export function ScaleBar({ product, className }: { product: Product; className?: string }) {
  const ticks =
    product === 'dbz'
      ? [
          { at: 0, text: '5' },
          { at: 20, text: '20' },
          { at: 40, text: '35' },
          { at: 60, text: '50' },
          { at: 80, text: '65' },
          { at: 100, text: 'dBZ' },
        ]
      : product === 'vel'
        ? [
            { at: 0, text: 'Toward' },
            { at: 50, text: '0' },
            { at: 100, text: 'Away' },
          ]
        : [
            { at: 0, text: '0.4' },
            { at: ((0.8 - 0.4) / 0.65) * 100, text: '0.8' },
            { at: ((0.97 - 0.4) / 0.65) * 100, text: '0.97' },
          ];
  return (
    <div className={cn('select-none', className)} aria-hidden>
      <div className="h-1.5 rounded-full" style={{ background: PRODUCT_GRADIENT[product] }} />
      <div className="relative mt-1 h-3.5 text-2xs text-ink-3">
        {ticks.map((t) => (
          <span
            key={t.text}
            className="num absolute top-0 whitespace-nowrap"
            style={{
              left: `${t.at}%`,
              transform:
                t.at === 0 ? 'none' : t.at === 100 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
          >
            {t.text}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The reflectivity legend as a control: scrub along it to light up every
 * pixel of that color in the storm. A native range input keeps it keyboard
 * and screen reader friendly.
 */
export function DbzScrubber({
  value,
  onChange,
  className,
}: {
  value: number | null;
  onChange: (dbz: number) => void;
  className?: string;
}) {
  const id = useId();
  const index = value == null ? -1 : DBZ_COLORS.findIndex((c) => c.dbz === value);
  const band =
    value == null ? null : DBZ_BANDS.find((b) => value >= b.from && (b.to == null || value < b.to));
  return (
    <div className={cn('select-none', className)}>
      <div className="relative mb-1 hidden h-4 sm:block" aria-hidden>
        {DBZ_BANDS.map((b) => {
          const from = (b.from - 5) / 75;
          const to = ((b.to ?? 80) - 5) / 75;
          return (
            <span
              key={b.id}
              className={cn(
                'absolute top-0 truncate border-l border-line-strong pl-1 text-2xs transition-colors',
                band?.id === b.id ? 'text-ink' : 'text-ink-3',
              )}
              style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }}
            >
              {b.id === 'clutter'
                ? 'Very light'
                : b.id === 'light'
                  ? 'Light'
                  : b.id === 'moderate'
                    ? 'Moderate'
                    : b.id === 'heavy'
                      ? 'Heavy, some hail'
                      : 'Hail'}
            </span>
          );
        })}
      </div>
      <label htmlFor={id} className="sr-only">
        Highlight one reflectivity color in the storm
      </label>
      <div className="relative h-9">
        <div className="absolute inset-x-0 top-1/2 flex h-6 -translate-y-1/2 gap-px overflow-hidden rounded-md">
          {DBZ_COLORS.map((c, i) => (
            <span
              key={c.dbz}
              className="duration-fast h-full flex-1 transition-[opacity,transform]"
              style={{
                background: c.color,
                opacity: index < 0 || i === index ? 1 : 0.32,
              }}
            />
          ))}
        </div>
        {index >= 0 && (
          <span
            aria-hidden
            className="duration-fast pointer-events-none absolute top-0 h-9 rounded-md shadow-[0_0_0_2px_var(--color-ink),0_4px_14px_rgb(0_0_0/0.5)] transition-[left]"
            style={{
              left: `calc(${(index / DBZ_COLORS.length) * 100}% - 1px)`,
              width: `calc(${100 / DBZ_COLORS.length}% + 2px)`,
            }}
          />
        )}
        <input
          id={id}
          type="range"
          min={5}
          max={75}
          step={5}
          value={value ?? 5}
          aria-valuetext={
            value == null
              ? 'No color highlighted'
              : `${value} dBZ, ${DBZ_COLORS[index]?.name ?? ''}, ${band?.label ?? ''}`
          }
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={(e) => {
            // Let a tap anywhere on the bar pick that color, even the first one.
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.max(
              0,
              Math.min(
                DBZ_COLORS.length - 1,
                Math.floor(((e.clientX - r.left) / r.width) * DBZ_COLORS.length),
              ),
            );
            onChange(DBZ_COLORS[i]!.dbz);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="mt-1 flex text-2xs text-ink-3" aria-hidden>
        {DBZ_COLORS.map((c, i) => (
          <span
            key={c.dbz}
            className={cn('num flex-1 text-center', i === index && 'font-semibold text-ink')}
          >
            {i % 3 === 0 || i === index ? c.dbz : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Play, pause, replay, or (with reduced motion) step one scan at a time. */
export function PlayButton({
  playing,
  atEnd,
  reduced,
  onClick,
  idleLabel = 'Play',
  className,
}: {
  playing: boolean;
  atEnd: boolean;
  reduced: boolean;
  onClick: () => void;
  idleLabel?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'pointer-events-auto inline-flex h-9 items-center gap-2 rounded-full bg-white/12 px-3.5 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] backdrop-blur-md transition-colors hover:bg-white/20',
        className,
      )}
    >
      {reduced ? (
        atEnd ? (
          <RotateCcw className="size-4" aria-hidden />
        ) : (
          <ChevronRight className="size-4" aria-hidden />
        )
      ) : playing ? (
        <Pause className="size-4" aria-hidden />
      ) : atEnd ? (
        <RotateCcw className="size-4" aria-hidden />
      ) : (
        <Play className="size-4" aria-hidden />
      )}
      {reduced
        ? atEnd
          ? 'Start over'
          : 'Next scan'
        : playing
          ? 'Pause'
          : atEnd
            ? 'Replay'
            : idleLabel}
    </button>
  );
}

/** A dark pill pinned over radar imagery. */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg bg-[rgb(8_9_12/0.72)] px-2.5 py-1 text-xs font-medium text-white shadow-[0_0_0_1px_rgb(255_255_255/0.1),0_6px_20px_-8px_rgb(0_0_0/0.7)] backdrop-blur-md',
        className,
      )}
    >
      {children}
    </span>
  );
}

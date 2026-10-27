import type { HazardMeta, PictogramId } from '@terra/shared';
import { PICTOGRAMS } from '../../design/pictograms';
import { cn } from './cn';

/** A hazard pictogram on its own, in any color. */
export function HazardGlyph({
  glyph,
  color = 'currentColor',
  className,
}: {
  glyph: HazardMeta['glyph'] | PictogramId;
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden className={cn('size-4 shrink-0', className)}>
      {PICTOGRAMS[glyph].map((part, i) =>
        part.stroke ? (
          <path
            key={i}
            d={part.d}
            fill="none"
            stroke={color}
            strokeWidth={part.stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path key={i} d={part.d} fill={color} />
        ),
      )}
    </svg>
  );
}

const SIZES = {
  xs: { box: 'size-5', glyph: 'size-3' },
  sm: { box: 'size-6', glyph: 'size-3.5' },
  md: { box: 'size-8', glyph: 'size-[18px]' },
  lg: { box: 'size-10', glyph: 'size-[22px]' },
  xl: { box: 'size-12', glyph: 'size-7' },
} as const;

/**
 * The hazard's badge: its signature color as a disc with its pictogram inside,
 * the same mark the globe draws. `muted` greys it out (a hazard switched off).
 */
export function HazardBadge({
  meta,
  glyph,
  size = 'md',
  muted = false,
  className,
}: {
  meta: Pick<HazardMeta, 'glyph' | 'colorToken'>;
  glyph?: PictogramId;
  size?: keyof typeof SIZES;
  muted?: boolean;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn(
        'duration-fast inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,box-shadow]',
        s.box,
        className,
      )}
      style={{
        background: muted ? 'var(--color-active)' : `var(${meta.colorToken})`,
        boxShadow: muted
          ? 'none'
          : 'inset 0 0 0 1px rgb(255 255 255 / 0.18), 0 1px 2px rgb(0 0 0 / 0.25)',
      }}
    >
      <HazardGlyph
        glyph={glyph ?? meta.glyph}
        color={muted ? 'var(--color-ink-3)' : 'var(--color-badge-ink)'}
        className={s.glyph}
      />
    </span>
  );
}

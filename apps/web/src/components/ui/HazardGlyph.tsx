import type { HazardMeta, PictogramId } from '@terra/shared';
import { PICTOGRAMS, PICTOGRAM_GRID, PICTOGRAM_STROKE } from '../../design/pictograms';
import { cn } from './cn';

/** A hazard pictogram on its own, in any color. */
export function HazardGlyph({
  glyph,
  color = 'currentColor',
  weight = PICTOGRAM_STROKE,
  className,
}: {
  glyph: HazardMeta['glyph'] | PictogramId;
  color?: string;
  /** Line weight in grid units. Heavier inside a map disc, where the glyph is small and dark. */
  weight?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${PICTOGRAM_GRID} ${PICTOGRAM_GRID}`}
      aria-hidden
      className={cn('size-4 shrink-0', className)}
    >
      {PICTOGRAMS[glyph].map((part, i) =>
        part.fill ? (
          <path key={i} d={part.d} fill={color} />
        ) : (
          <path
            key={i}
            d={part.d}
            fill="none"
            stroke={color}
            strokeWidth={weight}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ),
      )}
    </svg>
  );
}

const SIZES = {
  xs: { mark: 'size-3.5', disc: 'size-4', inDisc: 'size-2.5' },
  sm: { mark: 'size-4', disc: 'size-5', inDisc: 'size-3' },
  md: { mark: 'size-5', disc: 'size-6', inDisc: 'size-4' },
  lg: { mark: 'size-6', disc: 'size-8', inDisc: 'size-5' },
  xl: { mark: 'size-8', disc: 'size-10', inDisc: 'size-6' },
} as const;

/**
 * A hazard's mark. In panels it is the pictogram alone, drawn in the hazard's
 * signature color: thin and quiet, so a list of thirty events is not thirty
 * colored buttons. `variant="disc"` draws it the way the map does (a solid
 * disc with the pictogram in dark ink) for the places that explain the map.
 * `muted` greys it out (a hazard switched off).
 */
export function HazardBadge({
  meta,
  glyph,
  size = 'md',
  muted = false,
  variant = 'mark',
  className,
}: {
  meta: Pick<HazardMeta, 'glyph' | 'colorToken'>;
  glyph?: PictogramId;
  size?: keyof typeof SIZES;
  muted?: boolean;
  variant?: 'mark' | 'disc';
  className?: string;
}) {
  const s = SIZES[size];
  const color = `var(${meta.colorToken})`;
  if (variant === 'disc') {
    return (
      <span
        aria-hidden
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full',
          s.disc,
          className,
        )}
        style={{ background: muted ? 'var(--color-active)' : color }}
      >
        <HazardGlyph
          glyph={glyph ?? meta.glyph}
          color={muted ? 'var(--color-ink-3)' : 'var(--color-badge-ink)'}
          weight={2.2}
          className={s.inDisc}
        />
      </span>
    );
  }
  return (
    <HazardGlyph
      glyph={glyph ?? meta.glyph}
      color={muted ? 'var(--color-ink-3)' : color}
      className={cn('duration-fast transition-opacity', s.mark, muted && 'opacity-70', className)}
    />
  );
}

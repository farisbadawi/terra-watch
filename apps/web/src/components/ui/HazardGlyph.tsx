import type { HazardMeta } from '@terra/shared';
import { cn } from './cn';

/** Per hazard glyph shapes, so identity never depends on color alone. */
export function HazardGlyph({
  glyph,
  color,
  className,
}: {
  glyph: HazardMeta['glyph'];
  color: string;
  className?: string;
}) {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn('size-4 shrink-0', className)}>
      {glyph === 'ring' && (
        <>
          <circle cx="8" cy="8" r="2.2" fill={color} />
          <circle cx="8" cy="8" r="5.4" {...common} opacity={0.75} />
        </>
      )}
      {glyph === 'diamond' && (
        <path d="M8 2.5 13.5 8 8 13.5 2.5 8Z" {...common} fill={color} fillOpacity={0.25} />
      )}
      {glyph === 'triangle' && (
        <path d="M8 2.8 13.6 12.8H2.4Z" {...common} fill={color} fillOpacity={0.25} />
      )}
      {glyph === 'funnel' && (
        <path
          d="M2.5 3h11L10 7.5 8.8 11.5 8 14l-.8-2.5L6 7.5Z"
          {...common}
          fill={color}
          fillOpacity={0.3}
        />
      )}
      {glyph === 'bolt' && (
        <path d="M9.2 2 4.5 9h3.3L6.8 14l4.7-7H8.2Z" {...common} fill={color} fillOpacity={0.3} />
      )}
      {glyph === 'spiral' && (
        <path d="M8 8m-1.2 0a1.2 1.2 0 1 0 2.4 0a3 3 0 1 0 -6 0a5 5 0 1 0 10 0" {...common} />
      )}
      {glyph === 'drop' && (
        <path
          d="M8 2.5c2.6 3.2 4 5.3 4 7a4 4 0 0 1-8 0c0-1.7 1.4-3.8 4-7Z"
          {...common}
          fill={color}
          fillOpacity={0.25}
        />
      )}
      {glyph === 'wave' && (
        <path
          d="M2 10c1.5-2 3-2 4.5 0s3 2 4.5 0 2.5-2 3 -1M2 6.5c1.5-2 3-2 4.5 0s3 2 4.5 0"
          {...common}
        />
      )}
      {glyph === 'square' && (
        <rect
          x="3.5"
          y="3.5"
          width="9"
          height="9"
          rx="2"
          {...common}
          fill={color}
          fillOpacity={0.25}
        />
      )}
      {glyph === 'dot' && <circle cx="8" cy="8" r="3.4" fill={color} />}
    </svg>
  );
}

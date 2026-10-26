import type { ReactNode } from 'react';
import { cn } from '../../components/ui/cn';

interface StageProps {
  /** Width over height. */
  aspect?: number;
  /** Accessible description of what the scene shows right now. */
  label: string;
  children: ReactNode;
  className?: string;
  /** Overlay controls (play buttons, captions) pinned inside the stage. */
  overlay?: ReactNode;
}

/**
 * The frame every simulation is drawn in: a rounded, softly lit scene with a
 * fixed aspect ratio so SVG and canvas content scale crisply at any size.
 */
export function Stage({ aspect = 16 / 9, label, children, className, overlay }: StageProps) {
  return (
    <figure
      className={cn(
        'relative m-0 w-full overflow-hidden rounded-xl bg-[radial-gradient(120%_100%_at_50%_0%,#121a2e_0%,#080b14_70%)] shadow-hairline light:bg-[radial-gradient(120%_100%_at_50%_0%,#f6f8fc_0%,#e3e9f2_75%)]',
        className,
      )}
      style={{ aspectRatio: String(aspect) }}
    >
      <div role="img" aria-label={label} className="absolute inset-0">
        {children}
      </div>
      {overlay && <div className="pointer-events-none absolute inset-0">{overlay}</div>}
      <figcaption className="sr-only" aria-live="polite">
        {label}
      </figcaption>
    </figure>
  );
}

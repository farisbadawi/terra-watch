import { cn } from '../ui/cn';

/**
 * The Terra Watch mark: a planet with its lit limb, seen from orbit. Two flat
 * shapes in the text color, so it holds up at 16 px and in both themes.
 */
export function BrandMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('shrink-0 text-ink', className)} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.2" />
      <path d="M4.93 4.93A10 10 0 0 1 19.07 19.07A14 14 0 0 0 4.93 4.93Z" fill="currentColor" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <BrandMark className="size-[22px]" />
      {!compact && (
        <span className="text-md leading-none font-semibold tracking-[-0.03em] text-ink">
          Terra Watch
        </span>
      )}
      <span className="sr-only">Terra Watch</span>
    </div>
  );
}

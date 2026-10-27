import { SEVERITY_LABELS, type Severity } from '@terra/shared';
import { cn } from './cn';

/**
 * Severity as a five step scale with its word. The filled steps and the word
 * carry the level; color only reinforces it.
 */
export function SeverityMeter({
  severity,
  showLabel = true,
  className,
}: {
  severity: Severity;
  showLabel?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('flex flex-col gap-2', className)}>
      {showLabel && (
        <span className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-ink">{SEVERITY_LABELS[severity]}</span>
          <span className="num text-xs text-ink-3">Severity {severity + 1} of 5</span>
        </span>
      )}
      <span className="grid grid-cols-5 gap-1" aria-hidden>
        {[0, 1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className="duration-base h-1.5 rounded-full transition-colors"
            style={{
              background:
                step <= severity ? `var(--color-severity-${severity})` : 'var(--color-active)',
            }}
          />
        ))}
      </span>
      <span className="sr-only">
        Severity {severity + 1} of 5, {SEVERITY_LABELS[severity]}
      </span>
    </span>
  );
}

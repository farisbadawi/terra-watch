import { SEVERITY_LABELS, type Severity } from '@terra/shared';
import { cn } from './cn';

/** Five step meter. The filled count and the label carry the level, color only reinforces it. */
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
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className="flex items-center gap-[3px]" aria-hidden>
        {[0, 1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className="duration-base h-2.5 w-1.5 rounded-[2px] transition-colors"
            style={{
              background:
                step <= severity ? `var(--color-severity-${severity})` : 'var(--color-active)',
            }}
          />
        ))}
      </span>
      {showLabel && (
        <span className="text-xs font-medium text-ink-2">{SEVERITY_LABELS[severity]}</span>
      )}
      <span className="sr-only">
        Severity {severity} of 4, {SEVERITY_LABELS[severity]}
      </span>
    </span>
  );
}

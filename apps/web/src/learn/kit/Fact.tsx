import type { ReactNode } from 'react';
import { cn } from '../../components/ui/cn';

/** A small card for one striking, sourced fact. */
export function Fact({
  title,
  children,
  tone = 'neutral',
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'warn';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg p-3.5 text-sm text-ink-2',
        tone === 'neutral' && 'bg-surface-raised shadow-hairline',
        tone === 'accent' && 'bg-accent-soft shadow-[inset_0_0_0_1px_var(--color-accent-line)]',
        tone === 'warn' &&
          'bg-status-warn/10 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-warn)_35%,transparent)]',
        className,
      )}
    >
      <p className="mb-1 font-semibold text-ink">{title}</p>
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';
import { cn } from './cn';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        // Browsers set <kbd> in monospace; keys use the interface font like everything else.
        'num inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-surface-raised px-1 font-sans text-2xs text-ink-2 shadow-hairline',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

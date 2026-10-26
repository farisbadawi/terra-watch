import type { ReactNode } from 'react';
import { cn } from '../../components/ui/cn';

export function Readout({
  label,
  value,
  unit,
  hint,
  size = 'lg',
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="label">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span
          className={cn(
            'num font-semibold tracking-tight text-ink',
            size === 'xl' ? 'text-2xl' : size === 'lg' ? 'text-xl' : 'text-md',
          )}
        >
          {value}
        </span>
        {unit && <span className="num text-sm text-ink-3">{unit}</span>}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-3">{hint}</p>}
    </div>
  );
}

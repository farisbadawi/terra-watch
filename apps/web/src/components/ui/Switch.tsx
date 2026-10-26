import { motion } from 'motion/react';
import { spring } from '../../design/motion';
import { cn } from './cn';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}

export function Switch({ checked, onChange, label, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'duration-base relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
        checked ? 'bg-accent' : 'bg-active shadow-hairline',
        className,
      )}
    >
      <motion.span
        layout
        transition={spring.snappy}
        className={cn(
          'size-4 rounded-full shadow-sm',
          checked ? 'ml-auto bg-accent-ink' : 'bg-ink-2',
        )}
      />
    </button>
  );
}

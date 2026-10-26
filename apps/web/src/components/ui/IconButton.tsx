import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { Tooltip } from './Tooltip';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  shortcut?: string;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  size?: 'sm' | 'md';
  children: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, shortcut, tooltipSide = 'bottom', size = 'md', className, children, ...props },
  ref,
) {
  return (
    <Tooltip content={label} side={tooltipSide} {...(shortcut ? { shortcut } : {})}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={cn(
          'duration-fast inline-flex shrink-0 items-center justify-center rounded-md text-ink-2 transition-[background-color,color,transform] ease-standard',
          'hover:bg-hover hover:text-ink active:scale-[0.94] active:bg-active',
          'disabled:pointer-events-none disabled:opacity-40',
          size === 'md' ? 'size-9' : 'size-7',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
});

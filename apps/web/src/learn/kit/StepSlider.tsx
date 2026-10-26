import { motion } from 'motion/react';
import { useId } from 'react';
import { spring } from '../../design/motion';
import { cn } from '../../components/ui/cn';

export interface Step<T extends string> {
  value: T;
  label: string;
  /** Short caption under the label, e.g. "65 to 85 mph". */
  caption?: string;
  /** CSS color for this step's segment. */
  color: string;
}

interface StepSliderProps<T extends string> {
  steps: readonly Step<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/**
 * A discrete scale (EF0 to EF5, Category 1 to 5) you can drag, click, or step
 * with the arrow keys. A native range input underneath keeps it accessible.
 */
export function StepSlider<T extends string>({
  steps,
  value,
  onChange,
  label,
  className,
}: StepSliderProps<T>) {
  const id = useId();
  const index = Math.max(
    0,
    steps.findIndex((s) => s.value === value),
  );
  const current = steps[index];
  const pct = steps.length > 1 ? (index / (steps.length - 1)) * 100 : 0;

  return (
    <div className={cn('select-none', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative h-10">
        <div className="absolute inset-x-[10px] top-1/2 flex h-2 -translate-y-1/2 gap-[3px]">
          {steps.map((s, i) => (
            <span
              key={s.value}
              className="duration-base h-full flex-1 rounded-full transition-opacity"
              style={{ background: s.color, opacity: i <= index ? 1 : 0.25 }}
            />
          ))}
        </div>
        <motion.span
          aria-hidden
          className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-[0_0_0_4px_var(--color-surface-strong),0_2px_8px_rgb(0_0_0/0.4)]"
          animate={{ left: `calc(10px + (100% - 20px) * ${pct / 100})` }}
          transition={spring.snappy}
          style={{
            boxShadow: `0 0 0 4px var(--color-surface-strong), 0 0 18px ${current?.color ?? 'transparent'}`,
          }}
        />
        <input
          id={id}
          type="range"
          min={0}
          max={steps.length - 1}
          step={1}
          value={index}
          aria-valuetext={`${current?.label ?? ''}${current?.caption ? `, ${current.caption}` : ''}`}
          onChange={(e) => {
            const next = steps[Number(e.target.value)];
            if (next) onChange(next.value);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="mt-1 flex">
        {steps.map((s, i) => (
          <button
            key={s.value}
            type="button"
            tabIndex={-1}
            onClick={() => onChange(s.value)}
            className={cn(
              'duration-fast flex flex-1 flex-col items-center rounded-sm py-1 transition-colors',
              i === index ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            <span className="num text-sm font-semibold">{s.label}</span>
            {s.caption && <span className="num hidden text-2xs sm:block">{s.caption}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

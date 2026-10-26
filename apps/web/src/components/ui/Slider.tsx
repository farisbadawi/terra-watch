import { useId } from 'react';
import { cn } from './cn';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  format?: (value: number) => string;
  className?: string;
}

/** Native range input for full keyboard and screen reader support, fully restyled. */
export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  label,
  format = String,
  className,
}: SliderProps) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <label htmlFor={id} className="label shrink-0">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="tw-slider flex-1"
        style={{ '--fill': `${pct}%` } as React.CSSProperties}
      />
      <output htmlFor={id} className="num w-10 text-right text-xs text-ink">
        {format(value)}
      </output>
    </div>
  );
}

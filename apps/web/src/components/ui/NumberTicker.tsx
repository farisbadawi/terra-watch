import { animate, useMotionValue, useTransform, motion } from 'motion/react';
import { useEffect } from 'react';
import { usePrefersReducedMotion } from '../../lib/hooks';
import { cn } from './cn';

interface NumberTickerProps {
  value: number;
  format?: (n: number) => string;
  className?: string;
}

/** Counts smoothly to new values. Tabular figures keep the width steady while it moves. */
export function NumberTicker({
  value,
  format = (n) => Math.round(n).toLocaleString('en-US'),
  className,
}: NumberTickerProps) {
  const reduced = usePrefersReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (n) => format(n));

  useEffect(() => {
    if (reduced) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { type: 'spring', stiffness: 110, damping: 22 });
    return () => controls.stop();
  }, [value, reduced, mv]);

  return (
    <motion.span className={cn('num', className)} aria-label={format(value)}>
      {text}
    </motion.span>
  );
}

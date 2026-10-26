import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * requestAnimationFrame loop. `step` receives the time since the last frame
 * and the total running time, both in seconds. The loop stops while `active`
 * is false and while the tab is hidden, so idle simulations cost nothing.
 */
export function useFrame(step: (dt: number, elapsed: number) => void, active: boolean) {
  const stepRef = useRef(step);
  useLayoutEffect(() => {
    stepRef.current = step;
  });

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        elapsed += dt;
        stepRef.current(dt, elapsed);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

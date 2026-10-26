/**
 * Motion presets for the `motion` library. Curves mirror the --ease-* tokens in
 * tokens.css so CSS transitions and spring animations feel like one system.
 */
import type { Transition, Variants } from 'motion/react';

export const ease = {
  outExpo: [0.16, 1, 0.3, 1],
  outQuart: [0.25, 1, 0.5, 1],
  inOutQuint: [0.83, 0, 0.17, 1],
  standard: [0.2, 0, 0, 1],
} as const;

export const duration = {
  instant: 0.09,
  fast: 0.14,
  base: 0.22,
  slow: 0.38,
  cinematic: 2.2,
} as const;

export const spring = {
  /** Panels sliding in: quick, settles without visible overshoot. */
  panel: { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 },
  /** Small controls (toggle thumbs, segmented indicators). */
  snappy: { type: 'spring', stiffness: 640, damping: 42, mass: 0.6 },
  /** Number tickers. */
  ticker: { type: 'spring', stiffness: 120, damping: 22, mass: 1 },
  /** Gentle, for large surfaces such as the mobile sheet. */
  soft: { type: 'spring', stiffness: 260, damping: 32, mass: 1 },
} as const satisfies Record<string, Transition>;

export const fade: Transition = { duration: duration.base, ease: ease.standard };

/** Staggered list entrance. Only the first rows animate; the rest appear instantly. */
export const listContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.028, delayChildren: 0.04 } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: duration.slow, ease: ease.outExpo } },
};

/** Intro choreography, in seconds after the camera starts moving. */
export const intro = {
  chromeDelay: 1.1,
  chromeStagger: 0.08,
} as const;

import { motion } from 'motion/react';
import { BrandMark } from './Brand';

/** Shown for the moment it takes to load the first tiles, then the camera takes over. */
export function Splash() {
  return (
    <motion.div
      className="absolute inset-0 z-40 grid place-items-center bg-space"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.7, ease: [0.4, 0, 0.2, 1] } }}
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        >
          <BrandMark className="size-12" />
        </motion.div>
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="text-sm tracking-tight text-ink-2"
        >
          Terra Watch
        </motion.p>
        <span className="sr-only">Loading the globe</span>
      </div>
    </motion.div>
  );
}

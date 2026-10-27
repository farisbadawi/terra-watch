import { ArrowUpRight, Camera } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { cn } from '../../../components/ui/cn';
import { ease } from '../../../design/motion';
import { useAppStore } from '../../../state/store';
import { DAMAGE_PHOTOS } from './photos';
import type { EfRating } from './science';

const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * Real photos of damage that NWS survey teams rated at the chosen level, so
 * the simulation can be checked against the real thing. Laid out like the
 * scene above it: the picture on the left, its story on the right.
 */
export function DamagePhotos({ rating, color }: { rating: EfRating; color: string }) {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const photos = DAMAGE_PHOTOS.filter((p) => p.rating === rating);
  // The choice resets whenever the rating changes.
  const [pick, setPick] = useState({ rating, index: 0 });
  const index = pick.rating === rating ? Math.min(pick.index, photos.length - 1) : 0;
  const photo = photos[index];
  if (!photo) return null;

  return (
    <section
      aria-labelledby="ef-photos-title"
      className="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start"
    >
      <figure className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black shadow-[inset_0_0_0_1px_var(--color-line)] sm:aspect-[16/10]">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.img
            key={photo.src}
            src={photo.src}
            width={photo.width}
            height={photo.height}
            alt={photo.caption}
            decoding="async"
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: ease.outQuart }}
          />
        </AnimatePresence>
        <span
          className="absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold text-[#0b0d12]"
          style={{ background: color }}
        >
          {rating}
        </span>
        <span className="num absolute top-3 right-3 rounded-full bg-[rgb(8_9_12/0.72)] px-2.5 py-1 text-xs text-white">
          {index + 1} of {photos.length}
        </span>
      </figure>

      <div className="flex flex-col gap-3">
        <div>
          <h3
            id="ef-photos-title"
            className="flex items-center gap-2 text-sm font-medium"
            style={{ color }}
          >
            <Camera className="size-4" aria-hidden />
            Real {rating} damage
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">
            National Weather Service survey teams rated each of these spots {rating}. The rating
            belongs to the spot, not the whole tornado.
          </p>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={photo.src}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: ease.outQuart }}
            className="flex flex-col gap-2"
          >
            <p className="text-base leading-relaxed text-ink">{photo.caption}</p>
            {pro && <p className="text-xs text-ink-2">{photo.indicator}</p>}
            <p className="text-xs leading-relaxed text-ink-3">
              {photo.place} · {longDate(photo.date)} · {photo.credit}
            </p>
            <a
              href={photo.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="duration-fast inline-flex w-fit items-center gap-0.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
            >
              Survey record
              <ArrowUpRight className="size-3" aria-hidden />
            </a>
          </motion.div>
        </AnimatePresence>

        {photos.length > 1 && (
          <div
            className="mt-1 flex flex-wrap gap-2"
            role="group"
            aria-label={`More ${rating} photos`}
          >
            {photos.map((p, i) => (
              <button
                key={p.src}
                type="button"
                aria-pressed={i === index}
                aria-label={`Photo ${i + 1}: ${p.place}`}
                onClick={() => setPick({ rating, index: i })}
                className={cn(
                  'duration-fast relative h-14 w-20 shrink-0 overflow-hidden rounded-lg transition-opacity',
                  i === index
                    ? 'opacity-100 shadow-[0_0_0_2px_var(--color-accent)]'
                    : 'opacity-60 hover:opacity-90',
                )}
              >
                <img
                  src={p.src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

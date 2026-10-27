import { useId } from 'react';
import { cn } from '../ui/cn';

/**
 * The Terra Watch mark: the planet's limb catching first light, seen from
 * orbit. A dark disc, a thin arc of atmosphere, and the sun breaking over the
 * edge. It echoes the globe itself, and holds up at 16 px.
 */
export function BrandMark({ className = 'size-6' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" className={cn('shrink-0', className)} aria-hidden>
      <defs>
        <radialGradient id={`${id}-planet`} cx="70%" cy="30%" r="80%">
          <stop offset="0" stopColor="#1c2433" />
          <stop offset="0.6" stopColor="#0d1119" />
          <stop offset="1" stopColor="#07090e" />
        </radialGradient>
        <radialGradient id={`${id}-air`} cx="50%" cy="50%" r="50%">
          <stop offset="0.74" stopColor="#4d8dff" stopOpacity="0" />
          <stop offset="0.86" stopColor="#5f9bff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#8ab8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`${id}-limb`}
          x1="4"
          y1="25"
          x2="25"
          y2="5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#5f9bff" stopOpacity="0" />
          <stop offset="0.35" stopColor="#7fb2ff" />
          <stop offset="0.8" stopColor="#e9f2ff" />
          <stop offset="1" stopColor="#fff1d6" />
        </linearGradient>
        <radialGradient id={`${id}-sun`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff8e8" />
          <stop offset="0.35" stopColor="#ffd38a" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffb85c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15.5" fill={`url(#${id}-air)`} />
      <circle cx="16" cy="16" r="12" fill={`url(#${id}-planet)`} />
      <path
        d="M5.6 22A12 12 0 0 1 22 5.6"
        fill="none"
        stroke={`url(#${id}-limb)`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="23.2" cy="6.4" r="5.2" fill={`url(#${id}-sun)`} />
      <circle cx="23.2" cy="6.4" r="1.9" fill="#fffaf0" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <BrandMark className="size-7" />
      {!compact && (
        <span className="text-[15px] leading-none font-semibold tracking-[-0.02em] text-ink">
          Terra Watch
        </span>
      )}
      <span className="sr-only">Terra Watch</span>
    </div>
  );
}

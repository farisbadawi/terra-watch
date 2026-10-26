export function BrandMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <radialGradient id="tw-mark" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#c6ffd8" />
          <stop offset="0.35" stopColor="var(--color-accent)" />
          <stop offset="1" stopColor="#0b3d2c" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="7.2" fill="url(#tw-mark)" />
      <path
        d="M4.8 12a7.2 7.2 0 0 0 14.4 0"
        fill="none"
        stroke="#04140b"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <circle
        cx="12"
        cy="12"
        r="10.4"
        fill="none"
        stroke="var(--color-accent)"
        strokeOpacity="0.45"
        strokeWidth="1"
        strokeDasharray="2 2.6"
      />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 pr-1">
      <BrandMark />
      {!compact && (
        <span className="text-[15px] font-semibold tracking-tight text-ink">
          Terra<span className="font-normal text-ink-2"> Watch</span>
        </span>
      )}
      <span className="sr-only">Terra Watch</span>
    </div>
  );
}

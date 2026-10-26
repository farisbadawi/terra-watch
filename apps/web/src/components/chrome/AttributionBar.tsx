import { ShieldAlert } from 'lucide-react';

/** Unobtrusive but always visible: the disclaimer and the data credits. */
export function AttributionBar({ className = '' }: { className?: string }) {
  return (
    <div
      className={`glass flex items-center gap-2 rounded-md px-2.5 py-1.5 text-2xs text-ink-3 ${className}`}
    >
      <ShieldAlert className="size-3.5 shrink-0 text-status-warn" aria-hidden />
      <p className="leading-tight">
        <span className="text-ink-2">Not an official warning system.</span> Follow local authorities
        for safety decisions.
        <span className="mx-1.5 text-line-strong" aria-hidden>
          ·
        </span>
        <span className="whitespace-nowrap">Data: USGS · Imagery: NASA GIBS, EOX</span>
      </p>
    </div>
  );
}

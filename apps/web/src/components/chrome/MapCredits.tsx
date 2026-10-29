import { useCredits } from '../../lib/credits';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';

/** Map style attribution, in the corner like every map: small, legible, out of the way. */
export function MapCredits({ className = '' }: { className?: string }) {
  const credits = useCredits();
  const surface = useAppStore((s) => s.surface);
  const mapBase = useAppStore((s) => s.mapBase);
  return (
    <p
      className={cn(
        'rounded-md bg-[color-mix(in_oklab,var(--color-space)_55%,transparent)] px-2 py-1 text-[11px] leading-none text-ink-3 backdrop-blur-md',
        className,
      )}
    >
      {credits.length > 0 && <span>Data {credits.join(', ')}</span>}
      <span className="mx-1.5 opacity-50" aria-hidden>
        ·
      </span>
      <span>
        {surface !== 'map'
          ? 'Imagery NASA, EOX, USGS'
          : `${mapBase === 'satellite' ? 'Imagery Sentinel-2 cloudless 2016 by EOX · ' : ''}Map © OpenFreeMap, OpenMapTiles, OpenStreetMap contributors`}
      </span>
    </p>
  );
}

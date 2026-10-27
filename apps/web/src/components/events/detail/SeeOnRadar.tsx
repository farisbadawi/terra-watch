import type { AlertEvent } from '@terra/shared';
import { useQueryClient } from '@tanstack/react-query';
import { RadioTower } from 'lucide-react';
import { radarSitesQuery } from '../../../data/queries';
import { showOnMap } from '../../../lib/switchSurface';
import { nearestSite } from '../../../map/radar';
import { useAppStore } from '../../../state/store';

/**
 * Opens the storm on the nearest NWS radar, the way a forecaster would check
 * it: rotation (velocity) for a tornado warning, rain and hail for a severe
 * thunderstorm warning.
 */
export function SeeOnRadar({ event, rotation }: { event: AlertEvent; rotation: boolean }) {
  const queryClient = useQueryClient();
  const open = async () => {
    const m = event.details.motion;
    const lat = m?.lat ?? event.anchor[1];
    const lon = m?.lon ?? event.anchor[0];
    const sites = await queryClient.fetchQuery(radarSitesQuery).catch(() => []);
    const site = nearestSite(sites, lat, lon);
    const s = useAppStore.getState();
    s.setWeather(rotation ? 'storm-velocity' : 'storm-reflectivity');
    if (site) s.setRadarSite(site.id, true);
    await showOnMap({ lat, lon, zoom: 8.6 });
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      className="duration-fast mt-5 flex w-full items-center gap-3 rounded-lg bg-surface-raised p-3 text-left shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink">
        <RadioTower className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">See it on radar</span>
        <span className="block text-xs text-ink-3">
          {rotation
            ? 'The storm on the nearest NWS radar, with its rotation'
            : 'The storm on the nearest NWS radar, with its hail core'}
        </span>
      </span>
    </button>
  );
}

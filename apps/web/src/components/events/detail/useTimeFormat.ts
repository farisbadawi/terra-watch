import { friendlyTime, utcTime } from '../../../lib/format';
import { useAppStore } from '../../../state/store';

/** Explorer reads friendly local times, Meteorologist reads UTC. */
export function useTimeFormat() {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  return (iso: string) => (pro ? utcTime(iso, false) : friendlyTime(iso));
}

import { SOURCES, type SourceHealth } from '@terra/shared';
import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { useEarthquakes, useSourceStatus } from '../../data/queries';
import { relativeTime } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { cn } from '../ui/cn';
import { Popover } from '../ui/Popover';

const STATE_COPY: Record<
  SourceHealth['state'],
  { label: string; icon: typeof CheckCircle2; tone: string }
> = {
  ok: { label: 'Operational', icon: CheckCircle2, tone: 'text-status-ok' },
  degraded: { label: 'Serving cached data', icon: AlertTriangle, tone: 'text-status-warn' },
  down: { label: 'Unavailable', icon: XCircle, tone: 'text-status-critical' },
  unknown: { label: 'Checking', icon: CircleDashed, tone: 'text-ink-3' },
};

/** Live indicator plus a per source health breakdown. */
export function StatusMenu({ compact = false }: { compact?: boolean }) {
  const now = useNow(5_000);
  const quakes = useEarthquakes();
  const status = useSourceStatus();
  const sources = status.data?.sources ?? [];
  const apiDown = status.isError && quakes.isError;
  // "Offline" only when our own gateway is unreachable. One upstream agency failing is
  // "Live" with an amber dot and a count: everything else is still current.
  const troubled = sources.filter((s) => s.state === 'down' || s.state === 'degraded').length;
  const worst = apiDown ? 'down' : troubled > 0 || quakes.data?.meta.stale ? 'degraded' : 'ok';
  const fetchedAt = quakes.data?.meta.fetchedAt;

  return (
    <Popover
      label="Data source status"
      className="w-80 p-1.5"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className="duration-fast flex h-9 items-center gap-2 rounded-md px-2.5 text-xs text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          <span
            className={cn(
              'size-2 rounded-full',
              worst === 'ok' && 'animate-pulse-dot bg-status-ok',
              worst === 'degraded' && 'bg-status-warn',
              worst === 'down' && 'bg-status-critical',
            )}
            aria-hidden
          />
          <span className={cn('font-medium text-ink', compact && 'sr-only')}>
            {worst === 'down' ? 'Offline' : 'Live'}
          </span>
          {!compact && worst === 'degraded' && troubled > 0 ? (
            <span className="num hidden text-ink-3 lg:inline">
              {troubled} {troubled === 1 ? 'source' : 'sources'} delayed
            </span>
          ) : (
            !compact &&
            fetchedAt && (
              <span className="num hidden text-ink-3 lg:inline">
                updated {relativeTime(fetchedAt, now)}
              </span>
            )
          )}
        </button>
      )}
    >
      <div className="px-2.5 pt-2 pb-1.5">
        <p className="label">Data sources</p>
      </div>
      <ul className="flex flex-col">
        {apiDown && (
          <li className="flex items-start gap-2.5 rounded-sm px-2.5 py-2 text-sm">
            <XCircle className="mt-0.5 size-4 shrink-0 text-status-critical" aria-hidden />
            <span className="text-ink-2">
              The Terra Watch server is not responding. Data will reload when it is back.
            </span>
          </li>
        )}
        {sources.map((source) => {
          const info = SOURCES[source.id];
          const copy = STATE_COPY[source.state];
          const Icon = copy.icon;
          return (
            <li
              key={source.id}
              className="flex items-start gap-2.5 rounded-sm px-2.5 py-2 hover:bg-hover"
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', copy.tone)} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{info.name}</span>
                <span className="block text-xs text-ink-3">
                  {copy.label}
                  {source.lastSuccessAt &&
                    ` · last update ${relativeTime(source.lastSuccessAt, now)}`}
                  {source.latencyMs != null && source.state === 'ok' && (
                    <span className="num"> · {source.latencyMs} ms</span>
                  )}
                </span>
                {source.state !== 'ok' && source.lastError && (
                  <span className="mt-1 block text-xs text-ink-3">{source.lastError}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="hairline-t mt-1.5 px-2.5 pt-2.5 pb-1.5 text-xs text-ink-3">
        If a source goes down, the last good data stays on the globe and is marked as cached.
      </p>
    </Popover>
  );
}

import {
  isAlert,
  type AlertEvent,
  type AreaGeometry,
  type NearbyDiscussion,
  type NearbyStorm,
  type StormCheckResponse,
} from '@terra/shared';
import { SwrCache, type CachePolicy } from '../../lib/cache';
import { areaAnchor } from '../../lib/geo';
import type { SourceHealthRegistry } from '../../lib/health';
import { UpstreamError, type HttpClient } from '../../lib/http';
import { tracker } from '../../lib/tracked';
import type { LiveSources } from '../live';
import { shortArea } from '../nws/normalize';
import { parsePointAlerts, pointAlertsUrl } from './alerts';
import {
  approach,
  bearingDeg,
  distanceToAreaKm,
  inArea,
  inSpcDomain,
  missingOutlook,
  outlookAtPoint,
} from './point';

/** Point alerts are cheap for the NWS and change by the minute. */
const POINT_POLICY: CachePolicy = {
  ttlMs: 60_000,
  staleWhileRevalidateMs: 60_000,
  maxStaleMs: 30 * 60_000,
};
/** Warned storms farther away than this are not listed. */
const STORM_RADIUS_KM = 250;
/** Mesoscale discussions farther away than this are not listed. */
const DISCUSSION_RADIUS_KM = 150;
/** The warnings drawn around one storm and its motion. */
const STORM_EVENTS = new Set(['Tornado Warning', 'Severe Thunderstorm Warning']);

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
const settle = <T>(p: Promise<T>): Promise<Settled<T>> =>
  p.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

const round1 = (n: number) => Math.round(n * 10) / 10;

const isArea = (g: AlertEvent['geometry']): g is AreaGeometry =>
  g.type === 'Polygon' || g.type === 'MultiPolygon';

/** A warned storm seen from a place: how far, which way, and when it arrives if it keeps going. */
export function nearbyStorm(e: AlertEvent, lat: number, lon: number, now: number): NearbyStorm {
  const d = e.details;
  const warnedAreaKm = isArea(e.geometry) ? round1(distanceToAreaKm(e.geometry, lon, lat)) : 0;
  const m = d.motion;
  const fixTime = m?.time ? Date.parse(m.time) : Date.parse(e.startTime);
  const a =
    m && m.lat != null && m.lon != null
      ? approach(
          { lat: m.lat, lon: m.lon, time: fixTime, towardDeg: m.dirDeg, speedKt: m.speedKt },
          { lat, lon },
          now,
        )
      : null;
  return {
    id: e.id,
    event: d.event,
    areaDesc: shortArea(d.areaDesc, 2),
    ends: d.ends ?? d.expires,
    tornadoDetection: d.tornadoDetection,
    damageThreat: d.damageThreat,
    pds: d.pds,
    emergency: d.emergency,
    maxHailIn: d.maxHailIn,
    maxWindMph: d.maxWindMph,
    position: a ? { lat: a.lat, lon: a.lon } : null,
    distanceKm: a ? a.distanceKm : warnedAreaKm,
    bearingDeg: a ? a.bearingDeg : bearingDeg([lon, lat], e.anchor),
    warnedAreaKm,
    motion: m ? { towardDeg: m.dirDeg, speedKt: m.speedKt } : null,
    etaMin: a?.etaMin ?? null,
    passKm: a?.passKm ?? null,
    fixAgeMin: a ? Math.max(0, Math.round((now - fixTime) / 60_000)) : null,
  };
}

export interface StormCheckDeps {
  http: HttpClient;
  health: SourceHealthRegistry;
  live: LiveSources;
  now?: () => number;
}

/**
 * Everything official about one place: the SPC outlooks for Days 1 to 3 at
 * the point, the NWS alerts covering it, SPC mesoscale discussions over or
 * near it, and warned storms nearby with where they are heading. The feeds
 * the globe already uses (outlooks, discussions, warnings) come from their
 * shared caches; only the point's own alerts are a new request.
 */
export function createStormCheck({ http, health, live, now = Date.now }: StormCheckDeps) {
  // Points are many and small: their own cache, so they never push the shared feeds out.
  const points = new SwrCache(300, now);
  const track = tracker('nws', health, points, now);

  /** The raw point query, or `covered: false` when the NWS says the point is outside its area. */
  function pointAlerts(lat: number, lon: number) {
    const url = pointAlertsUrl(lat, lon);
    return points.get(url, POINT_POLICY, () =>
      track(url, async () => {
        try {
          return { covered: true, raw: await http.json(url) };
        } catch (error) {
          // "Parameter point is invalid: out of bounds" for Canada, Mexico, and everywhere else.
          if (error instanceof UpstreamError && error.status === 400)
            return { covered: false, raw: null };
          throw error;
        }
      }),
    );
  }

  return async function check(lat: number, lon: number): Promise<StormCheckResponse> {
    const at = now();
    const spcArea = inSpcDomain(lat, lon);
    const [alertsR, warningsR, discussionsR, outlooksR] = await Promise.all([
      settle(pointAlerts(lat, lon)),
      settle(live.nwsAlerts()),
      spcArea ? settle(live.mesoscale()) : null,
      Promise.all(spcArea ? ([1, 2, 3] as const).map((d) => settle(live.outlook(d))) : []),
    ]);

    // If the NWS cannot be reached, the lower 48 are still assumed to be its area.
    const nws = alertsR.ok ? alertsR.value.value.covered : spcArea;
    const spc = nws && spcArea;
    const alerts =
      alertsR.ok && alertsR.value.value.covered
        ? parsePointAlerts(alertsR.value.value.raw, at)
        : [];

    const outlooks = spc
      ? outlooksR.map((r, i) => (r.ok ? outlookAtPoint(r.value, lon, lat) : missingOutlook(i + 1)))
      : [];

    const discussions: NearbyDiscussion[] =
      spc && discussionsR?.ok
        ? discussionsR.value.discussions
            .map((md) => {
              const inside = inArea(md.geometry, lon, lat);
              return {
                id: md.id,
                number: md.number,
                concerning: md.concerning,
                watchProbability: md.watchProbability,
                issued: md.issued,
                expires: md.expires,
                url: md.url,
                inside,
                distanceKm: inside ? 0 : round1(distanceToAreaKm(md.geometry, lon, lat)),
                bearingDeg: bearingDeg([lon, lat], areaAnchor(md.geometry)),
              };
            })
            .filter((md) => md.inside || md.distanceKm <= DISCUSSION_RADIUS_KM)
            .sort((a, b) => a.distanceKm - b.distanceKm)
        : [];

    // Warnings already covering the place are in `alerts`; these are the storms around it.
    const covering = new Set(alerts.map((a) => a.id));
    const storms =
      nws && warningsR.ok
        ? warningsR.value.value
            .filter(
              (e): e is AlertEvent =>
                isAlert(e) &&
                e.details.alertType === 'warning' &&
                STORM_EVENTS.has(e.details.event) &&
                !covering.has(e.id) &&
                Date.parse(e.details.ends ?? e.details.expires) > at,
            )
            .map((e) => nearbyStorm(e, lat, lon, at))
            .filter((s) => s.distanceKm <= STORM_RADIUS_KM)
            .sort(
              (a, b) =>
                (a.etaMin ?? Infinity) - (b.etaMin ?? Infinity) || a.distanceKm - b.distanceKm,
            )
            .slice(0, 8)
        : [];

    return {
      lat,
      lon,
      coverage: { nws, spc },
      outlooks,
      alerts,
      discussions,
      storms,
      sources: [
        { id: 'nws', ok: alertsR.ok, stale: alertsR.ok && alertsR.value.stale },
        ...(spcArea
          ? [
              {
                id: 'spc' as const,
                ok: outlooksR.some((r) => r.ok),
                stale: outlooksR.some((r) => r.ok && r.value.stale),
              },
              {
                id: 'iem' as const,
                ok: discussionsR?.ok ?? false,
                stale: discussionsR?.ok ? discussionsR.value.stale : false,
              },
            ]
          : []),
      ],
      checkedAt: new Date(at).toISOString(),
    };
  };
}

export type StormCheck = ReturnType<typeof createStormCheck>;

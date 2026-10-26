# Terra Watch · Architecture

Last updated: 2026-10-26 (end of Phase 1).

## Overview

```
 Browser                                                   Upstream agencies
 ┌──────────────────────────────────────────┐              ┌─────────────────────────┐
 │ React UI (panels, lists, cards)          │              │ USGS feeds (Phase 1)    │
 │   Zustand: mode, theme, selection        │   /api/*     │ EONET, GDACS, NHC, NWS, │
 │   TanStack Query: fetch, poll, cache ────┼─────────────▶│ SPC, FIRMS (Phase 2)    │
 │                                          │   Fastify    │ ...                     │
 │ GlobeEngine (imperative CesiumJS)        │   gateway ──▶│                         │
 │   imagery tiles direct from GIBS / EOX ──┼──────────────┼▶ NASA GIBS, EOX tiles    │
 └──────────────────────────────────────────┘              └─────────────────────────┘
                     ▲
                     │ shared Zod schema and types (packages/shared)
```

- **apps/web**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (formerly Framer Motion), Zustand, TanStack Query and Virtual, CesiumJS 1.146.
- **apps/server**: Fastify 5. Proxies and caches every data source, normalizes into the shared schema, tracks source health, keeps keys out of the browser.
- **packages/shared**: Zod schemas and TypeScript types for every event and API response, the 0 to 4 severity scale and per source mappings, hazard and source registries, text helpers, and plain language science helpers. Consumed as TypeScript source by both apps (bundled into the server build by tsup).

Imagery tiles are loaded directly from NASA GIBS and EOX: both serve `access-control-allow-origin: *`, and routing tiles through the gateway would only add latency. Data APIs always go through the gateway, because several have no CORS, some need keys or a User-Agent, and all benefit from a shared cache.

## The shared event model

Every hazard, from every source, is normalized into one `HazardEvent`:

| Field                                 | Notes                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `id`                                  | `${source}:${sourceEventId}`, globally unique                                  |
| `source`, `sourceEventId`             | Provider id from the source registry, and its own id                           |
| `hazardType`                          | One of the hazard registry types (earthquake, wildfire, volcano, tornado, ...) |
| `title`                               | Human readable, dash free (see `tidyDashes`)                                   |
| `startTime`, `endTime`, `updatedTime` | ISO 8601 with offset                                                           |
| `geometry`                            | GeoJSON Point, MultiPoint, LineString, MultiLineString, Polygon, MultiPolygon  |
| `anchor`                              | Representative `[lon, lat]` for markers, clustering, and camera targets        |
| `severity`                            | 0 Minor, 1 Low, 2 Moderate, 3 High, 4 Extreme                                  |
| `magnitude`, `magnitudeUnit`          | The source's own measure (Mw, mph, acres, VEI, EF, ...)                        |
| `sourceUrl`                           | Link to the provider's page for the event                                      |
| `details`                             | Hazard specific, typed per hazard (earthquake details are fully typed)         |

`hazardEventSchema` is a union of per hazard schemas, so each hazard gets a strict `details` type as it is added. The server validates upstream payloads with lenient source schemas, then emits strict shared types; the web app validates every response at the boundary, so a changed upstream fails loudly in one place instead of crashing a component.

### Severity mapping (earthquakes)

| Severity   | Magnitude     | PAGER alert (raises the level) |
| ---------- | ------------- | ------------------------------ |
| 0 Minor    | below 4.0     |                                |
| 1 Low      | 4.0 to 4.9    | green                          |
| 2 Moderate | 5.0 to 5.9    |                                |
| 3 High     | 6.0 to 6.9    | yellow                         |
| 4 Extreme  | 7.0 and above | orange, red                    |

Deep focus quakes (over 300 km) that PAGER rates green are capped at High. The mapping is the maximum of the magnitude band and the PAGER level, and is unit tested in `packages/shared/test/severity.test.ts`. Each later source gets its own mapping next to it (EF scale, Saffir-Simpson, VEI, GDACS alert level, NWS severity and certainty).

## Gateway (apps/server)

- **Routes** (Phase 1): `GET /api/events?hazard=earthquake&window=day|week|month&minMagnitude=n`, `GET /api/events/:id`, `GET /api/status`, `GET /api/health`.
- **Feed selection**: the smallest USGS summary feed that still contains every quake at or above the requested magnitude (4.5, 2.5, 1.0, or all), then filtered.
- **Cache** (`lib/cache.ts`): in memory, stale while revalidate, request de-duplication, bounded size. Fresh entries are served directly; past the TTL they are served while a background refresh runs; if the upstream fails, the last good value keeps being served for up to `maxStaleMs`, flagged `stale: true`. USGS: 60 s TTL to match the feed cadence.
- **Source health** (`lib/health.ts`): each upstream call records success with latency or failure with the error. A failure while a cached copy exists is `degraded`; without one it is `down`. The UI shows this per source.
- **HTTP** (`lib/http.ts`): timeout, identifying User-Agent, one retry on network errors, 5xx, and 429.
- **Testing**: the app is built by `buildApp({ env, fetch, now })`, so route tests inject a fake upstream and a fake clock (`test/routes.test.ts`): normal responses, feed selection, validation errors, stale fallback, and a full outage.

When the cache needs to survive restarts or be shared across instances (deployment), the `SwrCache` interface can be backed by Redis without touching the routes.

## Globe (apps/web/src/globe)

React never talks to Cesium directly. `GlobeView` creates one `GlobeEngine` and calls a small API (`setEarthquakes`, `setSelected`, `flyToEvent`, `playIntro`, `zoom`, `resetView`, `project`); the engine reports picks and hovers through callbacks. This is the main departure from the suggested Resium approach: Resium wraps the Entity API, which costs too much once later phases draw tens of thousands of fire hotspots, and it fights per frame animation.

Rendering choices:

- **Imagery**: GIBS Blue Marble Shaded Relief and Bathymetry at planet scale, EOX Sentinel-2 cloudless 2016 from tile level 7 down to city scale, and GIBS VIIRS Black Marble city lights as a night only layer (`dayAlpha 0`, `nightAlpha 1`, brightness raised because Cesium lights the night side at 30%). GIBS geographic tiles use a non doubling grid (level 0 is two 288 degree tiles), so `imagery.ts` reproduces it with a custom tiling scheme. Geographic tiles also avoid the polar holes Web Mercator leaves on a 3D globe.
- **Day and night**: the clock runs in real time, so the sun and the terminator are always current. Cesium's lighting and night fade distances are retuned so the terminator stays visible down to city scale and the night side keeps its own imagery instead of being replaced by dark atmosphere.
- **Edge of the planet**: Cesium's sky atmosphere only glows on the sunlit side, so a slightly larger ellipsoid with a rim lighting material outlines the whole limb. A faint moonlit Earth on the night side keeps the planet readable against space.
- **Stars**: a seeded procedural cube map (six 2048 px canvases), crisp and sparse.
- **Markers**: canvas generated sprites (white hot core, gaussian halo, glowing rings), cached as data URLs so every marker shares one texture atlas slot. All earthquake billboards live in a single collection rebuilt in a fixed order (halos, clusters, rings, cores), because Cesium sorts translucent draws between collections by distance and would otherwise let a cluster cover a strong quake.
- **Clustering**: Supercluster over minor, older quakes only. Clusters slide aside in screen space when they would cover a strong, live, or selected quake. A selected minor quake is pulled out of its cluster.
- **Culling**: billboards ignore the depth buffer (so they never clip into the surface) and an ellipsoidal horizon test hides anything on the far side.
- **Animation**: one `preUpdate` loop animates pulses (under an hour old), ripples (High and above), breathing halos, and the selection reticle, with scratch objects so it allocates nothing per frame. Reduced motion swaps animation for static rings.
- **Camera**: `framedPose` computes a pose that looks at the target, then rotates the view so the target sits in the center of the area not covered by panels (desktop side panels, mobile bottom sheet). Flights use quartic easing with distance based duration; reduced motion jumps instead.
- **Performance**: rendering at up to 2x device pixels, MSAA 4x, and an adaptive quality controller that steps the resolution scale down when frames run long and back up when there is headroom. Cesium is lazy loaded so the first paint does not wait for it.

## Frontend state and data

- **Zustand** (`state/store.ts`): mode, theme, live window, magnitude filter, sort, selection, highlight, and a `flyNonce` that distinguishes user initiated selections (which fly the camera) from passive ones. Preferences persist with storage that never throws.
- **TanStack Query** (`data/queries.ts`): earthquakes poll every 60 s and keep the previous window on screen while the next loads (no flash, no layout shift); event detail and source status are separate queries.
- **Region**: the opening shot is the viewer's region from their IANA time zone (`lib/zones.json`, generated from the tz database's `zone.tab` by `scripts/build-zones.mjs`), or a `?at=lat,lon` deep link.

## Testing

- **Unit** (Vitest, 74 tests): severity mapping, earthquake science helpers, USGS normalizers against recorded real payloads plus edge cases, the cache, the routes with a fake upstream, formatting, place phrasing, and fault style.
- **End to end** (Playwright, desktop and mobile): the globe loads with the list, clicking a marker on the WebGL canvas opens the event (using `window.__terra.project(id)` for its screen position), the list opens events and Meteorologist detail, and the app degrades gracefully when the API is down. The API is mocked from fixtures generated by the real normalizers (`scripts/build-e2e-fixtures.ts`), and imagery is blocked, so the suite is fully offline.
- **Design review**: `npm run screenshots` captures desktop and mobile states with real imagery for each phase's critique.

## Decisions log

| Decision                                            | Why                                                                                                                                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CesiumJS used directly, not through Resium          | Primitive collections and per frame animation at the scale later phases need; React keeps the UI                                                                              |
| No Cesium ion by default                            | Needs an account; GIBS and EOX cover planet to city scale for free. A token in `.env` enables ion terrain and imagery                                                         |
| EOX Sentinel-2 cloudless **2016** only              | It is CC BY 4.0. The 2018 to 2025 mosaics are CC BY-NC-SA                                                                                                                     |
| Fastify gateway now, a Python worker in Phase 4     | TypeScript end to end with shared types; GRIB2 decoding (HRRR, GFS, MRMS), NEXRAD decoding, and soundings need MetPy, Py-ART, and xarray, which have no real Node equivalents |
| Region from time zone                               | No permission prompt, no third party IP lookup, nothing leaves the browser                                                                                                    |
| Tailwind v4 `@theme static`                         | Tailwind otherwise drops theme variables no utility uses, and the globe and inline styles read tokens at runtime                                                              |
| Severity is shown as a five step meter plus a label | Color is never the only carrier of meaning                                                                                                                                    |

## Plan for later phases (informed by the source verification)

See [DATA_SOURCES.md](DATA_SOURCES.md) for details. The findings that change the design:

- **Phase 2**
  - NWS requires a User-Agent with contact information. Only about 5% of active alerts carry a polygon, so the gateway must resolve zone geometry.
  - "Tornado emergency" and PDS come from `tornadoDamageThreat` and the product text. PDS watches have no API flag; IEM provides `is_pds`.
  - SPC hatched significant areas moved from `sig*` to `cig*` files in March 2026, and the probability files now mix CIG polygons in, so filter on `LABEL`.
  - NHC JSON has no CORS (the gateway proxies it); forecast cones come from NOAA's ArcGIS service as GeoJSON.
  - FIRMS needs a free key, or keyless global CSVs.
- **Phase 3**
  - PostgreSQL and PostGIS via Homebrew (Docker is not installed on the development machine).
  - The IBTrACS full CSV is 333 MB, so ingestion is a streaming job.
  - The SPC tornado CSV file name changes every year, so the ingest script discovers it.
- **Phase 4**
  - NEXRAD Level II moved to `unidata-nexrad-level2`; Level III velocity is in `unidata-nexrad-level3`; MRMS comes from `noaa-mrms-pds` on AWS.
  - RainViewer (personal and educational only) is replaced: NOAA MRMS for the US, ECCC GeoMet for Canada, and NASA GPM IMERG from GIBS for global precipitation.
  - Open-Meteo's free tier is non-commercial, so forecast fields come from NOAA GFS and HRRR processed in the Python worker.
  - HRRR has every input for STP; GFS lacks 0 to 1 km SRH and shear. Both are GRIB2, processed in the Python worker.
- **Restricted**
  - ESWD's agreement forbids publishing raw data, so there is no European tornado layer at launch.
  - The Northern Tornadoes Project needs commercial permission (Canadian tornadoes are left out until then), and Smithsonian GVP is replaced by NOAA HazEL volcano data.

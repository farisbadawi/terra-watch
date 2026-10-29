# Terra Watch · Architecture

Last updated: 2026-10-26 (end of Phase 2).

## Overview

```
 Browser                                                   Upstream agencies
 ┌──────────────────────────────────────────┐              ┌─────────────────────────┐
 │ React UI (panels, palette, Learn)        │              │ USGS, EONET, GDACS,     │
 │   Zustand: mode, theme, layers, selection│   /api/*     │ NHC, NWS, SPC, IEM,     │
 │   TanStack Query: fetch, poll, cache ────┼─────────────▶│ NASA FIRMS              │
 │                                          │   Fastify    │ (GeoNames: local index) │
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

| Field                                 | Notes                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `id`                                  | `${source}:${sourceEventId}`, globally unique                                                               |
| `source`, `sourceEventId`             | Provider id from the source registry, and its own id                                                        |
| `hazardType`                          | One of the hazard registry types (earthquake, wildfire, volcano, tornado, ...)                              |
| `title`                               | Human readable, dash free (see `tidyDashes`)                                                                |
| `startTime`, `endTime`, `updatedTime` | ISO 8601 with offset                                                                                        |
| `geometry`                            | GeoJSON Point, MultiPoint, LineString, MultiLineString, Polygon, MultiPolygon                               |
| `anchor`                              | Representative `[lon, lat]` for markers, clustering, and camera targets                                     |
| `severity`                            | 0 Minor, 1 Low, 2 Moderate, 3 High, 4 Extreme                                                               |
| `magnitude`, `magnitudeUnit`          | The source's own measure (Mw, mph, acres, VEI, EF, ...)                                                     |
| `sourceUrl`                           | Link to the provider's page for the event                                                                   |
| `details`                             | Hazard specific, a union keyed by `kind`: `earthquake`, `cyclone`, `alert`, `storm-report`, `natural-event` |

`hazardEventSchema` is a union of per hazard schemas, so each hazard gets a strict `details` type as it is added. The server validates upstream payloads with lenient source schemas, then emits strict shared types; the web app validates every response at the boundary, so a changed upstream fails loudly in one place instead of crashing a component.

### Severity mappings

Each source has its own mapping onto the shared 0 to 4 scale, next to the others in `packages/shared/src/severity.ts`, all unit tested.

#### Earthquakes

| Severity   | Magnitude     | PAGER alert (raises the level) |
| ---------- | ------------- | ------------------------------ |
| 0 Minor    | below 4.0     |                                |
| 1 Low      | 4.0 to 4.9    | green                          |
| 2 Moderate | 5.0 to 5.9    |                                |
| 3 High     | 6.0 to 6.9    | yellow                         |
| 4 Extreme  | 7.0 and above | orange, red                    |

Deep focus quakes (over 300 km) that PAGER rates green are capped at High. The mapping is the maximum of the magnitude band and the PAGER level.

#### Everything else

| Source                | Mapping                                                                                                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tropical cyclones     | Depression Low, tropical storm Moderate, category 1 and 2 High, category 3 and above Extreme (Saffir-Simpson from 1 minute wind in knots). A GDACS alert can raise it                                                                                             |
| NWS warnings, watches | Tornado Warning High, Extreme when tagged considerable, catastrophic, or PDS. Severe Thunderstorm and Flash Flood Warnings Moderate, High with a damage tag. Any emergency is Extreme. Tornado Watch Moderate, Severe Thunderstorm Watch Low, one higher when PDS |
| SPC storm reports     | Tornado High, Extreme once rated EF3 or more. Hail and wind Low, Moderate at SPC's significant thresholds (2 inch hail, 75 mph wind)                                                                                                                              |
| GDACS events          | Green Low, orange High, red Extreme                                                                                                                                                                                                                               |
| Wildfires (by size)   | Low, Moderate from 5,000 acres, High from 50,000, Extreme from 250,000                                                                                                                                                                                            |

## Gateway (apps/server)

- **Routes**:
  - `GET /api/events?hazard=earthquake&window=day|week|month&minMagnitude=n` and `GET /api/events/:id` (USGS)
  - `GET /api/events/live?window=` every other hazard, merged
  - `GET /api/fires` (FIRMS, binned to 0.25 degree cells for the planet) and `GET /api/fires?bbox=` (raw detections for the view, binned to 0.02 degrees above 40,000)
  - `GET /api/outlooks/spc?day=1..3`, `GET /api/mesoscale`, `GET /api/geocode?q=`
  - `GET /api/stormcheck?lat=&lon=`: the SPC outlooks for Days 1 to 3 read at the point (point in polygon over the `nolyr` bands), the NWS alerts covering it, SPC discussions over or within 150 km, and warned storms within 250 km with an arrival time from their motion (`sources/stormcheck/`)
  - `GET /api/weather/gfs/point?lat=&lon=`: the next 48 hours of GFS at a point, sampled bilinearly from the cached hours (`sources/gfs/point.ts`)
  - `GET /api/weather/gfs/meta` (`{ run, hours }`) and `GET /api/weather/gfs?hour=0..48` (NOAA GFS 1.0 degree 10 m wind, 2 m temperature, precipitation rate, and snow depth, as binary)
  - `GET /api/status`, `GET /api/health`
- **Live merge** (`sources/live.ts`): NHC, EONET, NWS, and SPC reports are fetched in parallel, then GDACS (which needs NHC's storms to skip). A storm that NHC covers is dropped from GDACS (by name, or within 400 km) and from EONET (by name); fires, floods, and eruptions that GDACS and EONET both list are merged by distance. One failing agency never fails the response; each source's status rides along in `meta.sources`.
- **Warnings end on time**: NWS alerts whose `ends` (or `expires`) has passed are removed at request time, not when cached, so a stale copy served during an NWS outage never shows an ended warning. Cancelled and expired VTEC actions are dropped in the normalizer.
- **NWS geometry**: only about 5% of alerts carry a polygon, so the gateway resolves the affected forecast zones and counties, simplifies and merges them, and keeps them in memory and on disk (`CACHE_DIR`).
- **Cyclone geometry**: NHC tracks and cones come from NOAA's ArcGIS map service (the layer ids are resolved by name, since they shift between storms); GDACS geometry supplies tracks and cones elsewhere, split into past and forecast at the advisory.
- **GFS fields** (`sources/gfs/`): the newest run whose hour 48 inventory is posted on AWS (a HEAD per run, newest first, up to 4 runs) is cached for 10 minutes. For each hour the gateway reads the `.idx` inventory, fetches each of the five messages with an HTTP Range request (at most 3 requests to AWS in flight), and decodes them with a dependency free GRIB2 decoder (grid template 3.0, complex packing with spatial differencing 5.3, bitmaps), checked against ecCodes. Fields are quantized to uint16 in a binary payload (`sources/gfs/payload.ts` documents the layout) of about 650 KB, 320 to 440 KB compressed. The 20 most recent hours stay in memory and the 2 most recent runs on disk (`CACHE_DIR`).
- **Feed selection**: the smallest USGS summary feed that still contains every quake at or above the requested magnitude (4.5, 2.5, 1.0, or all), then filtered.
- **Cache** (`lib/cache.ts`): in memory, stale while revalidate, request de-duplication, bounded size. Fresh entries are served directly; past the TTL they are served while a background refresh runs; if the upstream fails, the last good value keeps being served for up to `maxStaleMs`, flagged `stale: true`. USGS: 60 s TTL to match the feed cadence.
- **Source health** (`lib/health.ts`): each upstream call records success with latency or failure with the error. A failure while a cached copy exists is `degraded`; without one it is `down`. The UI shows this per source.
- **HTTP** (`lib/http.ts`): timeout, identifying User-Agent, one retry on network errors, 5xx, and 429.
- **Testing**: the app is built by `buildApp({ env, fetch, now })`, so route tests inject a fake upstream and a fake clock (`test/routes.test.ts`): normal responses, feed selection, validation errors, stale fallback, and a full outage.

When the cache needs to survive restarts or be shared across instances (deployment), the `SwrCache` interface can be backed by Redis without touching the routes.

## Globe (apps/web/src/globe)

React never talks to Cesium directly. `GlobeView` creates one `GlobeEngine` and calls a small API (`setEvents`, `setVisibility`, `setMode`, `setFires`, `setOutlook`, `setMesoscale`, `setSelected`, `flyToEvent`, `flyToPlace`, `playIntro`, `zoom`, `resetView`, `project`); the engine reports picks, hovers, view changes, and outlook clicks through callbacks. This is the main departure from the suggested Resium approach: Resium wraps the Entity API, which costs too much once later phases draw tens of thousands of fire hotspots, and it fights per frame animation.

Rendering choices:

- **Imagery**: GIBS Blue Marble Shaded Relief and Bathymetry at planet scale, EOX Sentinel-2 cloudless 2016 from tile level 7 down to city scale, and GIBS VIIRS Black Marble city lights as a night only layer (`dayAlpha 0`, `nightAlpha 1`, brightness raised because Cesium lights the night side at 30%). GIBS geographic tiles use a non doubling grid (level 0 is two 288 degree tiles), so `imagery.ts` reproduces it with a custom tiling scheme. Geographic tiles also avoid the polar holes Web Mercator leaves on a 3D globe.
- **Day and night**: the clock runs in real time, so the sun and the terminator are always current. Cesium's lighting and night fade distances are retuned so the terminator stays visible down to city scale and the night side keeps its own imagery instead of being replaced by dark atmosphere.
- **Edge of the planet**: Cesium's sky atmosphere only glows on the sunlit side, so a slightly larger ellipsoid with a rim lighting material outlines the whole limb. A faint moonlit Earth on the night side keeps the planet readable against space.
- **Stars**: a seeded procedural cube map (six 2048 px canvases), crisp and sparse.
- **Markers**: canvas generated sprites (white hot core, gaussian halo, glowing rings), cached as data URLs so every marker shares one texture atlas slot. All earthquake billboards live in a single collection rebuilt in a fixed order (halos, clusters, rings, cores), because Cesium sorts translucent draws between collections by distance and would otherwise let a cluster cover a strong quake.
- **Layers** (`globe/layers/`): one `PointLayer` per hazard group (each with its own Supercluster and sprite style from `styles.ts`), an `AreaLayer` for warning and watch polygons, cones, the outlook, and MDs (ground primitives, a hatch material for CIG areas, glowing outlines that pulse for tornado warnings and emergencies), a `TrackLayer` for cyclone tracks with stage letters, and a `FireLayer` that colors detections by radiative power. Explorer uses each hazard's signature color; Meteorologist mode switches to the NWS and SPC conventions.
- **Clustering**: Supercluster over minor, older events only. Clusters slide aside in screen space when they would cover a strong, live, or selected marker, and a per frame pass in the engine keeps cluster discs from different layers (or the same layer near the limb) from stacking. A selected minor event is pulled out of its cluster.
- **Culling**: billboards ignore the depth buffer (so they never clip into the surface) and an ellipsoidal horizon test hides anything on the far side.
- **Animation**: one `preUpdate` loop animates pulses (under an hour old), ripples (High and above), breathing halos, and the selection reticle, with scratch objects so it allocates nothing per frame. Reduced motion swaps animation for static rings.
- **Camera**: `framedPose` computes a pose that looks at the target, then rotates the view so the target sits in the center of the area not covered by panels (desktop side panels, mobile bottom sheet). Flights use quartic easing with distance based duration; reduced motion jumps instead.
- **Performance**: rendering at up to 2x device pixels, MSAA 4x, and an adaptive quality controller that steps the resolution scale down when frames run long and back up when there is headroom. Cesium is lazy loaded so the first paint does not wait for it.

## Frontend state and data

- **Zustand** (`state/store.ts`): mode, theme, live window, magnitude filter, sort, layer visibility, selection, highlight, the camera view, the open Learn module, the palette, and a `flyNonce` that distinguishes user initiated selections (which fly the camera) from passive ones. Preferences persist (versioned, with a migration) in storage that never throws.
- **TanStack Query** (`data/queries.ts`): earthquakes and the live feed poll every 60 s, fires every 15 minutes (switching to raw detections for the view below 1,800 km), and the outlook and MDs only while their layers are on. Every query keeps the previous data on screen while the next loads.
- **One list for everything**: `useVisibleEvents` applies the toggles and sorts by significance (severity first, then warnings and cyclones, then recency) or time. The list, the digest, `J`/`K`, and the globe's label all read from it.

## Map view (apps/web/src/map)

MapLibre GL with OpenFreeMap vector tiles (Liberty for light, Fiord for dark) or a hybrid of EOX Sentinel-2 imagery with Liberty's roads and labels. Hazard markers are the same DOM elements as on the globe (`globe/markerDom.ts`), clustered per hazard with Supercluster, with the same label collision rule. Warnings, cones, tracks, fires, and the SPC outlook are native map layers under the style's labels. Switching between the globe and the map converts camera height to zoom through the field of view (`lib/surfaceView.ts`), so the view does not move; the globe stops rendering while hidden.

Weather layers (`map/weatherCatalog.ts`) come in two kinds:

- **Imagery** through the gateway tile proxy (`/api/tiles/:layer/:key/:z/:x/:y.png`, an allow list in `sources/tiles/catalog.ts`). Frame lists come from GIBS DescribeDomains and WMS time dimensions (`/api/weather/frames`); slots GIBS lists before their tiles exist are dropped. Composites line their sources up on one timeline. Each frame gets its own raster layers, built on demand and crossfaded, so playback does not reload tiles.
- **Model fields** from GFS (`/api/weather/gfs?hour=`, decoded by the gateway's own GRIB2 decoder): painted into a Web Mercator image per hour, sampled at true latitude, and shown as a canvas source. Wind adds a particle layer that advects a few thousand particles through the field each frame.

## Learn (apps/web/src/learn)

Interactive explainers, one folder per module under `learn/modules/`, discovered with `import.meta.glob`, so adding a module touches no shared file. Each module declares the concepts it explains (`ef`, `saffir-simpson`, `hail-size`, `watch-warning`, ...). Anywhere a value of that kind appears, a `ConceptChip` or a Learn link opens the module focused on that value (an EF3 opens on EF3, a 1.75 inch hail report on golf ball hail), and `?learn=<id>&focus=<value>` deep links work too. Modules are lazy loaded, share a small kit (`Stage`, `StepSlider`, `Readout`, `Fact`, `QuickCheck`, `useFrame`, `useInView`), respect reduced motion, end with a short quiz, and cite their sources; progress is kept in the browser.

- **Region**: the opening shot is the viewer's region from their IANA time zone (`lib/zones.json`, generated from the tz database's `zone.tab` by `scripts/build-zones.mjs`), or a `?at=lat,lon` deep link.

## Testing

- **Unit** (Vitest): severity mappings, science helpers, every normalizer against recorded real payloads plus edge cases, the cache, geometry helpers, place search, the live merge and its de-duplication, outages, ended warnings, the commercial use guard on the source registry, formatting, and each Learn module's science.
- **End to end** (Playwright, desktop and mobile): the globe loads, clicking a marker on the WebGL canvas opens the event (using `window.__terra.project(id)`), the palette finds events and places, hazard toggles change the list, a tornado warning raises the banner and opens its countdown, a cyclone shows its intensity, and the app degrades gracefully when the API is down. Fixtures are recorded by running the real server against the recorded upstream payloads (`scripts/build-e2e-fixtures.ts`, `apps/server/test/upstream.ts`); the browser clock is pinned to the recording time and imagery is blocked, so the suite is fully offline.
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
| Only commercially usable sources                    | The app may be used commercially; `SourceInfo.commercialUse` records each source's terms and a unit test rejects non-commercial ones                                          |
| Keyless FIRMS global files                          | Planet scale fires need no key; the 24 hour VIIRS files are binned on the server and served raw for the view when zoomed in                                                   |
| Offline place search from GeoNames                  | No third party geocoder (no key, no per request cost, nothing about the user leaves the server); about 33,000 cities and every country in a 650 KB gzipped index              |
| Hail and wind grouped with tornadoes                | Beginners think in "severe storms"; the Cyclones toggle is tropical systems only                                                                                              |
| Learn modules as self contained folders             | Built in parallel without touching shared files; every fact must come from an agency or a cited study                                                                         |

## Plan for later phases (informed by the source verification)

See [DATA_SOURCES.md](DATA_SOURCES.md) for details. The findings that change the design:

- **Phase 2** (done): the findings that shaped it were NWS's User-Agent requirement and missing polygons, damage threat and PDS detection from tags and product text, SPC's move from `sig*` to `cig*` files, NHC's missing CORS, and FIRMS's keyless global files.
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

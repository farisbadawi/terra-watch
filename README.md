# Terra Watch

A live 3D globe of natural hazards and the history behind them, built for two audiences at once: curious people who want to understand what is happening in plain language, and meteorologists and analysts who want the professional data layers.

> **Not an official warning system.** Terra Watch aggregates and visualizes data published by official monitoring agencies. For safety decisions, follow your local emergency authorities and national warning services.

**Source:** https://github.com/farisbadawi/terra-watch

**Try it:** there is no hosted copy yet. Terra Watch needs its own small server to collect and decode the agency data, so it cannot run from a static page. It runs locally in two commands and needs no keys or accounts: see [Quick start](#quick-start). To put it online, see [Hosting it](#hosting-it).

![Terra Watch, Explorer mode](docs/images/desktop-explorer.jpg)

| Meteorologist mode with the SPC outlook                      | A tornado warning                                           |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| ![Meteorologist mode](docs/images/desktop-meteorologist.jpg) | ![Tornado warning](docs/images/desktop-tornado-warning.jpg) |

| Learn: hurricane categories and surge          | Command palette                                     |
| ---------------------------------------------- | --------------------------------------------------- |
| ![Learn module](docs/images/desktop-learn.jpg) | ![Command palette](docs/images/desktop-palette.jpg) |

| Light theme                                   | Mobile                                          |                                                   |
| --------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| ![Light theme](docs/images/desktop-light.jpg) | ![Mobile list](docs/images/mobile-explorer.jpg) | ![Mobile cyclone](docs/images/mobile-cyclone.jpg) |

## Status

| Phase | Scope                                                                                                           | State    |
| ----- | --------------------------------------------------------------------------------------------------------------- | -------- |
| 1     | Design system, globe with day and night, cinematic intro, backend gateway, shared schema, live USGS earthquakes | **Done** |
| 2     | EONET, GDACS, FIRMS, NHC, NWS warnings, SPC reports and outlooks, layer toggles, command palette, Learn         | **Done** |
| 3     | PostGIS history, timeline scrubber, histogram, Tornado Alley animation, story mode                              | Next     |
| 4     | Meteorologist layers: satellite, radar, wind, isobars, HRRR parameters, soundings, hurricane and seismic tools  | Planned  |
| 5     | Region insights, saved locations, alerts, export                                                                | Planned  |
| 6     | Experimental anomaly detector                                                                                   | Stretch  |

### What Phase 1 includes

- A CesiumJS globe with NASA Blue Marble imagery, Sentinel-2 cloudless detail at city scale, real time sun lighting, VIIRS city lights on the night side, a rim glow, and a procedural star field.
- A cinematic intro that eases in from deep space to your region (estimated from your time zone, so there is no location prompt and nothing leaves the browser). Add `?at=lat,lon` to the URL to open anywhere.
- Live USGS earthquakes for the past 24 hours, 7 days, or 30 days, refreshed every minute. Markers glow and scale with magnitude, pulse when under an hour old, ripple when strong, fade with age, and cluster when minor. Strong, live, and selected quakes are never hidden by a cluster.
- Hover cards, click to open, eased camera flights that frame the event in the space left open by the panels.
- Explorer mode: plain language event cards (energy in TNT, familiar comparisons, felt shaking, why it happens, USGS key points, a Learn popover on magnitude scales).
- Meteorologist mode: a dense sortable table, a magnitude filter, origin uncertainty, station geometry, focal mechanism with faulting style, and product links.
- Per source health with graceful fallback: if USGS fails, the last good data stays on screen and is marked as cached.
- Dark and light themes, keyboard shortcuts, screen reader labels, reduced motion support, a mobile bottom sheet, and adaptive render resolution to hold 60 fps.

### What Phase 2 adds

- Every hazard on one globe, from seven agencies: wildfires, volcanoes, floods, and storms from NASA EONET and GDACS; tropical cyclones from NOAA NHC (with GDACS for the basins NHC does not cover) drawn with their past track, forecast track, stage letters, and cone; NWS tornado, severe thunderstorm, and flash flood warnings and watches as polygons (zone outlines are resolved when an alert has none); SPC storm reports; NASA FIRMS satellite fire detections; and the SPC Day 1 outlook with CIG hatching and active mesoscale discussions.
- Duplicates across agencies are merged (the same storm from NHC, GDACS, and EONET appears once), and warnings disappear the moment they end, even when cached data is being served during an outage.
- Explorer mode: a "What's happening now" digest, six hazard toggles with live counts, and a detail card for every kind of event in plain language (countdowns for warnings, what the NWS says to do, wind in km/h and mph, the cone explained).
- Meteorologist mode: compact toggles, layer switches (warnings, watches, reports, FIRMS, outlook, MDs), NWS and SPC color conventions, UTC times, VTEC, advisory tables, and storm motion.
- A banner while tornado warnings are in effect, which steps through them; emergencies always show, whatever the toggles say.
- A command palette (`Cmd K` or `/`) that searches places (GeoNames, offline), live events, layers, lessons, and actions.
- **Learn**: interactive explainers that open from anything they explain. Tap an EF rating, a hurricane category, a hail size, or a warning tag to open its lesson focused on that value. Twelve so far: the EF scale, how a supercell makes a tornado, reading an SPC outlook, watch vs warning, hail sizes, hurricane categories and storm surge, how wildfire spreads, why floodwater is deadly, magnitude vs intensity, plate boundaries, how tsunamis travel, and the volcanic explosivity index. Every number in them comes from an agency or a cited study.

### The redesign and the Map view

- An interface built like an instrument: solid graphite panels (white in the light theme), one typeface (Geist), and no glass, blur, or glow. Only hazard colors carry color. See [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).
- One sidebar: search, a map legend that doubles as the hazard filter (name and live count for each), a plain language briefing, and every event.
- Hazard pictograms drawn for Terra Watch as one set, with a single line weight: a seismogram trace for earthquakes, the weather chart symbol for tropical cyclones, and so on. In panels a hazard is that thin line in its color; on the map it is a flat disc.
- Razor sharp hazard markers, drawn as DOM over the globe and the map, with labels that never overlap and quiet clusters.
- Smooth navigation at 60 fps: drag to spin, scroll to zoom toward the cursor, right drag to tilt, double click to dive in, N to face north.
- **Map view** (`M`, or keep zooming in): OpenStreetMap streets down to building level, or satellite imagery with street names, with the same hazards on top. Zooming back out past the world returns to the globe at the same spot.
- **Weather on the map**, each with a timeline you can play and scrub: live satellite (GOES, Himawari, Meteosat, every 10 minutes), worldwide infrared clouds, enhanced infrared, radar (US and Canada, every 5 minutes), worldwide rain, lightning, and daily snow cover, smoke, and sea temperature. Forecasts for the next 48 hours from NOAA GFS: animated wind, temperature, rain, and snow depth. Legends use each provider's own color map.

## Quick start

Requirements: Node 22 or 24 (LTS recommended, see `.nvmrc`), npm 10 or newer, and a browser with WebGL 2.

```bash
npm ci
cp .env.example .env    # optional, every value has a default
npm run dev             # API on :8787, web on :5173
```

Open http://localhost:5173.

| Script                | What it does                                                                        |
| --------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`         | Runs the API gateway and the Vite dev server together                               |
| `npm run build`       | Builds the server (`apps/server/dist`) and the web app (`apps/web/dist`)            |
| `npm start`           | Starts the built API server                                                         |
| `npm run check`       | Typecheck, lint, format check, and unit tests                                       |
| `npm test`            | Unit tests (Vitest) for normalizers, severity mapping, cache, routes, and copy      |
| `npm run test:e2e`    | Playwright end to end tests (desktop and mobile), with the API mocked from fixtures |
| `npm run screenshots` | Design review screenshots into `apps/web/e2e/__screenshots__/`                      |

First time Playwright setup: `npx playwright install chromium`.

## Environment variables

Secrets live in `.env` at the repository root, which is git ignored. `.env.example` documents every variable.

| Variable                | Used by | Default                            | Notes                                                                                                        |
| ----------------------- | ------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`, `HOST`          | server  | `8787`, `127.0.0.1`                |                                                                                                              |
| `CORS_ORIGINS`          | server  | the Vite dev origins               | Comma separated                                                                                              |
| `LOG_LEVEL`             | server  | `info`                             | `debug` also logs every request                                                                              |
| `DATA_USER_AGENT`       | server  | `TerraWatch/0.1 (+repository URL)` | The NWS API requires a User-Agent. Add a contact email before a public launch                                |
| `FIRMS_MAP_KEY`         | server  | empty                              | Optional. Fires use the keyless global FIRMS files; a free key only adds regional and archive queries        |
| `CACHE_DIR`             | server  | `apps/server/.cache`               | NWS zone outlines are cached here between restarts. Empty disables the disk cache                            |
| `VITE_CESIUM_ION_TOKEN` | web     | empty                              | Optional ion terrain and Bing imagery. The free tier is non-commercial, so leave it empty for commercial use |
| `VITE_API_BASE`         | web     | `/api`                             | Point the web app at a separately hosted API                                                                 |

Everything works with no keys and no accounts, at no cost.

## Hosting it

Terra Watch is two parts, and a public copy needs both:

1. **The server** (`apps/server`), a Node process. Any host that runs Node 22 works. Build with `npm run build`, start with `npm start`, set `HOST=0.0.0.0`, and set `CORS_ORIGINS` to the address the web app is served from. Add a contact email to `DATA_USER_AGENT` first, as the NWS asks.
2. **The web app** (`apps/web/dist` after a build), plain static files. Serve them from the root of a domain (the build does not yet support a sub-path such as `user.github.io/terra-watch/`). Build with `VITE_API_BASE` set to the server's public `/api` address.

A static host alone (GitHub Pages, for example) is not enough: without the server the globe loads but shows no events.

## Data sources

| Source                                        | Used for                                                 | Key | License                                                                                                          |
| --------------------------------------------- | -------------------------------------------------------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| USGS Earthquake Hazards Program GeoJSON feeds | Live earthquakes and event detail                        | No  | Public domain                                                                                                    |
| NASA EONET v3                                 | Wildfires, volcanoes, floods, ice                        | No  | NASA open data                                                                                                   |
| GDACS                                         | Cyclones outside NHC basins, fires, floods, alert levels | No  | GDACS terms (attribution; automatic estimates, not reviewed)                                                     |
| NOAA NHC                                      | Tropical cyclones, tracks, cones                         | No  | Public domain                                                                                                    |
| NOAA NWS API                                  | Warnings and watches                                     | No  | Open data (User-Agent required)                                                                                  |
| NOAA SPC                                      | Storm reports, Day 1 outlook                             | No  | Public domain                                                                                                    |
| Iowa Environmental Mesonet                    | Active SPC mesoscale discussions                         | No  | Free for most any legal purpose                                                                                  |
| NASA FIRMS (VIIRS)                            | Satellite fire detections                                | No  | NASA open data                                                                                                   |
| GeoNames                                      | Place search (offline index)                             | No  | CC BY 4.0                                                                                                        |
| NASA GIBS (Blue Marble, VIIRS Black Marble)   | Base imagery and city lights                             | No  | NASA open data                                                                                                   |
| EOxCloudless 2016 (Sentinel-2) by EOX         | High resolution imagery                                  | No  | CC BY 4.0. Commercial apps may use the free endpoint under fair use with no SLA; later years need a paid license |
| CesiumJS                                      | Globe rendering                                          | No  | Apache 2.0                                                                                                       |

Terra Watch is built to be usable commercially: only sources that allow commercial use are registered, and a unit test enforces it. The policy and the replacements for non-commercial sources are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md#commercial-use-policy-decided-2026-10-26).

Every source, including those planned for later phases, was verified live on 2026-10-26: endpoints, keys, rate limits, CORS, and license terms. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md), including the action items (which keys to get, which sources changed or are non-commercial).

Attribution for each provider is shown in the app (the info button in the top bar, and the bar at the bottom).

## Architecture

```
apps/web      React 19 + Vite + Tailwind v4 + Motion + Zustand + TanStack Query
              CesiumJS driven by an imperative GlobeEngine; React owns only the UI
apps/server   Fastify gateway: proxy, cache (stale while revalidate), normalize, source health
packages/shared  Zod schema for every hazard event, severity scale, hazard and source registries
```

Every upstream event is normalized into one `HazardEvent` shape (id, hazard type, title, times, GeoJSON geometry, anchor point, 0 to 4 severity, magnitude and unit, source, source URL, and hazard specific details). The server validates upstream payloads, the web app validates API responses at the boundary, and both share the same TypeScript types.

Details, decisions, and the plan for later phases: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Visual language and tokens: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).

## Project structure

```
terra-watch/
  apps/
    server/src/
      app.ts, index.ts, env.ts
      lib/            cache.ts (SWR cache), health.ts, http.ts, geo.ts (simplify, merge, distance), tracked.ts
      routes/         events.ts, live.ts (live feed, fires, outlook, MDs, geocode), status.ts
      sources/        usgs/ eonet/ gdacs/ nhc/ nws/ spc/ firms/ geonames/ (each: normalize, fixtures, tests), live.ts (merge)
    server/data/      places.json (GeoNames index, built by scripts/build-places.mjs)
    server/test/      routes.test.ts, live.test.ts, upstream.ts (recorded upstreams, offline)
    web/src/
      design/         tokens.css (the single source of design tokens), motion.ts
      globe/          GlobeEngine.ts, styles.ts, imagery.ts, starfield.ts, sprites.ts, camera.ts
      globe/layers/   PointLayer.ts, AreaLayer.ts, TrackLayer.ts, FireLayer.ts
      components/     ui/, chrome/ (top bar, legend, banner), events/ (live panel, detail/), palette/, globe/, layout/
      learn/          registry, dialog, hub, kit/ (Stage, StepSlider, QuickCheck, ...), modules/<one folder each>
      data/ state/ lib/
    web/e2e/          globe.spec.ts, screenshots.spec.ts, support.ts, fixtures/
  packages/shared/src/  schema.ts, severity.ts, hazards.ts, sources.ts, text.ts, science/
  docs/               ARCHITECTURE.md, DESIGN_SYSTEM.md, DATA_SOURCES.md, images/
  scripts/            build-zones.mjs, build-places.mjs, build-e2e-fixtures.ts
```

## Keyboard

| Keys         | Action                             |
| ------------ | ---------------------------------- |
| `Cmd K`, `/` | Search places, events, and layers  |
| `1`, `2`     | Explorer or Meteorologist mode     |
| `J`, `K`     | Next or previous event in the list |
| `L`          | Open the Learn library             |
| `Esc`        | Close the event panel              |
| `+`, `-`     | Zoom in or out                     |
| `0`          | Back to your region                |
| `T`          | Toggle light and dark theme        |
| `S`          | Storm check: is a storm coming?    |
| Arrows       | Rotate the globe when it has focus |

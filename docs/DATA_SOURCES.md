# Terra Watch · Data Sources

Verified: 2026-10-26 (all endpoints below were requested live with curl on this date unless a line says otherwise).

This file records every external data source Terra Watch plans to use after Phase 1, plus the Phase 1 sources for completeness. For each source it lists the working endpoint(s), format, CORS behaviour, whether a key is needed, rate limits and required headers, license and attribution wording, update cadence and coverage, and any breakage or change found during verification. Samples downloaded during verification live outside the project, in the session scratchpad (`.../scratchpad/sources/`), and nothing was signed up for.

How CORS was tested: each request carried `Origin: https://example.com`. "CORS: `*`" means the server answered `access-control-allow-origin: *`. "CORS: echoes origin" means it answered with the requesting origin (fine for browsers). "CORS: none" means no header came back, so a browser cannot read the response and the backend must proxy it.

Suggested phase numbering (the owner can renumber): Phase 1 = globe, imagery, earthquakes, static reference layers. Phase 2 = real-time multi-hazard events and alerts. Phase 3 = meteorology and radar. Phase 4 = historical archives.

---

## Summary table

| Source                                    | Phase   | Status                 | Key needed                   | Rate limit                                         | License                                              | Notes                                                                |
| ----------------------------------------- | ------- | ---------------------- | ---------------------------- | -------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| USGS summary GeoJSON feeds                | 1       | OK                     | No                           | None published; cached 60 s                        | Public domain                                        | CORS `*`; updated every minute                                       |
| USGS FDSN event query                     | 1, 4    | OK                     | No                           | 20,000 events per query (HTTP 400 above)           | Public domain                                        | Use `count` first; page by time window                               |
| NASA EONET v3                             | 2       | OK                     | No                           | Header `X-RateLimit-Limit: 60`                     | NASA open data (disclaimer)                          | JSON is served as `application/rss+xml`                              |
| GDACS API + RSS                           | 2       | OK                     | No                           | None published                                     | No explicit license; RSS says "public domain"        | API CORS `*`; RSS has no CORS                                        |
| NASA FIRMS area API                       | 2       | OK                     | Yes, free MAP_KEY            | 5,000 transactions per 10 min                      | NASA open data, acknowledgment requested             | No CORS; keyless global CSV files also exist                         |
| NOAA NHC (CurrentStorms.json, GIS)        | 2       | OK                     | No                           | None published                                     | Public domain                                        | JSON and RSS have no CORS; use NOAA ArcGIS service for GeoJSON cones |
| NWS API alerts                            | 2       | OK                     | No (User-Agent required)     | Undisclosed, retry after about 5 s                 | Open data, free for any purpose                      | 403 without User-Agent; most alerts have no polygon                  |
| SPC convective outlooks                   | 2       | CHANGED                | No                           | None published                                     | Public domain                                        | Hatched `sig*` files frozen since 2026-03-03; use new `cig*` files   |
| SPC mesoscale discussions                 | 2       | OK                     | No                           | None published                                     | Public domain                                        | No SPC GeoJSON; use IEM or NOAA ArcGIS for polygons                  |
| SPC storm reports CSV                     | 2, 4    | OK                     | No                           | None published                                     | Public domain                                        | One file holds 3 CSV tables with their own headers                   |
| NASA GIBS                                 | 1, 3    | OK, with gaps          | No                           | None published                                     | NASA open data, acknowledgment requested             | No water vapor layer; geostationary layers keep about 90 days        |
| NOAA nowCOAST GMGSI (WV alternative)      | 3       | OK                     | No                           | None published                                     | Public domain                                        | Global water vapor mosaic WMS, hourly, CORS `*`                      |
| RainViewer                                | 3       | CHANGED, restricted    | No                           | 100 requests per IP per minute                     | Personal and educational use only                    | Max zoom 7, one color scheme, no nowcast, no satellite               |
| NEXRAD on AWS                             | 3, 4    | MOVED                  | No                           | AWS open data                                      | Public domain (NOAA)                                 | `noaa-nexrad-level2` now 403; use `unidata-nexrad-level2`            |
| Iowa Environmental Mesonet (IEM)          | 2, 3, 4 | OK                     | No                           | Finite capacity, "not for highly trafficked" sites | Free for most any legal purpose                      | Must cache; RIDGE N0Q/N0U single-site tiles are stale                |
| NOAA MRMS                                 | 3       | OK (NCEP path moved)   | No                           | AWS open data / none published                     | Public domain                                        | GRIB2.gz; NCEP server has no CORS                                    |
| Open-Meteo                                | 3       | OK                     | No (paid key for commercial) | 600/min, 5,000/h, 10,000/day, 300,000/month per IP | CC BY 4.0 data; free tier NON-COMMERCIAL             | No SRH, shear, STP or LCL                                            |
| NOAA GFS and HRRR (AWS, NOMADS)           | 3       | OK                     | No                           | NOMADS 120 hits/min; AWS none                      | Public domain                                        | GRIB2; STP must be computed; NOMADS no CORS                          |
| IBTrACS v04r01                            | 4       | OK                     | No                           | None published                                     | Open access (WMO); cite DOI                          | ALL CSV is 333 MB; two header rows                                   |
| SPC Severe Weather Database (tornado CSV) | 4       | OK                     | No                           | None published                                     | Public domain                                        | File name changes yearly; current is 1950-2025                       |
| NOAA Damage Assessment Toolkit            | 4       | OK                     | No                           | maxRecordCount 2,000                               | Public domain, preliminary data                      | ArcGIS FeatureServer with GeoJSON output                             |
| Northern Tornadoes Project                | 4       | OK                     | No                           | ArcGIS defaults                                    | CC BY-NC 4.0 (NON-COMMERCIAL)                        | Commercial use needs permission                                      |
| ESWD                                      | 4       | RESTRICTED             | Signed agreement             | n/a                                                | Non-commercial agreement, no publishing of raw data  | Not usable for a public map without written exception                |
| NOAA NCEI HazEL                           | 4       | OK                     | No                           | Max 200 items per page                             | Public domain; cite DOIs                             | CORS `*`                                                             |
| Smithsonian GVP                           | 4       | OK                     | No                           | None published                                     | Smithsonian Terms of Use (non-commercial)            | WFS works but no CORS; website blocks scripted fetches (403)         |
| EOX Sentinel-2 cloudless                  | 1       | OK                     | No                           | Unpublished fair use                               | 2016, 2017: CC BY 4.0. 2018 to 2025: CC BY-NC-SA 4.0 | Public endpoints banned for commercial production apps               |
| Tectonic plates (PB2002, fraxen)          | 1       | OK (static since 2014) | No                           | GitHub raw                                         | ODC-By 1.0                                           | Credit Ahlenius, Nordpil, Bird                                       |
| GEM Global Active Faults                  | 1       | OK (static since 2021) | No                           | GitHub raw                                         | CC BY-SA 4.0 (share-alike)                           | 10.6 MB GeoJSON                                                      |
| GeoNames cities15000                      | 1       | OK                     | No                           | Download                                           | CC BY 4.0                                            | Bundle at build time; no CORS                                        |
| Natural Earth                             | 1       | OK                     | No                           | Download                                           | Public domain                                        | v5.1.2; GitHub raw has CORS, naciscdn does not                       |

## Commercial use policy (decided 2026-10-26)

Terra Watch is intended for commercial use. Rules:

1. Only sources that allow commercial use are registered in the app. `packages/shared/src/sources.ts` records `commercialUse` for every source, and a unit test fails if one is marked `non-commercial`.
2. Sources with conditions (fair use limits, no SLA, share-alike) carry a `commercialNote` explaining them.
3. No agency logos and nothing that implies endorsement. Attribution is text only.
4. Free public endpoints come with no SLA, so for a commercial launch the gateway cache stays in front of everything, and imagery should move to cached or paid tiles.

What changes from the original plan:

| Originally planned             | Problem for commercial use                                   | Replacement (commercial OK)                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RainViewer radar mosaic        | Personal and educational use only                            | US: NOAA MRMS reflectivity processed in the Python worker (public domain). Canada: ECCC GeoMet radar (verified below). Global: NASA GPM IMERG precipitation from GIBS (verified below) |
| Open-Meteo free API            | Free tier is non-commercial                                  | NOAA GFS and HRRR processed in the Python worker (public domain, $0). Paid option: an Open-Meteo plan                                                                                  |
| EOX Sentinel-2 cloudless 2018+ | CC BY-NC-SA, and public endpoints banned for commercial apps | Keep the 2016 mosaic (CC BY 4.0). For production: cache the tiles or buy an EOX dedicated endpoint                                                                                     |
| Northern Tornadoes Project     | CC BY-NC 4.0                                                 | Ask for commercial permission (ntp@uwo.ca). Until then, Canadian tornadoes are left out                                                                                                |
| Smithsonian GVP                | Smithsonian Terms of Use are non-commercial                  | NOAA NCEI HazEL volcano locations and eruptions (public domain), with EONET and GDACS for live activity                                                                                |
| ESWD                           | Raw data may not be published                                | None found. No European tornado layer at launch                                                                                                                                        |
| IBTrACS                        | WMO Resolution 40 caveat on some agency data                 | Review per agency before launch; NHC HURDAT2 (public domain) covers the Atlantic and East Pacific if a basin must be excluded                                                          |
| Cesium ion Community tier      | Non-commercial                                               | Stay on GIBS and EOX (default). Paid ion plan only if 3D terrain becomes essential                                                                                                     |
| GEM Global Active Faults       | CC BY-SA 4.0                                                 | Allowed. Share-alike applies only if the fault data itself is redistributed (for example as downloadable tiles), not to the app                                                        |

Not legal advice: before launch, have the final source list and attributions reviewed, and add terms of service and a privacy policy.

---

## Real-time sources

### 1. USGS earthquake summary GeoJSON feeds

- Verified: 2026-10-26
- Status: OK
- Endpoint: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/{level}_{period}.geojson` where level is `significant`, `4.5`, `2.5`, `1.0`, `all` and period is `hour`, `day`, `week`, `month`. Example tested: `all_hour.geojson` (HTTP 200, 4.6 KB, 6 events, `metadata.api` = `2.8.2`).
- Per-event detail: each feature has `properties.detail` pointing to `.../feed/v1.0/detail/{eventid}.geojson` (ShakeMap, PAGER, DYFI products).
- Format: GeoJSON FeatureCollection, `content-type: application/json; charset=utf-8`. Also available as CSV, KML, QuakeML.
- CORS: `*`
- Key: none.
- Rate limit / headers: none published. Responses carry `cache-control: public, max-age=60`, so polling faster than once a minute is pointless.
- License: USGS data is U.S. public domain. Recommended credit: "Earthquake data: U.S. Geological Survey (USGS)".
- Cadence: feeds regenerate every minute. Coverage: last 30 days maximum.
- Notes: USGS documentation says automated applications should use these feeds rather than the query API for real-time display.

### 2. USGS FDSN event web service (live and historical catalog)

- Verified: 2026-10-26
- Status: OK
- Endpoints: `https://earthquake.usgs.gov/fdsnws/event/1/query`, `/count`, `/version`, `/catalogs`, `/contributors`, `/application.json`, `/application.wadl`.
- Example tested: `query?format=geojson&starttime=2026-10-25&minmagnitude=5&limit=2` (HTTP 200).
- Formats: `geojson`, `csv`, `kml`, `quakeml` (same as `xml`, the default), `text`.
- Parameters: `starttime` (default now minus 30 days), `endtime`, `updatedafter`, `minlatitude`/`maxlatitude`/`minlongitude`/`maxlongitude` (can cross the date line), `latitude`/`longitude` with `maxradius` or `maxradiuskm`, `minmagnitude`/`maxmagnitude`, `orderby` (`time`, `time-asc`, `magnitude`, `magnitude-asc`), `limit` (1 to 20000), `offset` (starts at 1).
- Hard limit: 20,000 events per query. Verified with `count?format=geojson&starttime=2000-01-01&minmagnitude=4`, which returned `{"count":372008,"maxAllowed":20000,"error":"... exceeds search limit of 20000 ..."}`. Queries over the limit return HTTP 400.
- CORS: `*`. Key: none. License: public domain.
- Notes for the historical view: call `/count` first, then split by time window until each window is under 20,000. Pre-build decade or year tiles on the backend rather than querying live for "all M4+ since 1900".

### 3. NASA EONET v3

- Verified: 2026-10-26
- Status: OK
- Endpoints: `https://eonet.gsfc.nasa.gov/api/v3/events`, `/events/geojson`, `/categories`, `/categories/{id}`, `/sources`, `/layers`, `/magnitudes`.
- Parameters: `status` (`open` default, `closed`, `all`), `limit`, `days`, `start`, `end` (YYYY-MM-DD), `bbox` (min lon, max lat, max lon, min lat), `category`, `source`, `magID`, `magMin`, `magMax`.
- Format: JSON (EONET schema) or GeoJSON. Gotcha: both are served with `Content-Type: application/rss+xml; charset=utf-8` even though the body is JSON, so parse the body as JSON regardless of the header.
- CORS: `*`. Key: none.
- Rate limit: responses include `X-RateLimit-Limit: 60` and a decrementing `X-RateLimit-Remaining`. The window is not documented (it behaves like a per-minute throttle). Cache on the backend.
- License: NASA open data; EONET metadata is "subject to our disclaimer". No attribution string is mandated. Recommended credit: "Natural events: NASA EONET".
- Cadence and coverage: aggregated from upstream sources listed at `/api/v3/sources` (live data showed JTWC for a tropical cyclone). Closed events give a multi-year history (`status=closed&start=...`).

### 4. GDACS (Global Disaster Alert and Coordination System)

- Verified: 2026-10-26
- Status: OK
- Event list (GeoJSON): `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO;DR;WF&fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD&alertlevel=Green;Orange;Red` (HTTP 200, 135 KB for one week; also `country`, `severity`, `pageSize`, `pageNumber`).
- Map list: `https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP?eventtype=EQ` (one event type per call; without `eventtype` it returns HTTP 400 `Eventtype is required.`).
- Event geometry (TC tracks and cones, flood polygons, shake areas): `https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=TC&eventid=1001341&episodeid=21` (HTTP 200, GeoJSON). The URL is provided per event in `properties.url.geometry`.
- Other endpoints (from the OpenAPI spec at `https://www.gdacs.org/gdacsapi/swagger/v1/swagger.json`, UI at `/gdacsapi/swagger/index.html`): `geteventlist/latest`, `geteventlist/archive`, `geteventlist/eventsbyarea`, `Events/geteventdata`, `Shakemap/getgeometry`, `Vaac/getgeometry`, `FloodGfm/...`.
- RSS: `https://www.gdacs.org/xml/rss.xml` (about 1 MB) and `https://www.gdacs.org/xml/rss_24h.xml` (GeoRSS with `gdacs:` namespace).
- CORS: API `*`; RSS none (proxy it, or just use the API).
- Key: none. Rate limit: none published; one instance observed a slow geometry response, so set generous timeouts and cache.
- License: GDACS terms (March 2025) contain disclaimers but no named license. The RSS channel declares `<copyright>public domain</copyright>`. Terms say GDACS "services are not meant to substitute nor to override any official information or alert message from local or national disaster management authorities". Recommended credit: "Disaster alerts: GDACS (gdacs.org), a cooperation of the UN and the European Commission". Show a disclaimer that alerts are automatic and unreviewed.
- Cadence: near real time; EQ, TC and tsunami alerts are automatic.

### 5. NASA FIRMS (active fires)

- Verified: 2026-10-26 (no key was requested; only invalid-key behaviour and keyless files were tested)
- Status: OK
- Area API: `https://firms.modaps.eosdis.nasa.gov/api/area/csv/[MAP_KEY]/[SOURCE]/[AREA]/[DAY_RANGE]` and `.../[DAY_RANGE]/[YYYY-MM-DD]`.
  - SOURCE: `VIIRS_SNPP_NRT`, `VIIRS_NOAA20_NRT`, `VIIRS_NOAA21_NRT`, `MODIS_NRT`, `LANDSAT_NRT` (US and Canada only), and science-quality `*_SP` variants.
  - AREA: `west,south,east,north` or `world`.
  - DAY_RANGE: 1 to 5.
  - Output: CSV only.
  - Availability: `/api/data_availability/csv/[MAP_KEY]/all`.
  - Key status: `https://firms.modaps.eosdis.nasa.gov/mapserver/mapkey_status/?MAP_KEY=...`
- Key: MAP_KEY required, free (request at `https://firms.modaps.eosdis.nasa.gov/api/map_key/`). Invalid key returns HTTP 400 `Invalid MAP_KEY.`
- Rate limit: 5,000 transactions per 10-minute interval per key; large requests count as several transactions.
- Keyless alternative (verified HTTP 200, no key): `https://firms.modaps.eosdis.nasa.gov/data/active_fire/{dir}/csv/{file}` with
  - `suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv` (7.5 MB), `..._48h.csv`, `..._7d.csv` (41 MB)
  - `noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv` (9.5 MB)
  - `noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv` (7.8 MB)
  - `modis-c6.1/csv/MODIS_C6_1_Global_24h.csv` (1.3 MB)
  - zipped shapefiles under `.../shapes/zips/` and KML equivalents.
  - CSV columns (VIIRS): `latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight`.
- CORS: none on the API or the files. Backend must fetch, filter, and serve (or tile) the points.
- License: NASA open data. Acknowledgment requested by NASA Earthdata, beginning: "We acknowledge the use of data and/or imagery from NASA's Fire Information for Resource Management System (FIRMS)", followed by credit to NASA's LANCE and ESDIS with links.
- Cadence: NRT data within about 3 hours of overpass; RT and URT detections replaced when NRT arrives. Archive (`*_SP`) back to 2000 (MODIS) and 2012 (VIIRS) via the dated area API.

### 6. NOAA National Hurricane Center

- Verified: 2026-10-26 (one active storm: Tropical Storm Vance, `ep222026`)
- Status: OK
- `https://www.nhc.noaa.gov/CurrentStorms.json`: JSON, `cache-control: max-age=300`, CORS none. Each storm has `id`, `binNumber` (for example `EP2`), `name`, `classification`, `intensity` (kt), `pressure`, `latitudeNumeric`, `longitudeNumeric`, `movementDir`, `movementSpeed`, plus product links: `forecastTrack`, `trackCone` (5-day shapefile zip), `forecastWindRadiiGIS`, `bestTrackGIS`, `windSpeedProbabilitiesGIS` (5 km and 0.5 degree zips, KMZ), arrival-time KMZs, storm surge links.
- GIS RSS per basin: `https://www.nhc.noaa.gov/gis-at.xml`, `gis-ep.xml`, `gis-cp.xml` (CORS none). Items link to:
  - Forecast shapefile: `https://www.nhc.noaa.gov/gis/forecast/archive/ep222026_5day_021.zip` (CORS `*`)
  - Track KMZ: `https://www.nhc.noaa.gov/storm_graphics/api/EP222026_021adv_TRACK.kmz` (CORS `*`)
  - Cone KMZ: `.../EP222026_021adv_CONE.kmz` (CORS `*`)
  - Best track: `https://www.nhc.noaa.gov/gis/best_track/ep222026_best_track.zip` and `.kmz`
  - Tropical Weather Outlook areas: `https://www.nhc.noaa.gov/xgtwo/gtwo_shapefiles.zip`
- Better format for the globe (GeoJSON, verified): NOAA's ArcGIS service `https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer`. Layers exist per bin (AT1 to AT5, EP1 to EP5, CP1 to CP5): Forecast Points, Forecast Track, Forecast Cone, Watch-Warning, Past Track, Past Points, Wind Radii, Arrival Time, plus Two-Day and Seven-Day outlook layers. Example: `.../MapServer/164/query?where=1%3D1&outFields=*&f=geojson` returned the EP2 cone as `application/geo+json`. CORS echoes origin. Resolve layer IDs by name from `?f=json` at startup rather than hard-coding them.
- Key: none. Rate limit: none published.
- License: public domain (NOAA). Recommended credit: "Tropical cyclone data: NOAA National Hurricane Center".
- Cadence: advisories at 03, 09, 15, 21 UTC with intermediate advisories; outlooks every 6 hours.

### 7. NWS API (api.weather.gov) alerts

- Verified: 2026-10-26
- Status: OK
- Endpoints: `https://api.weather.gov/alerts/active` (filters such as `area=KS`, `zone=`, `point=lat,lon`, `event=`, `status=actual`, `message_type=alert,update`), `https://api.weather.gov/alerts?event=Tornado%20Warning&limit=10` (past 7 days, cursor pagination via `pagination.next`), `https://api.weather.gov/alerts/{id}`, zone geometry at `https://api.weather.gov/zones/forecast/{id}` and `/zones/county/{id}`.
- Format: GeoJSON-LD (`application/geo+json`). CAP is available via `Accept: application/cap+xml`.
- CORS: `*`.
- Required header: `User-Agent` identifying the app. A request with an empty User-Agent returned HTTP 403. Use `User-Agent: TerraWatch/0.1 (contact: you@example.com)` from the backend. Browsers cannot reliably set User-Agent, which is another reason to route through the backend.
- Rate limit: "reasonable rate limits", not published; over-limit requests can be retried "typically within 5 seconds". NWS notes proxies hit limits more often, so the backend should cache (responses already say `max-age=5`) and poll once per 30 to 60 s.
- Polygons: at verification time only 17 of 360 active alerts had a `geometry`; the rest are zone or county based (marine, flood, winter products). For those, resolve `properties.affectedZones` (zone URLs) to polygons and cache zone geometry long term (zones rarely change). Storm-based warnings (tornado, severe thunderstorm, flash flood, special marine) do carry polygons.
- Parameters seen in live data (`properties.parameters`): `VTEC`, `AWIPSidentifier`, `WMOidentifier`, `NWSheadline`, `eventMotionDescription` (time, direction, speed, position), `tornadoDetection` (`RADAR INDICATED` or `OBSERVED`), `maxHailSize`, `maxWindGust`, `windThreat`, `hailThreat`, `flashFloodDetection`, `WEAHandling`, `CMAMtext`, `CMAMlongtext`, `BLOCKCHANNEL`, `EAS-ORG`, `eventEndingTime`, `expiredReferences`.
- How "PDS" and "Tornado Emergency" are tagged:
  - Tornado warnings use the impact-based damage threat tag. In CAP and API parameters this is `tornadoDamageThreat`: absent for a base warning, `CONSIDERABLE` for a PDS tornado warning, `CATASTROPHIC` for a Tornado Emergency (per NWS IBW and CAP v1.2 documentation; no such warning was active on the verification date, so the parameter value was confirmed from documentation, not live data).
  - The product text also carries the tags. Verified on an archived product (`202503151750-KLIX-WWUS54-SVSLIX` via IEM): headline "...TORNADO EMERGENCY FOR ...", text "This is a PARTICULARLY DANGEROUS SITUATION. TAKE COVER NOW!", tag lines `TORNADO...OBSERVED` and `TORNADO DAMAGE THREAT...CATASTROPHIC`.
  - Severe thunderstorm warnings: `thunderstormDamageThreat` = `CONSIDERABLE` or `DESTRUCTIVE`. Flash flood warnings: `flashFloodDamageThreat` = `CONSIDERABLE` or `CATASTROPHIC` (Flash Flood Emergency). Both per NWS impact-based warning documentation; neither was active on the verification date.
  - PDS watches (Tornado or Severe Thunderstorm Watch): there is no dedicated parameter in the NWS alert. PDS is stated in SPC's watch text ("THIS IS A PARTICULARLY DANGEROUS SITUATION"). The simplest machine-readable flag is IEM's `https://mesonet.agron.iastate.edu/json/watches.py?year=2026`, which returns `is_pds` per watch (verified field present).
  - Detection rule for the app: check `parameters.tornadoDamageThreat`, `thunderstormDamageThreat` and `flashFloodDamageThreat` first, then fall back to a case-insensitive search of `headline`, `description` and `NWSheadline` for `TORNADO EMERGENCY`, `FLASH FLOOD EMERGENCY`, `PARTICULARLY DANGEROUS SITUATION`.
- License: "All of the information presented via the API is intended to be open data, free to use for any purpose." Recommended credit: "Alerts: NOAA National Weather Service".
- Note: NWS says the User-Agent "will be replaced with an API key in the future". No timeline.

### 8. SPC convective outlooks (Day 1 to 3)

- Verified: 2026-10-26
- Status: CHANGED. SPC replaced the old significant-severe hatching with "Conditional Intensity Groups" (CIG). The live `day1otlk_sigtorn.nolyr.geojson` and `day3otlk_sigprob.nolyr.geojson` still return HTTP 200 but have `last-modified: Tue, 03 Mar 2026` and stale `VALID` dates. Code that reads `sig*` files will silently show old data.
- Current GeoJSON files (all HTTP 200, `application/geo+json`, CORS `*`, `max-age=120`):
  - Day 1: `https://www.spc.noaa.gov/products/outlook/day1otlk_{type}.nolyr.geojson` with `type` = `cat`, `torn`, `wind`, `hail`, `cigtorn`, `cigwind`, `cighail`. Also `.lyr.geojson` variants (with layer styling).
  - Day 2: `day2otlk_{type}.nolyr.geojson`, same types.
  - Day 3: `day3otlk_cat`, `day3otlk_prob`, `day3otlk_cigprob`.
- Archive per issuance: `https://www.spc.noaa.gov/products/outlook/archive/YYYY/day1otlk_YYYYMMDD_HHMM-geojson.zip`, `-shp.zip`, `-kml.zip` (verified for `20261026_1630`; the GeoJSON zip contains both dated and undated files for every type).
- Properties: `DN`, `VALID`, `EXPIRE`, `ISSUE` (plus `_ISO` versions), `FORECASTER`, `LABEL`, `LABEL2`, `stroke`, `fill`. Categorical `LABEL` values: `TSTM`, `MRGL`, `SLGT`, `ENH`, `MDT`, `HIGH`. Tornado probability `LABEL` values: `0.02`, `0.05`, `0.10`, `0.15`, and so on.
- CIG details (verified in archived 2026 outlooks): `LABEL` = `CIG1`, `CIG2` (and `CIG3` when issued), `LABEL2` = "Tornado Conditional Intensity Group 1 Risk". The `torn`, `wind` and `hail` files ALSO contain the CIG polygons mixed in with the probability polygons, so filter by `LABEL` (numeric = probability, `CIG*` = intensity hatching). Tornado and wind use up to three groups, hail two.
- Empty outlooks: a file with no risk area contains one feature with an empty `GeometryCollection` and `DN: 0`. Handle that.
- Key: none. License: public domain (NOAA). Credit: "Convective outlooks: NOAA Storm Prediction Center".
- Cadence: Day 1 at 06, 13, 1630, 20 and 01 UTC; Day 2 twice daily (overnight, about 06 to 07 UTC, and 1730 UTC); Day 3 twice daily (overnight, about 0730 to 0830 UTC, and 1930 UTC). Always check `EXPIRE_ISO` before display.

### 9. SPC mesoscale discussions (MDs)

- Verified: 2026-10-26
- Status: OK
- SPC native: RSS `https://www.spc.noaa.gov/products/spcmdrss.xml` (CORS `*`) and HTML `https://www.spc.noaa.gov/products/md/YYYY/mdNNNN.html` (CORS `*`). Polygons are only in the text as a `LAT...LON` block of 8-digit pairs (for example `36620353` = 36.62 N, 103.53 W), so the backend must parse text.
- GeoJSON option A (verified): IEM `https://mesonet.agron.iastate.edu/api/1/nws/spc_mcd.geojson?hours=72` (or `valid=` timestamp). Properties include `product_id`, `year`, `num`, `issue`, `expire`, `watch_confidence`, `concerning`. CORS `*`.
- GeoJSON option B (verified): NOAA ArcGIS `https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/spc_mesoscale_discussion/MapServer/0/query?where=1%3D1&outFields=*&f=geojson` (CORS echoes origin).
- Key: none. License: public domain.

### 10. SPC same-day storm reports (CSV)

- Verified: 2026-10-26
- Status: OK
- Files (CORS `*`, `text/csv`, `max-age=300`): `https://www.spc.noaa.gov/climo/reports/today.csv`, `yesterday.csv`, `today_filtered.csv`, `yesterday_filtered.csv`, and any date `https://www.spc.noaa.gov/climo/reports/YYMMDD_rpts.csv` (verified `260520_rpts.csv`).
- Gotcha: each file is three CSV tables concatenated, each with its own header row:
  - Tornado: `Time,F_Scale,Location,County,State,Lat,Lon,Comments`
  - Wind: `Time,Speed,Location,County,State,Lat,Lon,Comments`
  - Hail: `Time,Size,Location,County,State,Lat,Lon,Comments`
    Split on lines that start with `Time,`. `Time` is HHMM UTC within the SPC "day" (12 UTC to 12 UTC). Values can be `UNK`. Hail size is in hundredths of an inch (`125` = 1.25 in).
- These are preliminary local storm reports. For the current calendar year (not yet in the Severe Weather Database), combine with IEM LSRs or the NOAA DAT.
- License: public domain.

---

## Meteorology sources

### 11. NASA GIBS (satellite imagery)

- Verified: 2026-10-26 (parsed both `epsg3857` and `epsg4326` WMTS capabilities, about 5 to 6 MB each)
- Status: OK, with two important gaps (no water vapor layer, short geostationary retention).
- Capabilities: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/WMTSCapabilities.xml` and `.../epsg4326/best/1.0.0/WMTSCapabilities.xml`. CORS `*`.
- URL templates (REST, verified tiles HTTP 200 `image/png`):
  - Web Mercator: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{Layer}/default/{Time}/{TileMatrixSet}/{z}/{y}/{x}.png`
  - Geographic: `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/{Layer}/default/{Time}/{TileMatrixSet}/{z}/{y}/{x}.png`
  - `{Time}` is ISO 8601 (`2026-10-26T18:00:00Z` for 10-minute layers, `2026-10-25` for daily). Requesting beyond the max level returns HTTP 400.
  - Full time domain: `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/1.0.0/{Layer}/default/{TileMatrixSet}/all/all.xml`.
- Geostationary layer identifiers (all 10-minute cadence, PNG):

| Layer identifier                                                                               | 3857 TileMatrixSet (max z)        | 4326 TileMatrixSet (max z) |
| ---------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------- |
| `GOES-East_ABI_Band2_Red_Visible_1km`                                                          | `GoogleMapsCompatible_Level7` (7) | `1km` (6)                  |
| `GOES-West_ABI_Band2_Red_Visible_1km`                                                          | `GoogleMapsCompatible_Level7` (7) | `1km` (6)                  |
| `Himawari_AHI_Band3_Red_Visible_1km`                                                           | `GoogleMapsCompatible_Level7` (7) | `1km` (6)                  |
| `GOES-East_ABI_Band13_Clean_Infrared`                                                          | `GoogleMapsCompatible_Level6` (6) | `2km` (5)                  |
| `GOES-West_ABI_Band13_Clean_Infrared`                                                          | `GoogleMapsCompatible_Level6` (6) | `2km` (5)                  |
| `Himawari_AHI_Band13_Clean_Infrared`                                                           | `GoogleMapsCompatible_Level6` (6) | `2km` (5)                  |
| `GOES-East_ABI_GeoColor`, `GOES-West_ABI_GeoColor`                                             | `GoogleMapsCompatible_Level7` (7) | `1km` (6)                  |
| `GOES-East_ABI_Air_Mass`, `GOES-West_ABI_Air_Mass`, `Himawari_AHI_Air_Mass`                    | `GoogleMapsCompatible_Level6` (6) | `2km` (5)                  |
| `GOES-East_ABI_Dust`, `GOES-West_ABI_Dust`, `GOES-East_ABI_FireTemp`, `GOES-West_ABI_FireTemp` | `GoogleMapsCompatible_Level7` (7) | `1km` (6)                  |

- There is no single "global geostationary composite" in GIBS: the globe must stitch GOES-East, GOES-West and Himawari (no Meteosat layers were found). GOES-East is currently GOES-19.
- Water vapor: NOT AVAILABLE in GIBS as a geostationary layer (no ABI Band 8, 9, 10 or AHI water vapor layers exist; only AMSR2 and MODIS column water vapor, which are daily polar-orbiter products). Closest GIBS proxy: the `*_Air_Mass` RGB layers (built from water vapor bands). Verified alternative: section 12 (nowCOAST GMGSI).
- Retention gap: the capabilities and DescribeDomains list sparse dates back to 2019, but in practice tiles older than about 90 days return HTTP 404 (verified: 2025-06-01, 2026-05-20, 2026-06-01 all 404; 2026-08-15 and 2026-09-01 return 200). Historical geostationary imagery older than about 3 months must come from NOAA's GOES buckets on AWS (`noaa-goes19`, `noaa-goes18`, `noaa-goes16`; for example `ABI-L2-CMIPF/2026/299/18/OR_ABI-L2-CMIPF-M6C01_G19_...nc`, about 94 MB NetCDF per full-disk band), which needs heavy backend processing. For historical views, daily polar-orbiter layers (MODIS, VIIRS corrected reflectance) have a full archive in GIBS.
- Sea surface temperature layers (daily):

| Layer identifier                                    | 3857 (max z) | 4326 (max z) | Coverage                     |
| --------------------------------------------------- | ------------ | ------------ | ---------------------------- |
| `GHRSST_L4_MUR_Sea_Surface_Temperature`             | Level7 (7)   | `1km` (6)    | 2002-06-01 to present        |
| `GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies`   | Level7 (7)   | `1km` (6)    | 2019-07-23 to present (gaps) |
| `GHRSST_L4_MUR25_Sea_Surface_Temperature`           | Level6 (6)   | `2km` (5)    | 2002-09-01 to present        |
| `GHRSST_L4_MUR25_Sea_Surface_Temperature_Anomalies` | Level6 (6)   | `2km` (5)    | 2002-09-01 to present        |
| `GHRSST_L4_GAMSSA_GDS2_Sea_Surface_Temperature`     | Level6 (6)   | `2km` (5)    | 2008 to present              |

Latest available on 2026-10-25 (about 1 day latency). For a long anomaly history, prefer the MUR25 anomaly layer.

- Key: none. Rate limit: none published.
- Attribution (required by GIBS): "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)."

### 12. NOAA nowCOAST GMGSI (verified alternative for global water vapor)

- Verified: 2026-10-26
- Status: OK
- WMS: `https://nowcoast.noaa.gov/geoserver/satellite/wms` with layers `global_water_vapor_imagery_mosaic`, `global_longwave_imagery_mosaic`, `global_shortwave_imagery_mosaic`, `global_visible_imagery_mosaic`, plus GOES-only `goes_water_vapor_imagery`, `goes_visible_imagery`, `goes_longwave_imagery`. A `GetMap` in EPSG:3857 returned a 256x256 PNG.
- Time: WMS `time` dimension, hourly, about the last 6 hours. Data latency 2 to 3 hours, about 3 km resolution (per layer abstract).
- CORS: `*`. Key: none. Capabilities state `Fees: NONE`, `AccessConstraints: NONE`. Public domain (NOAA/NESDIS).
- Notes: WMS, not WMTS; Cesium's `WebMapServiceImageryProvider` handles it. Grayscale; color-enhance on the client if wanted.

### 13. RainViewer API

- Verified: 2026-10-26
- Status: CHANGED and RESTRICTED (transition completed 2026-01-01).
- Index: `https://api.rainviewer.com/public/weather-maps.json` (CORS `*`). Live response: `version 2.0`, `host https://tilecache.rainviewer.com`, `radar.past` = 13 frames (10-minute steps, about 2 hours), `radar.nowcast` = `[]`, `satellite.infrared` = `[]`.
- Tile URL: `{host}{path}/{size}/{z}/{x}/{y}/{color}/{smooth}_{snow}.png` (also `.webp`). `size` 256 or 512. Coverage mask uses `0/0_0.png`.
- Limits verified:
  - Max zoom 7. Zoom 8 and 9 tiles return HTTP 200 with a grey "Zoom Level Not Supported" placeholder image, so the client must set `maximumLevel: 7` and upscale.
  - Color schemes: only Universal Blue (`2`). Other IDs return the same image as `2`.
  - Nowcast and satellite IR: removed (empty arrays).
- Transition timeline (RainViewer transition FAQ): 2025-08-01 processed images and world files dropped; 2025-09-01 composite images removed for free users; 2026-01-01 nowcast removed, satellite removed, single color scheme, max zoom 7, "Rate limiting set to 100 requests/IP/minute".
- Terms: "This API is available for personal and educational use only." Attribution required: mention RainViewer as the source with a link to `https://www.rainviewer.com/`. NON-COMMERCIAL.
- Architecture impact: 100 requests per IP per minute is easy to exceed when animating 13 frames on a globe (13 frames x 20 visible tiles = 260 requests). Clients should fetch tiles directly (so each viewer uses their own IP), limit animation to a few frames or low zoom, and cache. If the backend proxies RainViewer, all users share one IP budget. For US radar prefer IEM (section 15).

### 14. NEXRAD Level II and Level III on AWS Open Data

- Verified: 2026-10-26
- Status: MOVED. The legacy Level II bucket `noaa-nexrad-level2` now returns HTTP 403 AccessDenied on listing. Unidata announced it would stop updating on 2025-09-01 and the AWS registry lists it as deprecated.
- Buckets (all `us-east-1`, anonymous HTTPS, CORS `*` with `GET, HEAD`):
  - Level II archive: `unidata-nexrad-level2`, keys `YYYY/MM/DD/KTLX/KTLX20261026_000239_V06` (about 3 MB per volume). Coverage from 1991 (prefixes `1970/`, `1991/`, `1992/` ... present).
  - Level II real-time chunks: `unidata-nexrad-level2-chunks`, keys `KTLX/{volume}/{...}` (rolling, for live use).
  - Level III: `unidata-nexrad-level3`, keys `SSS_PPP_YYYY_MM_DD_HH_MM_SS` (3-letter site), for example `TLX_N0B_2026_10_26_00_02_39`.
- Level III velocity availability (listed for TLX on 2026-10-26):
  - `N0G` base velocity 0.5 degree (digital, 256 levels): present, about 55 to 65 KB each.
  - `N0S` storm-relative velocity 0.5 degree: present.
  - `N0B` super-resolution digital reflectivity: present.
  - `N0U` (legacy velocity code): no files for today. Use `N0G`.
  - Higher tilts follow the same pattern (`N1G`, `N2G`, `N3G` and so on, not individually checked).
- Format: Level II is NEXRAD Archive II (blocks bzip2 compressed); Level III is NIDS/Product Specification binary. Both need a decoder in the backend (for example Py-ART, MetPy, or a Node Level III parser) and rendering to images or tiles. This is heavy processing.
- SNS notifications for new Level II files: `arn:aws:sns:us-east-1:684042711724:NewNEXRADLevel2Archive` (new account number after the move).
- Key: none. License: public domain (NOAA). Credit: "NEXRAD data: NOAA, distributed by NSF Unidata and AWS Open Data".

### 15. Iowa Environmental Mesonet (IEM)

- Verified: 2026-10-26
- Status: OK
- Terms (from the IEM API description): "This service is free to use for most any legal purpose." Scalability note: "I would suggest not using these on a highly trafficked website, nor launch a AWS region of EC2 instances against me." Treat as fair use: the backend must cache and the browser should hit IEM's cache-friendly tile URLs, not dynamic APIs. Recommended credit: "Iowa Environmental Mesonet, Iowa State University".
- CORS: `*` on everything tested.
- Radar tile services (TMS-style XYZ PNG, Web Mercator):
  - Current CONUS composite: `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png` (5-minute cache). Past offsets: `nexrad-n0q-900913-m05m` through `-m55m`. Echo tops: `nexrad-eet-900913`.
  - Archived composite by time (minute modulo 5): `.../tile.py/1.0.0/ridge::USCOMP-N0Q-YYYYMMDDHHMM/{z}/{x}/{y}.png` (verified 2011-04-27 20:00 and 2026-05-20 20:00). Older N0R composites: `ridge::USCOMP-N0R-YYYYMMDDHHMM` (verified 2008-05-10). For stable, timestamped layers use the `/c/tile.py/` endpoint (14-day cache headers).
  - Single site: `ridge::TLX-N0B-0` (latest) or `ridge::TLX-N0B-YYYYMMDDHHMM` (exact scan time). Current products per site (from `https://mesonet.agron.iastate.edu/json/radar.py?operation=products&radar=TLX&start=...`): `N0B` reflectivity and `N0S` storm-relative velocity only. `ridge::TLX-N0Q-0` and `ridge::TLX-N0U-0` still return images, but `json/ridge_current.py` shows their newest scans are from 2022 to 2025, so they are STALE. `N0G` (base velocity) tiles are not offered (HTTP 503).
  - Full-CONUS georeferenced PNG archive: `https://mesonet.agron.iastate.edu/archive/data/YYYY/MM/DD/GIS/uscomp/n0q_YYYYMMDDHHMM.png` with `.wld` world file.
  - WMS: `https://mesonet.agron.iastate.edu/cgi-bin/wms/nexrad/n0q.cgi`, time-enabled `n0q-t.cgi`, `n0r-t.cgi`, RIDGE `ridge.cgi`.
  - Raw Level II mirror (recent): `https://mesonet-nexrad.agron.iastate.edu/level2/raw/KTLX/`.
- Warnings archive (VTEC):
  - Shapefile, KML, CSV or Excel download: `https://mesonet.agron.iastate.edu/cgi-bin/request/gis/watchwarn.py?year1=...&month1=...&day1=...&hour1=...&minute1=...&year2=...&...&accept=shapefile&limitps=yes&phenomena=TO` (verified zip with `.shp/.shx/.dbf/.prj/.cpg/.csv`). `accept=geojson` is rejected (HTTP 422, allowed values `shapefile|excel|csv|kml`). DBF fields include `WFO, ISSUED, EXPIRED, INIT_ISS, INIT_EXP, PHENOM, GTYPE, SIG, ETN, STATUS, NWS_UGC, AREA_KM2, UPDATED, HV_NWSLI, HV_SEV, HV_CAUSE, HV_REC, EMERGENC, POLY_BEG, POLY_END, WINDTAG, HAILTAG, TORNTAG, DAMAGTAG, PROD_ID, FCSTER, VTEC_YR`.
  - GeoJSON storm-based warnings over an interval: `https://mesonet.agron.iastate.edu/api/1/vtec/sbw_interval.geojson?begints=2026-10-26T00:00Z&endts=2026-10-26T12:00Z&ph=TO` (verified; properties include `ph_sig`, `wfo`, `eventid`, `status`, `utc_issue`, `utc_expire`, `utc_polygon_begin`, `utc_polygon_end`, `product_id`, `nws_color`).
  - GeoJSON warnings valid at a time, with impact tags: `https://mesonet.agron.iastate.edu/geojson/sbw.geojson?ts=2026-10-26T04:30Z` (properties include `is_emergency`, `is_pds`, `tornadotag`, `damagetag`, `windtag`, `hailtag`, `floodtag_damage`, `max_is_pds`, `max_is_emergency`).
  - County and zone based products: `https://mesonet.agron.iastate.edu/api/1/vtec/county_zone.geojson?valid=...`.
  - SPC watches: outlines `https://mesonet.agron.iastate.edu/api/1/spc_watch_outline.geojson?valid=...`; list with `is_pds`: `https://mesonet.agron.iastate.edu/json/watches.py?year=2026`.
  - SPC outlooks by date and cycle: `https://mesonet.agron.iastate.edu/api/1/nws/spc_outlook.geojson?day=1&valid=YYYY-MM-DD&cycle=...`.
  - Text products: `https://mesonet.agron.iastate.edu/api/1/nwstext/{product_id}`.
- API docs: `https://mesonet.agron.iastate.edu/api/1/docs`, OpenAPI at `https://mesonet.agron.iastate.edu/api/1/openapi.json`.
- Coverage: VTEC warnings from about 2002 (storm-based polygons from 2007); radar composites from the 1990s (N0R) and 2010 onward (N0Q).

### 16. NOAA MRMS (Multi-Radar Multi-Sensor), including rotation tracks

- Verified: 2026-10-26
- Status: OK. The NCEP server path moved: `https://mrms.ncep.noaa.gov/data/...` now 301-redirects to the same path without `/data` (for example `https://mrms.ncep.noaa.gov/2D/RotationTrack60min/`).
- AWS bucket: `noaa-mrms-pds` (CORS `*`, anonymous). Key pattern: `CONUS/{Product}_{Level}/{YYYYMMDD}/MRMS_{Product}_{Level}_{YYYYMMDD-HHMMSS}.grib2.gz`, for example `CONUS/RotationTrack60min_00.50/20261026/MRMS_RotationTrack60min_00.50_20261026-000000.grib2.gz` (about 170 KB). Archive starts 2020-10-14. Top-level prefixes: `ALASKA/`, `ANC/`, `CARIB/`, `CONUS/`, `CONUS_5KM/`, `ConvectProb/`, `GUAM/`, `HAWAII/`, `ProbSevere/`.
- Rotation and severe products present under `CONUS/`: `RotationTrack30min`, `RotationTrack60min`, `RotationTrack120min`, `RotationTrack240min`, `RotationTrack360min`, `RotationTrack1440min` (low-level 0-2 km), `RotationTrackML30min` to `RotationTrackML1440min` (mid-level 3-6 km), `MergedAzShear_0-2kmAGL`, `MergedAzShear_3-6kmAGL`, `MESH` and `MESH_Max_{30,60,120,240,360,1440}min`, `MergedReflectivityAtLowestAltitude`, `ReflectivityAtLowestAltitude`, `PrecipRate`, `MultiSensor_QPE_*`, `SeamlessHSR`, `LightningProbabilityNext30min/60min`.
- NCEP real-time server: `https://mrms.ncep.noaa.gov/2D/{Product}/` with dated files plus `{Product}_latest.grib2.gz`. CORS none. Also `https://mrms.ncep.noaa.gov/ProbSevere/PROBSEVERE/MRMS_PROBSEVERE_YYYYMMDD_HHMMSS.json` (ProbSevere storm objects, JSON) and `RIDGEII/`.
- Format: GRIB2, gzip. Needs backend decoding (eccodes, wgrib2, or a Node GRIB2 library) and colorizing into tiles. Grid is 0.01 degree CONUS (7000 x 3500).
- Cadence: rotation tracks and MESH every 2 minutes.
- Key: none. License: public domain (NOAA/NSSL). Credit: "MRMS: NOAA NSSL and NCEP".

### 17. Open-Meteo

- Verified: 2026-10-26
- Status: OK
- Endpoint: `https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&hourly=...` (and model-specific `.../v1/gfs`, `&models=ncep_hrrr_conus`, `gfs_seamless`). CORS `*`. JSON.
- Convective variables verified in a live call: `cape`, `lifted_index`, `convective_inhibition`, `boundary_layer_height`, `freezing_level_height`.
- Pressure-level variables verified: `wind_speed_850hPa`, `wind_direction_850hPa`, `wind_speed_500hPa`, `wind_direction_500hPa`, `wind_speed_250hPa`, `temperature_850hPa` (pattern `{variable}_{level}hPa`, levels 1000 to 30 hPa; also `relative_humidity`, `dew_point`, `geopotential_height`, `cloud_cover`, `vertical_velocity`).
- Not available: `storm_relative_helicity` returns HTTP 400 (invalid variable). No SRH, bulk shear, STP or LCL variables exist. Shear can be approximated client-side from pressure-level winds; SRH and STP need GRIB data (section 18).
- Rate limits (free tier, per IP and per application): 600 per minute, 5,000 per hour, 10,000 per day, 300,000 per month. Open-Meteo "may block applications and IP addresses that misuse the service without prior notice".
- Terms: free API is NON-COMMERCIAL only. Commercial examples given by Open-Meteo: "sites or apps with subscriptions or ads". Commercial use requires a paid plan (Standard, Professional, Enterprise) with an API key.
- License and attribution: data is CC BY 4.0. "You must include a link next to any location Open-Meteo data are displayed", example text "Weather data by Open-Meteo.com" linked to `https://open-meteo.com/`.
- Architecture impact: if the backend proxies Open-Meteo, every user shares the backend's 10,000 per day. Either call from the browser (CORS allows it) or cache by rounded lat/lon and model run.

### 18. NOAA GFS and HRRR (AWS and NOMADS)

- Verified: 2026-10-26
- Status: OK
- AWS buckets (CORS `*`, HTTP Range supported, verified `206 Partial Content`):
  - GFS: `noaa-gfs-bdp-pds`, `gfs.YYYYMMDD/HH/atmos/gfs.tHHz.pgrb2.0p25.fFFF` plus `.idx` (archive from 2021-01-01 in this bucket).
  - HRRR: `noaa-hrrr-bdp-pds`, `hrrr.YYYYMMDD/conus/hrrr.tHHz.wrfsfcfFF.grib2` plus `.idx` (archive from 2014-07-30; also `wrfprsf`, `wrfnatf`, `wrfsubhf`).
  - Use the `.idx` byte offsets with HTTP Range to fetch single fields (a HRRR `HLCY 0-1 km` field is about 2 MB instead of the 155 MB file).
- NOMADS grib filter (verified HTTP 200 GRIB2): `https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?dir=%2Fgfs.YYYYMMDD%2FHH%2Fatmos&file=gfs.tHHz.pgrb2.0p25.fFFF&var_CAPE=on&lev_surface=on&subregion=&toplat=..&leftlon=..&rightlon=..&bottomlat=..` and `filter_hrrr_2d.pl?dir=%2Fhrrr.YYYYMMDD%2Fconus&file=hrrr.tHHz.wrfsfcfFF.grib2&var_HLCY=on&lev_1000-0_m_above_ground=on`. CORS none. Usage policy limits each user to 120 hits per minute (NWS SCN 21-32). Retention is short: GFS about 10 days (2026-10-16 returned 404), HRRR about 1 to 2 days (2026-10-24 12z returned 404).
- HRRR fields present in `wrfsfcf01.grib2.idx` (verified): `CAPE:surface`, `CAPE:90-0 mb above ground` (MLCAPE), `CAPE:180-0 mb above ground`, `CAPE:255-0 mb above ground` (MUCAPE), `CAPE:0-3000 m above ground`, matching `CIN` levels, `HLCY:1000-0 m above ground` (SRH 0-1 km), `HLCY:3000-0 m above ground`, `VUCSH`/`VVCSH:0-1000 m above ground` and `0-6000 m above ground` (bulk shear components), `USTM`/`VSTM:0-6000 m above ground` (storm motion), `HGT:level of adiabatic condensation from sfc` (LCL), `HGT:level of free convection`, `LFTX`, `4LFTX`, `PWAT`, `REFC`, `MXUPHL` (updraft helicity 2-5 km, 0-2 km, 0-3 km), `RELV` (relative vorticity 0-1 km, 0-2 km), `LTNG`.
- GFS 0.25 degree fields (verified `pgrb2.0p25.f006.idx`): `CAPE` and `CIN` at surface, 90-0 mb, 180-0 mb, 255-0 mb; `HLCY:3000-0 m above ground` only (no 0-1 km SRH); `USTM:6000-0 m above ground`; `LFTX`, `4LFTX`, `PWAT`, `HPBL`. No bulk shear fields and no LCL field; compute shear from 10 m and pressure-level winds and LCL from 2 m temperature and dew point. The secondary `pgrb2b` file has no SRH or shear either.
- STP: not a native field in either model. Compute in the backend. SPC's fixed-layer form is STP = (SBCAPE/1500) x ((2000 - SBLCL)/1000) x (SRH01/150) x (BWD06/20), with the usual caps (LCL term 1 below 1000 m and 0 above 2000 m; shear term 0 below 12.5 m/s and capped at 1.5 above 30 m/s). HRRR has every input (`CAPE:surface`, LCL height, `HLCY:1000-0 m`, `VUCSH`/`VVCSH:0-6000 m`). GFS has no 0-1 km SRH or shear fields, so STP from GFS would need SRH and shear derived from interpolated winds; prefer HRRR over CONUS.
- Format: GRIB2, needs eccodes, wgrib2, or a GRIB2 library on the backend, then rasterizing to tiles. Heavy processing.
- Key: none. License: public domain (NOAA). Credit: "Model data: NOAA NCEP (GFS, HRRR) via NOAA Open Data Dissemination".

---

## Historical sources

### 19. USGS earthquake catalog (historical queries)

- Verified: 2026-10-26. Same service as section 2.
- Limit: 20,000 events per query. Use `/count` to plan, `orderby=time-asc` with `offset` for paging, or split by year. Pre-aggregate on the backend for long periods.
- Recommended: build static yearly files (GeoJSON or compact binary) for M2.5+ from 1900 at build time and serve them from the app's own storage.

### 20. NOAA IBTrACS

- Verified: 2026-10-26
- Status: OK. Version v04r01 (released June 2024; updated three times a week, Sunday, Tuesday, Thursday).
- Base URL: `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/`
  - CSV: `csv/ibtracs.ALL.list.v04r01.csv` (333 MB), `ibtracs.since1980.list.v04r01.csv`, `ibtracs.last3years.list.v04r01.csv`, `ibtracs.ACTIVE.list.v04r01.csv`, and per basin `ibtracs.{NA,EP,WP,NI,SI,SP,SA}.list.v04r01.csv`.
  - Shapefiles: `shapefile/IBTrACS.{ALL,ACTIVE,last3years,since1980,NA,EP,...}.list.v04r01.{lines,points}.zip`.
  - NetCDF: `netcdf/IBTrACS.{ALL,ACTIVE,NA,...}.v04r01.nc`.
- CORS: `*`. Key: none.
- CSV gotchas: the second row is a units row (skip it); missing values are blank. Key columns: `SID, SEASON, NUMBER, BASIN, SUBBASIN, NAME, ISO_TIME, NATURE, LAT, LON, WMO_WIND, WMO_PRES, WMO_AGENCY, TRACK_TYPE, DIST2LAND, LANDFALL, USA_SSHS, USA_WIND, USA_PRES, USA_R34_NE ...`, then agency-specific blocks (TOKYO, CMA, HKO, KMA, NEWDELHI, REUNION, BOM, ...).
- License: open access under the WMO data policy; for commercial use NCEI points to WMO Resolution 40. Citations: Gahtan, J., K. R. Knapp, C. J. Schreck, H. J. Diamond, J. P. Kossin, M. C. Kruk, 2024: International Best Track Archive for Climate Stewardship (IBTrACS) Project, Version 4r01. doi:10.25921/82ty-9e16. And Knapp et al., 2010, BAMS, 91, 363-376, doi:10.1175/2009BAMS2755.1. Short credit: "NOAA's International Best Track Archive for Climate Stewardship (IBTrACS) data, accessed on [date]".
- Architecture: preprocess the 333 MB CSV at build time into per-storm compact tracks.

### 21. SPC Severe Weather Database (tornadoes 1950 to present)

- Verified: 2026-10-26
- Status: OK
- Tornado file: `https://www.spc.noaa.gov/wcm/data/1950-2025_actual_tornadoes.csv` (9.0 MB, `text/csv`, CORS `*`, last modified 2026-04-24). Variant with state segments: `1950-2025_all_tornadoes.csv`. Per-year files: `https://www.spc.noaa.gov/wcm/data/2025_torn.csv`, `2025_hail.csv`, `2025_wind.csv`, and so on.
- Column names (exact header): `om,yr,mo,dy,date,time,tz,st,stf,stn,mag,inj,fat,loss,closs,slat,slon,elat,elon,len,wid,ns,sn,sg,f1,f2,f3,f4,fc,edat,etime`. Meanings: `om` tornado number, `mag` F/EF rating (`-9` unknown), `slat/slon/elat/elon` start and end (end `0.0` when missing), `len` miles, `wid` yards, `ns/sn/sg` segment flags, `f1` to `f4` county FIPS, `fc` rating-modified flag. Full description: `https://www.spc.noaa.gov/wcm/data/SPC_severe_database_description.pdf`.
- Shapefiles (SVRGIS): `https://www.spc.noaa.gov/gis/svrgis/zipped/1950-2025-torn-aspath.zip` (5.0 MB, tracks), `1950-2025-torn-initpoint.zip`, and hail and wind equivalents from 1955.
- Gotcha: the file name changes every spring when a new year is added (next will be `1950-2026_actual_tornadoes.csv`). Discover it by scraping links on `https://www.spc.noaa.gov/wcm/` rather than hard-coding. The current year is missing until then; use NOAA DAT (section 22) and IEM LSRs for recent events.
- License: public domain. Credit: "Tornado data: NOAA Storm Prediction Center Severe Weather Database".

### 22. NOAA NWS Damage Assessment Toolkit (DAT)

- Verified: 2026-10-26
- Status: OK (public ArcGIS service, no login)
- Service: `https://services.dat.noaa.gov/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/FeatureServer` (also `MapServer`). Layers: `0` Damage Points, `1` Damage Lines (tornado tracks), `2` Damage Polygons.
- Query example: `.../FeatureServer/1/query?where=1%3D1&outFields=*&resultRecordCount=1&orderByFields=stormdate%20DESC&f=geojson` (HTTP 200, `application/geo+json`). Supported formats: JSON, GeoJSON, PBF. `maxRecordCount` 2,000, so page with `resultOffset`.
- Layer 1 fields: `wfo, objectid, event_id, stormdate, starttime, endtime, startlat, startlon, endlat, endlon, length, width, injuries, fatalities, efscale, efnum, qc, maxwind, globalid, cropdamage, propdamage, edit_time, created_date, last_edited_date, comments`. 13,005 tracks at verification; newest `stormdate` 2026-10-22. Some older entries have null `stormdate` (use `starttime`).
- CORS: echoes origin. Key: none.
- Terms: NWS data, public domain, but the service states the data "is still considered preliminary. Official statistics for severe weather events can be found in the Storm Data" publication. Show that caveat. Credit: "Damage surveys: NOAA NWS Damage Assessment Toolkit (preliminary)".

### 23. Iowa Environmental Mesonet warnings archive

- Verified: 2026-10-26. Details are in section 15 (VTEC shapefile downloads, `sbw_interval.geojson`, `sbw.geojson?ts=` with `is_pds` and `is_emergency`, watch outlines, `watches.py`).
- Use for: historical tornado, severe thunderstorm and flash flood warning polygons; PDS and emergency flags; SPC watch outlines.

### 24. Northern Tornadoes Project (Western University, Canada)

- Verified: 2026-10-26
- Status: OK
- Open data portal: `https://ntpopendata-westernu.opendata.arcgis.com/` (ArcGIS Hub; search API `.../api/search/v1/collections/dataset/items?q=...`, rate header `X-RateLimit-Limit-PORTAL_SEARCH_THROTTLER: 10`). Dashboard: `https://westernu.maps.arcgis.com/apps/dashboards/19460b79cf24493680e5792f5247f46d`.
- Main tracks service: "Damage Tracks (Open Data)" `https://services.arcgis.com/rGKxabTU9mcXMw7k/arcgis/rest/services/Damage_Locations_(Open_Data)/FeatureServer` with layers `1` Downburst Worst Damage Point, `2` Tornado Worst Damage Point, `3` Tornado Damage Centreline and Start/End Points, `4` Downburst Extent. Layer 3: 225 features, fields `OBJECTID, Id, Event_Name, Date_, Start_X, Start_Y, End_X, End_Y, GlobalID, EventSummaryLink`. GeoJSON via `query?...&f=geojson`. CORS `*`. `maxRecordCount` 2,000.
- Event attributes (rating, etc.): "NTP - Event Summaries stakeholder" `https://services.arcgis.com/rGKxabTU9mcXMw7k/arcgis/rest/services/NTP_Event_Summaries_stakeholder/FeatureServer`. Per-event survey routes, drone photos and orthomosaics are separate items.
- License: every item checked states "This work is licensed under a Creative Commons Attribution-NonCommercial 4.0 International License." NTP home page: "Non-commercial use of the data is permitted and encouraged. For commercial use, please contact us at ntp@uwo.ca." NON-COMMERCIAL.
- Attribution: "Data: Northern Tornadoes Project, Western University (CC BY-NC 4.0)". Known data quirk (NTP how-to): the first date/time column is wrong; use the local or UTC time fields.
- Coverage: Canada, 2017 onward (plus some historical reanalysis).

### 25. European Severe Weather Database (ESWD, ESSL)

- Verified: 2026-10-26 (terms only; no data requested)
- Status: RESTRICTED. Not usable for Terra Watch as planned.
- Access: no open API. Data is provided to "selected Users" who sign the "ESWD User Agreement for non-commercial use" (version 17 April 2026) and describe the specific project. Organisations otherwise pay a size-based fee or become ESSL institutional supporting members.
- Key clauses (verbatim from the agreement): "The User may not use ESWD data commercially." "The User may not publish raw ESWD data." "The User may not transmit any raw ESWD data to another party." Derived works may be shown "in a scientific context" with the source line "Source: European Severe Weather Database, ESSL (eswd.eu)", and "The User must ensure that it is not possible that any third party can recreate the original data from the derived product". Violations carry a penalty of "€ 60,000, 2) five times the annual fee for an Institutional Supporting Member, or 3) the amount of actual damages caused to ESSL, whichever is higher."
- Implication: plotting ESWD reports as points on a public globe is publishing raw data. Skip ESWD unless ESSL grants a written exception (the agreement allows exceptions "only provided a priori and in writing"). Contact: `eswd@essl.org`.
- Alternative for Europe: none equivalent and open. GDACS and EONET cover large events only.

### 26. NOAA NCEI Natural Hazards (HazEL API)

- Verified: 2026-10-26
- Status: OK
- Base: `https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/`
  - Significant earthquakes: `earthquakes?minYear=2025&itemsPerPage=200` (6,697 events total; 63 since 2025)
  - Tsunami events: `tsunamis/events?...`
  - Tsunami runups: `tsunamis/runups?...` (35,129 records)
  - Significant volcanic eruptions: `volcanoes?...`
  - Volcano locations: `volcanolocs?...` (1,609)
- Format: JSON `{"items":[...],"page":1,"totalPages":..,"itemsPerPage":..,"totalItems":..}`. Fields include `year, month, day, hour, minute, second, locationName, country, latitude, longitude, eqMagnitude, eqDepth, deaths, injuries, damageMillionsDollars, housesDestroyed` and cross-links (`tsunamiEventId`, `earthquakeEventId`, `volcanoLocationId`).
- Limit: `itemsPerPage` must be 200 or less (`{"formErrors":{"itemsPerPage":["must be less than or equal to 200"]}}`).
- CORS: `*`. Key: none.
- License: public domain. Citations (DOIs resolve to NOAA metadata): earthquakes "NCEI/WDS Global Significant Earthquake Database" doi:10.7289/V5TD9V7K; tsunamis "NCEI/WDS Global Historical Tsunami Database" doi:10.7289/V5PN93H7; volcanoes "NCEI/WDS Global Significant Volcanic Eruptions Database" doi:10.7289/V5JW8BSH. Credit line: "NOAA National Centers for Environmental Information (NCEI)".
- Coverage: 2150 BC to present for significant earthquakes and tsunamis.

### 27. Smithsonian Global Volcanism Program (GVP)

- Verified: 2026-10-26
- Status: OK (WFS), website blocks scripted fetches
- GeoServer WFS: `https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes&outputFormat=application/json` (verified GeoJSON; 1,214 Holocene volcanoes). Other layers: `GVP-VOTW:Smithsonian_VOTW_Holocene_Eruptions` (11,089 eruptions), `Smithsonian_VOTW_Pleistocene_Volcanoes`, `E3WebApp_Eruptions1960`, `E3WebApp_Emissions`, `E3WebApp_HoloceneVolcanoes`.
- Volcano properties include `Volcano_Number, Volcano_Name, Volcanic_Landform, Primary_Volcano_Type, Last_Eruption_Year, Country, Region, Subregion, Geological_Summary`. Eruption properties include `Eruption_Number, Activity_Type, ExplosivityIndexMax, StartDateYear/Month/Day, EndDateYear...`.
- CORS: none. Proxy or, better, download at build time (the data changes slowly).
- The HTML site (`volcano.si.edu`) returned HTTP 403 to automated fetches, so the citation was confirmed via search results rather than directly.
- License and terms: GVP material "is governed by the Smithsonian Terms of Use", which invite use "for personal, educational, and other non-commercial purposes". Treat as NON-COMMERCIAL unless GVP grants permission. Citation format: "Global Volcanism Program, 2025. [Database] Volcanoes of the World (v. 5.3.0; 17 Jul 2025). Distributed by Smithsonian Institution, compiled by Venzke, E. https://doi.org/10.5479/si.GVP.VOTW5-2025.5.3" (update version and date to the release actually downloaded). Short credit: "Global Volcanism Program, Smithsonian Institution" linking to `https://volcano.si.edu/`.

---

## Extra sources (base layers and reference data)

### 28. EOX Sentinel-2 cloudless WMTS

- Verified: 2026-10-26
- Status: OK
- Capabilities: `https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml`. CORS echoes origin (with `access-control-allow-credentials: true`).
- URL template (verified JPEG tiles): `https://tiles.maps.eox.at/wmts/1.0.0/{layer}/default/{TileMatrixSet}/{z}/{y}/{x}.jpg` with TileMatrixSet `g` or `GoogleMapsCompatible` for `_3857` layers and `WGS84` for 4326 layers. Matrix sets define 22 levels (3857) and 18 levels (WGS84); the 10 m source data looks sharp up to about z13 to z14.
- Layers and licenses (from the capabilities abstracts):

| Year         | 3857 layer                | 4326 layer           | License         |
| ------------ | ------------------------- | -------------------- | --------------- |
| 2016         | `s2cloudless_3857`        | `s2cloudless`        | CC BY 4.0       |
| 2017         | `s2cloudless-2017_3857`   | `s2cloudless-2017`   | CC BY 4.0       |
| 2018         | `s2cloudless-2018_3857`   | `s2cloudless-2018`   | CC BY-NC-SA 4.0 |
| 2019 to 2025 | `s2cloudless-{year}_3857` | `s2cloudless-{year}` | CC BY-NC-SA 4.0 |

- Attribution (from capabilities, fill in the year): "EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)". 2018 says "data 2017 & 2018".
- Usage limits (EOX FAQ): "We do not publish any specific numeric limits"; servers may "automatically slow down or temporarily block sudden traffic spikes". "Using the public WMS/WMTS endpoints for commercial production apps is strictly prohibited" (2018 and later); commercial apps may use the free 2016 endpoint under a fair use policy with "no uptime guarantee, rate assurance, or SLA". Commercial use of newer years needs the paid "EOX Commercial Attribution-RestrictedUse" license, an offline cache or a dedicated endpoint.
- Other EOX layers in the same service (OSM-derived `terrain-light`, `overlay`, `streets`, `osm`) require OpenStreetMap attribution as written in their abstracts.

### 29. Tectonic plate boundaries (Bird 2003, PB2002, fraxen/tectonicplates)

- Verified: 2026-10-26
- Status: OK (repository static since 2014-10-06, not archived)
- Files (GitHub raw, CORS `*`): `https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json` (226 KB), `PB2002_plates.json` (328 KB), `PB2002_orogens.json` (33 KB), `PB2002_steps.json` (10.4 MB). Shapefiles in the repo root folders.
- Boundary properties: `LAYER`, `Name` (for example `AF-AN`), `Source`, `PlateA`, `PlateB`, `Type`.
- License: Open Data Commons Attribution License v1.0 (ODC-By). README asks: "Please consider giving Hugo Ahlenius, Nordpil and Peter Bird credit". Credit line: "Plate boundaries: Bird (2003), An updated digital model of plate boundaries, G3 4(3), doi:10.1029/2001GC000252; GIS conversion by Hugo Ahlenius, Nordpil (ODC-By 1.0)".
- Recommendation: vendor the files into the app (do not hot-link GitHub raw in production).

### 30. GEM Global Active Faults Database

- Verified: 2026-10-26
- Status: OK (repository static since 2021-06-24)
- Repo: `https://github.com/GEMScienceTools/gem-global-active-faults`. GeoJSON: `https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/master/geojson/gem_active_faults_harmonized.geojson` (10.6 MB, CORS `*`) and `gem_active_faults.geojson` (12.3 MB). Also GeoPackage, shapefile, KML, GMT folders.
- License: CC BY-SA 4.0 (share-alike: any redistributed modified version of the dataset, such as simplified vector tiles offered for download, must also be CC BY-SA 4.0; commercial use is allowed).
- Citation: Styron, Richard, and Marco Pagani. "The GEM Global Active Faults Database." Earthquake Spectra (2020), doi:10.1177/8755293020944182. Credit line: "Active faults: GEM Global Active Faults Database (CC BY-SA 4.0)".
- Coverage gaps (README): parts of the Malay Archipelago, Madagascar, Canada and a few other regions.
- Recommendation: simplify and convert to vector tiles or a compact binary at build time; 10.6 MB is too large to ship raw.

### 31. GeoNames cities15000

- Verified: 2026-10-26
- Status: OK
- File: `https://download.geonames.org/export/dump/cities15000.zip` (3.36 MB, regenerated daily, last modified 2026-10-26). "all cities with a population > 15000 or capitals (ca 25.000)". Smaller and larger variants: `cities500.zip`, `cities1000.zip`, `cities5000.zip`. Supporting files: `admin1CodesASCII.txt`, `countryInfo.txt`.
- Format: tab-separated, no header. Columns: `geonameid, name, asciiname, alternatenames, latitude, longitude, feature class, feature code, country code, cc2, admin1 code, admin2 code, admin3 code, admin4 code, population, elevation, dem, timezone, modification date`.
- CORS: none. Download at build time and bundle a trimmed index for offline search.
- License: "This work is licensed under a Creative Commons Attribution 4.0 License". Credit: "Place names: GeoNames (geonames.org), CC BY 4.0".

### 32. Natural Earth (country boundaries)

- Verified: 2026-10-26
- Status: OK. Latest release v5.1.2 (2022-05-13).
- Files: `https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_0_countries.zip` (4.9 MB), `.../50m/cultural/ne_50m_admin_0_countries.zip` (0.8 MB), `110m` likewise. CORS none on naciscdn. GeoJSON mirror with CORS `*`: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson` (3.1 MB).
- License: public domain. Optional credit: "Made with Natural Earth".
- Note: Natural Earth shows de facto boundaries with its own disputed-area policy; it also ships `admin_0_countries_{iso}` point-of-view variants if a specific country's view is needed.

---

### 33. NASA GPM IMERG precipitation (through GIBS)

- Verified: 2026-10-26
- Status: OK
- Layers: `IMERG_Precipitation_Rate_30min` and `IMERG_Precipitation_Rate` in the GIBS EPSG:4326 capabilities. Same WMTS URL pattern and CORS as the other GIBS layers.
- Use: a global, satellite based precipitation layer for regions without ground radar, as the commercial safe replacement for the RainViewer mosaic.
- License: NASA open data, commercial use allowed. Credit GIBS and GPM IMERG.

### 34. Environment and Climate Change Canada GeoMet (radar)

- Verified: 2026-10-26
- Status: OK
- Endpoint: WMS `https://geo.weather.gc.ca/geomet`, layer `RADAR_1KM_RRAI` (rain rate, 1 km). A GetMap request returned a transparent 256 px PNG. CORS `*`. Capabilities list no fees and no access constraints.
- License: ECCC Data Servers End-use Licence 2.1.1: "a worldwide, royalty-free, perpetual, non-exclusive licence to use the Information, including for commercial purposes". Weather alerts must be reproduced without altering their content. Attribution to ECCC is required.

## Architecture implications

1. Backend proxy is required (no CORS) for: NHC `CurrentStorms.json` and GIS RSS, FIRMS (API and files), GDACS RSS, MRMS NCEP server, NOMADS, Smithsonian GVP WFS, GeoNames and Natural Earth CDN (build-time downloads). Everything else allows browser access, but several still belong behind a cache (below).
2. Backend cache is required even where CORS is open: NWS (User-Agent, rate limits, zone geometry), IEM (explicit request not to hammer), EONET (60 request window), Open-Meteo (shared IP quota), GDACS, SPC.
3. Per-IP quotas change where requests should originate: RainViewer (100 per IP per minute) and Open-Meteo (10,000 per day) are safer called from each viewer's browser; proxying them makes all users share one budget.
4. Heavy processing on the backend: GRIB2 decoding and tiling (MRMS, HRRR, GFS, including STP computation), NEXRAD Level II and III decoding (radial data to images), NetCDF for historical GOES, text parsing for SPC MD polygons, and zone-to-polygon resolution for NWS alerts. Plan a worker process (Python with eccodes, MetPy, Py-ART is the path of least resistance) separate from the Fastify proxy.
5. Big static files to preprocess at build time: IBTrACS ALL CSV (333 MB), SPC tornado CSV (9 MB), GEM faults (10.6 MB), FIRMS 7-day CSV (41 MB), PB2002 steps (10 MB), USGS multi-decade catalog.
6. Staleness checks: SPC `sig*` outlook files still exist but are frozen (2026-03-03); every SPC outlook needs an `EXPIRE_ISO` check. IEM RIDGE `N0Q`/`N0U` single-site tiles are frozen; use `N0B`/`N0S`. GIBS geostationary tiles older than about 90 days are 404.
7. Zoom caps the client must enforce: RainViewer z7 (placeholder image above), GIBS geostationary z6 or z7 (HTTP 400 above), GIBS SST z6 or z7.

---

## Action items for the project owner

### Keys and registrations

- NASA FIRMS MAP_KEY (free): request at `https://firms.modaps.eosdis.nasa.gov/api/map_key/` if regional or dated queries are needed. Optional: the keyless global 24h, 48h and 7d files work without it. Keep the key server-side only.
- No other free keys are needed. NWS, USGS, EONET, GDACS, NHC, SPC, IEM, GIBS, NEXRAD, MRMS, GFS, HRRR, HazEL, DAT, NTP and GVP are keyless.
- Paid and opt-in only (flagged per the $0 preference): Open-Meteo commercial plan, EOX commercial license or offline cache for 2018+ imagery. Neither is needed for a non-commercial build.
- ESWD: do not use unless ESSL grants a written exception. Requires signing a personal agreement with penalty clauses; not recommended.

### Headers to configure (backend)

- `User-Agent: TerraWatch/0.1 (contact: you@example.com)` on every outbound request (mandatory for api.weather.gov; courteous for NOMADS, IEM, SPC, NHC, GDACS). Replace the placeholder contact with a real project address before launch.
- `Accept: application/geo+json` for api.weather.gov.
- HTTP `Range` requests for HRRR and GFS fields on AWS using `.idx` offsets.
- Respect `cache-control` (USGS 60 s, NHC 300 s, SPC 120 s, NWS 5 s) and add server-side caching with polling no faster than: USGS 60 s, NWS 30 to 60 s, SPC 2 to 5 min, NHC 5 min, GDACS and EONET 5 to 10 min, FIRMS 15 to 30 min.

### Terms (decided: commercial, see "Commercial use policy" above)

For reference, how each restricted source depends on that choice:

| Source                                | If non-commercial                             | If commercial                                                                   |
| ------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| RainViewer                            | Allowed (personal and educational)            | Not allowed; switch to IEM (US) or own radar processing                         |
| Open-Meteo                            | Free tier                                     | Paid plan with API key                                                          |
| EOX Sentinel-2 cloudless 2018 to 2025 | Allowed (CC BY-NC-SA, share-alike)            | Not allowed on public endpoints; use 2016 or 2017 (CC BY) or buy a license      |
| Northern Tornadoes Project            | Allowed (CC BY-NC 4.0)                        | Contact ntp@uwo.ca                                                              |
| Smithsonian GVP                       | Allowed under Smithsonian Terms of Use        | Ask GVP for permission, or use NOAA HazEL `volcanolocs` (public domain) instead |
| IBTrACS                               | Allowed                                       | Check WMO Resolution 40 caveat for some agency data                             |
| ESWD                                  | Only with signed agreement and no raw display | Paid membership; still restricted                                               |
| GEM faults                            | Allowed (CC BY-SA)                            | Allowed (CC BY-SA), share-alike for redistributed data                          |

Also decide:

- The in-app attribution panel. Required or requested credits: GIBS acknowledgment sentence, FIRMS acknowledgment, EOX attribution with year, RainViewer link, Open-Meteo link next to the data, GeoNames CC BY 4.0, GEM CC BY-SA 4.0, PB2002 ODC-By credit, NTP CC BY-NC 4.0, IBTrACS citation, GVP citation, HazEL DOIs. Public-domain sources (USGS, NOAA, NWS, SPC, NHC, Natural Earth) need no credit but should get one.
- A disclaimer for alert layers: GDACS, NWS, SPC and DAT data are informational; Terra Watch is not an official warning source (GDACS terms require that it not substitute for official alerts; DAT data is preliminary).
- Whether to build the Python worker for GRIB2 and NEXRAD decoding (needed for MRMS rotation tracks, HRRR STP and velocity), or limit Phase 3 radar to IEM tiles (reflectivity plus storm-relative velocity) to keep the backend simple.

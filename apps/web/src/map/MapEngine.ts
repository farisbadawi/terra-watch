import {
  HAZARDS,
  isAlert,
  isCyclone,
  isStormReport,
  type FiresResponse,
  type HazardEvent,
  type HazardGroup,
  type SpcOutlookResponse,
} from '@terra/shared';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import Supercluster from 'supercluster';
import type { LayerVisibility } from '../globe/GlobeEngine';
import { clusterElement, markerElement, onTap } from '../globe/markerDom';
import { alertStyle, coneStyle, pointStyle, type Mode } from '../globe/styles';
import { token } from '../globe/sprites';
import { unwrap, unwrapGeometry } from './geo';
import { hybridStyle } from './hybridStyle';
import {
  MERCATOR_MAX_LAT,
  PRECIP_RAMP,
  renderMercator,
  SNOW_RAMP,
  TEMPERATURE_RAMP,
  WIND_RAMP,
  type FieldSet,
  type Grid,
} from './fields';
import { WeatherController, type WeatherFrame } from './WeatherController';
import { rangeRings, type RadarSite } from './radar';
import { WindParticles } from './WindParticles';
import type { WeatherLayerDef } from './weatherCatalog';

export type MapBase = 'streets' | 'satellite';

/** OpenFreeMap: OpenStreetMap vector tiles, free for any use including commercial, no key. */
const STYLES = {
  // Fiord: a readable dark style (the plain dark style hides streets at city scale).
  dark: 'https://tiles.openfreemap.org/styles/fiord',
  // Liberty: the full street map, with 3D buildings, transit, and points of interest.
  light: 'https://tiles.openfreemap.org/styles/liberty',
} as const;

export interface MapView {
  lat: number;
  lon: number;
  zoom: number;
}

export type MapPick =
  | { kind: 'event'; id: string }
  | { kind: 'cluster'; group: HazardGroup; clusterId: number; lon: number; lat: number };

export interface MapEngineOptions {
  theme: 'dark' | 'light';
  view: MapView;
  onSelect: (id: string | null) => void;
  onHover: (info: { pick: MapPick; x: number; y: number } | null) => void;
  /** Padding the camera should leave for panels. */
  padding: () => { top: number; right: number; bottom: number; left: number };
  /** The camera came to rest (after a pan, zoom, or fly). */
  onMoveEnd?: (view: MapView) => void;
  /** A radar site marker was clicked. */
  onRadarSite?: (id: string) => void;
}

interface Placed {
  marker: maplibregl.Marker;
  el: HTMLElement;
  label: HTMLElement | null;
  labelWidth: number;
  priority: number;
  lngLat: [number, number];
  size: number;
}

const GROUPS: HazardGroup[] = [
  'other',
  'floods',
  'volcanoes',
  'fires',
  'storms',
  'tornadoes',
  'earthquakes',
];
const GROUP_COLOR: Record<HazardGroup, string> = {
  earthquakes: 'earthquake',
  tornadoes: 'tornado',
  fires: 'wildfire',
  storms: 'cyclone',
  volcanoes: 'volcano',
  floods: 'flood',
  other: 'other',
};

const measure = document.createElement('canvas').getContext('2d');
const labelWidth = (text: string) => {
  if (!measure) return text.length * 7 + 14;
  measure.font = "600 12px 'Inter Variable', ui-sans-serif, system-ui, sans-serif";
  return Math.ceil(measure.measureText(text).width) + 14;
};

const empty = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [] });

/**
 * The flat map: OpenStreetMap streets down to building level, with the same
 * hazard markers as the globe (DOM, clustered, labels never overlapping) and
 * warnings, cones, tracks, fires, and the SPC outlook as native map layers.
 */
export class MapEngine {
  readonly map: MapLibreMap;
  private events: HazardEvent[] = [];
  private visibility: LayerVisibility | null = null;
  private mode: Mode = 'explorer';
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private placed = new Map<string, Placed>();
  private indexes = new Map<HazardGroup, Supercluster>();
  /** Events that never cluster (strong, live, or selected), per group. */
  private solo = new Map<HazardGroup, HazardEvent[]>();
  private styleReady = false;
  private fires: FiresResponse | null = null;
  private outlook: SpcOutlookResponse | null = null;
  private theme: 'dark' | 'light';
  private base: MapBase = 'streets';
  private weather: WeatherController | null = null;
  /** Layers shown on top of (or under) the main weather layer: clouds, lightning. */
  private overlays = new Map<string, WeatherController>();
  /** Wind particles as an overlay, when the main layer is not wind itself. */
  private overlayWind: WindParticles | null = null;
  private radar: { sites: RadarSite[]; selected: string | null } | null = null;
  private radarMarkers: maplibregl.Marker[] = [];
  private weatherFrame = -1;
  private field: { def: WeatherLayerDef; fields: FieldSet; canvas: HTMLCanvasElement } | null =
    null;
  private particles: WindParticles | null = null;
  private readonly fieldCanvases = new Map<string, HTMLCanvasElement>();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    private readonly options: MapEngineOptions,
  ) {
    this.theme = options.theme;
    this.map = new maplibregl.Map({
      container,
      style: STYLES[options.theme],
      center: [options.view.lon, options.view.lat],
      zoom: options.view.zoom,
      minZoom: 1.2,
      maxZoom: 19,
      attributionControl: false,
      dragRotate: true,
      pitchWithRotate: true,
      fadeDuration: 150,
    });
    this.map.on('style.load', () => {
      this.styleReady = true;
      this.installLayers();
      this.refreshAreas();
      this.weather?.reinstall();
      for (const o of this.overlays.values()) o.reinstall();
      this.installField();
      this.restack();
      this.installRadarRings();
      this.dimFires();
    });
    this.map.on('moveend', () => {
      this.refreshMarkers();
      this.options.onMoveEnd?.(this.view());
    });
    // Some OpenFreeMap styles reference icons their sprite does not include; answer with an empty one.
    this.map.on('styleimagemissing', (e) => {
      if (!this.map.hasImage(e.id))
        this.map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });
    this.map.on('move', () => this.placeLabels());
    this.map.on('click', (e) => {
      const hit = this.map.queryRenderedFeatures(e.point, { layers: this.interactiveLayers() });
      const id = hit[0]?.properties?.id as string | undefined;
      this.options.onSelect(id ?? null);
    });
    this.map.on('mousemove', (e) => {
      const hit = this.map.queryRenderedFeatures(e.point, { layers: this.interactiveLayers() });
      this.map.getCanvas().style.cursor = hit.length ? 'pointer' : '';
    });
  }

  view(): MapView {
    const c = this.map.getCenter();
    return { lat: c.lat, lon: c.lng, zoom: this.map.getZoom() };
  }

  jumpTo(view: MapView) {
    this.map.jumpTo({ center: [view.lon, view.lat], zoom: view.zoom, bearing: 0, pitch: 0 });
  }

  resize() {
    this.map.resize();
  }

  /** Resolves when the map has drawn everything in view (or after `timeoutMs`), for a clean crossfade. */
  whenIdle(timeoutMs = 900): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        window.clearTimeout(t);
        this.map.off('idle', done);
        resolve();
      };
      const t = window.setTimeout(done, timeoutMs);
      this.map.once('idle', done);
      this.map.triggerRepaint();
    });
  }

  setTheme(theme: 'dark' | 'light') {
    if (theme === this.theme) return;
    this.theme = theme;
    if (this.base === 'streets') this.applyStyle();
  }

  /** Street map, or satellite imagery with roads and names on top. */
  setBase(base: MapBase) {
    if (base === this.base) return;
    this.base = base;
    this.applyStyle();
  }

  private applyStyle() {
    this.styleReady = false;
    if (this.base === 'streets') this.map.setStyle(STYLES[this.theme]);
    else
      void hybridStyle().then(
        (style) => !this.destroyed && this.base === 'satellite' && this.map.setStyle(style),
      );
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.rebuildIndexes();
    this.refreshAreas();
  }

  setEvents(events: HazardEvent[]) {
    this.events = events;
    this.rebuildIndexes();
    this.refreshAreas();
  }

  setVisibility(visibility: LayerVisibility) {
    this.visibility = visibility;
    this.rebuildIndexes();
    this.refreshAreas();
  }

  setFires(fires: FiresResponse | null) {
    this.fires = fires;
    this.refreshFires();
  }

  setOutlook(outlook: SpcOutlookResponse | null) {
    this.outlook = outlook;
    this.refreshOutlook();
  }

  /**
   * Radar sites (while a storm radar layer is on): a marker per radar, the
   * chosen one highlighted, with range rings around it.
   */
  setRadarSites(sites: RadarSite[] | null, selected: string | null) {
    for (const m of this.radarMarkers) m.remove();
    this.radarMarkers = [];
    this.radar = sites ? { sites, selected } : null;
    this.installRadarRings();
    if (!sites) return;
    for (const s of sites) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `tw-radar-site${s.id === selected ? ' is-selected' : ''}`;
      el.setAttribute(
        'aria-label',
        `${s.id.toUpperCase()} radar, ${s.name}${s.id === selected ? ', showing' : ''}`,
      );
      el.innerHTML = `<span class="tw-radar-dot"></span><span class="tw-radar-id">${s.id.toUpperCase()}</span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.options.onRadarSite?.(s.id);
      });
      this.radarMarkers.push(
        new maplibregl.Marker({ element: el, anchor: 'left', offset: [-6, 0] })
          .setLngLat([s.lon, s.lat])
          .addTo(this.map),
      );
    }
  }

  private installRadarRings() {
    if (!this.styleReady) return;
    const site = this.radar?.sites.find((s) => s.id === this.radar?.selected);
    const data = site ? rangeRings(site) : empty();
    const source = this.map.getSource('tw-radar-rings') as GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    this.map.addSource('tw-radar-rings', { type: 'geojson', data });
    this.map.addLayer({
      id: 'tw-radar-rings',
      type: 'line',
      source: 'tw-radar-rings',
      paint: {
        'line-color': '#ffffff',
        'line-opacity': 0.35,
        'line-width': 1,
        'line-dasharray': [2, 3],
      },
    });
  }

  /** Shows a weather layer (or none) with its frames; `frame` -1 is the newest. */
  setWeather(def: WeatherLayerDef | null, frames: WeatherFrame[]) {
    const same =
      this.weather &&
      def &&
      this.weather.def.id === def.id &&
      this.weather.def.sources.map((s) => s.tile).join() ===
        def.sources.map((s) => s.tile).join() &&
      this.weather.lastTime === (frames.at(-1)?.time ?? null);
    if (same && frames.length) return;
    this.weather?.destroy();
    this.weather =
      def && frames.length
        ? new WeatherController(this.map, def, frames, () => this.weatherBefore())
        : null;
    if (this.weather && this.styleReady) {
      this.weather.show(this.weatherFrame < 0 ? frames.length - 1 : this.weatherFrame);
      this.restack();
    }
    this.dimFires();
  }

  showWeatherFrame(frame: number) {
    this.weatherFrame = frame;
    if (!this.weather || !this.styleReady) return;
    this.weather.show(frame < 0 ? this.weather.frameCount - 1 : frame);
  }

  /**
   * Shows a model field (temperature, rain, snow, wind) for one forecast hour,
   * or none. Rendered images are kept per run and hour, so scrubbing back is instant.
   */
  setField(def: WeatherLayerDef | null, fields: FieldSet | null) {
    if (!def || def.kind !== 'field' || !fields) {
      this.field = null;
      this.removeField();
      this.particles?.destroy();
      this.particles = null;
      this.dimFires();
      return;
    }
    const key = `${def.id}:${fields.header.run}:${fields.header.hour}`;
    let canvas = this.fieldCanvases.get(key);
    if (!canvas) {
      canvas = renderField(def, fields);
      this.fieldCanvases.set(key, canvas);
      // Keep the cache small: one layer's 17 hours.
      if (this.fieldCanvases.size > 20)
        this.fieldCanvases.delete(this.fieldCanvases.keys().next().value!);
    }
    this.field = { def, fields, canvas };
    this.installField();
    this.restack();
    this.dimFires();
    const { u, v } = fields.grids;
    if (def.field === 'wind' && u && v) {
      if (this.particles) this.particles.setWind(u, v);
      else this.particles = new WindParticles(this.map, u, v, this.reducedMotion);
    } else {
      this.particles?.destroy();
      this.particles = null;
    }
  }

  private removeField() {
    if (this.map.getLayer('wx-field')) this.map.removeLayer('wx-field');
    if (this.map.getSource('wx-field')) this.map.removeSource('wx-field');
  }

  private installField() {
    if (!this.styleReady || !this.field) return;
    this.removeField();
    const m = MERCATOR_MAX_LAT;
    this.map.addSource('wx-field', {
      type: 'canvas',
      canvas: this.field.canvas,
      animate: false,
      coordinates: [
        [-180, m],
        [180, m],
        [180, -m],
        [-180, -m],
      ],
    });
    this.map.addLayer(
      {
        id: 'wx-field',
        type: 'raster',
        source: 'wx-field',
        paint: {
          'raster-opacity': this.field.def.opacity,
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
      this.weatherBefore(),
    );
  }

  /**
   * Shows an overlay raster layer (clouds, lightning) at one frame, or removes
   * it. Overlays follow the main layer's time; see MapView.
   */
  setOverlay(def: WeatherLayerDef, frames: WeatherFrame[] | null, frame: number) {
    const current = this.overlays.get(def.id);
    if (!frames?.length) {
      current?.destroy();
      this.overlays.delete(def.id);
      return;
    }
    let ctl = current;
    if (!ctl || ctl.lastTime !== (frames.at(-1)?.time ?? null)) {
      current?.destroy();
      ctl = new WeatherController(this.map, def, frames, () => this.weatherBefore());
      this.overlays.set(def.id, ctl);
    }
    if (this.styleReady) {
      ctl.show(frame < 0 ? frames.length - 1 : frame);
      this.restack();
    }
  }

  /** Wind particles over whatever else is on, from one GFS hour (or none). */
  setOverlayWind(fields: FieldSet | null) {
    const { u, v } = fields?.grids ?? {};
    // The main wind layer already draws its own particles.
    if (!u || !v || this.field?.def.field === 'wind') {
      this.overlayWind?.destroy();
      this.overlayWind = null;
      return;
    }
    if (this.overlayWind) this.overlayWind.setWind(u, v);
    else this.overlayWind = new WindParticles(this.map, u, v, this.reducedMotion);
  }

  /**
   * Fixed stacking, bottom to top: clouds, the main layer (or model field),
   * lightning, then our hazard areas and the map's labels.
   */
  private restack() {
    if (!this.styleReady) return;
    const before = this.weatherBefore();
    const ids = this.map.getStyle().layers?.map((l) => l.id) ?? [];
    const of = (prefix: string) => ids.filter((id) => id.startsWith(prefix));
    const main = this.weather ? of(`wx-${this.weather.def.id}-`) : [];
    const order = [
      ...of('wx-clouds-'),
      ...main,
      ...(this.map.getLayer('wx-field') ? ['wx-field'] : []),
      ...of('wx-lightning-'),
    ];
    for (const id of order) if (this.map.getLayer(id)) this.map.moveLayer(id, before);
  }

  /** Weather draws under our hazard areas and the map's labels. */
  /** Satellite fire dots step back while a weather layer is on, so the weather reads. */
  private dimFires() {
    if (!this.styleReady || !this.map.getLayer('tw-fires')) return;
    this.map.setPaintProperty(
      'tw-fires',
      'circle-opacity',
      this.weather || this.field ? 0.3 : 0.85,
    );
  }

  private weatherBefore() {
    if (this.map.getLayer('tw-outlook-fill')) return 'tw-outlook-fill';
    return this.map.getStyle().layers?.find((l) => l.type === 'symbol')?.id;
  }

  setSelected(id: string | null) {
    if (this.selectedId) this.placed.get(this.selectedId)?.el.classList.remove('is-selected');
    this.selectedId = id;
    if (id) this.placed.get(id)?.el.classList.add('is-selected');
    this.refreshMarkers();
  }

  setHighlighted(id: string | null) {
    if (this.hoveredId) this.placed.get(this.hoveredId)?.el.classList.remove('is-hover');
    this.hoveredId = id;
    if (id) this.placed.get(id)?.el.classList.add('is-hover');
    this.placeLabels();
  }

  /**
   * Brings an event into view, beside the open panels. Never zooms out: `go`
   * (list or search) zooms in to a sensible level, `center` (a marker click)
   * only slides it to the middle.
   */
  flyToEvent(event: HazardEvent, mode: 'go' | 'center' = 'go') {
    const current = this.map.getZoom();
    const target = isAlert(event) ? 8 : isCyclone(event) ? 5 : 6.5;
    const zoom = mode === 'center' ? current : Math.max(current, target);
    this.map.easeTo({
      center: event.anchor,
      zoom,
      padding: this.options.padding(),
      duration: mode === 'center' ? 650 : 1200,
      essential: true,
    });
  }

  flyTo(lat: number, lon: number, zoom: number) {
    this.map.flyTo({
      center: [lon, lat],
      zoom,
      padding: this.options.padding(),
      duration: 1400,
      essential: true,
    });
  }

  zoom(direction: 1 | -1) {
    if (direction > 0) this.map.zoomIn({ duration: 260 });
    else this.map.zoomOut({ duration: 260 });
  }

  resetNorth() {
    this.map.easeTo({ bearing: 0, pitch: 0, duration: 500 });
  }

  /** Where north points on screen, clockwise from up, for the compass. */
  cameraState(): { north: number; tilted: boolean } {
    return { north: -this.map.getBearing(), tilted: this.map.getPitch() > 1 };
  }

  destroy() {
    this.destroyed = true;
    for (const p of this.placed.values()) p.marker.remove();
    this.placed.clear();
    this.map.remove();
  }

  /* ---------------------------------------------------------------- Areas */

  private interactiveLayers() {
    return ['tw-alerts-fill', 'tw-cones-fill', 'tw-track-points'].filter((id) =>
      this.map.getLayer(id),
    );
  }

  /** Our sources and layers, added again after every style change. Inserted under the style's labels. */
  private installLayers() {
    const map = this.map;
    const firstLabel = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id;
    const add = (layer: Parameters<MapLibreMap['addLayer']>[0]) => map.addLayer(layer, firstLabel);
    for (const id of [
      'tw-outlook',
      'tw-cones',
      'tw-alerts',
      'tw-tracks',
      'tw-forecast',
      'tw-fires',
    ]) {
      if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty() });
    }
    add({
      id: 'tw-outlook-fill',
      type: 'fill',
      source: 'tw-outlook',
      paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': 0.35 },
    });
    add({
      id: 'tw-outlook-line',
      type: 'line',
      source: 'tw-outlook',
      paint: { 'line-color': ['get', 'stroke'], 'line-width': 1.5 },
    });
    add({
      id: 'tw-fires',
      type: 'circle',
      source: 'tw-fires',
      paint: {
        'circle-color': [
          'step',
          ['get', 'frp'],
          '#b8361a',
          10,
          '#e8661a',
          50,
          '#ff9a3c',
          200,
          '#ffd27a',
          800,
          '#fff2cf',
        ],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 1.6, 6, 3, 10, 5, 14, 7],
        'circle-opacity': 0.85,
        'circle-blur': 0.25,
      },
    });
    add({
      id: 'tw-cones-fill',
      type: 'fill',
      source: 'tw-cones',
      paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['get', 'fillAlpha'] },
    });
    add({
      id: 'tw-cones-line',
      type: 'line',
      source: 'tw-cones',
      paint: {
        'line-color': '#ffffff',
        'line-opacity': 0.6,
        'line-width': 1.5,
        'line-dasharray': [2, 2],
      },
    });
    add({
      id: 'tw-alerts-fill',
      type: 'fill',
      source: 'tw-alerts',
      paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['get', 'fillAlpha'] },
    });
    add({
      id: 'tw-alerts-line',
      type: 'line',
      source: 'tw-alerts',
      filter: ['!', ['get', 'dashed']],
      paint: { 'line-color': ['get', 'outline'], 'line-width': ['get', 'width'] },
    });
    add({
      id: 'tw-alerts-dash',
      type: 'line',
      source: 'tw-alerts',
      filter: ['get', 'dashed'],
      paint: { 'line-color': ['get', 'outline'], 'line-width': 1.5, 'line-dasharray': [3, 2] },
    });
    add({
      id: 'tw-tracks',
      type: 'line',
      source: 'tw-tracks',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['get', 'forecast'], '#ffffff', ['get', 'color']],
        'line-opacity': ['case', ['get', 'forecast'], 0.85, 0.8],
        'line-width': 2,
        'line-dasharray': ['case', ['get', 'forecast'], ['literal', [2, 2]], ['literal', [1, 0]]],
      },
    });
    add({
      id: 'tw-track-points',
      type: 'circle',
      source: 'tw-forecast',
      paint: {
        'circle-radius': 4,
        'circle-color': '#f5f6f8',
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 1.5,
      },
    });
  }

  private setData(id: string, data: GeoJSON.FeatureCollection) {
    if (!this.styleReady) return;
    (this.map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  }

  private shows(e: HazardEvent): boolean {
    const v = this.visibility;
    if (!v) return true;
    if (!v.groups[HAZARDS[e.hazardType].group]) return false;
    if (isAlert(e)) return e.details.alertType === 'warning' ? v.warnings : v.watches;
    if (isStormReport(e)) return v.stormReports;
    return true;
  }

  private refreshAreas() {
    if (!this.styleReady) return;
    const alerts: GeoJSON.Feature[] = [];
    const cones: GeoJSON.Feature[] = [];
    const tracks: GeoJSON.Feature[] = [];
    const forecast: GeoJSON.Feature[] = [];
    const cyclone = token('--globe-hazard-cyclone', '#3bf0fc');
    for (const e of this.events) {
      if (!this.shows(e)) continue;
      if (isAlert(e)) {
        const s = alertStyle(e, this.mode);
        alerts.push({
          type: 'Feature',
          geometry: e.geometry as GeoJSON.Geometry,
          properties: {
            id: e.id,
            fill: s.fill,
            fillAlpha: s.fillAlpha,
            outline: s.outline,
            width: Math.min(4, s.outlineWidth / 1.5),
            dashed: !!s.dashed,
          },
        });
      } else if (isCyclone(e)) {
        const d = e.details;
        if (d.cone) {
          const s = coneStyle();
          cones.push({
            type: 'Feature',
            geometry: unwrapGeometry(d.cone as GeoJSON.Geometry),
            properties: { id: e.id, fill: s.fill, fillAlpha: s.fillAlpha },
          });
        }
        // Unwrapped around the storm's own position, so its marker and its track line up.
        const anchor = [e.anchor[0], e.anchor[1]];
        const past = unwrap(
          [...d.pastTrack.map((p) => [p.lon, p.lat]), anchor].reverse(),
        ).reverse();
        const future = unwrap([anchor, ...d.forecast.map((p) => [p.lon, p.lat])]);
        if (past.length > 1)
          tracks.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: past },
            properties: { id: e.id, forecast: false, color: cyclone },
          });
        if (future.length > 1)
          tracks.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: future },
            properties: { id: e.id, forecast: true, color: cyclone },
          });
        for (const p of future.slice(1))
          forecast.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: p },
            properties: { id: e.id, color: cyclone },
          });
      }
    }
    // Watches first so warnings draw on top.
    alerts.sort((a, b) => Number(!a.properties?.dashed) - Number(!b.properties?.dashed));
    this.setData('tw-alerts', { type: 'FeatureCollection', features: alerts });
    this.setData('tw-cones', { type: 'FeatureCollection', features: cones });
    this.setData('tw-tracks', { type: 'FeatureCollection', features: tracks });
    this.setData('tw-forecast', { type: 'FeatureCollection', features: forecast });
    this.refreshFires();
    this.refreshOutlook();
  }

  private refreshFires() {
    const f = this.fires;
    const on = !this.visibility || (this.visibility.groups.fires && this.visibility.detections);
    if (!f || !on) return this.setData('tw-fires', empty());
    const features: GeoJSON.Feature[] = [];
    for (let i = 0; i < f.count; i++) {
      const n = f.n[i] ?? 1;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [f.lon[i]!, f.lat[i]!] },
        properties: { frp: (f.frp[i] ?? 0) / (f.cellDeg > 0 ? Math.max(1, n) : 1) },
      });
    }
    this.setData('tw-fires', { type: 'FeatureCollection', features });
  }

  private refreshOutlook() {
    const o = this.outlook;
    if (!o || !this.visibility?.outlook) return this.setData('tw-outlook', empty());
    this.setData('tw-outlook', {
      type: 'FeatureCollection',
      features: o.categorical.map((f) => ({
        type: 'Feature',
        geometry: f.geometry as GeoJSON.Geometry,
        properties: { fill: f.fill, stroke: f.stroke },
      })),
    });
  }

  /* -------------------------------------------------------------- Markers */

  private rebuildIndexes() {
    this.indexes.clear();
    this.solo.clear();
    const now = Date.now();
    for (const group of GROUPS) {
      const events = this.events.filter(
        (e) => !isAlert(e) && HAZARDS[e.hazardType].group === group && this.shows(e),
      );
      const clusterable: HazardEvent[] = [];
      const solo: HazardEvent[] = [];
      for (const e of events)
        (pointStyle(e, now, this.mode).clusterable && e.id !== this.selectedId
          ? clusterable
          : solo
        ).push(e);
      const index = new Supercluster({ radius: 40, maxZoom: 10, minPoints: 3 });
      index.load(
        clusterable.map((e) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: e.anchor as [number, number] },
          properties: { id: e.id },
        })),
      );
      this.indexes.set(group, index);
      this.solo.set(group, solo);
    }
    this.refreshMarkers(true);
  }

  /** Recomputes clusters for the view and updates markers, reusing elements that did not change. */
  private refreshMarkers(force = false) {
    if (this.destroyed) return;
    const zoom = Math.floor(this.map.getZoom());
    const b = this.map.getBounds();
    const bbox: [number, number, number, number] = [
      Math.max(-180, b.getWest() - 5),
      Math.max(-85, b.getSouth() - 5),
      Math.min(180, b.getEast() + 5),
      Math.min(85, b.getNorth() + 5),
    ];
    const byId = new Map(this.events.map((e) => [e.id, e]));
    const now = Date.now();
    const next = new Set<string>();
    for (const group of GROUPS) {
      const index = this.indexes.get(group);
      if (!index) continue;
      // Strong, live, and selected events are always on their own; the rest cluster.
      for (const event of this.solo.get(group) ?? []) {
        next.add(event.id);
        if (!this.placed.has(event.id) || force) this.placeEvent(event, now);
      }
      for (const f of index.getClusters(bbox, zoom)) {
        const props = f.properties as {
          cluster?: boolean;
          cluster_id?: number;
          point_count?: number;
          id?: string;
        };
        const [lon, lat] = f.geometry.coordinates as [number, number];
        if (props.cluster) {
          const key = `c:${group}:${zoom}:${props.cluster_id}`;
          next.add(key);
          if (!this.placed.has(key) || force)
            this.placeCluster(key, group, props.cluster_id ?? 0, props.point_count ?? 0, lon, lat);
        } else if (props.id) {
          const event = byId.get(props.id);
          if (!event) continue;
          next.add(props.id);
          if (!this.placed.has(props.id) || force) this.placeEvent(event, now);
        }
      }
    }
    for (const [key, p] of this.placed) {
      if (!next.has(key)) {
        p.marker.remove();
        this.placed.delete(key);
      }
    }
    this.placeLabels();
  }

  private placeEvent(event: HazardEvent, now: number) {
    this.placed.get(event.id)?.marker.remove();
    const style = pointStyle(event, now, this.mode);
    const el = markerElement(event, style, {
      selected: event.id === this.selectedId,
      hovered: event.id === this.hoveredId,
    });
    el.style.position = 'absolute';
    onTap(el, () => this.options.onSelect(event.id));
    el.addEventListener('pointerenter', () => {
      const p = this.map.project(event.anchor);
      this.options.onHover({ pick: { kind: 'event', id: event.id }, x: p.x, y: p.y });
    });
    el.addEventListener('pointerleave', () => this.options.onHover(null));
    const marker = new maplibregl.Marker({ element: el, anchor: 'top-left' })
      .setLngLat(event.anchor)
      .addTo(this.map);
    const label = el.querySelector<HTMLElement>('.tw-label');
    this.placed.set(event.id, {
      marker,
      el,
      label,
      labelWidth: style.label ? labelWidth(style.label) : 0,
      priority: style.labelPriority ?? event.severity * 10,
      lngLat: event.anchor,
      size: style.size,
    });
  }

  private placeCluster(
    key: string,
    group: HazardGroup,
    clusterId: number,
    count: number,
    lon: number,
    lat: number,
  ) {
    this.placed.get(key)?.marker.remove();
    const { el, size } = clusterElement(
      count,
      token(`--globe-hazard-${GROUP_COLOR[group]}`, '#c2cbda'),
    );
    el.style.position = 'absolute';
    onTap(el, () => {
      const zoom =
        this.indexes.get(group)?.getClusterExpansionZoom(clusterId) ?? this.map.getZoom() + 2;
      this.map.easeTo({ center: [lon, lat], zoom: Math.min(16, zoom + 0.5), duration: 600 });
    });
    const marker = new maplibregl.Marker({ element: el, anchor: 'top-left' })
      .setLngLat([lon, lat])
      .addTo(this.map);
    this.placed.set(key, {
      marker,
      el,
      label: null,
      labelWidth: 0,
      priority: 0,
      lngLat: [lon, lat],
      size,
    });
  }

  /** Labels never overlap: strongest first (selected and hovered win), each only where it fits. */
  private placeLabels() {
    const withLabels = [...this.placed.entries()].filter(([, p]) => p.label);
    if (!withLabels.length) return;
    const rank = ([id, p]: [string, Placed]) =>
      p.priority + (id === this.selectedId ? 2000 : id === this.hoveredId ? 1000 : 0);
    withLabels.sort((a, b) => rank(b) - rank(a));
    const boxes: Array<[number, number, number, number]> = [];
    for (const [, p] of withLabels) {
      const at = this.map.project(p.lngLat);
      const x0 = at.x + p.size / 2 + 4;
      const x1 = x0 + p.labelWidth + 4;
      const y0 = at.y - 12;
      const y1 = at.y + 12;
      const clear = boxes.every(([a0, b0, a1, b1]) => x1 < a0 || x0 > a1 || y1 < b0 || y0 > b1);
      p.label!.style.visibility = clear ? '' : 'hidden';
      if (clear) boxes.push([x0, y0, x1, y1]);
    }
  }
}

export type { StyleSpecification };

/** Wind speed in km/h from the u and v components. */
function windSpeed(u: Grid, v: Grid): Grid {
  const data = new Float32Array(u.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.hypot(u.data[i]!, v.data[i]!) * 3.6;
  return { ...u, name: 'speed', unit: 'km/h', data };
}

function renderField(def: WeatherLayerDef, fields: FieldSet): HTMLCanvasElement {
  const g = fields.grids;
  if (def.field === 'wind' && g.u && g.v) return renderMercator(windSpeed(g.u, g.v), WIND_RAMP);
  if (def.field === 't2m' && g.t2m)
    return renderMercator(g.t2m, TEMPERATURE_RAMP, (k) => k - 273.15);
  // kg m-2 s-1 is mm/s.
  if (def.field === 'prate' && g.prate)
    return renderMercator(g.prate, PRECIP_RAMP, (x) => x * 3600);
  if (def.field === 'snod' && g.snod) return renderMercator(g.snod, SNOW_RAMP, (m) => m * 100);
  return document.createElement('canvas');
}

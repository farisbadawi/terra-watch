import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  EllipsoidalOccluder,
  Ellipsoid,
  Math as CesiumMath,
  SceneTransforms,
  type Scene,
} from 'cesium';
import type { HazardEvent, PictogramId } from '@terra/shared';
import Supercluster from 'supercluster';
import { PICTOGRAMS } from '../../design/pictograms';
import { zoomForHeight } from '../camera';

/** What a pick on any point layer resolves to. */
export type PointPick =
  | { kind: 'event'; id: string }
  | { kind: 'cluster'; layer: string; clusterId: number; lon: number; lat: number; count: number };

/** How one event is drawn. */
export interface PointStyle {
  color: string;
  glyph: PictogramId;
  /** A pictogram badge, or a plain dot for minor events. */
  tier: 'badge' | 'dot';
  /** Visible diameter of the badge or dot, in CSS pixels. */
  size: number;
  /** Map label for significant events ("M7.0", "Arnab · Cat 3"). */
  label?: string;
  /** Higher labels win when two would overlap. */
  labelPriority?: number;
  clusterable: boolean;
  /** Pulses: happened in the last hour, or is ongoing right now. */
  live: boolean;
  /** A soft glow: Extreme severity. */
  severe: boolean;
  opacity: number;
  /** Spins the pictogram (cyclones): 1 counterclockwise (north), -1 clockwise (south). */
  spin?: number;
}

/** One element on screen: a marker or a cluster, with where it is this frame. */
export interface ScreenItem {
  el: HTMLElement;
  position: Cartesian3;
  kind: 'marker' | 'cluster';
  /** Visible diameter, CSS px. */
  size: number;
  /** Strong markers hold still; clusters and weaker markers move aside. */
  strong: boolean;
  priority: number;
  label: { el: HTMLElement; width: number; height: number; shown: boolean } | null;
  visible: boolean;
  x: number;
  y: number;
  /** Separation offset decided by the overlay pass. */
  ox: number;
  oy: number;
  last: string;
}

interface Marker {
  event: HazardEvent;
  style: PointStyle;
  position: Cartesian3;
  clustered: boolean;
  item: ScreenItem | null;
}

export interface PointLayerOptions {
  /** Identifies the layer in cluster picks. */
  name: string;
  /** The DOM layer that holds every marker element, above the globe canvas. */
  container: HTMLElement;
  style: (event: HazardEvent, now: number) => PointStyle;
  /** Color of this layer's cluster discs. */
  clusterColor: string;
  onPick: (pick: PointPick) => void;
  onHover: (pick: PointPick | null, x: number, y: number) => void;
}

/** Older events fade so the newest activity reads first. */
export function ageOpacity(ageMs: number): number {
  const hours = ageMs / 3_600_000;
  if (hours <= 24) return 1;
  const t = Math.min(1, Math.log10(hours / 24) / Math.log10(30));
  return 1 - 0.62 * t;
}

const INK = '#0b0d12';
const svgCache = new Map<string, string>();

/** A pictogram as an inline SVG string (same paths as the interface icons). */
export function pictogramSvg(id: PictogramId, color = INK): string {
  const key = `${id}:${color}`;
  const hit = svgCache.get(key);
  if (hit) return hit;
  const parts = PICTOGRAMS[id]
    .map((p) =>
      p.stroke
        ? `<path d="${p.d}" fill="none" stroke="${color}" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="${p.d}" fill="${color}"/>`,
    )
    .join('');
  const svg = `<svg viewBox="0 0 256 256" aria-hidden="true" focusable="false">${parts}</svg>`;
  svgCache.set(key, svg);
  return svg;
}

const measure =
  typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
/** Label width without touching layout: the label is 12 px semibold Inter with 7 px padding each side. */
function labelWidth(text: string): number {
  if (!measure) return text.length * 7 + 14;
  measure.font = "600 12px 'Inter Variable', ui-sans-serif, system-ui, sans-serif";
  return Math.ceil(measure.measureText(text).width) + 14;
}

/** Compact count label: "7", "48", "120", "1.2k". */
export function clusterLabel(count: number): string {
  if (count < 100) return String(count);
  if (count < 1000) return String(Math.round(count / 10) * 10);
  return `${(count / 1000).toFixed(count < 10_000 ? 1 : 0)}k`;
}

const scratchScreen = new Cartesian2();
const scratchCarto = new Cartographic();
const wrapDelta = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Hazard markers as real DOM elements over the globe: vector pictograms and
 * text that stay razor sharp at any pixel density, with CSS doing the hover,
 * pulse, and selection states. The layer clusters minor events with
 * Supercluster, culls anything behind the planet, and projects positions once
 * per frame; the engine then spaces clusters and labels across all layers and
 * the layer writes one transform per element.
 */
export class HtmlPointLayer {
  private readonly markers = new Map<string, Marker>();
  private readonly root: HTMLDivElement;
  private items: ScreenItem[] = [];
  private index: Supercluster | null = null;
  private clusterZoom = -1;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private readonly occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, Cartesian3.ZERO);
  private visible = true;

  constructor(
    private readonly scene: Scene,
    private readonly options: PointLayerOptions,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'tw-points';
    this.root.dataset.layer = options.name;
    options.container.appendChild(this.root);
  }

  get name() {
    return this.options.name;
  }

  has(id: string) {
    return this.markers.has(id);
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.root.hidden = !visible;
  }

  setEvents(events: readonly HazardEvent[], now = Date.now()) {
    this.markers.clear();
    for (const event of events) {
      this.markers.set(event.id, {
        event,
        style: this.options.style(event, now),
        position: Cartesian3.fromDegrees(event.anchor[0], event.anchor[1], 0),
        clustered: false,
        item: null,
      });
    }
    this.index = new Supercluster({ radius: 34, maxZoom: 7, minPoints: 3 });
    this.index.load(
      [...this.markers.values()]
        .filter((m) => m.style.clusterable)
        .map((m) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: m.event.anchor as [number, number] },
          properties: { id: m.event.id },
        })),
    );
    this.clusterZoom = -1;
  }

  position(id: string): Cartesian3 | null {
    return this.markers.get(id)?.position ?? null;
  }

  setHovered(id: string | null) {
    if (id === this.hoveredId) return;
    this.markers.get(this.hoveredId ?? '')?.item?.el.classList.remove('is-hover');
    this.hoveredId = id;
    this.markers.get(id ?? '')?.item?.el.classList.add('is-hover');
  }

  setSelected(id: string | null) {
    const previous = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    const next = id ? this.markers.get(id) : undefined;
    previous?.item?.el.classList.remove('is-selected');
    this.selectedId = id;
    next?.item?.el.classList.add('is-selected');
    // A selected minor event is pulled out of its cluster, so rebuild when either side was clusterable.
    if (previous?.style.clusterable || next?.style.clusterable) this.clusterZoom = -1;
  }

  /** The zoom level a cluster splits apart at, for camera flights. */
  expansionZoom(clusterId: number): number {
    return this.index?.getClusterExpansionZoom(clusterId) ?? 4;
  }

  /** This frame's elements, for the engine's spacing pass. */
  screenItems(): readonly ScreenItem[] {
    return this.visible ? this.items : [];
  }

  private markerElement(m: Marker): HTMLElement {
    const { style, event } = m;
    const el = document.createElement('div');
    el.className = `tw-m tw-${style.tier}`;
    if (style.live) el.classList.add('is-live');
    if (style.severe) el.classList.add('is-severe');
    if (style.spin) el.classList.add(style.spin > 0 ? 'spin-ccw' : 'spin-cw');
    if (event.id === this.selectedId) el.classList.add('is-selected');
    if (event.id === this.hoveredId) el.classList.add('is-hover');
    el.style.setProperty('--c', style.color);
    el.style.setProperty('--d', `${style.size}px`);
    if (style.opacity < 1) el.style.setProperty('--o', String(Math.max(0.55, style.opacity)));
    el.innerHTML =
      style.tier === 'badge'
        ? `<span class="tw-body"><span class="tw-disc">${pictogramSvg(style.glyph)}</span></span>`
        : `<span class="tw-body"><span class="tw-disc"></span></span>`;
    this.bind(el, { kind: 'event', id: event.id });
    return el;
  }

  private bind(el: HTMLElement, pick: PointPick) {
    // The engine forwards presses on markers to the globe canvas so drags still turn the globe, and
    // Cesium then captures the pointer, so the browser's click lands on the canvas. Detect the tap
    // here instead: a press and release that barely moved.
    el.addEventListener('pointerdown', (down) => {
      if (down.button !== 0) return;
      const up = (e: PointerEvent) => {
        window.removeEventListener('pointerup', up, true);
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 5)
          this.options.onPick(pick);
      };
      window.addEventListener('pointerup', up, true);
    });
    el.addEventListener('pointerenter', () => {
      const item = this.items.find((i) => i.el === el);
      this.options.onHover(
        pick,
        (item?.x ?? 0) + (item?.ox ?? 0),
        (item?.y ?? 0) + (item?.oy ?? 0),
      );
    });
    el.addEventListener('pointerleave', () => this.options.onHover(null, 0, 0));
  }

  /** Recomputes clusters for `zoom` and rebuilds every element, smallest first so bigger events sit on top. */
  private rebuild(zoom: number) {
    this.root.replaceChildren();
    this.items = [];
    for (const marker of this.markers.values()) {
      marker.clustered = marker.style.clusterable;
      marker.item = null;
    }
    const clusters: Array<{ lon: number; lat: number; id: number; count: number }> = [];
    for (const feature of this.index?.getClusters([-180, -90, 180, 90], zoom) ?? []) {
      const props = feature.properties as {
        cluster?: boolean;
        cluster_id?: number;
        point_count?: number;
        id?: string;
      };
      const [lon, lat] = feature.geometry.coordinates as [number, number];
      if (props.cluster)
        clusters.push({ lon, lat, id: props.cluster_id ?? -1, count: props.point_count ?? 0 });
      else if (props.id) {
        const marker = this.markers.get(props.id);
        if (marker) marker.clustered = false;
      }
    }
    const selected = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    if (selected) selected.clustered = false;

    const fragment = document.createDocumentFragment();
    for (const c of clusters) {
      const size = 20 + Math.min(12, Math.log2(c.count) * 2.4);
      const el = document.createElement('div');
      el.className = 'tw-m tw-cluster';
      el.style.setProperty('--c', this.options.clusterColor);
      el.style.setProperty('--d', `${size}px`);
      el.innerHTML = `<span class="tw-body"><span class="tw-disc">${clusterLabel(c.count)}</span></span>`;
      el.setAttribute('aria-label', `${c.count} events`);
      this.bind(el, {
        kind: 'cluster',
        layer: this.options.name,
        clusterId: c.id,
        lon: c.lon,
        lat: c.lat,
        count: c.count,
      });
      fragment.appendChild(el);
      this.items.push({
        el,
        position: Cartesian3.fromDegrees(c.lon, c.lat, 0),
        kind: 'cluster',
        size,
        strong: false,
        priority: 0,
        label: null,
        visible: false,
        x: 0,
        y: 0,
        ox: 0,
        oy: 0,
        last: '',
      });
    }
    const solo = [...this.markers.values()]
      .filter((m) => !m.clustered)
      .sort((a, b) => a.style.size - b.style.size);
    for (const m of solo) {
      const el = this.markerElement(m);
      let label: ScreenItem['label'] = null;
      if (m.style.label) {
        const span = document.createElement('span');
        span.className = 'tw-label';
        span.textContent = m.style.label;
        el.appendChild(span);
        label = { el: span, width: labelWidth(m.style.label), height: 20, shown: true };
      }
      fragment.appendChild(el);
      const item: ScreenItem = {
        el,
        position: m.position,
        kind: 'marker',
        size: m.style.size,
        strong: m.event.severity >= 2 || m.style.live || m.event.id === this.selectedId,
        priority: m.style.labelPriority ?? m.event.severity * 10,
        label,
        visible: false,
        x: 0,
        y: 0,
        ox: 0,
        oy: 0,
        last: '',
      };
      m.item = item;
      this.items.push(item);
    }
    this.root.appendChild(fragment);
  }

  /** Called every frame before render: recluster if the zoom changed, cull, and project. */
  update() {
    if (!this.visible) return;
    const camera = this.scene.camera;
    const width = this.scene.canvas.clientWidth || 1200;
    const zoom = Math.floor(zoomForHeight(camera.positionCartographic.height, width));
    if (zoom !== this.clusterZoom) {
      this.clusterZoom = zoom;
      this.rebuild(zoom);
    }
    this.occluder.cameraPosition = camera.positionWC;
    for (const item of this.items) {
      item.ox = 0;
      item.oy = 0;
      item.visible = this.occluder.isPointVisible(item.position);
      if (!item.visible) continue;
      const p = SceneTransforms.worldToWindowCoordinates(this.scene, item.position, scratchScreen);
      if (!p) {
        item.visible = false;
        continue;
      }
      item.x = p.x;
      item.y = p.y;
      if (item.label) item.label.shown = true;
    }
  }

  /** Writes this frame's positions, snapped to device pixels, touching only what changed. */
  flush(dpr: number) {
    if (!this.visible) return;
    for (const item of this.items) {
      const label = item.label ? (item.label.shown ? 1 : 0) : 2;
      if (!item.visible) {
        if (item.last !== 'hidden') {
          item.el.style.display = 'none';
          item.last = 'hidden';
        }
        continue;
      }
      const x = Math.round((item.x + item.ox) * dpr) / dpr;
      const y = Math.round((item.y + item.oy) * dpr) / dpr;
      const key = `${x},${y},${label}`;
      if (key === item.last) continue;
      if (item.last === 'hidden' || item.last === '') item.el.style.display = '';
      item.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (item.label) item.label.el.style.visibility = item.label.shown ? '' : 'hidden';
      item.last = key;
    }
  }

  /** Is a geographic position near an event, at the current cluster scale (for pulling a selection out). */
  isNear(id: string, position: Cartesian3, degrees: number): boolean {
    const m = this.markers.get(id);
    if (!m) return false;
    const c = Cartographic.fromCartesian(position, Ellipsoid.WGS84, scratchCarto);
    return (
      Math.abs(m.event.anchor[1] - CesiumMath.toDegrees(c.latitude)) < degrees &&
      Math.abs(wrapDelta(m.event.anchor[0] - CesiumMath.toDegrees(c.longitude))) < degrees
    );
  }

  destroy() {
    this.root.remove();
    this.markers.clear();
    this.items = [];
  }
}

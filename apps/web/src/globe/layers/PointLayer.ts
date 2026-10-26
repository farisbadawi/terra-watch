import {
  BillboardCollection,
  BlendOption,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  EllipsoidalOccluder,
  Ellipsoid,
  Math as CesiumMath,
  SceneTransforms,
  type Billboard,
  type Scene,
} from 'cesium';
import type { HazardEvent } from '@terra/shared';
import Supercluster from 'supercluster';
import { zoomForHeight } from '../camera';
import {
  clusterLabel,
  clusterSprite,
  glyphSprite,
  haloSprite,
  ringSprite,
  selectionSprite,
  token,
  type Glyph,
} from '../sprites';

/** What a pick on any point layer resolves to. */
export type PointPick =
  | { kind: 'event'; id: string }
  | { kind: 'cluster'; layer: string; clusterId: number; lon: number; lat: number; count: number };

/** How one event is drawn. */
export interface PointStyle {
  color: string;
  glyph: Glyph;
  /** Core size in CSS pixels. */
  size: number;
  clusterable: boolean;
  /** Pulses: happened in the last hour, or is ongoing right now. */
  live: boolean;
  /** Ripples: High or Extreme severity. */
  severe: boolean;
  opacity: number;
  /** Rotates the core (cyclones): 1 counterclockwise (north), -1 clockwise (south). */
  spin?: number;
}

interface Marker {
  event: HazardEvent;
  style: PointStyle;
  position: Cartesian3;
  clustered: boolean;
  phase: number;
  /** Billboards exist only while the marker is drawn on its own (not inside a cluster). */
  core: Billboard | null;
  halo: Billboard | null;
  rings: Billboard[];
}

export interface Cluster {
  billboard: Billboard;
  position: Cartesian3;
  size: number;
  /** Strong or live markers close enough that the disc may need to slide aside. */
  neighbors: Marker[];
}

const PULSE_PERIOD = 2600;
const RIPPLE_PERIOD = 5200;
const RIPPLE_COUNT = 3;

/** Older events fade so the newest activity reads first. */
export function ageOpacity(ageMs: number): number {
  const hours = ageMs / 3_600_000;
  if (hours <= 24) return 1;
  const t = Math.min(1, Math.log10(hours / 24) / Math.log10(30));
  return 1 - 0.62 * t;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const wrapDelta = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

const offset = new Cartesian2();
const screenA = new Cartesian2();
const screenB = new Cartesian2();
const scratchCarto = new Cartographic();

/** Reused every frame so the animation loop allocates nothing. Billboard setters copy the value. */
const scratch = new Color();
const white = (alpha: number) => Color.WHITE.withAlpha(alpha, scratch);

export interface PointLayerOptions {
  /** Identifies the layer in cluster picks. */
  name: string;
  reducedMotion: boolean;
  style: (event: HazardEvent, now: number) => PointStyle;
  /** Color of this layer's cluster discs. */
  clusterColor: string;
}

/**
 * Glowing hazard markers with live pulses, severity ripples, and clustering.
 * Everything lives in one billboard collection so the draw order is
 * guaranteed (halos, clusters, rings, cores): Cesium sorts translucent draws
 * between collections by distance, which would let a cluster disc cover a
 * strong event. The collection is rebuilt when data or the cluster zoom level
 * changes; per frame we only animate and cull.
 */
export class PointLayer {
  private readonly markers = new Map<string, Marker>();
  private readonly points: BillboardCollection;
  private readonly overlay: BillboardCollection;
  private clusters: Cluster[] = [];
  private selection: Billboard | null = null;
  private index: Supercluster | null = null;
  private clusterZoom = -1;
  private nearDegrees = 0;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private readonly occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, Cartesian3.ZERO);
  private readonly selectionColor: string;
  private visible = true;

  constructor(
    private readonly scene: Scene,
    private readonly options: PointLayerOptions,
  ) {
    this.points = scene.primitives.add(
      new BillboardCollection({ blendOption: BlendOption.TRANSLUCENT }),
    );
    this.overlay = scene.primitives.add(
      new BillboardCollection({ blendOption: BlendOption.TRANSLUCENT }),
    );
    this.selectionColor = token('--globe-selection', '#7cf5a0');
  }

  get name() {
    return this.options.name;
  }

  has(id: string) {
    return this.markers.has(id);
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.points.show = visible;
    this.overlay.show = visible;
  }

  setEvents(events: readonly HazardEvent[], now = Date.now()) {
    this.markers.clear();
    const prepared = events
      .map((event) => ({
        event,
        style: this.options.style(event, now),
        position: Cartesian3.fromDegrees(event.anchor[0], event.anchor[1], 0),
      }))
      // Small first, so larger events draw on top.
      .sort((a, b) => a.style.size - b.style.size);

    prepared.forEach((p, i) => {
      this.markers.set(p.event.id, {
        ...p,
        clustered: false,
        phase: (i * 0.618) % 1,
        core: null,
        halo: null,
        rings: [],
      });
    });

    this.index = new Supercluster({ radius: 36, maxZoom: 7, minPoints: 3 });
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
    this.updateSelection();
  }

  position(id: string): Cartesian3 | null {
    return this.markers.get(id)?.position ?? null;
  }

  setHovered(id: string | null) {
    this.hoveredId = id;
  }

  setSelected(id: string | null) {
    const previous = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    const next = id ? this.markers.get(id) : undefined;
    this.selectedId = id;
    // A selected minor event is pulled out of its cluster, so rebuild when either side was clusterable.
    if (previous?.style.clusterable || next?.style.clusterable) this.clusterZoom = -1;
    this.updateSelection();
  }

  /** The zoom level a cluster splits apart at, for camera flights. */
  expansionZoom(clusterId: number): number {
    return this.index?.getClusterExpansionZoom(clusterId) ?? 4;
  }

  private updateSelection() {
    if (this.selection) {
      this.overlay.remove(this.selection);
      this.selection = null;
    }
    const marker = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    if (!marker) return;
    const size = Math.max(22, marker.style.size * 2.8);
    this.selection = this.overlay.add({
      position: marker.position,
      image: selectionSprite(this.selectionColor),
      width: size,
      height: size,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      id: { kind: 'event', id: marker.event.id } satisfies PointPick,
    });
  }

  /** Recomputes clusters for `zoom` and rebuilds every billboard in draw order. */
  private rebuild(zoom: number) {
    this.points.removeAll();
    this.clusters = [];
    for (const marker of this.markers.values()) {
      marker.clustered = marker.style.clusterable;
      marker.core = null;
      marker.halo = null;
      marker.rings = [];
    }

    const clusterFeatures: Array<{ lon: number; lat: number; id: number; count: number }> = [];
    for (const feature of this.index?.getClusters([-180, -90, 180, 90], zoom) ?? []) {
      const props = feature.properties as {
        cluster?: boolean;
        cluster_id?: number;
        point_count?: number;
        id?: string;
      };
      const [lon, lat] = feature.geometry.coordinates as [number, number];
      if (props.cluster) {
        clusterFeatures.push({
          lon,
          lat,
          id: props.cluster_id ?? -1,
          count: props.point_count ?? 0,
        });
      } else if (props.id) {
        const marker = this.markers.get(props.id);
        if (marker) marker.clustered = false;
      }
    }

    const selected = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    if (selected) selected.clustered = false;
    const solo = [...this.markers.values()].filter((m) => !m.clustered);
    const pick = (m: Marker): PointPick => ({ kind: 'event', id: m.event.id });
    const common = { disableDepthTestDistance: Number.POSITIVE_INFINITY };

    for (const m of solo) {
      m.halo = this.points.add({
        ...common,
        position: m.position,
        image: haloSprite(m.style.color),
        width: m.style.size * 3.6,
        height: m.style.size * 3.6,
        color: white(0.75 * m.style.opacity),
        id: pick(m),
      });
    }

    // Strong and live markers outrank clusters: pair each cluster with those nearby so it can slide aside.
    const strong = solo.filter((m) => m.event.severity >= 2 || m.style.live);
    const nearDegrees = (3 * 36 * 360) / (256 * 2 ** zoom);
    this.nearDegrees = nearDegrees;
    for (const c of clusterFeatures) {
      const position = Cartesian3.fromDegrees(c.lon, c.lat, 0);
      const size = 30 + Math.min(18, Math.log2(c.count) * 3.5);
      const neighbors = strong.filter(
        (m) =>
          Math.abs(m.event.anchor[1] - c.lat) < nearDegrees &&
          Math.abs(wrapDelta(m.event.anchor[0] - c.lon)) < nearDegrees,
      );
      const billboard = this.points.add({
        ...common,
        position,
        image: clusterSprite(this.options.clusterColor, clusterLabel(c.count)),
        width: size,
        height: size,
        color: white(0.95),
        id: {
          kind: 'cluster',
          layer: this.options.name,
          clusterId: c.id,
          lon: c.lon,
          lat: c.lat,
          count: c.count,
        } satisfies PointPick,
      });
      this.clusters.push({ billboard, position, size, neighbors });
    }

    for (const m of solo) {
      const count = m.style.severe ? RIPPLE_COUNT : m.style.live ? 1 : 0;
      for (let i = 0; i < count; i++) {
        m.rings.push(
          this.points.add({
            ...common,
            position: m.position,
            image: ringSprite(m.style.color, m.style.severe ? 1 : 0.8),
            width: m.style.size * 1.8,
            height: m.style.size * 1.8,
            color: white(0),
          }),
        );
      }
    }

    for (const m of solo) {
      m.core = this.points.add({
        ...common,
        position: m.position,
        image: glyphSprite(m.style.glyph, m.style.color),
        width: m.style.size,
        height: m.style.size,
        color: white(Math.max(0.55, m.style.opacity)),
        id: pick(m),
      });
    }
  }

  /** Slides a cluster disc clear of strong or selected markers it would cover, using the current camera. */
  private clearance(cluster: Cluster, selected: Marker | undefined) {
    offset.x = 0;
    offset.y = 0;
    const screen = SceneTransforms.worldToWindowCoordinates(this.scene, cluster.position, screenA);
    const anchors =
      selected && !cluster.neighbors.includes(selected)
        ? [selected, ...cluster.neighbors]
        : cluster.neighbors;
    if (screen) {
      for (const m of anchors) {
        const other = SceneTransforms.worldToWindowCoordinates(this.scene, m.position, screenB);
        if (!other) continue;
        const need = cluster.size / 2 + m.style.size * 1.4 + 4;
        const dx = screen.x - other.x;
        const dy = screen.y - other.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= need) continue;
        const ux = dist > 0.5 ? dx / dist : Math.SQRT1_2;
        const uy = dist > 0.5 ? dy / dist : -Math.SQRT1_2;
        offset.x = ux * (need - dist);
        offset.y = uy * (need - dist);
        break;
      }
    }
    cluster.billboard.pixelOffset = offset;
  }

  private isNear(marker: Marker, position: Cartesian3): boolean {
    const c = Cartographic.fromCartesian(position, Ellipsoid.WGS84, scratchCarto);
    const lat = CesiumMath.toDegrees(c.latitude);
    const lon = CesiumMath.toDegrees(c.longitude);
    return (
      Math.abs(marker.event.anchor[1] - lat) < this.nearDegrees &&
      Math.abs(wrapDelta(marker.event.anchor[0] - lon)) < this.nearDegrees
    );
  }

  /** Clusters currently drawn, for the engine's cross layer overlap pass. */
  visibleClusters(): readonly Cluster[] {
    return this.visible ? this.clusters.filter((c) => c.billboard.show) : [];
  }

  /** Called every frame before render. */
  update(time: number) {
    if (!this.visible) return;
    const camera = this.scene.camera;
    const width = this.scene.canvas.clientWidth || 1200;
    const zoom = Math.floor(zoomForHeight(camera.positionCartographic.height, width));
    if (zoom !== this.clusterZoom) {
      this.clusterZoom = zoom;
      this.rebuild(zoom);
    }

    this.occluder.cameraPosition = camera.positionWC;
    const selected = this.selectedId ? this.markers.get(this.selectedId) : undefined;
    for (const cluster of this.clusters) {
      const visible = this.occluder.isPointVisible(cluster.position);
      cluster.billboard.show = visible;
      const nearSelected = selected != null && this.isNear(selected, cluster.position);
      if (visible && (cluster.neighbors.length || nearSelected))
        this.clearance(cluster, nearSelected ? selected : undefined);
      // Start from zero each frame so the cross layer pass in the engine never accumulates.
      else if (cluster.billboard.pixelOffset.x || cluster.billboard.pixelOffset.y)
        cluster.billboard.pixelOffset = Cartesian2.ZERO;
    }

    const motion = !this.options.reducedMotion;
    for (const marker of this.markers.values()) {
      const { core, halo, style } = marker;
      if (!core || !halo) continue;
      const onScreen = this.occluder.isPointVisible(marker.position);
      core.show = onScreen;
      halo.show = onScreen;
      for (const ring of marker.rings) ring.show = onScreen;
      if (!onScreen) continue;

      const emphasized = marker.event.id === this.hoveredId || marker.event.id === this.selectedId;
      const boost = emphasized ? 1.35 : 1;
      core.scale = boost;
      halo.scale = boost;
      if (style.spin && motion) core.rotation = (time / 1000) * 1.6 * style.spin;

      if (style.live && motion) {
        const breathe = 0.5 + 0.5 * Math.sin((time / 1400 + marker.phase) * Math.PI * 2);
        halo.color = white(0.6 + 0.35 * breathe);
      } else {
        halo.color = white((emphasized ? 1 : 0.75) * style.opacity);
      }

      marker.rings.forEach((ring, i) => {
        if (!motion) {
          ring.scale = 1.4 + i * 0.9;
          ring.color = white(0.5 / (i + 1));
          return;
        }
        const period = style.severe ? RIPPLE_PERIOD : PULSE_PERIOD;
        const ringOffset = style.severe ? i / RIPPLE_COUNT : 0;
        const t = (time / period + marker.phase + ringOffset) % 1;
        const spread = style.severe ? 3.6 : 2.6;
        ring.scale = 0.9 + spread * easeOutCubic(t);
        ring.color = white((style.severe ? 0.7 : 0.85) * (1 - t) ** 1.6);
      });
    }

    if (this.selection) {
      const marker = this.selectedId ? this.markers.get(this.selectedId) : undefined;
      const onScreen = marker ? this.occluder.isPointVisible(marker.position) : false;
      this.selection.show = onScreen;
      if (onScreen && motion) this.selection.scale = 1 + 0.06 * Math.sin((time / 900) * Math.PI);
    }
  }

  destroy() {
    this.scene.primitives.remove(this.points);
    this.scene.primitives.remove(this.overlay);
    this.markers.clear();
  }
}

import {
  Cartesian2,
  Cartesian3,
  CesiumWidget,
  ClockRange,
  ClockStep,
  Color,
  CullFace,
  DynamicAtmosphereLightingType,
  EasingFunction,
  Ellipsoid,
  EllipsoidGeometry,
  EllipsoidTerrainProvider,
  GeometryInstance,
  Ion,
  JulianDate,
  Material,
  MaterialAppearance,
  Math as CesiumMath,
  Primitive,
  SceneTransforms,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  SkyAtmosphere,
  VertexFormat,
} from 'cesium';
import {
  isAlert,
  isCyclone,
  isStormReport,
  type FiresResponse,
  type HazardEvent,
  type HazardGroup,
  type MesoscaleResponse,
  type Place,
  type SpcOutlookResponse,
} from '@terra/shared';
import {
  flightDuration,
  flyToPose,
  framedPose,
  heightForZoom,
  NO_INSETS,
  type Insets,
} from './camera';
import { createBaseImagery } from './imagery';
import { AreaLayer, type AreaItem, type AreaPick } from './layers/AreaLayer';
import { FireLayer } from './layers/FireLayer';
import { PointLayer, type PointPick } from './layers/PointLayer';
import { TrackLayer } from './layers/TrackLayer';
import { token } from './sprites';
import { alertStyle, coneStyle, groupOf, pointStyle, type Mode } from './styles';
import { createStarfield } from './starfield';

export type GlobePick = PointPick | AreaPick | { kind: 'fire'; index: number };

/** Every layer the engine can show or hide. Hazard groups gate their own alerts and reports too. */
export interface LayerVisibility {
  groups: Record<HazardGroup, boolean>;
  warnings: boolean;
  watches: boolean;
  stormReports: boolean;
  detections: boolean;
  outlook: boolean;
  mesoscale: boolean;
}

export interface ViewInfo {
  height: number;
  /** West, south, east, north in degrees, or null when the whole globe is in view. */
  bbox: [number, number, number, number] | null;
}

const POINT_GROUPS: HazardGroup[] = [
  'other',
  'floods',
  'volcanoes',
  'fires',
  'storms',
  'tornadoes',
  'earthquakes',
];
const sepScreen = new Cartesian2();
const sepOffset = new Cartesian2();

export interface HoverInfo {
  pick: GlobePick;
  x: number;
  y: number;
}

export interface GlobeEngineOptions {
  reducedMotion: boolean;
  theme: 'dark' | 'light';
  onReady?: () => void;
  onSelect?: (id: string | null) => void;
  onHover?: (hover: HoverInfo | null) => void;
  onFatal?: (error: unknown) => void;
  /** Camera settled somewhere new (debounced). */
  onViewChange?: (view: ViewInfo) => void;
  /** A click on an SPC outlook area. */
  onOutlook?: (pick: Extract<AreaPick, { kind: 'outlook' }>) => void;
}

const MIN_ZOOM_DISTANCE = 1_500;
const MAX_ZOOM_DISTANCE = 45_000_000;
const INTRO_START_HEIGHT = 48_000_000;
const REGION_HEIGHT = 13_500_000;
const R = Ellipsoid.WGS84.maximumRadius;

/** Flight range: big events and wide areas get more context. */
function rangeFor(event: HazardEvent): number {
  if (event.hazardType === 'earthquake') {
    const m = event.magnitude ?? 0;
    return m >= 7 ? 2_800_000 : m >= 6 ? 2_000_000 : 1_300_000;
  }
  if (isCyclone(event)) return 3_200_000;
  if (isAlert(event)) return event.details.alertType === 'watch' ? 1_600_000 : 450_000;
  if (isStormReport(event)) return 600_000;
  return 1_500_000;
}

/**
 * Owns the Cesium scene. React never touches Cesium directly; it calls this
 * small imperative API and receives picks and hovers through callbacks.
 */
export class GlobeEngine {
  readonly widget: CesiumWidget;
  private readonly points = new Map<HazardGroup, PointLayer>();
  private readonly alerts: AreaLayer;
  private readonly cones: AreaLayer;
  private readonly outlook: AreaLayer;
  private readonly discussions: AreaLayer;
  private readonly tracks: TrackLayer;
  private readonly fires: FireLayer;
  private events: readonly HazardEvent[] = [];
  private mode: Mode = 'explorer';
  private visibility: LayerVisibility = {
    groups: {
      earthquakes: true,
      tornadoes: true,
      fires: true,
      storms: true,
      volcanoes: true,
      floods: true,
      other: false,
    },
    warnings: true,
    watches: true,
    stormReports: true,
    detections: true,
    outlook: false,
    mesoscale: false,
  };
  private outlookData: SpcOutlookResponse | null = null;
  private mesoscaleData: MesoscaleResponse | null = null;
  private viewTimer: number | undefined;
  private readonly handler: ScreenSpaceEventHandler;
  private insets: Insets = NO_INSETS;
  private pointer: Cartesian2 | null = null;
  private pointerDirty = false;
  private hovered: string | null = null;
  private frame = 0;
  private destroyed = false;
  private readonly quality = new AdaptiveQuality();
  private readonly removeListeners: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    private options: GlobeEngineOptions,
  ) {
    Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || '';
    const credits = document.createElement('div');

    this.widget = new CesiumWidget(container, {
      baseLayer: false,
      terrainProvider: new EllipsoidTerrainProvider(),
      skyBox: createStarfield(),
      skyAtmosphere: new SkyAtmosphere(),
      scene3DOnly: true,
      shouldAnimate: true,
      creditContainer: credits,
      useBrowserRecommendedResolution: false,
      orderIndependentTranslucency: false,
      msaaSamples: 4,
      showRenderLoopErrors: false,
      contextOptions: {
        webgl: { alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false },
      },
    });

    const { scene, clock } = this.widget;
    this.widget.resolutionScale = this.quality.scale;

    // Real time sun position for day and night shading.
    clock.currentTime = JulianDate.now();
    clock.clockRange = ClockRange.UNBOUNDED;
    clock.clockStep = ClockStep.SYSTEM_CLOCK;
    clock.shouldAnimate = true;

    const globe = scene.globe;
    const imagery = createBaseImagery();
    globe.imageryLayers.add(imagery.blueMarble);
    globe.imageryLayers.add(imagery.sentinel);
    globe.imageryLayers.add(imagery.cityLights);
    globe.baseColor = Color.fromCssColorString('#0a1424');
    globe.enableLighting = true;
    globe.showGroundAtmosphere = true;
    globe.dynamicAtmosphereLighting = true;
    globe.dynamicAtmosphereLightingFromSun = true;
    // Keep a visible terminator all the way down to city scale (Cesium fades lighting out by default).
    globe.lightingFadeOutDistance = R + 40_000;
    globe.lightingFadeInDistance = R + 400_000;
    // Cesium swaps in dark ground atmosphere for the night side when the camera is far out, which
    // hides city lights. Pushing both distances beyond any camera height keeps the night imagery.
    globe.nightFadeOutDistance = 1e9;
    globe.nightFadeInDistance = 2e9;
    globe.maximumScreenSpaceError = 1.6;
    globe.tileCacheSize = 250;
    globe.showWaterEffect = false;

    scene.atmosphere.dynamicLighting = DynamicAtmosphereLightingType.SUNLIGHT;
    scene.atmosphere.brightnessShift = -0.02;
    scene.atmosphere.saturationShift = 0.05;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.perFragmentAtmosphere = true;
      scene.skyAtmosphere.atmosphereLightIntensity = 22;
      scene.skyAtmosphere.saturationShift = 0.08;
      scene.skyAtmosphere.brightnessShift = 0.02;
    }
    if (scene.moon) scene.moon.show = false;
    scene.fog.enabled = true;
    scene.highDynamicRange = false;
    scene.postProcessStages.fxaa.enabled = !scene.msaaSupported;

    const controller = scene.screenSpaceCameraController;
    controller.minimumZoomDistance = MIN_ZOOM_DISTANCE;
    controller.maximumZoomDistance = MAX_ZOOM_DISTANCE;
    controller.inertiaSpin = 0.92;
    controller.inertiaZoom = 0.82;

    scene.primitives.add(createLimbGlow());
    const reducedMotion = options.reducedMotion;
    // Draw order: areas under tracks under fires under markers.
    this.outlook = new AreaLayer(scene, { reducedMotion });
    this.discussions = new AreaLayer(scene, { reducedMotion });
    this.cones = new AreaLayer(scene, { reducedMotion });
    this.alerts = new AreaLayer(scene, { reducedMotion });
    this.tracks = new TrackLayer(scene, token('--globe-hazard-cyclone', '#3bf0fc'));
    this.fires = new FireLayer(scene);
    for (const group of POINT_GROUPS) {
      this.points.set(
        group,
        new PointLayer(scene, {
          name: group,
          reducedMotion,
          clusterColor: token(`--globe-hazard-${groupColorName(group)}`, '#c2cbda'),
          style: (event, now) => pointStyle(event, now, this.mode),
        }),
      );
    }

    this.applyTheme(options.theme);

    // Begin far out in space, looking back at the planet.
    scene.camera.setView({ destination: Cartesian3.fromDegrees(-40, 15, INTRO_START_HEIGHT) });

    this.removeListeners.push(
      scene.preUpdate.addEventListener(() => this.preUpdate()),
      scene.postRender.addEventListener(() => this.quality.sample(this.widget)),
      scene.renderError.addEventListener((_scene, error) => options.onFatal?.(error)),
    );

    this.removeListeners.push(
      scene.camera.moveEnd.addEventListener(() => {
        window.clearTimeout(this.viewTimer);
        this.viewTimer = window.setTimeout(() => this.emitView(), 350);
      }),
    );

    this.handler = new ScreenSpaceEventHandler(scene.canvas);
    this.handler.setInputAction((move: ScreenSpaceEventHandler.MotionEvent) => {
      this.pointer = Cartesian2.clone(move.endPosition, this.pointer ?? undefined);
      this.pointerDirty = true;
    }, ScreenSpaceEventType.MOUSE_MOVE);
    this.handler.setInputAction(
      (click: ScreenSpaceEventHandler.PositionedEvent) => this.handleClick(click.position),
      ScreenSpaceEventType.LEFT_CLICK,
    );

    const leave = () => {
      this.pointer = null;
      this.setHover(null);
    };
    scene.canvas.addEventListener('pointerleave', leave);
    this.removeListeners.push(() => scene.canvas.removeEventListener('pointerleave', leave));

    void this.whenTilesSettle(4000).then(() => {
      if (!this.destroyed) options.onReady?.();
    });
  }

  updateOptions(next: Partial<GlobeEngineOptions>) {
    this.options = { ...this.options, ...next };
    if (next.theme) this.applyTheme(next.theme);
  }

  setInsets(insets: Insets) {
    this.insets = insets;
  }

  /** Every live event (earthquakes included). Split across layers by kind and hazard group. */
  setEvents(events: readonly HazardEvent[]) {
    this.events = events;
    this.refresh();
  }

  setVisibility(visibility: LayerVisibility) {
    this.visibility = visibility;
    this.refresh();
    this.fires.setVisible(visibility.groups.fires && visibility.detections);
    this.refreshOutlook();
    this.refreshDiscussions();
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.refresh();
  }

  setFires(data: FiresResponse | null) {
    this.fires.setFires(data);
  }

  setOutlook(data: SpcOutlookResponse | null) {
    this.outlookData = data;
    this.refreshOutlook();
  }

  setMesoscale(data: MesoscaleResponse | null) {
    this.mesoscaleData = data;
    this.refreshDiscussions();
  }

  setSelected(id: string | null) {
    for (const layer of this.points.values()) layer.setSelected(layer.has(id ?? '') ? id : null);
  }

  /** Hover coming from the UI (the list), mirrored on the globe. */
  setHighlighted(id: string | null) {
    for (const layer of this.points.values()) layer.setHovered(id ?? this.hovered);
  }

  private refresh() {
    const v = this.visibility;
    const byGroup = new Map<HazardGroup, HazardEvent[]>(POINT_GROUPS.map((g) => [g, []]));
    const alertItems: AreaItem[] = [];
    const coneItems: AreaItem[] = [];
    const cyclones = [];
    for (const e of this.events) {
      const group = groupOf(e);
      if (!v.groups[group]) continue;
      if (isAlert(e)) {
        if (e.details.alertType === 'warning' ? !v.warnings : !v.watches) continue;
        alertItems.push({
          key: e.id,
          geometry: e.geometry as AreaItem['geometry'],
          style: alertStyle(e, this.mode),
          pick: { kind: 'event', id: e.id },
        });
        continue;
      }
      if (isStormReport(e) && !v.stormReports) continue;
      if (isCyclone(e)) {
        cyclones.push(e);
        if (e.details.cone)
          coneItems.push({
            key: `${e.id}-cone`,
            geometry: e.details.cone,
            style: coneStyle(),
            pick: { kind: 'event', id: e.id },
          });
      }
      byGroup.get(group)?.push(e);
    }
    // Watches first so warnings draw on top of them.
    alertItems.sort((a, b) => Number(!!a.style.glow) - Number(!!b.style.glow));
    this.alerts.setAreas(alertItems);
    this.cones.setAreas(coneItems);
    this.tracks.setCyclones(cyclones);
    for (const [group, layer] of this.points) {
      layer.setVisible(v.groups[group]);
      layer.setEvents(byGroup.get(group) ?? []);
    }
  }

  private refreshOutlook() {
    const o = this.outlookData;
    if (!o || !this.visibility.outlook) {
      this.outlook.setAreas([]);
      return;
    }
    const items: AreaItem[] = o.categorical.map((f) => ({
      key: `cat-${f.label}`,
      geometry: f.geometry,
      style: {
        fill: f.fill,
        fillAlpha: 0.32,
        outline: f.stroke,
        outlineAlpha: 0.95,
        outlineWidth: 2,
      },
      pick: { kind: 'outlook', label: f.label, label2: f.label2, category: 'categorical' },
    }));
    for (const f of o.cig.tornado) {
      items.push({
        key: `cig-${f.label}`,
        geometry: f.geometry,
        style: {
          fill: '#0a0c12',
          fillAlpha: 0.55,
          outline: '#0a0c12',
          outlineAlpha: 0.8,
          outlineWidth: 1.5,
          hatch: true,
        },
        pick: { kind: 'outlook', label: f.label, label2: f.label2, category: 'cig' },
      });
    }
    this.outlook.setAreas(items);
  }

  private refreshDiscussions() {
    const d = this.mesoscaleData;
    if (!d || !this.visibility.mesoscale) {
      this.discussions.setAreas([]);
      return;
    }
    this.discussions.setAreas(
      d.discussions.map((md) => ({
        key: md.id,
        geometry: md.geometry,
        style: {
          fill: '#5b8cff',
          fillAlpha: 0.06,
          outline: '#7aa2ff',
          outlineAlpha: 0.95,
          outlineWidth: 2.5,
          dashed: true,
        },
        pick: {
          kind: 'discussion',
          id: md.id,
          title: `Mesoscale Discussion ${md.number}: ${md.concerning}`,
        },
      })),
    );
  }

  private positionOf(id: string) {
    for (const layer of this.points.values()) {
      const p = layer.position(id);
      if (p) return p;
    }
    return null;
  }

  private emitView() {
    const { camera } = this.widget.scene;
    const rect = camera.computeViewRectangle(Ellipsoid.WGS84);
    const height = camera.positionCartographic.height;
    const bbox =
      rect && height < 4_000_000
        ? ([
            CesiumMath.toDegrees(rect.west),
            CesiumMath.toDegrees(rect.south),
            CesiumMath.toDegrees(rect.east),
            CesiumMath.toDegrees(rect.north),
          ] as [number, number, number, number])
        : null;
    this.options.onViewChange?.({ height, bbox });
  }

  /** Fly to a searched place; countries use their extent to choose a height. */
  flyToPlace(place: Place) {
    const { camera } = this.widget.scene;
    const height =
      place.kind === 'country' ? Math.max(900_000, (place.extentDeg ?? 8) * 160_000) : 220_000;
    const pose = framedPose(
      camera,
      Cartesian3.fromDegrees(place.lon, place.lat, 0),
      height,
      CesiumMath.toRadians(-70),
      this.insets,
      this.viewport(),
    );
    flyToPose(camera, pose, {
      duration: flightDuration(camera.position, pose.destination),
      reducedMotion: this.options.reducedMotion,
    });
  }

  /** Cinematic intro: ease in from deep space to the viewer's region. */
  playIntro(target: { lon: number; lat: number }, done?: () => void) {
    const { camera } = this.widget.scene;
    const destination = Cartesian3.fromDegrees(target.lon, target.lat, 0);
    const pose = framedPose(
      camera,
      destination,
      REGION_HEIGHT,
      -CesiumMath.PI_OVER_TWO,
      this.insets,
      this.viewport(),
    );
    if (this.options.reducedMotion) {
      flyToPose(camera, pose, {
        duration: 0,
        reducedMotion: true,
        ...(done ? { complete: done } : {}),
      });
      return;
    }
    camera.flyTo({
      destination: pose.destination,
      orientation: { direction: pose.direction, up: pose.up },
      duration: 2.2,
      maximumHeight: INTRO_START_HEIGHT,
      easingFunction: EasingFunction.QUARTIC_OUT,
      ...(done ? { complete: done } : {}),
    });
  }

  flyToEvent(event: HazardEvent) {
    const position =
      this.positionOf(event.id) ?? Cartesian3.fromDegrees(event.anchor[0], event.anchor[1], 0);
    const { camera } = this.widget.scene;
    const current = camera.positionCartographic.height;
    const target = rangeFor(event);
    const range = isAlert(event) ? target : Math.min(target, Math.max(current * 0.9, 600_000));
    const pose = framedPose(
      camera,
      position,
      range,
      CesiumMath.toRadians(-62),
      this.insets,
      this.viewport(),
    );
    flyToPose(camera, pose, {
      duration: flightDuration(camera.position, pose.destination),
      reducedMotion: this.options.reducedMotion,
    });
  }

  flyToCluster(pick: Extract<GlobePick, { kind: 'cluster' }>) {
    const zoom = this.points.get(pick.layer as HazardGroup)?.expansionZoom(pick.clusterId) ?? 5;
    const height = Math.max(250_000, heightForZoom(zoom + 0.6, this.viewport().width));
    const { camera } = this.widget.scene;
    const target = Cartesian3.fromDegrees(pick.lon, pick.lat, 0);
    const pose = framedPose(
      camera,
      target,
      height,
      -CesiumMath.PI_OVER_TWO,
      this.insets,
      this.viewport(),
    );
    flyToPose(camera, pose, {
      duration: flightDuration(camera.position, pose.destination),
      reducedMotion: this.options.reducedMotion,
    });
  }

  /** Back to the regional overview. */
  resetView(target: { lon: number; lat: number }) {
    const { camera } = this.widget.scene;
    const pose = framedPose(
      camera,
      Cartesian3.fromDegrees(target.lon, target.lat, 0),
      REGION_HEIGHT,
      -CesiumMath.PI_OVER_TWO,
      this.insets,
      this.viewport(),
    );
    flyToPose(camera, pose, { duration: 1.8, reducedMotion: this.options.reducedMotion });
  }

  zoom(direction: 1 | -1) {
    const { camera } = this.widget.scene;
    const height = camera.positionCartographic.height;
    const amount = height * 0.45;
    if (direction > 0) camera.zoomIn(amount);
    else camera.zoomOut(amount * 1.4);
  }

  /** Keyboard camera control for accessibility. */
  nudge(axis: 'left' | 'right' | 'up' | 'down') {
    const { camera } = this.widget.scene;
    const height = camera.positionCartographic.height;
    const angle = CesiumMath.toRadians(Math.min(8, Math.max(0.05, height / 1_200_000)));
    if (axis === 'left') camera.rotateRight(angle);
    if (axis === 'right') camera.rotateLeft(angle);
    if (axis === 'up') camera.rotateDown(angle);
    if (axis === 'down') camera.rotateUp(angle);
  }

  /** Screen position (CSS px) of an event, or null when it is behind the globe. Used by tests and tooltips. */
  project(id: string): { x: number; y: number } | null {
    const position = this.positionOf(id);
    if (!position) return null;
    const p = SceneTransforms.worldToWindowCoordinates(this.widget.scene, position);
    return p ? { x: p.x, y: p.y } : null;
  }

  destroy() {
    this.destroyed = true;
    for (const remove of this.removeListeners) remove();
    window.clearTimeout(this.viewTimer);
    this.handler.destroy();
    for (const layer of this.points.values()) layer.destroy();
    for (const layer of [this.alerts, this.cones, this.outlook, this.discussions]) layer.destroy();
    this.tracks.destroy();
    this.fires.destroy();
    this.widget.destroy();
  }

  private viewport() {
    const canvas = this.widget.scene.canvas;
    return {
      width: canvas.clientWidth || window.innerWidth,
      height: canvas.clientHeight || window.innerHeight,
    };
  }

  private applyTheme(theme: 'dark' | 'light') {
    const { scene } = this.widget;
    const dark = theme === 'dark';
    if (scene.skyBox) scene.skyBox.show = dark;
    if (scene.sun) scene.sun.show = dark;
    // In light mode the canvas is transparent and a pale studio sky shows through from CSS.
    scene.backgroundColor = dark ? Color.BLACK : Color.TRANSPARENT;
    if (scene.skyAtmosphere) scene.skyAtmosphere.brightnessShift = dark ? 0.02 : -0.08;
  }

  /**
   * Each layer keeps its own clusters apart from its own markers. This pass
   * keeps cluster discs from stacking on one another on screen: higher
   * priority layers (drawn last, earthquakes first) and earlier discs hold
   * still and the rest slide aside. A few dozen discs, so a pairwise check
   * per frame is cheap.
   */
  private separateClusters() {
    const placed: Array<{ x: number; y: number; r: number }> = [];
    const order = [...POINT_GROUPS].reverse();
    for (const group of order) {
      const layer = this.points.get(group);
      if (!layer) continue;
      for (const c of layer.visibleClusters()) {
        const at = SceneTransforms.worldToWindowCoordinates(
          this.widget.scene,
          c.position,
          sepScreen,
        );
        if (!at) continue;
        const off = c.billboard.pixelOffset;
        let x = at.x + off.x;
        let y = at.y + off.y;
        const r = c.size / 2;
        let moved = false;
        // Supercluster keeps a layer's own clusters apart on the map, but near the limb perspective squeezes them together too.
        for (const o of placed) {
          const need = r + o.r + 3;
          const dx = x - o.x;
          const dy = y - o.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= need) continue;
          const ux = dist > 0.5 ? dx / dist : Math.SQRT1_2;
          const uy = dist > 0.5 ? dy / dist : Math.SQRT1_2;
          x += ux * (need - dist);
          y += uy * (need - dist);
          moved = true;
        }
        if (moved) {
          sepOffset.x = x - at.x;
          sepOffset.y = y - at.y;
          c.billboard.pixelOffset = sepOffset;
        }
        placed.push({ x, y, r });
      }
    }
  }

  private preUpdate() {
    this.frame++;
    const time = performance.now();
    for (const layer of this.points.values()) layer.update(time);
    this.separateClusters();
    this.alerts.update(time);
    this.tracks.update();
    this.fires.update();
    // Picking costs a render pass, so hover is resolved at most every other frame.
    if (this.pointerDirty && this.pointer && this.frame % 2 === 0) {
      this.pointerDirty = false;
      const pick = this.pick(this.pointer);
      if (pick) this.setHover({ pick, x: this.pointer.x, y: this.pointer.y });
      else this.setHover(null);
    }
  }

  private pick(position: Cartesian2): GlobePick | null {
    const picked: unknown = this.widget.scene.pick(position, 6, 6);
    const id = (picked as { id?: unknown } | undefined)?.id;
    if (id && typeof id === 'object' && 'kind' in id) return id as GlobePick;
    return null;
  }

  private setHover(info: HoverInfo | null) {
    const id = info?.pick.kind === 'event' ? info.pick.id : null;
    this.hovered = id;
    for (const layer of this.points.values()) layer.setHovered(id);
    this.widget.scene.canvas.style.cursor = info ? 'pointer' : '';
    this.options.onHover?.(info);
  }

  private handleClick(position: Cartesian2) {
    const pick = this.pick(position);
    if (!pick) {
      this.options.onSelect?.(null);
      return;
    }
    if (pick.kind === 'cluster') this.flyToCluster(pick);
    else if (pick.kind === 'event') this.options.onSelect?.(pick.id);
    else if (pick.kind === 'outlook') this.options.onOutlook?.(pick);
    else if (pick.kind === 'discussion') {
      const md = this.mesoscaleData?.discussions.find((d) => d.id === pick.id);
      if (md) window.open(md.url, '_blank', 'noopener');
    }
  }

  private whenTilesSettle(timeoutMs: number): Promise<void> {
    const globe = this.widget.scene.globe;
    const started = performance.now();
    return new Promise((resolve) => {
      const check = () => {
        if (this.destroyed) return resolve();
        const elapsed = performance.now() - started;
        if ((globe.tilesLoaded && elapsed > 250) || elapsed > timeoutMs) resolve();
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }
}

const groupColorName = (group: HazardGroup) =>
  ({
    earthquakes: 'earthquake',
    tornadoes: 'tornado',
    fires: 'wildfire',
    storms: 'cyclone',
    volcanoes: 'volcano',
    floods: 'flood',
    other: 'other',
  })[group];

/**
 * A thin rim of light around the whole planet, night side included, so the
 * globe's edge always reads against space. Cesium's sky atmosphere only glows
 * where the sun is up.
 */
function createLimbGlow(): Primitive {
  const scale = 1.0045;
  const radii = Ellipsoid.WGS84.radii;
  return new Primitive({
    geometryInstances: new GeometryInstance({
      geometry: new EllipsoidGeometry({
        radii: new Cartesian3(radii.x * scale, radii.y * scale, radii.z * scale),
        stackPartitions: 128,
        slicePartitions: 128,
        vertexFormat: VertexFormat.POSITION_AND_NORMAL,
      }),
    }),
    appearance: new MaterialAppearance({
      material: Material.fromType('RimLighting', {
        color: new Color(0, 0, 0, 0),
        rimColor: Color.fromCssColorString(token('--globe-rim', '#5b8cff')).withAlpha(0.5),
        width: 0.22,
      }),
      translucent: true,
      faceForward: false,
      renderState: { depthMask: false, cull: { enabled: true, face: CullFace.BACK } },
    }),
    allowPicking: false,
    asynchronous: false,
  });
}

/**
 * Holds 60 fps on modest GPUs by stepping the render resolution down when
 * frames run long, and back up when there is headroom.
 */
class AdaptiveQuality {
  private static readonly STEPS = [1, 0.85, 0.7, 0.55];
  private step = 0;
  private frames = 0;
  private windowStart = performance.now();
  private goodWindows = 0;
  /** Cap at 2x device pixels; denser screens gain nothing visible beyond that. */
  private readonly cap = Math.min(2, window.devicePixelRatio || 1) / (window.devicePixelRatio || 1);

  get scale() {
    return this.cap * (AdaptiveQuality.STEPS[this.step] ?? 1);
  }

  sample(widget: CesiumWidget) {
    this.frames++;
    const now = performance.now();
    const elapsed = now - this.windowStart;
    if (elapsed < 2000) return;
    const fps = (this.frames * 1000) / elapsed;
    this.frames = 0;
    this.windowStart = now;
    if (document.hidden) return;
    if (fps < 45 && this.step < AdaptiveQuality.STEPS.length - 1) {
      this.step++;
      this.goodWindows = 0;
      widget.resolutionScale = this.scale;
    } else if (fps > 58) {
      this.goodWindows++;
      if (this.goodWindows >= 4 && this.step > 0) {
        this.step--;
        this.goodWindows = 0;
        widget.resolutionScale = this.scale;
      }
    } else {
      this.goodWindows = 0;
    }
  }
}

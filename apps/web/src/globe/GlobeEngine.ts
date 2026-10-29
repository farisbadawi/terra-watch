import type { ImageryLayer } from 'cesium';
import {
  Cartesian2,
  Cartesian3,
  Cartesian4,
  CameraEventType,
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
  KeyboardEventModifier,
  Material,
  Matrix4,
  MaterialAppearance,
  Math as CesiumMath,
  Primitive,
  SceneTransforms,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  SkyAtmosphere,
  Transforms,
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
import { closestSharpHeight, createBaseImagery } from './imagery';
import { AreaLayer, type AreaItem, type AreaPick } from './layers/AreaLayer';
import { FireLayer } from './layers/FireLayer';
import { HtmlPointLayer, type PointPick, type ScreenItem } from './layers/HtmlPointLayer';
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
/** Selected and hovered labels always win, then the layer's own priority. */
const labelRank = (item: ScreenItem) =>
  item.priority +
  (item.el.classList.contains('is-selected')
    ? 2000
    : item.el.classList.contains('is-hover')
      ? 1000
      : 0);
const northCenter = new Cartesian2();
const northTarget = new Cartesian3();
const northFrame = new Matrix4();
const northVec4 = new Cartesian4();
const northVec = new Cartesian3();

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
  /** The first time someone drags, scrolls, or pinches the globe (for the navigation hint). */
  onInteract?: () => void;
  /** Camera settled somewhere new (debounced). */
  onViewChange?: (view: ViewInfo) => void;
  /** A click on an SPC outlook area. */
  onOutlook?: (pick: Extract<AreaPick, { kind: 'outlook' }>) => void;
}

const MIN_ZOOM_DISTANCE = 2_500;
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
  private readonly points = new Map<HazardGroup, HtmlPointLayer>();
  /** DOM layer above the canvas for markers, clusters, and labels. */
  private readonly overlay: HTMLDivElement;
  private cityLights: ImageryLayer | null = null;
  private dayLayers: ImageryLayer[] = [];
  private dark = true;
  private lastNightBlend = -1;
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
  private hoverInfo: HoverInfo | null = null;
  private dragging = false;
  /** A press forwarded from a marker: the globe should not also treat it as a click on empty space. */
  private suppressNextClick = false;
  private readonly lastPickCamera = new Cartesian3();
  private lastPickAt = 0;
  /** The view the overlay was last laid out for; nothing moves, nothing is recomputed. */
  private readonly lastOverlayView = new Matrix4();
  private overlayDirty = true;
  private lastOverlaySize = 0;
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
      // 4x on standard screens; 2x on Retina, where the pixels are small enough already.
      msaaSamples: (window.devicePixelRatio || 1) >= 2 ? 2 : 4,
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
    for (const layer of imagery.usgs) globe.imageryLayers.add(layer);
    if (imagery.esri) globe.imageryLayers.add(imagery.esri);
    globe.imageryLayers.add(imagery.cityLights);
    this.cityLights = imagery.cityLights;
    this.dayLayers = [
      imagery.blueMarble,
      imagery.sentinel,
      ...imagery.usgs,
      ...(imagery.esri ? [imagery.esri] : []),
    ];
    globe.baseColor = Color.fromCssColorString('#0a1424');
    globe.enableLighting = true;
    globe.showGroundAtmosphere = true;
    globe.dynamicAtmosphereLighting = true;
    globe.dynamicAtmosphereLightingFromSun = true;
    // Day and night from space; close up, always daylight (like Google Earth), because the night
    // imagery is 500 m city lights that smear into glow at street scale. Fully lit below 1,500 km
    // altitude, the real terminator again above 4,000 km.
    globe.lightingFadeOutDistance = R + 1_500_000;
    globe.lightingFadeInDistance = R + 4_000_000;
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

    // Map conventions: drag to spin, wheel or pinch to zoom (toward the cursor), right drag,
    // middle drag, or Ctrl/Shift drag to tilt. Right drag no longer zooms, and look is off.
    const controller = scene.screenSpaceCameraController;
    controller.minimumZoomDistance = MIN_ZOOM_DISTANCE;
    controller.maximumZoomDistance = MAX_ZOOM_DISTANCE;
    controller.inertiaSpin = 0.9;
    controller.inertiaTranslate = 0.9;
    controller.inertiaZoom = 0.8;
    controller.zoomFactor = 5.5;
    controller.maximumTiltAngle = CesiumMath.toRadians(72);
    controller.enableLook = false;
    controller.rotateEventTypes = CameraEventType.LEFT_DRAG;
    controller.zoomEventTypes = [CameraEventType.WHEEL, CameraEventType.PINCH];
    controller.tiltEventTypes = [
      CameraEventType.RIGHT_DRAG,
      CameraEventType.MIDDLE_DRAG,
      CameraEventType.PINCH,
      { eventType: CameraEventType.LEFT_DRAG, modifier: KeyboardEventModifier.CTRL },
      { eventType: CameraEventType.LEFT_DRAG, modifier: KeyboardEventModifier.SHIFT },
    ];

    // The globe is a smooth ellipsoid, so the camera never needs depth buffer picks. Those read
    // pixels back from the GPU on every drag and wheel event and stall the frame.
    scene.useDepthPicking = false;
    scene.pickTranslucentDepth = false;

    scene.primitives.add(createLimbGlow());
    const reducedMotion = options.reducedMotion;
    // Draw order: areas under tracks under fires under markers.
    this.outlook = new AreaLayer(scene, { reducedMotion });
    this.discussions = new AreaLayer(scene, { reducedMotion });
    this.cones = new AreaLayer(scene, { reducedMotion });
    this.alerts = new AreaLayer(scene, { reducedMotion });
    this.overlay = document.createElement('div');
    this.overlay.className = 'tw-overlay';
    container.appendChild(this.overlay);
    this.tracks = new TrackLayer(
      scene,
      token('--globe-hazard-cyclone', '#3bf0fc'),
      this.overlay,
      (id) => this.options.onSelect?.(id),
    );
    this.fires = new FireLayer(scene);
    // Gestures that start on a marker still move the globe: forward them to the canvas.
    const forwardDown = (e: PointerEvent) => {
      this.suppressNextClick = true;
      scene.canvas.dispatchEvent(new PointerEvent('pointerdown', e));
    };
    const forwardWheel = (e: WheelEvent) => {
      e.preventDefault();
      scene.canvas.dispatchEvent(new WheelEvent('wheel', e));
    };
    const noOverlayMenu = (e: Event) => e.preventDefault();
    this.overlay.addEventListener('pointerdown', forwardDown);
    this.overlay.addEventListener('wheel', forwardWheel, { passive: false });
    this.overlay.addEventListener('contextmenu', noOverlayMenu);
    for (const group of POINT_GROUPS) {
      this.points.set(
        group,
        new HtmlPointLayer(scene, {
          name: group,
          container: this.overlay,
          clusterColor: token(`--globe-hazard-${groupColorName(group)}`, '#c2cbda'),
          style: (event, now) => pointStyle(event, now, this.mode),
          onPick: (pick) => this.onPointPick(pick),
          onHover: (pick, x, y) => this.setHover(pick ? { pick, x, y } : null),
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
    this.handler.setInputAction(
      (click: ScreenSpaceEventHandler.PositionedEvent) => this.zoomTowards(click.position),
      ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
    );

    // Grab and grabbing cursors, so the globe reads as something you can hold and turn.
    const canvas = scene.canvas;
    canvas.style.cursor = 'grab';
    const down = () => {
      this.dragging = true;
      canvas.style.cursor = 'grabbing';
      this.options.onInteract?.();
    };
    const up = () => {
      this.dragging = false;
      window.setTimeout(() => (this.suppressNextClick = false), 0);
      canvas.style.cursor = this.hoverInfo ? 'pointer' : 'grab';
    };
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    canvas.addEventListener('contextmenu', noMenu);
    canvas.addEventListener('wheel', () => this.options.onInteract?.(), { passive: true });
    this.removeListeners.push(() => {
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      canvas.removeEventListener('contextmenu', noMenu);
    });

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
    this.tracks.setDetailed(mode === 'meteorologist');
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
    this.overlayDirty = true;
    for (const layer of this.points.values()) layer.setSelected(layer.has(id ?? '') ? id : null);
  }

  /** Hover coming from the UI (the list), mirrored on the globe. */
  setHighlighted(id: string | null) {
    this.overlayDirty = true;
    for (const layer of this.points.values()) layer.setHovered(id ?? this.hovered);
  }

  private refresh() {
    this.overlayDirty = true;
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

  /**
   * Brings an event into view without surprises: the camera keeps its heading
   * and tilt, and never zooms out. `go` (from the list or search) also zooms in
   * to a sensible distance; `center` (a click on the marker) only recenters it.
   */
  flyToEvent(event: HazardEvent, mode: 'go' | 'center' = 'go') {
    const position =
      this.positionOf(event.id) ?? Cartesian3.fromDegrees(event.anchor[0], event.anchor[1], 0);
    const { camera } = this.widget.scene;
    const pitch = Math.min(CesiumMath.toRadians(-45), camera.pitch);
    const currentRange = camera.positionCartographic.height / Math.sin(-pitch);
    const range = mode === 'center' ? currentRange : Math.min(rangeFor(event), currentRange);
    const pose = framedPose(
      camera,
      position,
      Math.max(MIN_ZOOM_DISTANCE * 2, range),
      pitch,
      this.insets,
      this.viewport(),
      camera.heading,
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

  /**
   * Where north points on screen, in degrees clockwise from straight up, for
   * the compass. Measured from the local north at the point in view, because
   * the framing math can leave Cesium's heading and roll trading places when
   * the camera looks almost straight down.
   */
  cameraState(): { north: number; tilted: boolean } {
    const { scene } = this.widget;
    const { camera } = scene;
    northCenter.x = scene.canvas.clientWidth / 2;
    northCenter.y = scene.canvas.clientHeight / 2;
    const target =
      camera.pickEllipsoid(northCenter, Ellipsoid.WGS84, northTarget) ??
      Ellipsoid.WGS84.scaleToGeodeticSurface(camera.positionWC, northTarget);
    if (!target) return { north: 0, tilted: false };
    Transforms.eastNorthUpToFixedFrame(target, Ellipsoid.WGS84, northFrame);
    Matrix4.getColumn(northFrame, 1, northVec4);
    northVec.x = northVec4.x;
    northVec.y = northVec4.y;
    northVec.z = northVec4.z;
    const up = Cartesian3.dot(northVec, camera.upWC);
    const right = Cartesian3.dot(northVec, camera.rightWC);
    return {
      north: CesiumMath.toDegrees(Math.atan2(right, up)),
      tilted: camera.pitch > CesiumMath.toRadians(-80),
    };
  }

  /** Face north and look straight down again, over the same spot. */
  resetNorth(animate = true) {
    const { scene } = this.widget;
    const { camera } = scene;
    const center = new Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2);
    const target = camera.pickEllipsoid(center, Ellipsoid.WGS84);
    const height = camera.positionCartographic.height;
    const carto = target
      ? Ellipsoid.WGS84.cartesianToCartographic(target)
      : camera.positionCartographic;
    const destination = Cartesian3.fromRadians(carto.longitude, carto.latitude, height);
    const orientation = { heading: 0, pitch: -CesiumMath.PI_OVER_TWO, roll: 0 };
    if (!animate || this.options.reducedMotion) camera.setView({ destination, orientation });
    else
      camera.flyTo({
        destination,
        orientation,
        duration: 0.9,
        easingFunction: EasingFunction.QUARTIC_IN_OUT,
      });
  }

  /** The point in the middle of the view and the camera height above it, for the map handoff. */
  centerState(): { lat: number; lon: number; height: number } {
    const { scene } = this.widget;
    const { camera } = scene;
    const center = new Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2);
    const target = camera.pickEllipsoid(center, Ellipsoid.WGS84);
    const carto = target
      ? Ellipsoid.WGS84.cartesianToCartographic(target)
      : camera.positionCartographic;
    return {
      lat: CesiumMath.toDegrees(carto.latitude),
      lon: CesiumMath.toDegrees(carto.longitude),
      height: camera.positionCartographic.height,
    };
  }

  /** Stops rendering while the map is on screen, so the hidden globe costs nothing. */
  setPaused(paused: boolean) {
    this.widget.useDefaultRenderLoop = !paused;
  }

  /** Resolves once the imagery in view has loaded (or after `timeoutMs`), for a clean crossfade. */
  whenSettled(timeoutMs = 900): Promise<void> {
    this.widget.useDefaultRenderLoop = true;
    return this.whenTilesSettle(timeoutMs);
  }

  /** Puts the camera straight above a point (tests, deep links, and the map view handoff). */
  jumpTo(lat: number, lon: number, height: number) {
    this.widget.scene.camera.setView({
      destination: Cartesian3.fromDegrees(lon, lat, height),
      orientation: { heading: 0, pitch: -CesiumMath.PI_OVER_TWO, roll: 0 },
    });
  }

  /** Double click: glide in toward the point under the pointer. */
  private zoomTowards(position: Cartesian2) {
    const { camera } = this.widget.scene;
    const target = camera.pickEllipsoid(position, Ellipsoid.WGS84);
    if (!target) return;
    const carto = Ellipsoid.WGS84.cartesianToCartographic(target);
    const height = Math.max(MIN_ZOOM_DISTANCE * 4, camera.positionCartographic.height / 2.6);
    const destination = Cartesian3.fromRadians(carto.longitude, carto.latitude, height);
    const orientation = { heading: camera.heading, pitch: camera.pitch, roll: 0 };
    if (this.options.reducedMotion) camera.setView({ destination, orientation });
    else
      camera.flyTo({
        destination,
        orientation,
        duration: 0.8,
        easingFunction: EasingFunction.QUARTIC_OUT,
      });
  }

  zoom(direction: 1 | -1) {
    const { camera } = this.widget.scene;
    const height = camera.positionCartographic.height;
    const amount = height * 0.45;
    if (direction > 0) camera.zoomIn(amount);
    else camera.zoomOut(amount * 1.4);
  }

  /** Keyboard camera control for accessibility. Shift tilts instead of turning the globe. */
  nudge(axis: 'left' | 'right' | 'up' | 'down', tilt = false) {
    const { camera } = this.widget.scene;
    if (tilt) {
      // Orbit the point in the middle of the view, the way a tilt gesture does.
      const scene = this.widget.scene;
      const center = new Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2);
      const target = camera.pickEllipsoid(center, Ellipsoid.WGS84);
      if (!target) return;
      const step = CesiumMath.toRadians(5);
      camera.lookAtTransform(Transforms.eastNorthUpToFixedFrame(target));
      if (axis === 'up' && camera.pitch < -CesiumMath.toRadians(20)) camera.rotateUp(step);
      if (axis === 'down' && camera.pitch > -CesiumMath.PI_OVER_TWO + step) camera.rotateDown(step);
      if (axis === 'left') camera.rotateRight(step);
      if (axis === 'right') camera.rotateLeft(step);
      camera.lookAtTransform(Matrix4.IDENTITY);
      return;
    }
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
    this.overlay.remove();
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
    // The light theme is a daylight view: the whole planet lit, no night side, no city lights.
    // The dark theme keeps the real terminator for the current time.
    scene.globe.enableLighting = dark;
    scene.globe.dynamicAtmosphereLighting = dark;
    this.dark = dark;
    this.lastNightBlend = -1;
    // In light mode the canvas is transparent and a pale studio sky shows through from CSS.
    scene.backgroundColor = dark ? Color.BLACK : Color.TRANSPARENT;
    if (scene.skyAtmosphere) scene.skyAtmosphere.brightnessShift = dark ? 0.02 : -0.08;
  }

  /**
   * Spaces the overlay each frame, across every layer: strong markers hold
   * still, clusters slide off them and off each other, and labels are placed
   * strongest first wherever their box is clear. Then each layer writes its
   * transforms, snapped to device pixels.
   */
  private layoutOverlay() {
    const items: ScreenItem[] = [];
    for (const group of [...POINT_GROUPS].reverse()) {
      for (const item of this.points.get(group)?.screenItems() ?? [])
        if (item.visible) items.push(item);
    }
    const discs: Array<{ x: number; y: number; r: number }> = [];
    for (const item of items)
      if (item.kind === 'marker' && item.strong)
        discs.push({ x: item.x, y: item.y, r: item.size / 2 });
    for (const item of items) {
      if (item.kind !== 'cluster') continue;
      const r = item.size / 2;
      let x = item.x;
      let y = item.y;
      for (const d of discs) {
        const need = r + d.r + 4;
        const dx = x - d.x;
        const dy = y - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= need) continue;
        const ux = dist > 0.5 ? dx / dist : Math.SQRT1_2;
        const uy = dist > 0.5 ? dy / dist : -Math.SQRT1_2;
        x += ux * (need - dist);
        y += uy * (need - dist);
      }
      item.ox = x - item.x;
      item.oy = y - item.y;
      discs.push({ x, y, r });
    }
    const labelled = items.filter((i) => i.label).sort((a, b) => labelRank(b) - labelRank(a));
    const boxes: Array<[number, number, number, number]> = [];
    for (const item of labelled) {
      const label = item.label!;
      const x0 = item.x + item.ox + item.size / 2 + 4;
      const x1 = x0 + label.width + 4;
      const y0 = item.y + item.oy - label.height / 2 - 2;
      const y1 = y0 + label.height + 4;
      const clear =
        boxes.every(([a0, b0, a1, b1]) => x1 < a0 || x0 > a1 || y1 < b0 || y0 > b1) &&
        discs.every(
          (d) =>
            d.x === item.x + item.ox ||
            d.x + d.r < x0 ||
            d.x - d.r > x1 ||
            d.y + d.r < y0 ||
            d.y - d.r > y1,
        );
      label.shown = clear;
      if (clear) boxes.push([x0, y0, x1, y1]);
    }
    const dpr = window.devicePixelRatio || 1;
    for (const layer of this.points.values()) layer.flush(dpr);
  }

  private onPointPick(pick: PointPick) {
    if (pick.kind === 'cluster') this.flyToCluster(pick);
    else this.options.onSelect?.(pick.id);
  }

  /**
   * Night only exists from space. The city lights layer is 500 m imagery brightened to glow from
   * orbit, so it fades out between 4,000 and 1,500 km altitude, and the day imagery comes back to
   * full brightness, matching the lighting fade. Close up is always the daylight satellite map.
   */
  private updateNightBlend() {
    const h = this.widget.scene.camera.positionCartographic.height;
    const t = this.dark ? Math.min(1, Math.max(0, (h - 1_500_000) / 2_500_000)) : 0;
    const blend = Math.round(t * 100) / 100;
    if (blend === this.lastNightBlend) return;
    this.lastNightBlend = blend;
    if (this.cityLights) {
      this.cityLights.show = blend > 0;
      this.cityLights.nightAlpha = blend;
    }
    for (const layer of this.dayLayers) layer.nightAlpha = 1 - 0.38 * blend;
  }

  /** Lets the camera come down as far as the imagery under it stays sharp (checked a few times a second). */
  private updateZoomLimit() {
    if (this.frame % 10) return;
    const c = this.widget.scene.camera.positionCartographic;
    this.widget.scene.screenSpaceCameraController.minimumZoomDistance = closestSharpHeight(
      CesiumMath.toDegrees(c.latitude),
      CesiumMath.toDegrees(c.longitude),
    );
  }

  private preUpdate() {
    this.frame++;
    this.updateNightBlend();
    this.updateZoomLimit();
    const time = performance.now();
    const view = this.widget.scene.camera.viewMatrix;
    const canvas = this.widget.scene.canvas;
    const size = canvas.clientWidth * 10_000 + canvas.clientHeight;
    const moved =
      !Matrix4.equalsEpsilon(view, this.lastOverlayView, 1e-9) || size !== this.lastOverlaySize;
    this.lastOverlaySize = size;
    if (moved || this.overlayDirty) {
      Matrix4.clone(view, this.lastOverlayView);
      this.overlayDirty = false;
      for (const layer of this.points.values()) layer.update();
      this.layoutOverlay();
    }
    this.alerts.update(time);
    this.tracks.update(window.devicePixelRatio || 1);
    this.fires.update();
    // Picking reads pixels back from the GPU, so hover over areas and fires is resolved only once
    // the pointer rests on a still globe (markers are DOM and hover on their own).
    const camera = this.widget.scene.camera;
    const still = Cartesian3.equalsEpsilon(camera.positionWC, this.lastPickCamera, 0, 1);
    Cartesian3.clone(camera.positionWC, this.lastPickCamera);
    if (
      this.pointerDirty &&
      this.pointer &&
      still &&
      !this.dragging &&
      time - this.lastPickAt > 90
    ) {
      this.lastPickAt = time;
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
    this.overlayDirty = true;
    const id = info?.pick.kind === 'event' ? info.pick.id : null;
    this.hovered = id;
    for (const layer of this.points.values()) layer.setHovered(id);
    this.hoverInfo = info;
    if (!this.dragging) this.widget.scene.canvas.style.cursor = info ? 'pointer' : 'grab';
    this.options.onHover?.(info);
  }

  private handleClick(position: Cartesian2) {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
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
 * frames run long, and back up when there is headroom. It never drops below
 * the screen's native resolution (and never below 1.5x on Retina), so the
 * globe never goes soft; markers and labels are DOM and always stay sharp.
 */
class AdaptiveQuality {
  private static readonly STEPS = [1, 0.88, 0.75];
  private step = 0;
  private frames = 0;
  private windowStart = performance.now();
  private goodWindows = 0;
  private readonly dpr = window.devicePixelRatio || 1;
  /** Render at most 2 device pixels per CSS pixel; denser screens gain nothing visible beyond that. */
  private readonly ceiling = Math.min(2, this.dpr);
  private readonly floor = Math.max(1, Math.min(this.ceiling, this.dpr >= 2 ? 1.5 : this.dpr));

  /** Cesium's resolution scale is relative to the device pixel ratio. */
  get scale() {
    const ratio = Math.max(this.floor, this.ceiling * (AdaptiveQuality.STEPS[this.step] ?? 1));
    return ratio / this.dpr;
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

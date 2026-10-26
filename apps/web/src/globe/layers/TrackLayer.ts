import {
  BillboardCollection,
  BlendOption,
  Cartesian3,
  Color,
  EllipsoidalOccluder,
  Ellipsoid,
  GeometryInstance,
  GroundPolylineGeometry,
  GroundPolylinePrimitive,
  Material,
  PolylineMaterialAppearance,
  type Billboard,
  type Scene,
} from 'cesium';
import type { CycloneEvent, TrackPoint } from '@terra/shared';
import { stageSprite } from '../sprites';

/** NHC style stage letters: D depression, S storm, H hurricane, M major hurricane. */
export function stageLetter(p: TrackPoint): string {
  if (p.windKt != null) {
    if (p.windKt >= 96) return 'M';
    if (p.windKt >= 64) return 'H';
    if (p.windKt >= 34) return 'S';
    return 'D';
  }
  const s = (p.stage ?? '').toUpperCase();
  if (s === 'HU' || s === 'TY') return 'H';
  if (s === 'TS' || s === 'STS') return 'S';
  return 'D';
}

/**
 * Cyclone tracks: the observed path as a solid line, the forecast as a dashed
 * line, and forecast positions marked with stage letters like the NHC graphic.
 */
export class TrackLayer {
  private lines: GroundPolylinePrimitive[] = [];
  private readonly markers: BillboardCollection;
  private points: Array<{ billboard: Billboard; position: Cartesian3 }> = [];
  private readonly occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, Cartesian3.ZERO);
  private visible = true;

  constructor(
    private readonly scene: Scene,
    private readonly color: string,
  ) {
    this.markers = scene.primitives.add(
      new BillboardCollection({ blendOption: BlendOption.TRANSLUCENT }),
    );
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.markers.show = visible;
    for (const l of this.lines) l.show = visible;
  }

  setCyclones(cyclones: readonly CycloneEvent[]) {
    for (const l of this.lines) this.scene.primitives.remove(l);
    this.lines = [];
    this.markers.removeAll();
    this.points = [];
    const base = Color.fromCssColorString(this.color);

    for (const c of cyclones) {
      const now = c.anchor;
      const past = [...c.details.pastTrack.map((p) => [p.lon, p.lat]), now];
      const future = [now, ...c.details.forecast.map((p) => [p.lon, p.lat])];
      if (past.length >= 2)
        this.addLine(past, Material.fromType('Color', { color: base.withAlpha(0.75) }), 2.5);
      if (future.length >= 2) {
        this.addLine(
          future,
          Material.fromType('PolylineDash', {
            color: Color.WHITE.withAlpha(0.85),
            gapColor: Color.TRANSPARENT,
            dashLength: 12,
          }),
          2,
        );
      }
      for (const p of c.details.forecast) {
        const position = Cartesian3.fromDegrees(p.lon, p.lat, 0);
        const billboard = this.markers.add({
          position,
          image: stageSprite(this.color, stageLetter(p)),
          width: 18,
          height: 18,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          id: { kind: 'event', id: c.id },
        });
        this.points.push({ billboard, position });
      }
    }
  }

  private addLine(coords: number[][], material: Material, width: number) {
    const positions = Cartesian3.fromDegreesArray(
      coords.flatMap(([lon = 0, lat = 0]) => [lon, lat]),
    );
    const line = new GroundPolylinePrimitive({
      geometryInstances: new GeometryInstance({
        geometry: new GroundPolylineGeometry({ positions, width }),
      }),
      appearance: new PolylineMaterialAppearance({ material }),
    });
    line.show = this.visible;
    this.lines.push(this.scene.primitives.add(line));
  }

  update() {
    if (!this.visible || this.points.length === 0) return;
    this.occluder.cameraPosition = this.scene.camera.positionWC;
    for (const p of this.points) p.billboard.show = this.occluder.isPointVisible(p.position);
  }

  destroy() {
    for (const l of this.lines) this.scene.primitives.remove(l);
    this.scene.primitives.remove(this.markers);
  }
}

import {
  Cartesian2,
  Cartesian3,
  Color,
  EllipsoidalOccluder,
  Ellipsoid,
  GeometryInstance,
  GroundPolylineGeometry,
  GroundPolylinePrimitive,
  Material,
  PolylineMaterialAppearance,
  SceneTransforms,
  type Scene,
} from 'cesium';
import type { CycloneEvent, TrackPoint } from '@terra/shared';

const scratch = new Cartesian2();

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
 * line, and forecast positions as crisp DOM dots (with NHC stage letters in
 * Meteorologist mode).
 */
export class TrackLayer {
  private lines: GroundPolylinePrimitive[] = [];
  private readonly root: HTMLDivElement;
  private points: Array<{ el: HTMLElement; position: Cartesian3; last: string }> = [];
  private readonly occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, Cartesian3.ZERO);
  private visible = true;

  constructor(
    private readonly scene: Scene,
    private readonly color: string,
    container: HTMLElement,
    private readonly onPick: (cycloneId: string) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'tw-track-points';
    this.root.style.setProperty('--c', color);
    container.prepend(this.root);
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.root.hidden = !visible;
    for (const l of this.lines) l.show = visible;
  }

  /** Stage letters are forecaster shorthand; Explorer shows plain position dots. */
  setDetailed(detailed: boolean) {
    this.root.classList.toggle('is-detailed', detailed);
  }

  setCyclones(cyclones: readonly CycloneEvent[]) {
    for (const l of this.lines) this.scene.primitives.remove(l);
    this.lines = [];
    this.root.replaceChildren();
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
        const el = document.createElement('span');
        el.className = 'tw-stage';
        el.dataset.letter = stageLetter(p);
        el.title = `${c.title}: forecast for ${new Date(p.time).toUTCString().slice(0, 22)} UTC`;
        el.addEventListener('pointerdown', (down) => {
          if (down.button !== 0) return;
          const up = (e: PointerEvent) => {
            window.removeEventListener('pointerup', up, true);
            if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 5)
              this.onPick(c.id);
          };
          window.addEventListener('pointerup', up, true);
        });
        this.root.appendChild(el);
        this.points.push({ el, position: Cartesian3.fromDegrees(p.lon, p.lat, 0), last: '' });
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

  update(dpr: number) {
    if (!this.visible || this.points.length === 0) return;
    this.occluder.cameraPosition = this.scene.camera.positionWC;
    for (const p of this.points) {
      const at = this.occluder.isPointVisible(p.position)
        ? SceneTransforms.worldToWindowCoordinates(this.scene, p.position, scratch)
        : undefined;
      const key = at ? `${Math.round(at.x * dpr) / dpr},${Math.round(at.y * dpr) / dpr}` : 'hidden';
      if (key === p.last) continue;
      p.last = key;
      if (!at) {
        p.el.style.display = 'none';
        continue;
      }
      p.el.style.display = '';
      const [x, y] = key.split(',');
      p.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }

  destroy() {
    for (const l of this.lines) this.scene.primitives.remove(l);
    this.root.remove();
  }
}

import {
  BillboardCollection,
  BlendOption,
  Cartesian3,
  Color,
  type Billboard,
  type Scene,
} from 'cesium';
import type { FiresResponse } from '@terra/shared';
import { haloSprite } from '../sprites';

/**
 * Fire radiative power to color: deep ember for small fires through orange to
 * a hot yellow white for the most intense. One hue family, rising lightness.
 */
const RAMP = ['#b8361a', '#e8661a', '#ff9a3c', '#ffd27a', '#fff2cf'];
export function fireColor(frp: number): string {
  const t = Math.min(1, Math.log10(1 + Math.max(0, frp)) / 3.2);
  return RAMP[Math.min(RAMP.length - 1, Math.floor(t * RAMP.length))]!;
}

/**
 * NASA FIRMS detections as soft glows. At planet scale each glow is a grid
 * cell (sized by how many detections it holds); zoomed in, each is one 375 m
 * satellite pixel. Horizon culling runs only when the camera moves.
 */
export class FireLayer {
  private readonly collection: BillboardCollection;
  private items: Array<{ billboard: Billboard; normal: Cartesian3 }> = [];
  private visible = true;
  private lastCamera = new Cartesian3();

  constructor(private readonly scene: Scene) {
    this.collection = scene.primitives.add(
      new BillboardCollection({ blendOption: BlendOption.TRANSLUCENT }),
    );
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.collection.show = visible;
  }

  setFires(data: FiresResponse | null) {
    this.collection.removeAll();
    this.items = [];
    if (!data) return;
    const binned = data.cellDeg > 0;
    for (let i = 0; i < data.count; i++) {
      const lon = data.lon[i]!;
      const lat = data.lat[i]!;
      const frp = data.frp[i]!;
      const n = data.n[i] ?? 1;
      const size = binned
        ? Math.min(26, 6 + Math.log2(n + 1) * 3)
        : Math.min(18, 5 + Math.log10(1 + frp) * 4);
      const position = Cartesian3.fromDegrees(lon, lat, 0);
      const billboard = this.collection.add({
        position,
        image: haloSprite(fireColor(binned ? frp / Math.max(1, n) : frp)),
        width: size,
        height: size,
        color: Color.WHITE.withAlpha(data.confidence[i] === 0 ? 0.45 : 0.9),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        id: { kind: 'fire', index: i },
      });
      this.items.push({ billboard, normal: Cartesian3.normalize(position, new Cartesian3()) });
    }
    Cartesian3.clone(Cartesian3.ZERO, this.lastCamera);
  }

  /** Hides detections behind the horizon. Skipped while the camera is still. */
  update() {
    if (!this.visible || this.items.length === 0) return;
    const cam = this.scene.camera.positionWC;
    if (Cartesian3.equalsEpsilon(cam, this.lastCamera, 0, 500)) return;
    Cartesian3.clone(cam, this.lastCamera);
    const dist = Cartesian3.magnitude(cam);
    const cx = cam.x / dist;
    const cy = cam.y / dist;
    const cz = cam.z / dist;
    // A surface point is visible when the angle to the camera is inside the horizon cone.
    const limit = 6371000 / dist;
    for (const it of this.items) {
      const dot = it.normal.x * cx + it.normal.y * cy + it.normal.z * cz;
      it.billboard.show = dot > limit;
    }
  }

  destroy() {
    this.scene.primitives.remove(this.collection);
  }
}

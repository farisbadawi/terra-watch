import {
  type Billboard,
  BillboardCollection,
  BlendOption,
  Cartesian3,
  Color,
  type Scene,
} from 'cesium';
import type { FiresResponse } from '@terra/shared';
import { haloSprite } from '../sprites';

/**
 * Fire radiative power to color: deep ember for small fires through orange to
 * a hot yellow white for the most intense. One hue family, rising lightness.
 */
// The darkest step stays bright enough to read as fire over city lights, not as a brown smudge.
const RAMP = ['#e0531f', '#f07a26', '#ff9f43', '#ffd27a', '#fff2cf'];
export function fireColor(frp: number): string {
  const t = Math.min(1, Math.log10(1 + Math.max(0, frp)) / 3.2);
  return RAMP[Math.min(RAMP.length - 1, Math.floor(t * RAMP.length))]!;
}

/**
 * NASA FIRMS detections as soft glows. At planet scale each glow is a grid
 * cell (sized by how many detections it holds); zoomed in, each is one 375 m
 * satellite pixel. Glows skip the depth test (with it, overlapping glows cut
 * dark rims into each other), so the far side of the planet is hidden by a
 * horizon check that runs only when the camera moves.
 */
// A small lift only: a large one pulled detections just past the horizon onto the planet's edge.
const FIRE_EYE_OFFSET = new Cartesian3(0, 0, -120);

export class FireLayer {
  private readonly collection: BillboardCollection;
  private visible = true;
  private items: Array<{ billboard: Billboard; position: Cartesian3 }> = [];
  private readonly lastCamera = new Cartesian3(NaN, NaN, NaN);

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
    this.lastCamera.x = NaN;
    if (!data) return;
    const binned = data.cellDeg > 0;
    for (let i = 0; i < data.count; i++) {
      const lon = data.lon[i]!;
      const lat = data.lat[i]!;
      const frp = data.frp[i]!;
      const n = data.n[i] ?? 1;
      const size = binned
        ? Math.min(20, 5 + Math.log2(n + 1) * 2.4)
        : Math.min(16, 5 + Math.log10(1 + frp) * 3.5);
      const position = Cartesian3.fromDegrees(lon, lat, 60);
      const billboard = this.collection.add({
        position,
        image: haloSprite(fireColor(binned ? frp / Math.max(1, n) : frp)),
        width: size,
        height: size,
        // Light enough that neighbors add up to a glow, not a solid sheet.
        color: Color.WHITE.withAlpha(data.confidence[i] === 0 ? 0.3 : 0.6),
        // Lifted toward the eye so the surface never clips it, while the planet still hides the far side.
        eyeOffset: FIRE_EYE_OFFSET,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        id: { kind: 'fire', index: i },
      });
      this.items.push({ billboard, position });
    }
  }

  /** Hides glows beyond the horizon. Only does work after the camera has moved. */
  update() {
    if (!this.visible || this.items.length === 0) return;
    const cam = this.scene.camera.positionWC;
    if (Cartesian3.equalsEpsilon(cam, this.lastCamera, 0, 1)) return;
    Cartesian3.clone(cam, this.lastCamera);
    for (const { billboard, position } of this.items) {
      // On the near side when the camera is above the point's horizon plane.
      const dot =
        position.x * (cam.x - position.x) +
        position.y * (cam.y - position.y) +
        position.z * (cam.z - position.z);
      billboard.show = dot > 0;
    }
  }

  destroy() {
    this.scene.primitives.remove(this.collection);
  }
}

import { BillboardCollection, BlendOption, Cartesian3, Color, type Scene } from 'cesium';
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
 * satellite pixel. The GPU depth test hides the far side, so nothing runs per frame.
 */
const FIRE_EYE_OFFSET = new Cartesian3(0, 0, -3000);

export class FireLayer {
  private readonly collection: BillboardCollection;
  private visible = true;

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
      this.collection.add({
        position,
        image: haloSprite(fireColor(binned ? frp / Math.max(1, n) : frp)),
        width: size,
        height: size,
        color: Color.WHITE.withAlpha(data.confidence[i] === 0 ? 0.45 : 0.9),
        // Lifted toward the eye so the surface never clips it, while the planet still hides the far side.
        eyeOffset: FIRE_EYE_OFFSET,
        id: { kind: 'fire', index: i },
      });
    }
  }

  /** Nothing per frame: the depth test hides detections on the far side of the planet. */
  update() {}

  destroy() {
    this.scene.primitives.remove(this.collection);
  }
}

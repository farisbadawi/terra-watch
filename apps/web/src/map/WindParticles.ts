import type { Map as MapLibreMap } from 'maplibre-gl';
import { sample, type Grid } from './fields';

interface Particle {
  lon: number;
  lat: number;
  age: number;
  life: number;
}

const SPEED_COLORS = [
  'rgba(255,255,255,0.55)',
  'rgba(255,255,255,0.7)',
  'rgba(255,255,255,0.85)',
  'rgba(255,255,255,0.95)',
];

/**
 * Animated wind: a few thousand particles drift with the 10 m wind and leave
 * fading trails, drawn on a canvas over the map (under the hazard markers).
 * Particles live in longitude and latitude, so panning and zooming keep them
 * on the ground; trails are cleared whenever the map moves.
 */
export class WindParticles {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private raf = 0;
  private moving = false;
  private destroyed = false;
  private readonly onMoveStart = () => {
    this.moving = true;
    this.clear();
  };
  private readonly onMoveEnd = () => {
    this.moving = false;
    this.resize();
    this.seed();
  };

  constructor(
    private readonly map: MapLibreMap,
    private u: Grid,
    private v: Grid,
    private readonly reducedMotion: boolean,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tw-wind';
    Object.assign(this.canvas.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      width: '100%',
      height: '100%',
    });
    map.getCanvasContainer().appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    map.on('movestart', this.onMoveStart);
    map.on('moveend', this.onMoveEnd);
    this.resize();
    this.seed();
    this.raf = requestAnimationFrame(this.frame);
  }

  setWind(u: Grid, v: Grid) {
    this.u = u;
    this.v = v;
    this.clear();
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Scatters particles across the visible part of the map, density by screen area. */
  private seed() {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    const count = Math.min(6000, Math.round((w * h) / 260));
    this.particles = Array.from({ length: count }, () => this.spawn(true));
  }

  private spawn(randomAge = false): Particle {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    const at = this.map.unproject([Math.random() * w, Math.random() * h]);
    const life = 60 + Math.random() * 80;
    return {
      lon: at.lng,
      lat: Math.max(-84, Math.min(84, at.lat)),
      age: randomAge ? Math.random() * life : 0,
      life,
    };
  }

  private readonly frame = () => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (this.moving) return;
    const ctx = this.ctx;
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    // Fade the previous trails.
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = `rgba(0,0,0,${this.reducedMotion ? 0 : 0.93})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    if (this.reducedMotion) {
      this.drawStatic();
      return;
    }
    // Degrees moved per frame: scaled so motion reads the same at every zoom.
    const zoom = this.map.getZoom();
    const k = 0.0018 * 2 ** (3 - Math.min(zoom, 8)) * 1.6;
    ctx.lineWidth = zoom > 6 ? 1.6 : 1.2;
    ctx.lineCap = 'round';
    const buckets: number[][][] = SPEED_COLORS.map(() => []);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]!;
      const u = sample(this.u, p.lon, p.lat);
      const v = sample(this.v, p.lon, p.lat);
      const speed = Math.hypot(u, v);
      const a = this.map.project([p.lon, p.lat]);
      const cos = Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
      p.lon += (u * k) / cos;
      p.lat += v * k;
      p.age++;
      const b = this.map.project([p.lon, p.lat]);
      const off = b.x < -20 || b.y < -20 || b.x > w + 20 || b.y > h + 20;
      if (p.age > p.life || off || Math.abs(p.lat) > 84) {
        this.particles[i] = this.spawn();
        continue;
      }
      const bucket = speed < 4 ? 0 : speed < 9 ? 1 : speed < 16 ? 2 : 3;
      buckets[bucket]!.push([a.x, a.y, b.x, b.y]);
    }
    buckets.forEach((segments, i) => {
      if (!segments.length) return;
      ctx.strokeStyle = SPEED_COLORS[i]!;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of segments) {
        ctx.moveTo(x0!, y0!);
        ctx.lineTo(x1!, y1!);
      }
      ctx.stroke();
    });
  };

  /** Reduced motion: short still arrows instead of moving particles, drawn once per view. */
  private drawStatic() {
    if (this.canvas.dataset.drawn === this.map.getCenter().toString()) return;
    this.canvas.dataset.drawn = this.map.getCenter().toString();
    const ctx = this.ctx;
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = 16; y < h; y += 32) {
      for (let x = 16; x < w; x += 32) {
        const at = this.map.unproject([x, y]);
        const u = sample(this.u, at.lng, at.lat);
        const v = sample(this.v, at.lng, at.lat);
        const s = Math.hypot(u, v);
        if (s < 0.5) continue;
        const len = Math.min(14, 4 + s * 0.6);
        ctx.moveTo(x, y);
        ctx.lineTo(x + (u / s) * len, y - (v / s) * len);
      }
    }
    ctx.stroke();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.map.off('movestart', this.onMoveStart);
    this.map.off('moveend', this.onMoveEnd);
    this.canvas.remove();
  }
}

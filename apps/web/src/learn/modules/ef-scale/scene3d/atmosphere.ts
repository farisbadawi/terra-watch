import * as THREE from 'three';
import { FOG, NOISE } from './glsl';
import type { Kit } from './kit';
import { CLOUD_BASE, type Env } from './tornado';
import { between, rng, type Rand } from './util';

/**
 * The storm around the tornado: a sky with a band of light under the
 * cloud deck, a low churning cloud base that turns about the mesocyclone,
 * distant rain shafts, rain falling through the scene, and lightning.
 */

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uMid;
uniform vec3 uZenith;
uniform vec3 uGlow;
uniform vec3 uGlowDir;
uniform float uTime;
uniform float uFlash;
varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.03, 0.1, e));
  col = mix(col, uZenith, smoothstep(0.1, 0.5, e));
  vec3 level = normalize(vec3(d.x, 0.0, d.z) + 1e-4);
  float toward = max(dot(level, uGlowDir), 0.0);
  col += uGlow * pow(toward, 3.0) * exp(-max(e, 0.0) * 22.0);
  vec2 p = d.xz / max(e + 0.1, 0.05);
  float n = noise3(p * 0.05 + uTime * 0.0005).r;
  col *= 0.78 + 0.44 * n * smoothstep(-0.02, 0.08, e);
  col *= 1.0 + uFlash * 0.5 * smoothstep(0.0, 0.3, e);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const DECK_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const DECK_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFlash;
uniform vec3 uCenter;
uniform vec3 uFlashPos;
uniform vec3 uDark;
uniform vec3 uLight;
uniform vec3 uGlowDir;
varying vec3 vWorld;
${NOISE}
${FOG}
void main() {
  vec2 rel = vWorld.xz - uCenter.xz;
  float r = length(rel);
  // The cloud base turns about the mesocyclone, faster near its center.
  float ang = uTime * 0.07 * 40.0 / (r + 40.0);
  float c = cos(ang);
  float s = sin(ang);
  vec2 q = mat2(c, -s, s, c) * rel;
  vec3 big = noise3(q * 0.0021 + uTime * 0.0003);
  vec3 small = noise3(q * 0.0083 + vec2(0.31, 0.77) + uTime * 0.0006);
  float n = big.r;
  float k = clamp((big.r - 0.5) * 1.8 + (small.g - 0.5) * 1.0 + (small.b - 0.5) * 0.35 + 0.45, 0.0, 1.0);
  k = k * k;
  vec3 col = mix(uDark, uLight, k);
  // Darker and lower looking right around the parent circulation.
  col *= mix(0.55, 1.0, smoothstep(10.0, 90.0, r));
  // Light leaking in under the deck from the side of the sun.
  col += uLight * 0.45 * smoothstep(120.0, 700.0, dot(vWorld.xz, uGlowDir.xz));
  float fd = length(vWorld - uFlashPos);
  col *= 1.0 + uFlash * (0.25 + 2.5 * exp(-fd / 160.0)) * (0.5 + n);
  // Haze is thinner looking up than across the ground, so the cloud base keeps its texture.
  float d = length(cameraPosition - vWorld) * 0.45;
  col = mix(col, uFogColor, clamp(1.0 - exp(-uFogDensity * uFogDensity * d * d), 0.0, 1.0));
  // The deck ends well short of the horizon, leaving the band of light underneath it.
  float edge = 1.0 - smoothstep(320.0, 560.0, length(vWorld.xz - vec2(0.0, -60.0)));
  gl_FragColor = vec4(col, edge);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFlash;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
varying vec3 vWorld;
${NOISE}
${FOG}
void main() {
  float streak = noise3(vec2(vUv.x * 7.0, vUv.y * 0.35 + uTime * 0.06)).g;
  float body = noise3(vec2(vUv.x * 1.3 + uTime * 0.003, vUv.y * 0.8 + 0.4)).r;
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
  float a = edge * smoothstep(0.0, 0.25, vUv.y + body * 0.2) * (0.35 + 0.65 * streak) * (0.6 + 0.6 * body);
  a *= uAlpha;
  vec3 col = uColor * (0.9 + 0.3 * streak) * (1.0 + uFlash * 0.4);
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uBox;
uniform vec3 uOrigin;
uniform vec3 uFall;
uniform float uLen;
uniform float uWidth;
varying float vAlpha;
varying vec3 vWorld;
void main() {
  float speed = length(uFall) * (0.85 + 0.3 * aSeed.w);
  vec3 dir = normalize(uFall);
  float travel = uTime * speed + aSeed.y * uBox.y;
  float y = uBox.y - mod(travel, uBox.y);
  vec3 p = vec3(aSeed.x * uBox.x, y, aSeed.z * uBox.z);
  // Slant with the wind, wrapping so the volume always stays full.
  p.xz += dir.xz / max(-dir.y, 0.2) * (uBox.y - y);
  p.x = mod(p.x, uBox.x);
  p.z = mod(p.z, uBox.z);
  vec3 a = uOrigin + p - vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
  vec3 b = a + dir * uLen;
  vec4 va = viewMatrix * vec4(a, 1.0);
  vec4 vb = viewMatrix * vec4(b, 1.0);
  vec2 along = vb.xy - va.xy;
  vec2 side = normalize(vec2(-along.y, along.x) + 1e-5);
  vec4 v = position.y > 0.0 ? va : vb;
  v.xy += side * position.x * uWidth;
  gl_Position = projectionMatrix * v;
  vWorld = position.y > 0.0 ? a : b;
  vAlpha = (0.5 + 0.5 * aSeed.w) * smoothstep(0.0, 2.0, y);
}
`;

const RAIN_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uFlash;
varying float vAlpha;
varying vec3 vWorld;
${FOG}
void main() {
  vec3 col = uColor * (1.0 + uFlash * 0.5);
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, vAlpha * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A branching lightning channel as a flat ribbon, regenerated for each strike. */
function boltGeometry(r: Rand, from: THREE.Vector3, to: THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [];
  const seg = (a: THREE.Vector3, b: THREE.Vector3, width: number, depth: number) => {
    const n = 14;
    let prev = a.clone();
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      if (i < n) {
        p.x += (r() - 0.5) * 9 * (1 - t * 0.5);
        p.z += (r() - 0.5) * 4;
      }
      const w = width * (1 - t * 0.6);
      pos.push(prev.x - w, prev.y, prev.z, prev.x + w, prev.y, prev.z, p.x - w, p.y, p.z);
      pos.push(prev.x + w, prev.y, prev.z, p.x + w, p.y, p.z, p.x - w, p.y, p.z);
      if (depth < 2 && r() < 0.22) {
        const end = p
          .clone()
          .add(new THREE.Vector3((r() - 0.5) * 40, -(10 + r() * 25), (r() - 0.5) * 10));
        seg(p, end, w * 0.45, depth + 1);
      }
      prev = p;
    }
  };
  seg(from, to, 0.45, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Where the light breaks through under the storm: low on the horizon, left of the view. */
const GLOW_DIR = new THREE.Vector3(-0.45, 0, -1).normalize();

export class Atmosphere {
  readonly group = new THREE.Group();
  /** Current lightning brightness, 0 to about 1.5. */
  flash = 0;
  readonly flashPos = new THREE.Vector3(0, CLOUD_BASE, -200);
  private readonly deckU: Record<string, THREE.IUniform>;
  private readonly rainGeo: THREE.InstancedBufferGeometry;
  private readonly rainMax: number;
  private readonly bolt: THREE.Mesh;
  private readonly boltMat: THREE.MeshBasicMaterial;
  private readonly r = rng(909);
  private nextFlash = 3;
  private flashT = -1;
  private pulses: number[] = [];

  constructor(kit: Kit, env: Env) {
    const shared = {
      uNoise: env.uNoise,
      uTime: env.uTime,
      uFogColor: env.uFogColor,
      uFogDensity: env.uFogDensity,
      uLightDir: env.uLightDir,
      uFlash: env.uFlash,
    };
    const sky = new THREE.Mesh(
      kit.geo('skyDome', () => new THREE.SphereGeometry(1, 48, 24)),
      kit.bin.add(
        new THREE.ShaderMaterial({
          uniforms: {
            ...shared,
            uHorizon: { value: new THREE.Color(0x8e9480) },
            uMid: { value: new THREE.Color(0x46514a) },
            uZenith: { value: new THREE.Color(0x161c1a) },
            uGlow: { value: new THREE.Color(0xc89458) },
            uGlowDir: { value: GLOW_DIR },
          },
          vertexShader: SKY_VERT,
          fragmentShader: SKY_FRAG,
          side: THREE.BackSide,
          depthWrite: false,
        }),
      ),
    );
    sky.scale.setScalar(1500);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.group.add(sky);

    this.deckU = {
      ...shared,
      uCenter: { value: new THREE.Vector3() },
      uFlashPos: { value: this.flashPos },
      uDark: { value: new THREE.Color(0x0b0e0d) },
      uLight: { value: new THREE.Color(0x4a544e) },
      uGlowDir: { value: GLOW_DIR },
    };
    const deck = new THREE.Mesh(
      kit.geo('deck', () => new THREE.PlaneGeometry(2400, 2400, 1, 1).rotateX(Math.PI / 2)),
      kit.bin.add(
        new THREE.ShaderMaterial({
          uniforms: this.deckU,
          vertexShader: DECK_VERT,
          fragmentShader: DECK_FRAG,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    deck.position.y = CLOUD_BASE + 5;
    deck.frustumCulled = false;
    deck.renderOrder = 1;
    this.group.add(deck);

    // Rain shafts hanging from the cloud base in the distance.
    const shaftMat = (alpha: number) =>
      kit.bin.add(
        new THREE.ShaderMaterial({
          uniforms: {
            ...shared,
            uColor: { value: new THREE.Color(0x6f7a80) },
            uAlpha: { value: alpha },
          },
          vertexShader: SHAFT_VERT,
          fragmentShader: SHAFT_FRAG,
          transparent: true,
          depthWrite: false,
        }),
      );
    const shaftGeo = kit.geo('shaft', () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    for (const [x, z, w, a] of [
      [150, -150, 170, 0.8],
      [-220, -230, 200, 0.55],
      [40, -320, 260, 0.5],
    ] as const) {
      const m = new THREE.Mesh(shaftGeo, shaftMat(a));
      m.scale.set(w, CLOUD_BASE + 8, 1);
      m.position.set(x, -1, z);
      m.lookAt(0, 0, 60);
      m.renderOrder = 2;
      this.group.add(m);
    }

    // Rain through the scene.
    this.rainMax = 2600;
    const quad = kit.geo('quad', () => new THREE.PlaneGeometry(1, 1));
    this.rainGeo = kit.bin.add(new THREE.InstancedBufferGeometry());
    this.rainGeo.index = quad.index;
    this.rainGeo.setAttribute('position', quad.attributes.position!);
    const seeds = new Float32Array(this.rainMax * 4);
    const rr = rng(808);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rr();
    this.rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.rainGeo.instanceCount = this.rainMax;
    const rain = new THREE.Mesh(
      this.rainGeo,
      kit.bin.add(
        new THREE.ShaderMaterial({
          uniforms: {
            ...shared,
            uBox: { value: new THREE.Vector3(110, CLOUD_BASE, 70) },
            uOrigin: { value: new THREE.Vector3(2, 0, 4) },
            uFall: { value: new THREE.Vector3(-3.5, -12, 2) },
            uLen: { value: 1.1 },
            uWidth: { value: 0.016 },
            uColor: { value: new THREE.Color(0x9aa4aa) },
            uAlpha: { value: 0.22 },
          },
          vertexShader: RAIN_VERT,
          fragmentShader: RAIN_FRAG,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    rain.frustumCulled = false;
    rain.renderOrder = 30;
    this.group.add(rain);

    this.boltMat = kit.bin.add(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.85, 0.9, 1).multiplyScalar(6),
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat);
    this.bolt.visible = false;
    this.bolt.frustumCulled = false;
    this.group.add(this.bolt);
  }

  setQuality(q: number) {
    this.rainGeo.instanceCount = Math.round(this.rainMax * q);
  }

  /** Advances the cloud base (turning about the mesocyclone at `mesoX`) and lightning. */
  update(dt: number, mesoX: number) {
    (this.deckU.uCenter!.value as THREE.Vector3).set(mesoX, 0, -10);
    this.nextFlash -= dt;
    if (this.flashT < 0 && this.nextFlash <= 0) {
      // A strike: two to four return strokes over about half a second.
      const r = this.r;
      this.flashT = 0;
      this.nextFlash = between(r, 4.5, 9);
      const n = 2 + Math.floor(r() * 3);
      this.pulses = Array.from({ length: n }, (_, i) => i * between(r, 0.07, 0.16));
      const x = between(r, -260, 260);
      const z = between(r, -380, -220);
      this.flashPos.set(x, CLOUD_BASE + 4, z);
      const old = this.bolt.geometry;
      this.bolt.geometry = boltGeometry(
        r,
        this.flashPos.clone(),
        new THREE.Vector3(x + between(r, -20, 20), 0, z),
      );
      old.dispose();
    }
    if (this.flashT >= 0) {
      this.flashT += dt;
      let f = 0;
      for (const p of this.pulses) {
        const t = this.flashT - p;
        if (t > 0) f = Math.max(f, Math.exp(-t * 18));
      }
      this.flash = f * 1.2;
      this.bolt.visible = f > 0.35;
      this.boltMat.opacity = Math.min(1, f * 1.5);
      if (this.flashT > 1) {
        this.flashT = -1;
        this.flash = 0;
        this.bolt.visible = false;
      }
    }
  }

  dispose() {
    this.bolt.geometry.dispose();
  }
}

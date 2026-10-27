import * as THREE from 'three';
import { FOG, NOISE } from './glsl';
import type { Kit } from './kit';
import { rng } from './util';

/**
 * The tornado: a condensation funnel drawn as nested shells whose shape and
 * striations come from a shader, a lowered wall cloud above it, a churning
 * debris cloud and dust skirt around the base, inflow dust, and thousands of
 * flying chips of debris. Everything moves on the GPU from a handful of
 * uniforms, so the only per frame CPU work is moving the vortex.
 *
 * The wind field the debris simulation uses lives here too: a Rankine like
 * vortex with inflow along the ground and an updraft in the core.
 */

export interface Env {
  uNoise: { value: THREE.Texture };
  uTime: { value: number };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uLightDir: { value: THREE.Vector3 };
  uFlash: { value: number };
}

export const CLOUD_BASE = 24;

/** Per rating: funnel shape, look, and wind. EF0 is a thin rope, EF5 a broad wedge. */
export interface TornadoSpec {
  rBase: number;
  rTop: number;
  curve: number;
  /** Fraction of the height, from the ground, where the condensation funnel has not reached down. */
  gap: number;
  wobble: number;
  /** Peak tangential wind used by the debris simulation, m/s (scaled for the scene, not real speeds). */
  vmax: number;
  cloudR: number;
  cloudH: number;
  puffs: number;
  dust: number;
  specks: number;
  opacity: number;
}

export const SPECS: readonly TornadoSpec[] = [
  {
    rBase: 0.9,
    rTop: 5.5,
    curve: 2.8,
    gap: 0.3,
    wobble: 5,
    vmax: 17,
    cloudR: 3.2,
    cloudH: 3.5,
    puffs: 46,
    dust: 30,
    specks: 90,
    opacity: 0.78,
  },
  {
    rBase: 2.1,
    rTop: 8,
    curve: 2.2,
    gap: 0.14,
    wobble: 3.2,
    vmax: 25,
    cloudR: 5.5,
    cloudH: 6,
    puffs: 90,
    dust: 50,
    specks: 220,
    opacity: 0.85,
  },
  {
    rBase: 3.8,
    rTop: 10.5,
    curve: 1.8,
    gap: 0.04,
    wobble: 2.2,
    vmax: 33,
    cloudR: 8,
    cloudH: 8.5,
    puffs: 150,
    dust: 70,
    specks: 420,
    opacity: 0.9,
  },
  {
    rBase: 5.8,
    rTop: 13,
    curve: 1.5,
    gap: 0,
    wobble: 1.5,
    vmax: 41,
    cloudR: 11,
    cloudH: 11,
    puffs: 210,
    dust: 90,
    specks: 650,
    opacity: 0.92,
  },
  {
    rBase: 8.8,
    rTop: 16,
    curve: 1.25,
    gap: 0,
    wobble: 1,
    vmax: 49,
    cloudR: 14.5,
    cloudH: 13,
    puffs: 280,
    dust: 110,
    specks: 900,
    opacity: 0.94,
  },
  {
    rBase: 12.5,
    rTop: 19.5,
    curve: 1.1,
    gap: 0,
    wobble: 0.7,
    vmax: 57,
    cloudR: 18,
    cloudH: 15,
    puffs: 350,
    dust: 130,
    specks: 1200,
    opacity: 0.95,
  },
];

const MAX_PUFFS = 360;
const MAX_DUST = 140;
const MAX_INFLOW = 60;
const MAX_SPECKS = 1200;

const FUNNEL_VERT = /* glsl */ `
uniform float uTime;
uniform float uH;
uniform float uRBase;
uniform float uRTop;
uniform float uCurve;
uniform float uWobble;
uniform float uSeed;
uniform float uInflate;
uniform vec3 uBase;
uniform vec3 uTop;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
varying float vR;

vec3 axisAt(float v) {
  vec3 c = mix(uBase, uTop, v);
  float k = sin(v * 3.14159);
  c.x += uWobble * (sin(v * 4.2 - uTime * 0.8 + uSeed) * 0.7 + sin(v * 9.0 + uTime * 1.6) * 0.22) * k;
  c.z += uWobble * cos(v * 3.1 - uTime * 0.55 + uSeed) * 0.6 * k;
  return c;
}
float radiusAt(float v) {
  return mix(uRBase, uRTop, pow(clamp(v, 0.0, 1.0), uCurve)) * uInflate;
}
void main() {
  float v = uv.y;
  float th = uv.x * 6.2831853;
  vec3 c = axisAt(v);
  float r = radiusAt(v);
  // Bulges that spiral upward around the funnel.
  r *= 1.0 + 0.06 * sin(th * 3.0 + v * 24.0 - uTime * 3.5) + 0.035 * sin(th * 7.0 - v * 47.0 + uTime * 5.0);
  vec3 dir = vec3(cos(th), 0.0, sin(th));
  vec3 p = c + dir * r;
  float dr = (radiusAt(v + 0.01) - radiusAt(v - 0.01)) / (0.02 * uH);
  vNormal = normalize(dir - vec3(0.0, dr, 0.0));
  vWorld = p;
  vUv = uv;
  vR = r;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FUNNEL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSurf;
uniform float uAlpha;
uniform float uGap;
uniform float uFlash;
uniform float uEdge;
uniform float uSolid;
uniform float uFadeTop;
uniform vec3 uLightDir;
uniform vec3 uDark;
uniform vec3 uLight;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
varying float vR;
${NOISE}
${FOG}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormal);
  float ndv = abs(dot(N, V));
  float v = vUv.y;
  // Turning faster where the funnel is narrow, as angular momentum is conserved.
  float u = vUv.x - uTime * uSurf / max(vR, 0.7) / 6.2831853;
  vec3 big = noise3(vec2(u * 2.0, v * 0.9 - uTime * 0.03));
  vec3 mid = noise3(vec2(u * 3.0 + 0.5, v * 2.2 + big.g * 0.3 - uTime * 0.05));
  float n1 = big.r * 0.78 + mid.g * 0.22;
  // Faint striations wrapping the funnel, bent by the turbulence; a thin rope is smooth.
  float bands = 0.5 + 0.5 * sin((v * 22.0 + big.b * 2.0 + u * 2.0) * 3.14159);
  bands = mix(0.5, bands, smoothstep(1.5, 6.0, vR));
  // Soft, ragged limb: a cloud column is thin where the line of sight only grazes it.
  float limb = smoothstep(0.0, uEdge, ndv + (n1 - 0.5) * 0.25);
  float dens = limb * (uSolid + (1.0 - uSolid) * n1 * 1.5);
  if (uGap > 0.0) dens *= smoothstep(uGap - 0.04 + n1 * 0.1, uGap + 0.14 + n1 * 0.1, v);
  dens *= smoothstep(0.0, 0.025, v) * (1.0 - smoothstep(uFadeTop, uFadeTop + 0.6, v));
  float alpha = clamp(dens * uAlpha, 0.0, 0.98);
  if (alpha < 0.003) discard;
  // Darker core, lighter limb where light scatters through the thin edge.
  float rim = pow(1.0 - ndv, 1.8);
  float sun = max(dot(N, uLightDir), 0.0);
  float k = clamp(rim * 0.55 + sun * 0.42 + (n1 - 0.5) * 0.32 + (bands - 0.5) * 0.06 + v * 0.1, 0.0, 1.0);
  vec3 col = mix(uDark, uLight, k);
  col *= 1.0 + uFlash * (0.35 + rim * 0.5);
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SWARM_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uRBase;
uniform float uCloudR;
uniform float uCloudH;
uniform float uSurf;
uniform float uSpeed;
uniform float uSize;
uniform float uSide;
uniform float uAlpha;
uniform vec3 uBase;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vWorld;
varying float vVariant;
varying float vShade;
varying vec3 vTint;
varying float vSeed;

void main() {
  float life;
  float r;
  float h;
  float ang;
  float size;
  float a;
  vec2 c = position.xy;
#if KIND == 0
  // Debris cloud: a churning sheath that climbs and spreads around the base.
  life = fract(aSeed.z + uTime * (0.15 + aSeed.w * 0.12));
  r = uRBase * 0.75 + uCloudR * (0.12 + 0.6 * aSeed.y) * (0.5 + 0.5 * life);
  h = uCloudH * pow(life, 0.8) * (0.3 + 0.7 * (1.0 - aSeed.y));
  ang = aSeed.x * 6.2831853 + uTime * uSurf / max(r, 2.0);
  size = uSize * (0.55 + aSeed.w) * (0.55 + 0.9 * life);
  a = pow(sin(3.14159 * life), 0.7);
#elif KIND == 1
  // Dust skirt: low, wide, rolling outward along the ground.
  life = fract(aSeed.z + uTime * 0.11);
  r = uRBase * 0.85 + uCloudR * (0.55 + 1.05 * aSeed.y) * (0.6 + 0.6 * life);
  h = 0.5 + 2.4 * life * (0.4 + aSeed.w);
  ang = aSeed.x * 6.2831853 + uTime * uSurf * 0.5 / max(r, 2.0);
  size = uSize * (0.8 + aSeed.w * 0.9) * (0.7 + 0.6 * life);
  a = pow(sin(3.14159 * life), 1.2) * 0.85;
#elif KIND == 2
  // Inflow: dust dragged along the ground, spiraling into the base.
  life = fract(aSeed.z + uTime * 0.2);
  r = mix(uRBase + uCloudR * 3.0 + 14.0 * aSeed.y, uRBase * 0.8, life);
  h = 0.3 + aSeed.w * 1.2 + life * 1.8;
  ang = aSeed.x * 6.2831853 + life * 2.4;
  size = uSize * (0.6 + aSeed.w) * 0.7;
  a = smoothstep(0.0, 0.3, life) * (1.0 - smoothstep(0.7, 1.0, life)) * 0.45;
#else
  // Debris: chips of shingle, siding, and branches orbiting, climbing, and thrown out.
  life = fract(aSeed.z + uTime * (0.09 + 0.14 * aSeed.w));
  r = uRBase * (0.55 + 0.7 * aSeed.y) + uCloudR * aSeed.y * aSeed.y + life * uCloudR * 0.6;
  h = 0.2 + uCloudH * 2.4 * pow(life, 0.75) * (0.25 + 0.75 * aSeed.y);
  ang = aSeed.x * 6.2831853 + uTime * uSurf * 1.5 / max(r, 1.5);
  size = (0.07 + 0.38 * aSeed.w * aSeed.w * aSeed.w) * uSize;
  a = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.85, 1.0, life));
  // A flat chip tumbling: its outline flips edge on and back.
  c.x *= abs(sin(uTime * (3.0 + aSeed.y * 9.0) + aSeed.x * 20.0)) * 0.85 + 0.15;
  float tone = fract(aSeed.x * 7.13);
  vTint = tone < 0.6 ? vec3(0.022, 0.02, 0.018) : tone < 0.85 ? vec3(0.06, 0.045, 0.03) : vec3(0.12, 0.11, 0.1);
#endif
  vec3 center = uBase + vec3(-uSpeed * life * 0.8, 0.0, 0.0);
  vec3 off = vec3(cos(ang) * r, h, sin(ang) * r);
  vec3 world = center + off;
  // Drawn twice: the half behind the funnel axis before the funnel, the near half after.
  vec3 toCam = cameraPosition - uBase;
  float front = off.x * toCam.x + off.z * toCam.z;
  if (front * uSide < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float rot = aSeed.x * 40.0 + uTime * (aSeed.w - 0.5) * 0.9;
  c = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * c;
  mv.xy += c * size;
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vAlpha = a * uAlpha;
  vWorld = world;
  vVariant = floor(aSeed.w * 3.999);
  vShade = clamp(h / max(uCloudH, 1.0), 0.0, 1.0);
  vSeed = aSeed.x;
}
`;

const SWARM_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uDark;
uniform vec3 uLight;
uniform float uFlash;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vWorld;
varying float vVariant;
varying float vShade;
varying vec3 vTint;
varying float vSeed;
${NOISE}
${FOG}
void main() {
#if KIND == 3
  // Ragged chips, and every third piece a splintered board.
  float board = step(0.66, fract(vSeed * 3.7));
  vec2 c = vUv - 0.5;
  c.y *= mix(1.0, 3.2, board);
  float jag = noise3(vUv * 0.45 + vSeed * 11.0).r;
  if (max(abs(c.x), abs(c.y)) > 0.3 + 0.2 * jag) discard;
  vec3 col = vTint * (1.0 + uFlash * 0.6);
  float alpha = vAlpha;
#else
  vec2 uv = vUv * 0.5 + vec2(mod(vVariant, 2.0), floor(vVariant / 2.0)) * 0.5;
  vec4 t = texture2D(uMap, uv);
  float alpha = t.a * vAlpha;
  if (alpha < 0.004) discard;
  float lit = clamp(0.25 + 0.55 * vShade + (t.r - 0.86) * 2.2, 0.0, 1.0);
  vec3 col = mix(uDark, uLight, lit) * (1.0 + uFlash * 0.45);
#endif
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

interface Shell {
  uniforms: Record<string, THREE.IUniform>;
  meshes: THREE.Mesh[];
}

interface Swarm {
  geo: THREE.InstancedBufferGeometry;
  uniforms: Record<string, THREE.IUniform>;
  max: number;
}

export class Tornado {
  readonly group = new THREE.Group();
  spec: TornadoSpec = SPECS[0]!;
  /** Ground center of the funnel. */
  readonly base = new THREE.Vector3();
  /** Travel speed along +x, m/s. */
  speed = 0;
  /** 0 when the tornado is not on the ground. */
  strength = 0;
  private quality = 1;
  private readonly shells: Shell[] = [];
  private readonly swarms: Swarm[] = [];
  private readonly counts: number[] = [];

  constructor(kit: Kit, env: Env) {
    const shared = {
      uNoise: env.uNoise,
      uTime: env.uTime,
      uFogColor: env.uFogColor,
      uFogDensity: env.uFogDensity,
      uLightDir: env.uLightDir,
      uFlash: env.uFlash,
    };
    const grid = kit.geo('funnelGrid', () => new THREE.PlaneGeometry(1, 1, 72, 72));
    // Funnel: an outer veil and a denser core, each drawn back faces first, plus the wall cloud.
    const shell = (
      order: number,
      look: { dark: number; light: number; edge: number; solid: number; fadeTop?: number },
    ) => {
      const uniforms: Record<string, THREE.IUniform> = {
        ...shared,
        uH: { value: CLOUD_BASE },
        uRBase: { value: 1 },
        uRTop: { value: 5 },
        uCurve: { value: 2 },
        uWobble: { value: 1 },
        uSeed: { value: order * 1.7 },
        uInflate: { value: 1 },
        uBase: { value: new THREE.Vector3() },
        uTop: { value: new THREE.Vector3() },
        uSurf: { value: 10 },
        uAlpha: { value: 0.8 },
        uGap: { value: 0 },
        uEdge: { value: look.edge },
        uSolid: { value: look.solid },
        uFadeTop: { value: look.fadeTop ?? 2 },
        uDark: { value: new THREE.Color(look.dark) },
        uLight: { value: new THREE.Color(look.light) },
      };
      const meshes = [THREE.BackSide, THREE.FrontSide].map((side, i) => {
        const mat = kit.bin.add(
          new THREE.ShaderMaterial({
            uniforms,
            vertexShader: FUNNEL_VERT,
            fragmentShader: FUNNEL_FRAG,
            transparent: true,
            depthWrite: false,
            side,
          }),
        );
        const mesh = new THREE.Mesh(grid, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = order + i * 4;
        this.group.add(mesh);
        return mesh;
      });
      const s = { uniforms, meshes };
      this.shells.push(s);
      return s;
    };
    shell(10, { dark: 0x1a1d1c, light: 0x7d827b, edge: 0.9, solid: 0.25 });
    shell(11, { dark: 0x0c0e0e, light: 0x6a6f69, edge: 0.28, solid: 0.86 });
    shell(9, { dark: 0x0e1110, light: 0x353b38, edge: 0.7, solid: 0.55, fadeTop: 0.35 });

    // Particle swarms, also drawn in two halves around the funnel for correct layering.
    const quad = kit.geo('quad', () => new THREE.PlaneGeometry(1, 1));
    const swarm = (
      kind: number,
      max: number,
      seed: number,
      look: { dark: number; light: number; size: number; blending?: THREE.Blending },
    ) => {
      const geo = kit.bin.add(new THREE.InstancedBufferGeometry());
      geo.index = quad.index;
      geo.setAttribute('position', quad.attributes.position!);
      geo.setAttribute('uv', quad.attributes.uv!);
      const r = rng(seed);
      const seeds = new Float32Array(max * 4);
      for (let i = 0; i < seeds.length; i++) seeds[i] = r();
      geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
      geo.instanceCount = 0;
      const uniforms: Record<string, THREE.IUniform> = {
        ...shared,
        uMap: { value: kit.tex.puff },
        uRBase: { value: 1 },
        uCloudR: { value: 3 },
        uCloudH: { value: 3 },
        uSurf: { value: 10 },
        uSpeed: { value: 0 },
        uSize: { value: look.size },
        uAlpha: { value: 1 },
        uBase: { value: new THREE.Vector3() },
        uDark: { value: new THREE.Color(look.dark) },
        uLight: { value: new THREE.Color(look.light) },
      };
      [-1, 1].forEach((side) => {
        const mat = kit.bin.add(
          new THREE.ShaderMaterial({
            uniforms: { ...uniforms, uSide: { value: side } },
            vertexShader: SWARM_VERT,
            fragmentShader: SWARM_FRAG,
            defines: { KIND: kind },
            transparent: true,
            depthWrite: false,
            blending: look.blending ?? THREE.NormalBlending,
          }),
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = side < 0 ? 12 : 16 + kind;
        this.group.add(mesh);
      });
      this.swarms.push({ geo, uniforms, max });
    };
    swarm(0, MAX_PUFFS, 501, { dark: 0x0d0c0a, light: 0x463e35, size: 4.2 });
    swarm(1, MAX_DUST, 502, { dark: 0x1d1a16, light: 0x5a5043, size: 5.5 });
    swarm(2, MAX_INFLOW, 503, { dark: 0x2a2620, light: 0x6a6052, size: 3.2 });
    swarm(3, MAX_SPECKS, 504, { dark: 0, light: 0, size: 1 });
    this.group.visible = false;
  }

  configure(rating: number) {
    const s = (this.spec = SPECS[Math.max(0, Math.min(5, rating))]!);
    for (const [i, sh] of this.shells.entries()) {
      const u = sh.uniforms;
      const outer = i === 0;
      if (i < 2) {
        u.uRBase!.value = s.rBase * (outer ? 1.28 : 0.9);
        u.uRTop!.value = s.rTop * (outer ? 1.2 : 0.92);
        u.uCurve!.value = s.curve;
        u.uWobble!.value = s.wobble;
        u.uAlpha!.value = s.opacity * (outer ? 0.45 : 1);
        u.uGap!.value = s.gap * (outer ? 1.15 : 1);
        u.uSurf!.value = 6 + s.vmax * 0.2;
        u.uH!.value = CLOUD_BASE + 3;
      } else {
        // Wall cloud: a broad, rotating lowering of the cloud base the funnel hangs from.
        u.uRBase!.value = s.rTop * 1.15 + 3;
        u.uRTop!.value = s.rTop * 2.2 + 16;
        u.uCurve!.value = 1.6;
        u.uWobble!.value = 0.6;
        u.uAlpha!.value = 0.9;
        u.uGap!.value = 0;
        u.uSurf!.value = 5;
        u.uH!.value = 9;
      }
    }
    const [debris, dust, inflow, specks] = this.swarms;
    const set = (
      sw: Swarm | undefined,
      n: number,
      extra: (u: Record<string, THREE.IUniform>) => void,
    ) => {
      if (!sw) return;
      this.counts[this.swarms.indexOf(sw)] = Math.min(sw.max, n);
      sw.uniforms.uRBase!.value = s.rBase;
      sw.uniforms.uCloudR!.value = s.cloudR;
      sw.uniforms.uCloudH!.value = s.cloudH;
      sw.uniforms.uSurf!.value = s.vmax * 0.9;
      extra(sw.uniforms);
    };
    set(debris, s.puffs, (u) => (u.uSize!.value = 2.6 + s.rBase * 0.35));
    set(dust, s.dust, (u) => (u.uSize!.value = 3.5 + s.rBase * 0.4));
    set(inflow, 16 + rating * 8, (u) => (u.uSize!.value = 2.4 + rating * 0.3));
    set(specks, s.specks, (u) => (u.uSize!.value = 0.8 + rating * 0.08));
    this.applyCounts();
  }

  /** Particle budget multiplier for the adaptive quality fallback. */
  setQuality(q: number) {
    this.quality = q;
    this.applyCounts();
  }

  private applyCounts() {
    this.swarms.forEach((sw, i) => {
      sw.geo.instanceCount = Math.round((this.counts[i] ?? 0) * this.quality);
    });
  }

  /** Puts the funnel's ground contact at (x, z), moving along +x at `speed` m/s. */
  place(x: number, z: number, speed: number) {
    this.base.set(x, 0, z);
    this.speed = speed;
    const s = this.spec;
    // The parent circulation runs a little ahead of the ground contact.
    const top = new THREE.Vector3(x + 2.5 + s.rTop * 0.15, CLOUD_BASE + 3, z - 1.5);
    for (const [i, sh] of this.shells.entries()) {
      const u = sh.uniforms;
      if (i < 2) {
        (u.uBase!.value as THREE.Vector3).copy(this.base);
        (u.uTop!.value as THREE.Vector3).copy(top);
      } else {
        (u.uBase!.value as THREE.Vector3).set(top.x + 1, CLOUD_BASE - 3.5, top.z);
        (u.uTop!.value as THREE.Vector3).set(top.x + 4, CLOUD_BASE + 5.5, top.z - 2);
      }
    }
    for (const sw of this.swarms) {
      (sw.uniforms.uBase!.value as THREE.Vector3).copy(this.base);
      sw.uniforms.uSpeed!.value = speed;
    }
  }

  /** Radius of the damaging core, meters. */
  get core() {
    return this.spec.rBase * 1.1 + 1.5;
  }

  /**
   * Ground relative wind at a point: tangential flow peaking at the core
   * radius (counterclockwise seen from above), inflow near the ground, an
   * updraft in the core, and part of the storm's own motion.
   */
  wind(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const k = this.strength;
    if (k <= 0) return out.set(0, 0, 0);
    const dx = p.x - this.base.x;
    const dz = p.z - this.base.z;
    const r = Math.hypot(dx, dz) + 1e-3;
    const rm = this.core;
    const vmax = this.spec.vmax * k;
    const vt = r < rm ? (vmax * r) / rm : vmax * Math.pow(rm / r, 0.8);
    const low = Math.exp(-Math.max(0, p.y) / 9);
    const vr = -0.5 * vt * low;
    const core = Math.exp(-((r / (rm * 1.35)) ** 2));
    const vy =
      vmax *
      (0.4 * core * (1 - Math.exp(-Math.max(0, p.y) / 1.5)) +
        0.08 * Math.exp(-((r / (rm * 2.6)) ** 2)));
    const near = Math.exp(-((r / (rm * 4)) ** 2));
    const carry = this.speed * 0.35 * near;
    // The storm's own inflow from the south feeds the updraft, so lofted debris
    // tends to come down north of the track, as surveys usually find.
    const feed = -0.3 * vmax * Math.exp(-((r / (rm * 5)) ** 2)) * Math.min(1, Math.max(0, p.y) / 3);
    out.set((dz / r) * vt + (dx / r) * vr + carry, vy, (-dx / r) * vt + (dz / r) * vr + feed);
    if (p.y > CLOUD_BASE) out.y *= 0.3;
    return out;
  }
}

import * as THREE from 'three';
import type { DamageState } from '../science';
import { Atmosphere } from './atmosphere';
import { createCar } from './car';
import { Debris } from './debris';
import { createExtras, createGround } from './ground';
import { createHouse } from './house';
import { Kit, type Prop, type ReleaseOpts, type Storm } from './kit';
import { LAYOUT, TRACK_Z } from './layout';
import { createMobileHome } from './mobileHome';
import { createPoles } from './pole';
import { createTextures } from './textures';
import { Tornado, type Env } from './tornado';
import { createTree } from './trees';
import { Bin, disposeInstances, rng } from './util';

/**
 * Owns the renderer and everything in the scene. A pass rebuilds the block
 * intact, then moves the tornado across it; each prop schedules its own
 * damage for the moment the funnel reaches it. With reduced motion the same
 * pass is simulated instantly and only the aftermath is drawn.
 */

export type ObjectId = keyof DamageState;

/** Seconds for the funnel to cross from one edge of the frame to the other. */
const PASS_SECONDS = 7.5;
const STEP = 1 / 60;

interface Quality {
  dpr: number;
  shadow: number;
  particles: number;
}

const HIGHLIGHT = new THREE.Color(0xd9ccff);
/** Vertical field of view, about a 50 mm lens on a full frame camera at 16:9. */
const FOV = 33;

export class EfWorld {
  private readonly bin = new Bin();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 4000);
  private readonly kit: Kit;
  private readonly env: Env;
  private readonly atmosphere: Atmosphere;
  private readonly tornado: Tornado;
  private readonly debris: Debris;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly arc: THREE.PointLight;
  private readonly arcGlow: THREE.Sprite;
  private readonly ring: THREE.Mesh;
  private readonly resize: ResizeObserver;
  private props: Prop[] = [];
  private events: Array<{ x: number; run: () => void }> = [];
  private rating = 0;
  private x0 = -80;
  private x1 = 80;
  private passT = 0;
  private running = false;
  private time = 0;
  private power = 1;
  private flicker = 0;
  private arcT = -1;
  private highlight: ObjectId | null = null;
  private qualityLevel = 0;
  private slowFrames = 0;
  private frames = 0;
  private dtAvg = 1 / 60;
  private readonly baseCam = new THREE.Vector3(-21, 9.2, 52);
  private readonly target = new THREE.Vector3(1.5, 5.4, -4);
  private lights: Array<{ m: THREE.Material; base: number; color?: THREE.Color }> = [];
  private disposed = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly onPassEnd: () => void,
    private readonly onContextLost: () => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    // Shadows are redrawn every other frame (see render), which nobody can see at 60 fps.
    r.shadowMap.autoUpdate = false;
    r.setPixelRatio(this.quality.dpr);
    const canvas = r.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.addEventListener('webglcontextlost', this.lost);
    host.appendChild(canvas);

    this.kit = new Kit(
      this.bin,
      createTextures(this.bin, Math.min(8, r.capabilities.getMaxAnisotropy())),
    );
    this.env = {
      uNoise: { value: this.kit.tex.noise },
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x5d665e) },
      uFogDensity: { value: 0.0072 },
      uLightDir: { value: new THREE.Vector3(-0.82, 0.36, 0.16).normalize() },
      uFlash: { value: 0 },
    };
    this.scene.fog = new THREE.FogExp2(
      this.env.uFogColor.value.getHex(),
      this.env.uFogDensity.value,
    );
    this.scene.background = this.env.uFogColor.value.clone();

    // Light: soft storm skylight, a low warm sun from the west breaking under the cloud deck.
    this.hemi = new THREE.HemisphereLight(0x8a9890, 0x2e2b22, 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffcf9a, 2.6);
    this.sun.position.copy(this.env.uLightDir.value).multiplyScalar(90).add(this.target);
    this.sun.target.position.copy(this.target);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -46;
    sc.right = 46;
    sc.top = 34;
    sc.bottom = -30;
    sc.near = 20;
    sc.far = 190;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.sun.shadow.mapSize.setScalar(this.quality.shadow);
    this.scene.add(this.sun, this.sun.target);
    // Kept in the scene at zero so a power line arc flash never changes the light count.
    this.arc = new THREE.PointLight(0x9fe8ff, 0, 60, 1.6);
    this.scene.add(this.arc);
    this.arcGlow = new THREE.Sprite(
      this.bin.add(
        new THREE.SpriteMaterial({
          map: this.kit.tex.glow,
          color: 0xa8f0ff,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0,
        }),
      ),
    );
    this.arcGlow.scale.setScalar(16);
    this.scene.add(this.arcGlow);

    this.scene.environment = this.makeEnvironment();
    this.scene.environmentIntensity = 0.55;

    this.atmosphere = new Atmosphere(this.kit, this.env);
    this.scene.add(this.atmosphere.group);
    this.scene.add(createGround(this.kit));
    this.tornado = new Tornado(this.kit, this.env);
    this.scene.add(this.tornado.group);
    this.debris = new Debris(this.kit, (p, out) => this.tornado.wind(p, out), rng(42));
    this.scene.add(this.debris.root);

    this.ring = new THREE.Mesh(
      this.kit.geo('ring', () => new THREE.RingGeometry(0.9, 1, 96).rotateX(-Math.PI / 2)),
      this.bin.add(
        new THREE.MeshBasicMaterial({
          color: HIGHLIGHT,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      ),
    );
    this.ring.position.y = 0.06;
    this.ring.renderOrder = 40;
    this.scene.add(this.ring);

    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(this.target);
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
  }

  private get quality(): Quality {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return [
      { dpr, shadow: 2048, particles: 1 },
      { dpr: Math.min(dpr, 1.5), shadow: 1024, particles: 0.7 },
      { dpr: Math.min(dpr, 1.25), shadow: 1024, particles: 0.45 },
    ][this.qualityLevel]!;
  }

  private readonly lost = (e: Event) => {
    e.preventDefault();
    this.onContextLost();
  };

  /** Image based lighting from a simple storm sky: dark overhead, brighter at the horizon and toward the sun. */
  private makeEnvironment(): THREE.Texture {
    const envScene = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uSun: { value: this.env.uLightDir.value } },
      vertexShader:
        'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uSun; varying vec3 vDir; void main() {
        vec3 d = normalize(vDir);
        vec3 sky = mix(vec3(0.32, 0.36, 0.32), vec3(0.06, 0.075, 0.07), smoothstep(0.0, 0.6, d.y));
        vec3 ground = vec3(0.05, 0.05, 0.04);
        vec3 c = d.y > 0.0 ? sky : mix(vec3(0.2, 0.2, 0.17), ground, smoothstep(0.0, -0.3, d.y));
        c += vec3(1.2, 0.85, 0.5) * pow(max(dot(d, uSun), 0.0), 24.0) * 1.5;
        gl_FragColor = vec4(c, 1.0);
      }`,
    });
    const geo = new THREE.SphereGeometry(10, 32, 16);
    envScene.add(new THREE.Mesh(geo, mat));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(envScene, 0.02);
    pmrem.dispose();
    geo.dispose();
    mat.dispose();
    this.bin.add(rt);
    return rt.texture;
  }

  private fit() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.quality.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Narrow stages keep the whole block in frame by widening the view slightly.
    this.camera.fov = w / h < 1.6 ? FOV * (1.6 / (w / h)) ** 0.5 : FOV;
    this.camera.updateProjectionMatrix();
    if (!this.running) this.render();
  }

  /** Funnel start and end: just outside the frame at the track, for this rating's width. */
  private computeRun() {
    const s = this.tornado.spec;
    const reach = Math.max(s.rTop * 1.35, s.rBase + s.cloudR * 1.6) + 6;
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    const edge = (dir: -1 | 1) => {
      const p = new THREE.Vector3();
      for (let x = 0; Math.abs(x) < 400; x += dir * 1) {
        let out = true;
        for (const y of [0, 10]) {
          p.set(x, y, TRACK_Z).project(this.camera);
          if (dir < 0 ? p.x > -1.02 : p.x < 1.02) out = false;
        }
        if (out) return x;
      }
      return dir * 120;
    };
    this.x0 = edge(-1) - reach;
    this.x1 = edge(1) + reach;
  }

  /** Rebuilds the block and starts a pass. With `animate` false, jumps straight to the aftermath. */
  play(rating: number, damage: DamageState, animate: boolean) {
    if (this.disposed) return;
    this.clearPass();
    this.rating = rating;
    this.tornado.configure(rating);
    this.tornado.setQuality(this.quality.particles);
    this.computeRun();

    const k = this.kit;
    const t = LAYOUT.tree;
    this.props = [
      createHouse(k),
      createTree(k, { owner: 'tree', x: t.x, z: t.z, scale: 1, seed: 3 }),
      ...LAYOUT.smallTrees.map((st, i) =>
        createTree(k, { owner: 'treeSmall', x: st.x, z: st.z, scale: st.scale, seed: 11 + i }),
      ),
      createCar(k),
      createPoles(k),
      createMobileHome(k),
      createExtras(k),
    ];
    for (const p of this.props) this.scene.add(p.root);
    this.collectLights();
    this.power = 1;
    this.flicker = 0;
    this.arcT = -1;

    const states: Record<string, number> = {
      house: damage.house,
      tree: damage.tree,
      treeSmall: damage.tree,
      car: damage.car,
      pole: damage.pole,
      mobileHome: damage.mobileHome,
      extras: rating,
    };
    const storm = this.storm(rng(1000 + rating));
    for (const p of this.props) p.plan(states[p.id] ?? 0, storm);

    this.passT = 0;
    this.running = true;
    this.tornado.strength = 1;
    this.tornado.group.visible = true;
    this.placeFunnel();
    this.applyHighlight();
    // Compile every shader now rather than stalling the first frames of the pass.
    this.renderer.compile(this.scene, this.camera);
    if (!animate) {
      // Simulate the whole pass and ten seconds of settling afterward, then draw one frame.
      let guard = 0;
      let settle = 0;
      while (settle < 10 / STEP && guard < 60 / STEP) {
        this.step(STEP, true);
        if (!this.running) settle++;
        guard++;
      }
      this.camera.position.copy(this.baseCam);
      this.camera.lookAt(this.target);
      this.render();
    }
  }

  private storm(rand: () => number): Storm {
    const tornado = this.tornado;
    const rating = () => this.rating;
    return {
      rand,
      get rating() {
        return rating();
      },
      get x() {
        return tornado.base.x;
      },
      get core() {
        return tornado.core;
      },
      at: (x, run) => this.events.push({ x, run }),
      release: (obj: THREE.Object3D, opts?: ReleaseOpts) => this.debris.release(obj, opts),
      shatter: (at, n) =>
        this.debris.shatter(at, Math.round(n * (0.5 + this.quality.particles * 0.5))),
      wind: (p, out) => this.tornado.wind(p, out),
      powerOut: (at) => {
        if (this.power <= 0) return;
        this.power = 0;
        this.flicker = 0.7;
        this.arcT = 0;
        this.arc.position.copy(at);
        this.arcGlow.position.copy(at);
      },
    };
  }

  private clearPass() {
    // Geometry and materials are shared and cached; only per pass buffers are freed here.
    for (const p of this.props) {
      p.root.removeFromParent();
      p.dispose?.();
      disposeInstances(p.root);
    }
    this.props = [];
    this.events = [];
    this.debris.clear();
    this.running = false;
  }

  private collectLights() {
    const seen = new Set<THREE.Material>();
    this.lights = [];
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || seen.has(m) || m.userData.light == null) return;
      seen.add(m);
      const base = m.userData.light as number;
      const color = (m as THREE.MeshBasicMaterial).color;
      this.lights.push({
        m,
        base,
        color: color ? color.clone().multiplyScalar(1 / base) : undefined,
      });
    });
  }

  private placeFunnel() {
    const t = Math.min(1, this.passT / PASS_SECONDS);
    const x = this.x0 + (this.x1 - this.x0) * t;
    this.tornado.place(x, TRACK_Z, (this.x1 - this.x0) / PASS_SECONDS);
  }

  /** Advances the simulation by one step. */
  private step(dt: number, offline = false) {
    this.time += dt;
    this.env.uTime.value = this.time;
    if (this.running) {
      this.passT += dt;
      this.placeFunnel();
      const x = this.tornado.base.x;
      if (this.events.length) {
        const due = this.events.filter((e) => e.x <= x);
        if (due.length) {
          this.events = this.events.filter((e) => e.x > x);
          due.sort((a, b) => a.x - b.x).forEach((e) => e.run());
        }
      }
      // Brownouts as the funnel works on the lines, even when the poles stand.
      if (
        this.rating >= 1 &&
        this.power > 0 &&
        Math.abs(x - LAYOUT.pole.x) < this.tornado.core + 6
      ) {
        this.flicker = Math.max(this.flicker, 0.25);
      }
      if (this.passT >= PASS_SECONDS) {
        this.running = false;
        this.tornado.strength = 0;
        this.tornado.group.visible = false;
        for (const e of this.events) e.run();
        this.events = [];
        if (!offline) this.onPassEnd();
      }
    }
    const storm = this.stormView;
    for (const p of this.props) p.update?.(dt, storm);
    this.debris.step(dt);
  }

  private stormCache: Storm | null = null;
  private get stormView(): Storm {
    if (!this.stormCache) this.stormCache = this.storm(rng(7));
    return this.stormCache;
  }

  /** One displayed frame: simulation, sky, lights, camera, then render. */
  frame(dt: number) {
    if (this.disposed) return;
    this.watchQuality(dt);
    // Fixed size substeps keep the debris stable and the pass in real time at any frame rate.
    const n = Math.min(4, Math.ceil(dt / STEP - 0.01));
    for (let i = 0; i < n; i++) this.step(dt / n);
    this.atmosphere.update(dt, this.tornado.base.x);
    this.updateLights(dt);
    this.updateCamera();
    this.render(false);
  }

  private updateLights(dt: number) {
    const flash = this.atmosphere.flash;
    this.env.uFlash.value = flash;
    this.hemi.intensity = 1.0 + flash * 0.8;
    // Power: flicker while lines are stressed, then dark once the pole is down.
    let level = this.power;
    if (this.flicker > 0) {
      this.flicker -= dt;
      level = Math.random() < 0.45 ? 0.15 : 1;
      if (this.power <= 0 && this.flicker <= 0) level = 0;
    }
    for (const l of this.lights) {
      const m = l.m as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
      if ((m as THREE.SpriteMaterial).isSpriteMaterial) m.opacity = l.base * level;
      else if (l.color) m.color.copy(l.color).multiplyScalar(Math.max(0.04, l.base * level));
    }
    if (this.arcT >= 0) {
      this.arcT += dt;
      const t = this.arcT;
      // A blue green transformer flash: a couple of bright pulses fading over a second.
      const f = Math.exp(-t * 4) * (0.6 + 0.4 * Math.sin(t * 60));
      this.arc.intensity = 260 * f;
      (this.arcGlow.material as THREE.SpriteMaterial).opacity = Math.min(0.9, f);
      if (t > 1.5) {
        this.arcT = -1;
        this.arc.intensity = 0;
        (this.arcGlow.material as THREE.SpriteMaterial).opacity = 0;
      }
    }
    const ring = this.ring.material as THREE.MeshBasicMaterial;
    ring.opacity = this.highlight ? 0.55 + Math.sin(this.time * 3) * 0.2 : 0;
  }

  private updateCamera() {
    const t = this.time;
    // A slow drift, like a handheld camera on a tripod in the wind.
    const p = this.camera.position.copy(this.baseCam);
    p.x += Math.sin(t * 0.11) * 1.1;
    p.y += Math.sin(t * 0.07) * 0.35;
    p.z += Math.cos(t * 0.09) * 0.7;
    const look = this.target.clone();
    if (this.running && this.rating >= 3) {
      const near = Math.exp(-(((this.tornado.base.x - this.target.x) / 32) ** 2));
      // A gentle buffeting: a few incommensurate wobbles rather than per frame jitter.
      const a = 0.05 * (this.rating - 2) * near;
      look.x += (Math.sin(t * 11.3) + Math.sin(t * 17.9 + 1.3) * 0.6) * a;
      look.y += (Math.sin(t * 13.7 + 0.4) + Math.sin(t * 7.1 + 2.1) * 0.5) * a;
      p.y += Math.sin(t * 9.2 + 0.8) * a * 0.4;
    }
    this.camera.lookAt(look);
  }

  /** Drops to a cheaper level when frames run long (below about 54 fps), never back up. */
  private watchQuality(dt: number) {
    this.frames++;
    if (this.frames < 90 || this.qualityLevel >= 2) return;
    this.dtAvg += (dt - this.dtAvg) * 0.1;
    this.slowFrames = this.dtAvg > 0.0185 ? this.slowFrames + 1 : 0;
    if (this.slowFrames > 45 * (this.qualityLevel + 1)) {
      this.qualityLevel++;
      this.slowFrames = 0;
      this.frames = 0;
      const q = this.quality;
      this.renderer.setPixelRatio(q.dpr);
      this.fit();
      if (this.sun.shadow.mapSize.x !== q.shadow) {
        this.sun.shadow.mapSize.setScalar(q.shadow);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.tornado.setQuality(q.particles);
      this.atmosphere.setQuality(q.particles);
      this.host.dataset.quality = String(this.qualityLevel);
    }
  }

  setHighlight(id: ObjectId | null) {
    this.highlight = id;
    this.applyHighlight();
    if (!this.running) this.render();
  }

  private applyHighlight() {
    for (const owner of ['house', 'tree', 'car', 'pole', 'mobileHome']) {
      const on = owner === this.highlight;
      for (const m of this.kit.materialsOf(owner)) {
        const s = m as THREE.MeshStandardMaterial;
        if (!s.isMeshStandardMaterial) continue;
        if (s.userData.emissive0 === undefined) s.userData.emissive0 = s.emissive.getHex();
        if (on) {
          if (s.emissiveMap) s.emissive.setScalar(0.42);
          else s.emissive.copy(s.color).multiplyScalar(0.42);
        } else s.emissive.setHex(s.userData.emissive0 as number);
      }
    }
    const mark = this.props.find((p) => p.id === this.highlight)?.mark;
    this.ring.visible = !!mark;
    if (mark) {
      this.ring.position.set(mark.x, 0.06, mark.z);
      this.ring.scale.setScalar(mark.r);
    }
    (this.ring.material as THREE.MeshBasicMaterial).opacity = mark ? 0.6 : 0;
  }

  private shadowTick = 0;

  /** Draws a frame. Animated frames refresh shadows every other frame; stills always do. */
  render(still = true) {
    if (this.disposed) return;
    const every = this.qualityLevel === 0 ? 2 : 3;
    if (still || this.shadowTick++ % every === 0 || !this.sun.shadow.map) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.resize.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.lost);
    this.clearPass();
    this.atmosphere.dispose();
    this.sun.shadow.map?.dispose();
    this.bin.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

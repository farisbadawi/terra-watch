import * as THREE from 'three';
import type { Kit, Prop, Storm } from './kit';
import { LAYOUT } from './layout';
import { tiled } from './textures';
import { between, boxGeo, boxMesh, detachInstance, instanceX, own, rng } from './util';

/**
 * The lot and its surroundings: lawn over gently rolling land, a two lane
 * road with a dashed center line, the driveway and front walk, a split rail
 * fence, a mailbox and trash cart, and in the haze, neighbors' houses, a
 * barn, and a tree line along the horizon.
 */

const SIZE = 900;

/** Cheap smooth 2D noise for the terrain and color variation. */
function smoothNoise(seed: number) {
  const r = rng(seed);
  const p = Array.from({ length: 6 }, () => [r() * 6.28, 0.004 + r() * 0.01, 0.004 + r() * 0.01]);
  return (x: number, z: number) =>
    p.reduce((a, [ph, fx, fz]) => a + Math.sin(x * fx! + ph!) * Math.cos(z * fz! - ph!), 0) /
    p.length;
}

export function createGround(kit: Kit): THREE.Group {
  const { tex, bin } = kit;
  const g = new THREE.Group();
  const o = 'ground';

  // Lawn and fields: vertex colors add large scale patches the tiling texture cannot.
  const lawnGeo = kit.geo('lawn', () => {
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, 150, 150);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const hills = smoothNoise(3);
    const patch = smoothNoise(5);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      uv.setXY(i, x, -z);
      const d = Math.hypot(x, z * 1.4);
      const rise = THREE.MathUtils.smoothstep(d, 70, 320);
      pos.setY(i, (hills(x, z) * 0.5 + 0.5) * 9 * rise - 0.02);
      const c = 0.86 + patch(x * 6, z * 6) * 0.2 + patch(x * 21, z * 17) * 0.08;
      const dry = Math.max(0, patch(x * 3 + 50, z * 3)) * 0.25 * rise;
      colors[i * 3] = c + dry * 0.5;
      colors[i * 3 + 1] = c + dry * 0.25;
      colors[i * 3 + 2] = c * 0.95;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  });
  const lawn = new THREE.Mesh(
    lawnGeo,
    kit.std(o, 'grass', () => ({
      map: tiled(bin, tex.grass, 4),
      vertexColors: true,
      roughness: 0.96,
      color: 0xd8dccb,
    })),
  );
  lawn.receiveShadow = true;
  g.add(lawn);

  g.add(grassTufts(kit));

  // Road: wet looking asphalt with a worn edge, dashed yellow center line, white edge lines.
  const { z: rz, width: rw } = LAYOUT.road;
  const strip = (w: number, d: number, x: number, z: number, y: number, m: THREE.Material) => {
    const geo = kit.geo(`strip:${w}:${d}:${x}:${z}`, () => {
      const p = new THREE.PlaneGeometry(w, d);
      p.rotateX(-Math.PI / 2);
      const pos = p.attributes.position as THREE.BufferAttribute;
      const uv = p.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + x, -(pos.getZ(i) + z));
      return p;
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const asphalt = kit.std(o, 'asphalt', () => ({
    map: tiled(bin, tex.asphalt, 4),
    roughnessMap: tiled(bin, tex.asphaltRough, 6),
    roughness: 0.85,
    color: 0xc4c4c4,
    envMapIntensity: 0.9,
  }));
  strip(SIZE, rw, 0, rz, 0.02, asphalt);
  const shoulder = kit.std(o, 'shoulder', () => ({
    map: tiled(bin, tex.concrete, 2),
    color: 0x7c776c,
    roughness: 1,
  }));
  strip(SIZE, 0.5, 0, rz - rw / 2 - 0.2, 0.012, shoulder);
  strip(SIZE, 0.5, 0, rz + rw / 2 + 0.2, 0.012, shoulder);
  const white = kit.std(o, 'paintWhite', () => ({ color: 0xd8d8d2, roughness: 0.55 }));
  const yellow = kit.std(o, 'paintYellow', () => ({ color: 0xc9a23a, roughness: 0.55 }));
  strip(SIZE, 0.12, 0, rz - rw / 2 + 0.25, 0.028, white);
  strip(SIZE, 0.12, 0, rz + rw / 2 - 0.25, 0.028, white);
  const dash = new THREE.InstancedMesh(
    kit.geo('dash', () => new THREE.PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2)),
    yellow,
    80,
  );
  for (let i = 0; i < 80; i++)
    dash.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-480 + i * 12, 0.03, rz));
  dash.receiveShadow = true;
  g.add(dash);

  // Driveway and front walk, with expansion joints.
  const conc = kit.std(o, 'concrete', () => ({ map: tiled(bin, tex.concrete, 2), roughness: 0.9 }));
  const { x0, x1, z0 } = LAYOUT.driveway;
  const dz1 = rz - rw / 2 - 0.45;
  strip(x1 - x0, dz1 - z0, (x0 + x1) / 2, (z0 + dz1) / 2, 0.016, conc);
  const joint = kit.std(o, 'joint', () => ({ color: 0x4a4844, roughness: 1 }));
  for (let z = z0 + 3; z < dz1; z += 3) strip(x1 - x0, 0.03, (x0 + x1) / 2, z, 0.019, joint);
  const hx = LAYOUT.house.x;
  const walkZ0 = LAYOUT.house.z + 6.4;
  strip(1.2, dz1 - walkZ0, hx - 1, (walkZ0 + dz1) / 2, 0.016, conc);

  // Neighbors in the haze: simple houses with lit windows, a barn, a tree line.
  const far = new THREE.Group();
  g.add(far);
  const r = rng(77);
  const wall = kit.std(o, 'farWall', () => ({ color: 0x8d8a80, roughness: 0.9 }));
  const wall2 = kit.std(o, 'farWall2', () => ({ color: 0x6f7a7c, roughness: 0.9 }));
  const barnMat = kit.std(o, 'barn', () => ({ color: 0x6a2a22, roughness: 0.9 }));
  const farRoof = kit.std(o, 'farRoof', () => ({ color: 0x2c2b2b, roughness: 0.9 }));
  const lit = kit.other('farLit', () => {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 0.7, 0.4).multiplyScalar(2.2),
    });
    m.userData.light = 2.2;
    return m;
  });
  const prism = kit.geo('prism', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0, 0.5);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    geo.translate(0, 0, -0.5);
    return geo;
  });
  const house = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    m: THREE.Material,
    rot: number,
  ) => {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rot;
    const body = boxMesh(bin, w, h, d, { x: 0, y: h / 2, z: 0 }, m);
    const roof = new THREE.Mesh(prism, farRoof);
    roof.scale.set(d + 0.6, d * 0.9, w + 0.6);
    roof.rotation.y = Math.PI / 2;
    roof.position.y = h;
    roof.castShadow = true;
    grp.add(body, roof);
    for (let k = 0; k < 2; k++) {
      if (r() < 0.35) continue;
      const win = new THREE.Mesh(
        kit.geo('farWin', () => new THREE.PlaneGeometry(1, 0.9)),
        lit,
      );
      win.position.set(-w / 4 + k * (w / 2), h * 0.55, d / 2 + 0.02);
      grp.add(win);
    }
    far.add(grp);
  };
  house(-70, -105, 11, 8, 3, wall, 0.05);
  house(-28, -118, 12, 8, 3, wall2, -0.04);
  house(18, -112, 10, 7.5, 3, wall, 0.1);
  house(62, -124, 12, 9, 3, wall2, -0.08);
  house(-120, -130, 10, 8, 3, wall2, 0.12);
  house(110, -104, 9, 7, 2.8, wall, 0.2);
  house(-150, -60, 10, 8, 3, wall2, 1.4);
  // Barn and silo to the right.
  {
    const grp = new THREE.Group();
    grp.position.set(170, 0, -165);
    grp.add(boxMesh(bin, 18, 7, 12, { x: 0, y: 3.5, z: 0 }, barnMat));
    const roof = new THREE.Mesh(prism, farRoof);
    roof.scale.set(13, 9, 19);
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 7;
    grp.add(roof);
    const silo = new THREE.Mesh(
      kit.geo('silo', () => new THREE.CylinderGeometry(2.6, 2.6, 15, 16)),
      kit.std(o, 'silo', () => ({ color: 0x9aa0a2, roughness: 0.5, metalness: 0.5 })),
    );
    silo.position.set(13, 7.5, -2);
    grp.add(silo);
    far.add(grp);
  }
  // Tree line: rounded crowns on short trunks, thick enough to read as woods in the fog.
  const crownMat = kit.std(o, 'farTrees', () => ({ color: 0x27301f, roughness: 1 }));
  const crown = kit.geo('farCrown', () => {
    // A lumpy crown: an icosphere pushed in and out by low frequency noise.
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const lump = smoothNoise(9);
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i);
      const k = 1 + lump(v.x * 260, v.z * 260 + v.y * 180) * 0.22;
      v.multiplyScalar(k);
      if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.3;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  });
  const N = 720;
  const woods = new THREE.InstancedMesh(crown, crownMat, N);
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < N * 2 && placed < N; i++) {
    let x: number;
    let z: number;
    const band = r();
    if (band < 0.72) {
      x = between(r, -520, 520);
      z = between(r, -260, -175) - Math.abs(x) * 0.04;
    } else if (band < 0.86) {
      x = between(r, -330, -170);
      z = between(r, -170, 30);
    } else {
      x = between(r, 190, 360);
      z = between(r, -170, 20);
    }
    if (Math.abs(x - 170) < 34 && z > -190 && z < -140) continue;
    const s = between(r, 3.5, 7);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6);
    mtx.compose(
      new THREE.Vector3(x, s * 0.8 + 2, z),
      q,
      new THREE.Vector3(s * 1.2, s * between(r, 0.75, 1.05), s * 1.2),
    );
    woods.setMatrixAt(placed, mtx);
    woods.setColorAt(placed, col.setScalar(between(r, 0.7, 1.2)));
    placed++;
  }
  woods.count = placed;
  far.add(woods);
  far.traverse((m) => {
    m.receiveShadow = false;
  });

  // The next poles out along the line, so the wires have somewhere to go.
  const wood = kit.std(o, 'pole', () => ({
    map: tiled(bin, tex.wood, 0.6, 2.4),
    color: 0xa8937a,
    roughness: 0.9,
  }));
  for (const x of [LAYOUT.pole.x - 38, LAYOUT.pole2.x + 38]) {
    const p = new THREE.Mesh(
      kit.geo('farPole', () =>
        new THREE.CylinderGeometry(0.12, 0.16, 11.3, 10).translate(0, 5.65, 0),
      ),
      wood,
    );
    p.position.set(x, 0, LAYOUT.pole.z);
    const arm = boxMesh(bin, 0.1, 0.1, 2.4, { x: 0.14, y: 10.55, z: 0 }, wood);
    p.add(arm);
    p.castShadow = true;
    g.add(p);
  }
  return g;
}

/**
 * Tufts of grass over the lawn, densest in the foreground, swaying in the
 * wind. Three crossed cards each, all in one instanced draw.
 */
function grassTufts(kit: Kit): THREE.InstancedMesh {
  const geo = kit.geo('tuft', () => {
    const parts = [0, 1, 2].map((i) => {
      const p = new THREE.PlaneGeometry(1, 1);
      p.translate(0, 0.5, 0);
      p.rotateY((i * Math.PI) / 3);
      return p;
    });
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const p of parts) {
      const base = pos.length / 3;
      pos.push(...(p.attributes.position!.array as Float32Array));
      uv.push(...(p.attributes.uv!.array as Float32Array));
      for (const i of p.index!.array as Uint16Array) idx.push(base + i);
      p.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    // Normals point up, so the cards shade like the lawn instead of like walls.
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setIndex(idx);
    return g;
  });
  const time = { value: 0 };
  const mat = kit.std('ground', 'tufts', () => ({
    map: kit.tex.blades,
    alphaTest: 0.5,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.95,
    color: 0xb4ba9e,
  }));
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 root = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        float gust = sin(uSway * 2.1 + root.x * 0.35 + root.y * 0.2) * 0.5 + sin(uSway * 5.3 + root.x) * 0.2;
        transformed.x += position.y * position.y * (0.25 + gust * 0.3);`,
      );
    // Both faces of a card keep the upward normal; flipping it would light the back faces from below.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n  normal = normalize(vNormal);',
    );
  };
  mat.customProgramCacheKey = () => 'tufts';
  const N = 16000;
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  const r = rng(91);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const col = new THREE.Color();
  const { z: rz, width: rw } = LAYOUT.road;
  let n = 0;
  for (let i = 0; i < N * 3 && n < N; i++) {
    // Twice as many in the foreground, where each tuft is big enough to see.
    const fore = r() < 0.55;
    const x = between(r, -70, 70);
    const z = fore ? between(r, rz + rw / 2 + 0.4, 36) : between(r, -22, rz - rw / 2 - 0.4);
    const hx = LAYOUT.house.x;
    const hz = LAYOUT.house.z;
    if (Math.abs(x - hx) < 6 && z > hz - 4.6 && z < hz + 6.4) continue;
    if (Math.abs(x - LAYOUT.mobileHome.x) < 7.6 && Math.abs(z - LAYOUT.mobileHome.z) < 2.4)
      continue;
    if (
      x > LAYOUT.driveway.x0 - 0.2 &&
      x < LAYOUT.driveway.x1 + 0.2 &&
      z > LAYOUT.driveway.z0 &&
      z < rz
    )
      continue;
    const h = between(r, 0.1, 0.24);
    q.setFromAxisAngle(pt.set(0, 1, 0), r() * Math.PI);
    m.compose(pt.set(x, 0, z), q, sc.set(h * between(r, 1.2, 1.8), h, h * between(r, 1.2, 1.8)));
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, col.setScalar(between(r, 0.85, 1.1)));
    n++;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => {
    time.value = performance.now() / 1000;
  };
  return mesh;
}

/** Small things around the lot that no rating table lists but every survey photo shows. */
export function createExtras(kit: Kit): Prop {
  const o = 'extras';
  const { bin, tex } = kit;
  const root = new THREE.Group();
  const rail = kit.std(o, 'rail', () => ({
    map: tiled(bin, tex.wood, 0.5, 2),
    color: 0xb7a58c,
    roughness: 0.9,
  }));
  const metal = kit.std(o, 'metal', () => ({ color: 0x2a2c2e, roughness: 0.5, metalness: 0.6 }));
  const bin1 = kit.std(o, 'cart', () => ({ color: 0x23412e, roughness: 0.6 }));
  const lid = kit.std(o, 'lid', () => ({ color: 0x1c3324, roughness: 0.5 }));

  // Split rail fence along the back of the lots, batched until pieces break off.
  const { z: fz, x0, x1 } = LAYOUT.fence;
  const postXs: number[] = [];
  for (let x = x0; x <= x1; x += 3) postXs.push(x);
  const posts = new THREE.InstancedMesh(boxGeo(bin, 0.14, 1.25, 0.14), rail, postXs.length);
  const rails = new THREE.InstancedMesh(boxGeo(bin, 3.1, 0.1, 0.07), rail, (postXs.length - 1) * 2);
  postXs.forEach((x, i) => {
    posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.62, fz));
    if (i === postXs.length - 1) return;
    [0.45, 0.95].forEach((y, k) =>
      rails.setMatrixAt(i * 2 + k, new THREE.Matrix4().makeTranslation(x + 1.5, y, fz + 0.09)),
    );
  });
  for (const m of [posts, rails]) {
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  // Mailbox on a post by the driveway, and a trash cart at the curb.
  const mailbox = new THREE.Group();
  mailbox.add(
    boxMesh(bin, 0.1, 1.05, 0.1, { x: LAYOUT.mailbox.x, y: 0.52, z: LAYOUT.mailbox.z }, rail),
    boxMesh(bin, 0.5, 0.24, 0.22, { x: LAYOUT.mailbox.x, y: 1.15, z: LAYOUT.mailbox.z }, metal),
  );
  root.add(mailbox);
  const cart = new THREE.Group();
  cart.position.set(LAYOUT.driveway.x1 + 0.7, 0, LAYOUT.road.z - LAYOUT.road.width / 2 - 1.1);
  cart.add(
    boxMesh(bin, 0.6, 1.0, 0.7, { x: 0, y: 0.52, z: 0 }, bin1),
    boxMesh(bin, 0.64, 0.06, 0.76, { x: 0, y: 1.05, z: 0 }, lid),
  );
  root.add(cart);
  own(root, o);

  let tip: { t: number } | null = null;
  const v = new THREE.Vector3();
  const plan = (rating: number, s: Storm) => {
    const when = (obj: THREE.Object3D) =>
      obj.getWorldPosition(v).x - s.core * (0.6 + s.rand() * 0.6);
    root.updateMatrixWorld(true);
    if (rating === 0) s.at(cart.position.x - s.core * 0.7, () => (tip = { t: 0 }));
    else s.at(when(cart), () => s.release(cart, { drag: 1.4, spin: 5, kick: 2, pickup: 14 }));
    if (rating >= 2) s.at(when(mailbox), () => s.release(mailbox, { drag: 1.2, spin: 6, kick: 2 }));
    const p = rating >= 3 ? 1 : rating === 2 ? 0.7 : rating === 1 ? 0.25 : 0;
    for (let i = 0; i < rails.count; i++) {
      if (((i * 37) % 100) / 100 >= p) continue;
      s.at(instanceX(rails, i) - s.core * (0.6 + s.rand() * 0.6), () =>
        s.release(detachInstance(rails, i), { drag: 1.3, spin: 5, flat: true, kick: 2 }),
      );
    }
    if (rating >= 3)
      for (let i = 0; i < posts.count; i++)
        s.at(instanceX(posts, i) - s.core * (0.6 + s.rand() * 0.6), () =>
          s.release(detachInstance(posts, i), { drag: 0.9, spin: 4, flat: true, kick: 2 }),
        );
  };
  const update = (dt: number) => {
    if (!tip) return;
    // At EF0 the cart just blows over.
    tip.t += dt;
    const k = Math.min(1, tip.t / 0.7);
    cart.rotation.z = -(Math.PI / 2 - 0.08) * k * k;
    cart.position.y = 0.32 * k * k + Math.sin(k * Math.PI) * 0.1;
    if (k >= 1) tip = null;
  };
  return { id: o, root, mark: { x: 0, z: 0, r: 0 }, plan, update };
}

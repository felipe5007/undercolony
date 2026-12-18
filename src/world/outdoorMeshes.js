// Mallas del exterior (0.5): suelo continuo con el del nido, hierba gigante (con vaivén por
// viento), hojas caídas, ramas, raíces, rocas, musgo, hongos, flores, rocío, charcos,
// restos en descomposición y bolitas de tierra excavada. Todo se genera a partir de las
// mismas primitivas que usa la colisión (surface.js).

import * as THREE from 'three';
import { WALK, FAR, UNDER } from './surface.js';
import { groundColor } from './terrain.js';
import { mulberry32 } from './noise.js';

const _c = new THREE.Color(), _c2 = new THREE.Color();

// Acumulador simple de geometría (posición, normal, color, uv y atributos extra)
class Builder {
  constructor(extra = []) { this.p = []; this.n = []; this.c = []; this.uv = []; this.i = []; this.extra = Object.fromEntries(extra.map(k => [k, []])); }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, col, u = 0, v = 0, ex = null) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); this.uv.push(u, v);
    for (const k in this.extra) this.extra[k].push(ex ? ex[k] : 0);
    return this.count - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  // añade una geometría de three transformada por fn(vec3, normal) y coloreada por col(pos, normal)
  addGeo(geo, xf, colFn) {
    const pa = geo.attributes.position, na = geo.attributes.normal, base = this.count;
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let k = 0; k < pa.count; k++) {
      p.fromBufferAttribute(pa, k); n.fromBufferAttribute(na, k);
      xf(p, n);
      this.vert(p.x, p.y, p.z, n.x, n.y, n.z, colFn(p, n, k));
    }
    const idx = geo.index;
    if (idx) for (let k = 0; k < idx.count; k++) this.i.push(base + idx.getX(k));
    else for (let k = 0; k < pa.count; k++) this.i.push(base + k);
  }
  build(recomputeNormals = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const k in this.extra) g.setAttribute(k, new THREE.Float32BufferAttribute(this.extra[k], 1));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    if (recomputeNormals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- suelo ----------
function groundRing(surface, N, inner, outer, step, hfn, sink) {
  const n = Math.round(2 * outer / step) + 1;
  const B = new Builder(['aSky']);
  const e = step * 0.5;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -outer + i * step, z = -outer + j * step;
    let y = hfn(x, z);
    if (Math.abs(x) < sink && Math.abs(z) < sink) y -= 0.06; // solape bajo la malla vecina
    const nx = hfn(x - e, z) - hfn(x + e, z), nz = hfn(x, z - e) - hfn(x, z + e), ny = 2 * e;
    const l = Math.hypot(nx, ny, nz);
    groundColor(surface, N, x, y, z, _c);
    B.vert(x, y, z, nx / l, ny / l, nz / l, _c, 0, 0, { aSky: 1 });
  }
  const inside = (x, z) => Math.abs(x) < inner && Math.abs(z) < inner;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const x0 = -outer + i * step, z0 = -outer + j * step, x1 = x0 + step, z1 = z0 + step;
    if (inside(x0, z0) && inside(x1, z0) && inside(x0, z1) && inside(x1, z1)) continue;
    const a = i + n * j, b = a + 1, c = a + n, d = c + 1;
    B.tri(a, c, b); B.tri(b, c, d);
  }
  return B.build();
}

// ---------- texturas procedurales ----------
function leafTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128);
  const rnd = mulberry32(77);
  // manchas
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,40,20,${0.04 + rnd() * 0.1})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 128, 2 + rnd() * 12, 0, 6.3); g.fill(); }
  // nervio central y secundarios
  g.strokeStyle = 'rgba(255,250,220,0.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
  g.lineWidth = 1.4;
  for (let i = 1; i < 12; i++) {
    const x = i * 21;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 14, 64 + s * 30, x + 30, 64 + s * 58); g.stroke(); }
  }
  g.strokeStyle = 'rgba(40,30,10,0.18)'; g.lineWidth = 0.6;
  for (let i = 0; i < 260; i++) { const x = rnd() * 256, y = rnd() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 14); g.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- material de hierba con vaivén ----------
export function makeSwayMaterial(base, uniforms) {
  const inject = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSway; attribute float aPhase;
uniform float uTime; uniform vec3 uWind; uniform float uGust;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float w = length(uWind);
  float s = aSway * (w * (0.65 + 0.35 * sin(uTime * 1.3 + aPhase)) + uGust * sin(uTime * 4.1 + aPhase * 1.7));
  vec3 dir = w > 0.001 ? uWind / w : vec3(1.0, 0.0, 0.0);
  transformed += dir * s * 4.0 + vec3(0.0, -abs(s) * 0.8, 0.0); }`);
  };
  base.onBeforeCompile = inject;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = inject;
  return { mat: base, depth };
}

export function buildOutdoor(surface, terrainMat, N) {
  const group = new THREE.Group(); group.name = 'outdoor';
  const rnd = mulberry32(surface.seed * 13 + 3);
  const R = (a, b) => a + (b - a) * rnd();
  const H = (x, z) => surface.height(x, z);

  // suelo: anillo fino del área explorable + anillo lejano (sólo visual)
  const ringWalk = new THREE.Mesh(groundRing(surface, N, UNDER - 1, WALK + 1, 1, H, UNDER + 1), terrainMat);
  const ringFar = new THREE.Mesh(groundRing(surface, N, WALK - 1, FAR, 4, (x, z) => surface.rawHeight(x, z), WALK + 1), terrainMat);
  ringWalk.receiveShadow = ringFar.receiveShadow = true;
  ringWalk.name = 'ground'; ringFar.name = 'groundFar';
  group.add(ringWalk, ringFar);

  // ---------- rocas, musgo, hongos (elipsoides) y cápsulas ----------
  const rocks = new Builder(), solids = new Builder();
  const ico = [new THREE.IcosahedronGeometry(1, 1), new THREE.IcosahedronGeometry(1, 2), new THREE.IcosahedronGeometry(1, 4)];
  const sph = new THREE.SphereGeometry(1, 28, 16);
  const STONE = [0x7c776f, 0x6a645c, 0x8f826e, 0x55504a, 0x9a9184, 0x847a6a];
  for (const pr of surface.prims) {
    if (pr.t !== 'ell') continue;
    if (pr.mat === 'stone') {
      const geo = ico[pr.rx > 5 ? 2 : pr.rx > 1.5 ? 1 : 0];
      const base = new THREE.Color(STONE[Math.floor(rnd() * STONE.length)]);
      rocks.addGeo(geo, (p) => {
        const lx = p.x * pr.rx, ly = p.y * (p.y < 0 ? pr.ry * 0.9 : pr.ry), lz = p.z * pr.rz;
        let x = pr.c.x + pr.cy * lx + pr.sy * lz, y = pr.c.y + ly, z = pr.c.z - pr.sy * lx + pr.cy * lz;
        const k = N.noise(x * 0.35 + 17, y * 0.35, z * 0.35) * pr.rough * Math.min(pr.rx, pr.ry) * 0.6;
        const dx = x - pr.c.x, dy = y - pr.c.y, dz = z - pr.c.z, l = Math.hypot(dx, dy, dz) || 1;
        p.set(x - dx / l * k, y - dy / l * k, z - dz / l * k);
      }, (p, n) => {
        const g = N.noise(p.x * 1.7, p.y * 1.7, p.z * 1.7) * 0.5 + 0.5;
        _c.copy(base).multiplyScalar(0.7 + g * 0.45);
        // líquenes y musgo en la cara superior de las rocas grandes
        if (pr.rx > 5 && p.y > pr.c.y + pr.ry * 0.35 && N.noise(p.x * 0.3, 5, p.z * 0.3) > 0.1) _c.lerp(_c2.setHex(0x5d6b34), 0.45);
        return _c;
      });
    } else {
      const isCap = pr.mat === 'fungus', isMoss = pr.mat === 'moss';
      const capCol = new THREE.Color([0x9b6a3c, 0xb58a52, 0x7d4a2a, 0xc9a66b][Math.floor(rnd() * 4)]);
      solids.addGeo(sph, (p, n) => {
        const lx = p.x * pr.rx, ly = p.y * pr.ry, lz = p.z * pr.rz;
        p.set(pr.c.x + pr.cy * lx + pr.sy * lz, pr.c.y + ly, pr.c.z - pr.sy * lx + pr.cy * lz);
        n.set(n.x / pr.rx, n.y / pr.ry, n.z / pr.rz).normalize();
      }, (p, n) => {
        if (isMoss) { const g = N.noise(p.x * 2.1, p.y * 2.1, p.z * 2.1) * 0.5 + 0.5; return _c.setHex(0x3f6a24).lerp(_c2.setHex(0x7a8f2e), g * 0.6).multiplyScalar(0.7 + g * 0.4); }
        if (isCap) {
          if (n.y > -0.1) { const g = N.noise(p.x * 0.9, p.y * 0.9, p.z * 0.9) * 0.5 + 0.5; return _c.copy(capCol).multiplyScalar(0.75 + g * 0.4).lerp(_c2.setHex(0xe8dcc0), Math.max(0, -n.y + 0.1) * 2); }
          const ang = Math.atan2(p.z - pr.c.z, p.x - pr.c.x);
          return _c.setHex(0xe6d6b8).multiplyScalar(0.72 + 0.28 * Math.abs(Math.sin(ang * 46)));
        }
        if (pr.mat === 'petal') { const g = N.noise(p.x * 3, p.y * 3, p.z * 3) * 0.5 + 0.5; return _c.setHex(0xe0a92a).multiplyScalar(0.75 + g * 0.5); }
        return _c.setHex(0x888888);
      });
    }
  }
  // cápsulas: ramas, raíces, tallos, pies de hongo
  const COLS = { bark: 0x5e4a38, root: 0x8a6a48, stem: 0x5f8a3a, fungus: 0xe2d4b6 };
  for (const pr of surface.prims) {
    if (pr.t !== 'cap') continue;
    const a = new THREE.Vector3(pr.a.x, pr.a.y, pr.a.z), b = new THREE.Vector3(pr.b.x, pr.b.y, pr.b.z);
    const L = a.distanceTo(b);
    const geo = new THREE.CylinderGeometry(pr.r1, pr.r0, L, pr.r0 > 2 ? 16 : 10, Math.max(1, Math.round(L / 5)), false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const base = new THREE.Color(COLS[pr.mat] || 0x777777);
    const col = (p) => {
      const g = N.noise(p.x * 0.6, p.y * 3.5, p.z * 0.6) * 0.5 + 0.5;
      _c.copy(base).multiplyScalar(0.65 + g * 0.5);
      if (pr.mat === 'bark') _c.lerp(_c2.setHex(0x7d7f6a), Math.max(0, N.noise(p.x * 0.2, p.y * 0.2, p.z * 0.2)) * 0.6);
      return _c;
    };
    solids.addGeo(geo, (p, n) => { p.applyQuaternion(q).add(mid); n.applyQuaternion(q); }, col);
    // juntas redondeadas
    for (const [c, r] of [[a, pr.r0], [b, pr.r1]]) solids.addGeo(ico[1], (p, n) => { p.multiplyScalar(r).add(c); }, col);
  }
  const rockMesh = new THREE.Mesh(rocks.build(true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const solidMesh = new THREE.Mesh(solids.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  for (const m of [rockMesh, solidMesh]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }

  // ---------- láminas: hojas caídas y pétalos ----------
  const leaves = new Builder(), petals = new Builder();
  const LEAF = { green: 0x5f8a32, yellow: 0xc49a2e, brown: 0x7a5230, decay: 0x3e2c1a };
  const sheet = (B, pr, col, ns = 12, nt = 6) => {
    const U = pr.U, V = pr.V, Nn = pr.Nn;
    for (const side of [1, -1]) {
      const base = B.count;
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= nt; j++) {
        const s = i / ns * 2 - 1, t = j / nt * 2 - 1;
        const wv = Math.sqrt(Math.max(0, 1 - s * s)) * (pr.mat === 'leaf' ? 0.98 : 1);
        const u = s * pr.a * 0.98, v = t * pr.b * wv;
        const w = pr.cu * u * u + pr.cv * v * v + side * pr.th * 0.9;
        const x = pr.c.x + U.x * u + V.x * v + Nn.x * w, y = pr.c.y + U.y * u + V.y * v + Nn.y * w, z = pr.c.z + U.z * u + V.z * v + Nn.z * w;
        // normal de la superficie curvada
        const gx = -2 * pr.cu * u, gy = -2 * pr.cv * v;
        let nx = Nn.x + U.x * gx + V.x * gy, ny = Nn.y + U.y * gx + V.y * gy, nz = Nn.z + U.z * gx + V.z * gy;
        const l = Math.hypot(nx, ny, nz) * side; nx /= l; ny /= l; nz /= l;
        B.vert(x, y, z, nx, ny, nz, col(s, t), (s + 1) / 2, (t + 1) / 2);
      }
      for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
        const a = base + i * (nt + 1) + j, b = a + 1, c = a + nt + 1, d = c + 1;
        if (side > 0) { B.tri(a, c, b); B.tri(b, c, d); } else { B.tri(a, b, c); B.tri(b, d, c); }
      }
    }
  };
  for (const pr of surface.prims) {
    if (pr.t !== 'leaf') continue;
    if (pr.mat === 'leaf') {
      const kind = pr.obj.leafKind, base = new THREE.Color(LEAF[kind]);
      const k2 = new THREE.Color(kind === 'green' ? 0x9a9a3a : kind === 'yellow' ? 0x8a5a24 : 0x4a3220);
      sheet(leaves, pr, (s, t) => {
        const g = N.noise(pr.c.x + s * 3, pr.c.z + t * 3, 0.5) * 0.5 + 0.5;
        return _c.copy(base).lerp(k2, Math.max(0, Math.abs(s) * 0.6 + (g - 0.5))).multiplyScalar(0.8 + g * 0.3);
      });
    } else {
      const base = new THREE.Color(pr.obj.color);
      sheet(petals, pr, (s) => _c.copy(base).multiplyScalar(0.85 + 0.15 * (1 - Math.abs(s))), 6, 4);
    }
  }
  const leafMesh = new THREE.Mesh(leaves.build(), new THREE.MeshStandardMaterial({ vertexColors: true, map: leafTexture(), roughness: 0.72 }));
  const petalMesh = new THREE.Mesh(petals.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  for (const m of [leafMesh, petalMesh]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }

  // ---------- hierba ----------
  // briznas sólo visuales más allá del área explorable (dan la escala del prado)
  for (let g = 0, tufts = 0; g < 4000 && tufts < 240; g++) {
    const x = (rnd() * 2 - 1) * (FAR - 10), z = (rnd() * 2 - 1) * (FAR - 10);
    if (Math.abs(x) < WALK + 4 && Math.abs(z) < WALK + 4) continue;
    tufts++;
    const nb = 6 + Math.floor(rnd() * 10), far = Math.max(Math.abs(x), Math.abs(z)) > 230;
    for (let k = 0; k < nb; k++) surface.addBlade(null, x + R(-4, 4), z + R(-4, 4), R(45, far ? 150 : 125), R(1.4, 2.6), R(0, 6.28), R(0.25, 0.95), false);
  }
  const grass = new Builder(['aSway', 'aPhase']);
  const GR = [0x4f7a2a, 0x5a8530, 0x6e9a3a, 0x46702a, 0x77a040];
  for (const bl of surface.blades) {
    const walk = !!bl.obj;
    const dry = rnd() < 0.1;
    const cMid = new THREE.Color(dry ? 0xb59a5a : GR[Math.floor(rnd() * GR.length)]);
    const cBase = new THREE.Color(dry ? 0x9a8550 : 0xa8b06a), cTip = new THREE.Color(dry ? 0xc8b078 : 0x8a9a44);
    const phase = rnd() * 6.28, amp = (walk ? 0.32 : 1) * bl.h / 100;
    const pts = bl.pts, segs = pts.length - 1, sub = 2, rows = segs * sub;
    for (const side of [1, -1]) {
      const base = grass.count;
      for (let r = 0; r <= rows; r++) {
        const t = r / rows, k = Math.min(segs - 1, Math.floor(t * segs)), f = t * segs - k;
        const A = pts[k], B = pts[k + 1];
        const x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f, z = A.z + (B.z - A.z) * f;
        const Tx = B.x - A.x, Ty = B.y - A.y, Tz = B.z - A.z, Tl = Math.hypot(Tx, Ty, Tz);
        // normal = T × b
        let nx = (Ty * bl.b.z - Tz * bl.b.y) / Tl, ny = (Tz * bl.b.x - Tx * bl.b.z) / Tl, nz = (Tx * bl.b.y - Ty * bl.b.x) / Tl;
        const hw = bl.hw * (1 - t * 0.85) + 0.05;
        const off = 0.27 * side;
        _c.copy(cBase).lerp(cMid, Math.min(1, t * 3)).lerp(cTip, Math.max(0, t - 0.7) * 2.5);
        const ex = { aSway: t * t * amp, aPhase: phase };
        nx *= side; ny *= side; nz *= side;
        grass.vert(x - bl.b.x * hw + nx * 0.27, y - bl.b.y * hw + ny * 0.27, z - bl.b.z * hw + nz * 0.27, nx, ny, nz, _c, 0, t, ex);
        grass.vert(x + bl.b.x * hw + nx * 0.27, y + bl.b.y * hw + ny * 0.27, z + bl.b.z * hw + nz * 0.27, nx, ny, nz, _c, 1, t, ex);
        void off;
      }
      for (let r = 0; r < rows; r++) {
        const a = base + r * 2, b = a + 1, c = a + 2, d = a + 3;
        if (side > 0) { grass.tri(a, c, b); grass.tri(b, c, d); } else { grass.tri(a, b, c); grass.tri(b, d, c); }
      }
    }
  }
  const swayU = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.3, 0, 0) }, uGust: { value: 0 } };
  const gm = makeSwayMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.FrontSide }), swayU);
  const grassMesh = new THREE.Mesh(grass.build(), gm.mat);
  grassMesh.customDepthMaterial = gm.depth;
  grassMesh.castShadow = true; grassMesh.receiveShadow = true;
  grassMesh.frustumCulled = false;
  grassMesh.name = 'grass';
  group.add(grassMesh);

  // ---------- pequeños: bolitas de tierra, granos, hojarasca, esporofitos de musgo ----------
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), eu = new THREE.Euler();
  const pellets = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), 900);
  let k = 0;
  const putPellet = (cx, cz, r0, r1, hex) => {
    const a = R(0, 6.28), d = R(r0, r1), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = R(0.18, 0.55);
    ps.set(x, H(x, z) + s * 0.3, z); eu.set(R(0, 6), R(0, 6), R(0, 6)); q.setFromEuler(eu); sc.set(s, s * R(0.6, 1), s * R(0.8, 1.2));
    pellets.setMatrixAt(k, m4.compose(ps, q, sc)); pellets.setColorAt(k, _c.setHex(hex).multiplyScalar(R(0.7, 1.15))); k++;
  };
  for (let i = 0; i < 240; i++) putPellet(surface.mouth.x, surface.mouth.z, 3.4, 11, 0x9b7c58);
  for (let i = 0; i < 160; i++) putPellet(surface.rivalNest.x, surface.rivalNest.z, 2.6, 8, 0x8a6e50);
  for (let i = 0; i < 320 && k < 900; i++) { const x = R(-WALK, WALK), z = R(-WALK, WALK); if (Math.abs(x) < UNDER && Math.abs(z) < UNDER && rnd() < 0.6) continue; putPellet(x, z, 0, 0.1, [0xb8a588, 0x6d5a48, 0xd8cdb8, 0x8c7458][i % 4]); }
  pellets.count = k; pellets.receiveShadow = true;
  group.add(pellets);

  // hojarasca y restos en descomposición (fragmentos planos)
  // fragmentos ovalados y algo combados (trozos de hoja seca, cascarillas)
  const litterGeo = new THREE.CircleGeometry(0.5, 9);
  { const pa = litterGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i); pa.setX(i, x * (1 + 0.25 * Math.sin(i * 2.3))); pa.setZ(i, (x * x + y * y) * 0.5 + Math.sin(i * 1.7) * 0.03); } litterGeo.rotateX(-Math.PI / 2); litterGeo.computeVertexNormals(); }
  const litter = new THREE.InstancedMesh(litterGeo, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), 1400);
  k = 0;
  const LIT = [0x4a3420, 0x5e4426, 0x3f2c17, 0x6a5232, 0x4d4220, 0x2e2412, 0x55552a];
  const putLitter = (x, z, big) => {
    const s = big ? R(1.5, 5) : R(0.5, 2.2);
    ps.set(x, H(x, z) + 0.08, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 6.28)); sc.set(s, 1, s * R(0.4, 1));
    litter.setMatrixAt(k, m4.compose(ps, q, sc)); litter.setColorAt(k, _c.setHex(LIT[Math.floor(rnd() * LIT.length)]).multiplyScalar(R(0.6, 1.1))); k++;
  };
  for (const d of surface.decay) for (let i = 0; i < 160; i++) { const a = R(0, 6.28), r = Math.sqrt(rnd()) * d.r; putLitter(d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, rnd() < 0.3); }
  while (k < 1400) { const x = R(-WALK, WALK), z = R(-WALK, WALK); if (surface.waterAt(x, H(x, z), z)) continue; putLitter(x, z, rnd() < 0.15); }
  litter.receiveShadow = true;
  group.add(litter);

  // esporofitos de musgo (pequeños tallos con cápsula)
  const spGeo = new THREE.CylinderGeometry(0.05, 0.07, 1, 4); spGeo.translate(0, 0.5, 0);
  const spores = new THREE.InstancedMesh(spGeo, new THREE.MeshStandardMaterial({ color: 0xb07a3a, roughness: 0.7 }), 700);
  k = 0;
  for (const pr of surface.prims) {
    if (pr.mat !== 'moss') continue;
    for (let i = 0; i < 70 && k < 700; i++) {
      const a = R(0, 6.28), r = Math.sqrt(rnd()) * 0.85;
      const lx = Math.cos(a) * r * pr.rx, lz = Math.sin(a) * r * pr.rz;
      const top = pr.ry * Math.sqrt(Math.max(0, 1 - r * r));
      ps.set(pr.c.x + pr.cy * lx + pr.sy * lz, pr.c.y + top, pr.c.z - pr.sy * lx + pr.cy * lz);
      eu.set(R(-0.3, 0.3), 0, R(-0.3, 0.3)); q.setFromEuler(eu); const s = R(1.2, 3.2); sc.set(1, s, 1);
      spores.setMatrixAt(k++, m4.compose(ps, q, sc));
    }
  }
  spores.count = k;
  group.add(spores);

  // ---------- rocío (gotas sobre briznas y hojas) ----------
  const dewSites = [];
  const walkBlades = surface.blades.filter(b => b.obj);
  for (let i = 0; i < 180 && walkBlades.length; i++) {
    const bl = walkBlades[Math.floor(rnd() * walkBlades.length)];
    const kseg = 1 + Math.floor(rnd() * 2), f = rnd();
    const A = bl.pts[kseg], B = bl.pts[kseg + 1];
    const T = new THREE.Vector3(B.x - A.x, B.y - A.y, B.z - A.z).normalize();
    const n = new THREE.Vector3().crossVectors(T, new THREE.Vector3(bl.b.x, bl.b.y, bl.b.z)).normalize();
    if (n.y < 0) n.negate();
    const r = R(0.35, 1.0);
    const p = new THREE.Vector3(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f, A.z + (B.z - A.z) * f).addScaledVector(n, 0.35 + r * 0.75).addScaledVector(new THREE.Vector3(bl.b.x, 0, bl.b.z), R(-0.4, 0.4) * bl.hw);
    dewSites.push({ p, r, amount: 1 });
  }
  for (const pr of surface.prims) {
    if (pr.t !== 'leaf' || pr.mat !== 'leaf') continue;
    for (let i = 0; i < 5; i++) {
      const u = R(-0.6, 0.6) * pr.a, v = R(-0.5, 0.5) * pr.b, r = R(0.4, 1.2);
      const w = pr.cu * u * u + pr.cv * v * v + pr.th + r * 0.7;
      dewSites.push({ p: new THREE.Vector3(pr.c.x + pr.U.x * u + pr.V.x * v + pr.Nn.x * w, pr.c.y + pr.U.y * u + pr.V.y * v + pr.Nn.y * w, pr.c.z + pr.U.z * u + pr.V.z * v + pr.Nn.z * w), r, amount: 1 });
    }
  }
  const dewMat = new THREE.MeshPhysicalMaterial({ color: 0xcfe4f5, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, specularIntensity: 1 });
  const dew = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), dewMat, dewSites.length);
  dew.name = 'dew';
  group.add(dew);
  const updateDew = (level) => {
    let n = 0;
    for (const s of dewSites) {
      const a = Math.min(1, s.amount) * level;
      if (a < 0.05) continue;
      const r = s.r * Math.cbrt(a);
      ps.copy(s.p); sc.set(r, r * 0.86, r); q.identity();
      dew.setMatrixAt(n++, m4.compose(ps, q, sc));
    }
    dew.count = n;
    dew.instanceMatrix.needsUpdate = true;
  };
  updateDew(1);

  // ---------- charcos ----------
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x24333a, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.74, depthWrite: false });
  const waters = surface.puddles.map(p => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), waterMat);
    m.receiveShadow = true;
    group.add(m);
    return m;
  });
  const updateWater = () => {
    surface.puddles.forEach((p, i) => {
      const m = waters[i], r = surface.puddleRadius(p);
      m.visible = p.fill > 0.02 && r > 0.3;
      m.position.set(p.x, surface.puddleLevel(p), p.z);
      m.scale.set(r, 1, r);
    });
  };
  updateWater();

  return { group, grassMesh, swayU, dewSites, updateDew, updateWater, meshes: { ringWalk, ringFar, rockMesh, solidMesh, leafMesh, petalMesh, pellets, litter, spores } };
}

// Superficie exterior (0.5 «Beyond the Nest»): relieve del suelo y objetos naturales a
// escala de hormiga. Unidades: 1 unidad = 1 mm.
//
// Todo lo que se puede pisar o trepar se describe con primitivas de distancia con signo
// (cápsulas, hojas de hierba, elipsoides, láminas curvadas) en un índice espacial 2D; el
// mismo dato genera la malla visible (outdoorMeshes.js), así colisión y aspecto coinciden.
//
// Base real (general, [Unverified] sin bibliografía consultada en esta versión):
// - Muchas hormigas apilan la tierra excavada alrededor de la boca formando un cráter o
//   montículo de tierra más clara que la superficie.
// - Para una obrera de 3–5 mm, una brizna de hierba de 5–10 cm equivale a un edificio de
//   varias plantas y una gota de rocío de 2–3 mm a una bola de su propio tamaño.
// Simplificaciones: objetos estáticos (el viento sólo mece el aspecto de la hierba, no su
// colisión); hojas de hierba con grosor de colisión de ~0,7 mm (más gruesas que las reales).

import { Noise3, mulberry32 } from './noise.js';

export const WALK = 128;   // límite del área explorable (± mm)
export const FAR = 380;    // extensión del suelo visible (± mm)
export const UNDER = 61.5; // región resuelta por la rejilla fina del nido (± mm)
const HM_RES = 0.5;
const CELL = 6;            // celda del índice espacial (mm)

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function v3(x, y, z) { return { x, y, z }; }
function norm(a) { const l = Math.hypot(a.x, a.y, a.z) || 1; return v3(a.x / l, a.y / l, a.z / l); }
function cross(a, b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

export const SURF_MAT_NAMES = {
  soil: 'tierra de la superficie', sand: 'tierra excavada', humus: 'mantillo en descomposición', mud: 'barro',
  stone: 'roca', bark: 'corteza de rama', root: 'raíz', leaf: 'hoja caída', grass: 'brizna de hierba',
  moss: 'musgo húmedo', fungus: 'hongo', petal: 'pétalo', stem: 'tallo', fruit: 'fruto podrido',
};

export class Surface {
  constructor(seed, layout) {
    this.seed = seed;
    this.layout = layout;
    this.N = new Noise3(seed * 31 + 7);
    const rnd = this.rnd = mulberry32(seed * 977 + 5);
    const R = (a, b) => a + (b - a) * rnd();
    // boca del nido: donde el túnel de entrada corta el nivel del suelo
    const et = layout.tunnels.find(t => t.from === 'entrance');
    let m = et.points[0];
    for (let i = 0; i < et.points.length - 1; i++) {
      const a = et.points[i], b = et.points[i + 1];
      if (a.y >= 0 && b.y < 0) { const t = a.y / (a.y - b.y); m = v3(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t); break; }
    }
    this.mouth = v3(m.x, 0, m.z);
    // charcos: depresiones lejos del nido
    this.puddles = [];
    for (let k = 0, g = 0; k < 3 && g < 200; g++) {
      const a = R(0, Math.PI * 2), d = R(78, 112);
      const p = { x: Math.cos(a) * d, z: Math.sin(a) * d, R: R(11, 18), D: R(2.4, 3.6), fill: R(0.25, 0.5) };
      if (this.puddles.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.R + p.R + 25)) continue;
      this.puddles.push(p); k++;
    }
    // manchas de materia en descomposición y de musgo (afectan al color y al material del suelo)
    this.decay = []; this.mossPatches = [];
    // nido vecino (otra colonia): una boca en el borde del área explorable
    const ra = R(0, Math.PI * 2);
    this.rivalNest = v3(Math.cos(ra) * (WALK - 8), 0, Math.sin(ra) * (WALK - 8));
    this.buildHeightmap();
    for (const p of this.puddles) p.h0 = this.height(p.x, p.z);
    this.rivalNest.y = this.height(this.rivalNest.x, this.rivalNest.z);
    this.mouth.y = this.height(this.mouth.x, this.mouth.z);
    this.prims = [];
    this.objects = [];
    this.generate();
    this.buildIndex();
  }

  // ---------------- relieve ----------------
  rawHeight(x, z) {
    const N = this.N;
    let h = N.fbm(x * 0.011, 3.1, z * 0.011, 3) * 4.2 + N.noise(x * 0.06, 7.7, z * 0.06) * 0.7 + N.noise(x * 0.33, 1.3, z * 0.33) * 0.14;
    const mm = Math.max(Math.abs(x), Math.abs(z));
    h *= 0.35 + 0.65 * smooth(50, 72, mm);
    const r = Math.hypot(x - this.mouth.x, z - this.mouth.z);
    // cráter de tierra excavada alrededor de la boca
    h += 2.0 * Math.exp(-(((r - 6.5) / 3.0) ** 2)) - 1.0 * Math.exp(-((r / 3.0) ** 2));
    for (const p of this.puddles) {
      const rr = Math.hypot(x - p.x, z - p.z) / p.R;
      if (rr < 1) h -= p.D * (1 - rr * rr) ** 2;
    }
    const rv = Math.hypot(x - this.rivalNest.x, z - this.rivalNest.z);
    h += 1.6 * Math.exp(-(((rv - 5) / 2.6) ** 2)) - 2.5 * Math.exp(-((rv / 2.4) ** 2));
    if (mm < UNDER + 2) h = Math.min(h, 2.7);
    return h;
  }

  buildHeightmap() {
    const n = this.hmN = Math.round(WALK * 2 / HM_RES) + 1;
    this.hm = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.hm[i + n * j] = this.rawHeight(-WALK + i * HM_RES, -WALK + j * HM_RES);
  }

  height(x, z) {
    let fx = (x + WALK) / HM_RES, fz = (z + WALK) / HM_RES;
    const n = this.hmN;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return this.rawHeight(x, z);
    const ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz;
    const H = this.hm, i = ix + n * iz;
    const a = H[i] + (H[i + 1] - H[i]) * fx, b = H[i + n] + (H[i + n + 1] - H[i + n]) * fx;
    return a + (b - a) * fz;
  }

  // f > 0 sólido (bajo el suelo), f < 0 aire
  groundF(x, y, z) {
    const f = (this.height(x, z) - y) * 0.92;
    return f > 6 ? 6 : f < -40 ? -40 : f;
  }

  // ---------------- agua ----------------
  puddleLevel(p) { return p.h0 + p.fill * p.D * 0.85; }
  puddleRadius(p) { const w = Math.min(0.999, p.fill * 0.85); return p.R * Math.sqrt(Math.max(0, 1 - Math.sqrt(1 - w))); }
  // ¿p está bajo el agua de un charco? Devuelve el charco o null
  waterAt(x, y, z) {
    for (const p of this.puddles) {
      if (p.fill < 0.02) continue;
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz > p.R * p.R) continue;
      if (y < this.puddleLevel(p) + 0.25 && this.height(x, z) < this.puddleLevel(p)) return p;
    }
    return null;
  }

  // profundidad bajo el suelo (negativa por encima)
  depth(p) { return this.height(p.x, p.z) - p.y; }
  isOutside(p) { return p.y > this.height(p.x, p.z) - 1.2; }

  // ---------------- generación de objetos ----------------
  free(x, z, rad, opt = {}) {
    if (Math.abs(x) > WALK - 4 || Math.abs(z) > WALK - 4) return false;
    if (Math.hypot(x - this.mouth.x, z - this.mouth.z) < (opt.mouth ?? 13) + rad) return false;
    if (Math.hypot(x - this.rivalNest.x, z - this.rivalNest.z) < 10 + rad) return false;
    for (const p of this.puddles) if (Math.hypot(x - p.x, z - p.z) < p.R * 0.9 + rad) return false;
    for (const o of this.objects) if (o.solid && Math.hypot(x - o.x, z - o.z) < o.r + rad) return false;
    return true;
  }
  spot(rad, opt) {
    for (let g = 0; g < 300; g++) {
      const x = (this.rnd() * 2 - 1) * (WALK - 6), z = (this.rnd() * 2 - 1) * (WALK - 6);
      if (this.free(x, z, rad, opt)) return { x, z };
    }
    return null;
  }
  addObj(o) { this.objects.push(o); return o; }
  addPrim(p, obj) { p.obj = obj; this.prims.push(p); (obj.prims ||= []).push(p); return p; }

  cap(obj, a, b, r0, r1, mat, cam = true) { return this.addPrim({ t: 'cap', a, b, r0, r1, mat, cam }, obj); }
  ell(obj, c, rx, ry, rz, yaw, mat, opt = {}) {
    return this.addPrim({ t: 'ell', c, rx, ry, rz, yaw, cy: Math.cos(yaw), sy: Math.sin(yaw), tilt: opt.tilt || 0, rough: opt.rough || 0, mat, cam: opt.cam ?? true }, obj);
  }
  leafPrim(obj, c, U, V, a, b, th, cu, cv, mat, cam = true) {
    const Nn = norm(cross(U, V));
    return this.addPrim({ t: 'leaf', c, U, V, Nn, a, b, th, cu, cv, mat, cam }, obj);
  }

  generate() {
    const rnd = this.rnd, R = (a, b) => a + (b - a) * rnd();
    const H = (x, z) => this.height(x, z);
    // --- rocas y guijarros ---
    for (let i = 0; i < 13; i++) {
      const r = i < 3 ? R(8, 13) : R(3, 6.5);
      const s = this.spot(r + 2); if (!s) continue;
      const ry = r * R(0.55, 0.8);
      const o = this.addObj({ kind: 'rock', x: s.x, z: s.z, r, solid: true, name: r > 7 ? 'Roca' : 'Piedra' });
      this.ell(o, v3(s.x, H(s.x, s.z) + ry * 0.35, s.z), r, ry, r * R(0.7, 1.1), R(0, 6.28), 'stone', { rough: 0.22 });
    }
    for (let i = 0; i < 70; i++) {
      const r = R(0.6, 1.9);
      const s = this.spot(r, { mouth: 3 }); if (!s) continue;
      const o = this.addObj({ kind: 'pebble', x: s.x, z: s.z, r, solid: false });
      this.ell(o, v3(s.x, H(s.x, s.z) + r * 0.2, s.z), r, r * R(0.5, 0.8), r * R(0.7, 1.2), R(0, 6.28), 'stone', { rough: 0.15, cam: false });
    }
    // --- materia en descomposición (zonas) ---
    for (let i = 0; i < 4; i++) {
      const s = this.spot(14); if (!s) continue;
      this.decay.push({ x: s.x, z: s.z, r: R(12, 20) });
    }
    // --- ramas caídas ---
    for (let i = 0; i < 9; i++) {
      const big = i === 0;
      const L = big ? R(90, 130) : R(25, 75), r = big ? R(3.2, 4.2) : R(0.9, 2.4);
      const s = this.spot(L * 0.3); if (!s) continue;
      const a = R(0, Math.PI);
      const dx = Math.cos(a) * L / 2, dz = Math.sin(a) * L / 2;
      const A = v3(s.x - dx, 0, s.z - dz), B = v3(s.x + dx, 0, s.z + dz);
      A.y = H(A.x, A.z) + r * 0.55; B.y = H(B.x, B.z) + r * 0.55 + (big ? 3 : R(0, 2));
      const o = this.addObj({ kind: 'branch', x: s.x, z: s.z, r: L * 0.25, solid: big, name: big ? 'Rama caída' : 'Ramita' });
      this.cap(o, A, B, r, r * 0.8, 'bark');
      if (big) { // bifurcación
        const t = 0.55, M = v3(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, A.z + (B.z - A.z) * t);
        const a2 = a + R(0.5, 0.8) * (rnd() < 0.5 ? -1 : 1), L2 = L * 0.4;
        const C = v3(M.x + Math.cos(a2) * L2, 0, M.z + Math.sin(a2) * L2); C.y = H(C.x, C.z) + r * 0.6 + 4;
        this.cap(o, M, C, r * 0.75, r * 0.45, 'bark');
      }
    }
    // --- raíces expuestas (arcos que entran y salen del suelo) ---
    for (let i = 0; i < 5; i++) {
      const s = this.spot(10); if (!s) continue;
      const a = R(0, 6.28), L = R(30, 60), r = R(1.2, 2.4);
      const o = this.addObj({ kind: 'root', x: s.x, z: s.z, r: 6, solid: false, name: 'Raíz' });
      let prev = null;
      for (let k = 0; k <= 4; k++) {
        const t = k / 4, x = s.x + Math.cos(a) * (t - 0.5) * L + Math.sin(t * 5 + i) * 2, z = s.z + Math.sin(a) * (t - 0.5) * L;
        const y = H(x, z) + Math.sin(t * Math.PI) * R(2, 5) - r * 0.6;
        const p = v3(x, y, z);
        if (prev) this.cap(o, prev, p, r, r * 0.92, 'root');
        prev = p;
      }
    }
    // --- hojas caídas ---
    const leafKinds = ['green', 'yellow', 'brown', 'brown', 'decay'];
    for (let i = 0; i < 26; i++) {
      const a = R(9, 21), b = a * R(0.38, 0.55);
      const nearDecay = i < 8 && this.decay.length ? this.decay[i % this.decay.length] : null;
      let s = null;
      if (nearDecay) { const ang = R(0, 6.28), d = R(0, nearDecay.r); s = { x: nearDecay.x + Math.cos(ang) * d, z: nearDecay.z + Math.sin(ang) * d }; if (!this.free(s.x, s.z, 2)) s = null; }
      s = s || this.spot(a * 0.5); if (!s) continue;
      const yaw = R(0, 6.28);
      const U = norm(v3(Math.cos(yaw), R(-0.06, 0.06), Math.sin(yaw)));
      const V = norm(cross(v3(0, 1, 0), U));
      // apoyarla sobre lo más alto bajo su contorno (permite hojas amontonadas)
      let top = -Infinity;
      for (const [du, dv] of [[0, 0], [a * 0.7, 0], [-a * 0.7, 0], [0, b * 0.7], [0, -b * 0.7]]) {
        const x = s.x + U.x * du + V.x * dv, z = s.z + U.z * du + V.z * dv;
        top = Math.max(top, H(x, z), this.topAt(x, z));
      }
      const kind = nearDecay ? 'decay' : leafKinds[Math.floor(rnd() * leafKinds.length)];
      const o = this.addObj({ kind: 'leaf', x: s.x, z: s.z, r: a * 0.6, solid: false, leafKind: kind, a, b, name: kind === 'decay' ? 'Hoja en descomposición' : kind === 'green' ? 'Hoja caída (aún verde)' : 'Hoja seca' });
      const th = 0.32, cu = R(0.004, 0.012), cv = kind === 'brown' ? R(0.03, 0.06) : R(0.01, 0.03);
      this.leafPrim(o, v3(s.x, top + th + 0.15, s.z), U, V, a, b, th, cu, cv, 'leaf');
      this.indexPrimLater = true;
    }
    // --- musgo ---
    for (let i = 0; i < 7; i++) {
      const s = this.spot(10); if (!s) continue;
      const pr = R(8, 16);
      this.mossPatches.push({ x: s.x, z: s.z, r: pr });
      const o = this.addObj({ kind: 'moss', x: s.x, z: s.z, r: pr * 0.8, solid: false, name: 'Musgo' });
      const n = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const ang = R(0, 6.28), d = R(0, pr * 0.6), x = s.x + Math.cos(ang) * d, z = s.z + Math.sin(ang) * d;
        const rx = R(3, 6), ry = R(1.0, 2.0);
        this.ell(o, v3(x, H(x, z) + ry * 0.2, z), rx, ry, rx * R(0.7, 1.2), R(0, 6.28), 'moss', { rough: 0.12, cam: false });
      }
    }
    // --- hongos (cerca de la materia en descomposición si la hay) ---
    for (let i = 0; i < 6; i++) {
      const dz = this.decay[i % Math.max(1, this.decay.length)];
      let s = null;
      if (dz && rnd() < 0.7) { const ang = R(0, 6.28), d = R(dz.r * 0.5, dz.r + 6); s = { x: dz.x + Math.cos(ang) * d, z: dz.z + Math.sin(ang) * d }; if (!this.free(s.x, s.z, 6)) s = null; }
      s = s || this.spot(6); if (!s) continue;
      const h = R(10, 28), cr = R(4.5, 11), sr = R(1.2, 2.4);
      const lean = v3(R(-0.15, 0.15), 1, R(-0.15, 0.15));
      const A = v3(s.x, H(s.x, s.z) - 1, s.z), B = v3(s.x + lean.x * h, A.y + h, s.z + lean.z * h);
      const o = this.addObj({ kind: 'mushroom', x: s.x, z: s.z, r: cr, solid: true, h, cr, name: 'Hongo', capY: B.y });
      this.cap(o, A, B, sr * 1.15, sr * 0.85, 'fungus');
      this.ell(o, v3(B.x, B.y + cr * 0.12, B.z), cr, cr * R(0.28, 0.4), cr, R(0, 6.28), 'fungus');
    }
    // --- flores (tallo, pétalos trepables y centro con néctar) ---
    for (let i = 0; i < 6; i++) {
      const s = this.spot(8); if (!s) continue;
      const h = R(42, 80), a = R(0, 6.28), bend = R(3, 10);
      const A = v3(s.x, H(s.x, s.z) - 0.5, s.z);
      const M = v3(s.x + Math.cos(a) * bend * 0.3, A.y + h * 0.55, s.z + Math.sin(a) * bend * 0.3);
      const T = v3(s.x + Math.cos(a) * bend, A.y + h, s.z + Math.sin(a) * bend);
      const hue = [0xf5f0e6, 0xf2d34a, 0xe7a3c8, 0xb69cf0][Math.floor(rnd() * 4)];
      const o = this.addObj({ kind: 'flower', x: s.x, z: s.z, r: 4, solid: true, top: T, color: hue, name: 'Flor', nectar: 1 });
      this.cap(o, A, M, 0.85, 0.75, 'stem', false);
      this.cap(o, M, T, 0.75, 0.65, 'stem', false);
      const head = v3(T.x, T.y + 1.0, T.z);
      o.head = head;
      this.ell(o, head, 2.8, 1.1, 2.8, 0, 'petal');
      const np = 7 + Math.floor(rnd() * 4), pl = R(6, 10);
      o.petals = [];
      for (let k = 0; k < np; k++) {
        const pa = (k / np) * Math.PI * 2 + R(-0.1, 0.1);
        const U = norm(v3(Math.cos(pa), 0.28, Math.sin(pa)));
        const V = norm(cross(v3(0, 1, 0), U));
        const c = v3(head.x + U.x * (pl * 0.55 + 1.5), head.y + U.y * (pl * 0.55), head.z + U.z * (pl * 0.55 + 1.5));
        this.leafPrim(o, c, U, V, pl * 0.55, pl * 0.24, 0.22, 0.008, 0.02, 'petal', false);
        o.petals.push({ c, U, V, a: pl * 0.55, b: pl * 0.24 });
      }
    }
    // --- hierba: macollas de briznas gigantes ---
    this.blades = [];
    let tufts = 0;
    for (let g = 0; g < 900 && tufts < 70; g++) {
      const x = (rnd() * 2 - 1) * (WALK - 3), z = (rnd() * 2 - 1) * (WALK - 3);
      if (Math.hypot(x - this.mouth.x, z - this.mouth.z) < 15) continue;
      if (this.puddles.some(p => Math.hypot(x - p.x, z - p.z) < p.R * 0.85)) continue;
      if (this.objects.some(o => (o.kind === 'rock' || o.kind === 'mushroom') && Math.hypot(x - o.x, z - o.z) < o.r + 3)) continue;
      tufts++;
      const nb = 7 + Math.floor(rnd() * 12);
      const o = this.addObj({ kind: 'tuft', x, z, r: 4, solid: false, name: 'Hierba' });
      for (let k = 0; k < nb; k++) this.addBlade(o, x + R(-3.5, 3.5), z + R(-3.5, 3.5), R(34, 112), R(1.1, 2.1), R(0, 6.28), R(0.25, 0.9), true);
    }
  }

  // altura máxima de los objetos ya colocados en (x,z) (para apilar hojas)
  topAt(x, z) {
    let top = -Infinity;
    for (const p of this.prims) {
      if (p.t !== 'leaf' && p.t !== 'ell') continue;
      if (p.mat === 'petal') continue;
      const c = p.c, rr = p.t === 'leaf' ? p.a : Math.max(p.rx, p.rz);
      if (Math.hypot(x - c.x, z - c.z) < rr * 0.9) top = Math.max(top, c.y + (p.t === 'leaf' ? p.th : p.ry * 0.8));
    }
    return top;
  }

  // Brizna: 4 tramos rectos que se curvan hacia 'yaw'; sección aplanada que se estrecha
  addBlade(obj, x, z, h, hw, yaw, lean, collide) {
    const segs = 4, dir = v3(Math.cos(yaw), 0, Math.sin(yaw));
    const b = v3(-Math.sin(yaw), 0, Math.cos(yaw));
    const pts = [];
    const y0 = this.height(x, z) - 0.6;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const off = lean * h * 0.45 * t * t;
      pts.push(v3(x + dir.x * off, y0 + h * (t - 0.18 * lean * t * t), z + dir.z * off));
    }
    const blade = { pts, hw, b, obj, h };
    this.blades.push(blade);
    if (!collide) return blade;
    for (let k = 0; k < segs; k++) {
      const A = pts[k], B = pts[k + 1];
      const L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
      const T = v3((B.x - A.x) / L, (B.y - A.y) / L, (B.z - A.z) / L);
      const Nn = norm(cross(T, b));
      const w0 = hw * (1 - k / segs * 0.85), w1 = hw * (1 - (k + 1) / segs * 0.85);
      this.addPrim({ t: 'blade', a: A, T, L, b, n: Nn, hw0: w0, hw1: w1, th: 0.35, mat: 'grass', cam: false }, obj);
    }
    return blade;
  }

  // ---------------- índice espacial y distancia ----------------
  primBox(p) {
    const pad = 1.0;
    if (p.t === 'cap') { const r = Math.max(p.r0, p.r1) + pad; return [Math.min(p.a.x, p.b.x) - r, Math.min(p.a.y, p.b.y) - r, Math.min(p.a.z, p.b.z) - r, Math.max(p.a.x, p.b.x) + r, Math.max(p.a.y, p.b.y) + r, Math.max(p.a.z, p.b.z) + r]; }
    if (p.t === 'blade') { const r = Math.max(p.hw0, p.hw1) + p.th + pad, B = v3(p.a.x + p.T.x * p.L, p.a.y + p.T.y * p.L, p.a.z + p.T.z * p.L); return [Math.min(p.a.x, B.x) - r, Math.min(p.a.y, B.y) - r, Math.min(p.a.z, B.z) - r, Math.max(p.a.x, B.x) + r, Math.max(p.a.y, B.y) + r, Math.max(p.a.z, B.z) + r]; }
    if (p.t === 'ell') { const r = Math.max(p.rx, p.rz) * (1 + p.rough) + pad, ry = p.ry * (1 + p.rough) + pad; return [p.c.x - r, p.c.y - ry, p.c.z - r, p.c.x + r, p.c.y + ry, p.c.z + r]; }
    const r = p.a + 2 + pad, ry = p.a * (p.cu * p.a) + p.b * p.b * p.cv + p.th + 1 + pad + Math.abs(p.U.y) * p.a;
    return [p.c.x - r, p.c.y - ry, p.c.z - r, p.c.x + r, p.c.y + ry + 1, p.c.z + r];
  }

  buildIndex() {
    const n = this.cn = Math.ceil((WALK * 2 + 40) / CELL);
    this.cells = Array.from({ length: n * n }, () => []);
    this.yTop = -Infinity;
    for (const p of this.prims) {
      const bx = p.box = this.primBox(p);
      this.yTop = Math.max(this.yTop, bx[4]);
      const x0 = Math.max(0, Math.floor((bx[0] + WALK + 20) / CELL)), x1 = Math.min(n - 1, Math.floor((bx[3] + WALK + 20) / CELL));
      const z0 = Math.max(0, Math.floor((bx[2] + WALK + 20) / CELL)), z1 = Math.min(n - 1, Math.floor((bx[5] + WALK + 20) / CELL));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[x + n * z].push(p);
    }
  }

  cellAt(x, z) {
    const ix = Math.floor((x + WALK + 20) / CELL), iz = Math.floor((z + WALK + 20) / CELL);
    if (ix < 0 || iz < 0 || ix >= this.cn || iz >= this.cn) return null;
    return this.cells[ix + this.cn * iz];
  }

  // distancia con signo a una primitiva (negativa dentro)
  primDist(p, x, y, z) {
    if (p.t === 'cap') {
      const a = p.a, b = p.b, bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
      const qx = x - a.x, qy = y - a.y, qz = z - a.z;
      let t = (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(qx - bx * t, qy - by * t, qz - bz * t) - (p.r0 + (p.r1 - p.r0) * t);
    }
    if (p.t === 'blade') {
      const qx = x - p.a.x, qy = y - p.a.y, qz = z - p.a.z;
      const s = qx * p.T.x + qy * p.T.y + qz * p.T.z;
      const w = s < 0 ? 0 : s > p.L ? p.L : s;
      const e = s - w;
      const u = qx * p.b.x + qy * p.b.y + qz * p.b.z, v = qx * p.n.x + qy * p.n.y + qz * p.n.z;
      const hw = p.hw0 + (p.hw1 - p.hw0) * w / p.L;
      const du = Math.max(Math.abs(u) - hw, 0);
      return Math.sqrt(du * du + v * v + e * e) - p.th;
    }
    if (p.t === 'ell') {
      const dx = x - p.c.x, dy = y - p.c.y, dz = z - p.c.z;
      const lx = p.cy * dx - p.sy * dz, lz = p.sy * dx + p.cy * dz;
      const ry = dy < 0 && p.mat === 'stone' ? p.ry * 0.9 : p.ry;
      const k0 = Math.hypot(lx / p.rx, dy / ry, lz / p.rz);
      const k1 = Math.hypot(lx / (p.rx * p.rx), dy / (ry * ry), lz / (p.rz * p.rz));
      let d = k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(p.rx, ry, p.rz);
      if (p.rough && d < 3) d += this.N.noise(x * 0.35 + 17, y * 0.35, z * 0.35) * p.rough * Math.min(p.rx, p.ry) * 0.6;
      return d;
    }
    // lámina (hoja, pétalo): elipse extruida y curvada
    const qx = x - p.c.x, qy = y - p.c.y, qz = z - p.c.z;
    const u = qx * p.U.x + qy * p.U.y + qz * p.U.z, v = qx * p.V.x + qy * p.V.y + qz * p.V.z;
    const w = qx * p.Nn.x + qy * p.Nn.y + qz * p.Nn.z - (p.cu * u * u + p.cv * v * v);
    const e = (Math.sqrt((u / p.a) ** 2 + (v / p.b) ** 2) - 1) * Math.min(p.a, p.b);
    const dw = Math.abs(w) - p.th;
    const ox = Math.max(e, 0), oy = Math.max(dw, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(e, dw), 0);
  }

  // combina el sólido de los objetos con f (convención f>0 sólido). cam: sólo lo que frena la cámara
  objectsF(x, y, z, f, cam = false) {
    if (y > this.yTop) return f;
    const cell = this.cellAt(x, z);
    if (!cell) return f;
    for (let i = 0; i < cell.length; i++) {
      const p = cell[i], b = p.box;
      if (y < b[1] || y > b[4] || x < b[0] || x > b[3] || z < b[2] || z > b[5]) continue;
      if (cam && !p.cam) continue;
      const d = -this.primDist(p, x, y, z);
      if (d > f) f = d;
    }
    return f;
  }

  // primitiva más próxima (material, objeto) en un radio
  nearestPrim(x, y, z, maxD = 1.4) {
    const cell = this.cellAt(x, z);
    if (!cell) return null;
    let best = null, bd = maxD;
    for (const p of cell) {
      const b = p.box;
      if (y < b[1] - maxD || y > b[4] + maxD) continue;
      const d = this.primDist(p, x, y, z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  groundMaterial(x, z) {
    for (const p of this.puddles) { const r = Math.hypot(x - p.x, z - p.z); if (r < p.R * 1.05) return 'mud'; }
    const rm = Math.hypot(x - this.mouth.x, z - this.mouth.z);
    if (rm < 11) return 'sand';
    for (const d of this.decay) if (Math.hypot(x - d.x, z - d.z) < d.r) return 'humus';
    for (const m of this.mossPatches) if (Math.hypot(x - m.x, z - m.z) < m.r * 0.8) return 'moss';
    return 'soil';
  }

  // nombre del lugar para la interfaz (referencias espaciales del exterior)
  placeName(p) {
    if (this.waterAt(p.x, p.y, p.z)) return 'Dentro de un charco';
    const rm = Math.hypot(p.x - this.mouth.x, p.z - this.mouth.z);
    if (rm < 12) return 'Cráter del hormiguero';
    if (Math.hypot(p.x - this.rivalNest.x, p.z - this.rivalNest.z) < 12) return 'Boca de otra colonia';
    const ON = { rock: 'Sobre una roca', pebble: 'Sobre un guijarro', branch: 'Sobre una rama caída', root: 'Sobre una raíz', leaf: 'Sobre una hoja caída', moss: 'Sobre musgo', mushroom: 'En un hongo', flower: 'En una flor', tuft: 'En una brizna de hierba' };
    const pr = this.nearestPrim(p.x, p.y, p.z, 1.6);
    if (pr && ON[pr.obj.kind]) return ON[pr.obj.kind];
    const lm = this.nearestLandmark(p, 40);
    if (lm) return `Prado, cerca de ${lm.o.article}`;
    for (const q of this.puddles) if (Math.hypot(p.x - q.x, p.z - q.z) < q.R + 10) return 'Prado, junto a un charco';
    return 'Prado';
  }
  get landmarks() {
    if (!this._lm) {
      this._lm = this.objects.filter(o => (o.kind === 'rock' && o.r > 7) || o.kind === 'mushroom' || o.kind === 'flower' || (o.kind === 'branch' && o.solid));
      const ART = { rock: 'una roca grande', mushroom: 'un hongo', flower: 'una flor', branch: 'una rama caída' };
      for (const o of this._lm) o.article = ART[o.kind];
    }
    return this._lm;
  }
  nearestLandmark(p, maxD = Infinity) {
    let best = null, bd = maxD;
    for (const o of this.landmarks) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < bd) { bd = d; best = o; } }
    return best ? { o: best, d: bd } : null;
  }

  materialAt(p) {
    const pr = this.nearestPrim(p.x, p.y, p.z, 1.4);
    if (pr) return pr.mat;
    return this.groundMaterial(p.x, p.z);
  }
}

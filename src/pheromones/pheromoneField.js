// Lenguaje químico: campos de señales en una rejilla 3D (2 mm por celda).
//
// Canales (0.4):
//   trail   – rastro de alimento. Real: lo depositan con el gáster las obreras que vuelven
//             con comida; se refuerza con cada viaje y se desvanece si nadie lo usa.
//   recruit – reclutamiento. Real (general): señales que excitan a compañeras y las ponen a
//             seguir un rastro. Aquí, una nube breve que deja la forrajeadora al descargar.
//   alarm   – alarma. Real: compuestos volátiles que se disipan en segundos.
//   nest    – reconocimiento y orientación. Real (general): olor de colonia (hidrocarburos
//             cuticulares) y marcas del nido; permite reconocer compañeras y orientarse.
//             Aquí: huella que dejan todas las obreras, la cría y sobre todo la reina.
//   food    – olor del propio alimento (no es una feromona: lo emite cada pieza).
// [Unverified] Las cifras por defecto son valores de juego, no mediciones.
//
// Propiedades configurables por canal (CHEM_CONFIG, ajustables en el menú):
//   intensity   – multiplicador de cada depósito.
//   diffusion   – rapidez con que la señal se reparte a las celdas de aire vecinas (1/s).
//   halfLife    – evaporación: vida media (s) de la parte volátil.
//   persistence – fracción de cada depósito que queda fijada al sustrato; esa parte no se
//                 difunde y dura 5 veces más (vida media × 5).
// Rendimiento: difusión y evaporación sólo dentro de la caja de celdas activas de cada
// canal, cada canal a su propio ritmo y repartidos entre fotogramas.

import * as THREE from 'three';

export const CHANNELS = ['trail', 'recruit', 'alarm', 'nest', 'food'];
export const CHANNEL_NAMES = {
  trail: 'Rastro de alimento', recruit: 'Reclutamiento', alarm: 'Alarma', nest: 'Reconocimiento y orientación (olor de nido)', food: 'Olor del alimento',
};
export const DEFAULT_CONFIG = {
  trail: { intensity: 1, diffusion: 0.05, halfLife: 60, persistence: 0.35 },
  recruit: { intensity: 1, diffusion: 0.8, halfLife: 12, persistence: 0 },
  alarm: { intensity: 1, diffusion: 1.6, halfLife: 5, persistence: 0 },
  nest: { intensity: 1, diffusion: 0.35, halfLife: 240, persistence: 0.6 },
  food: { intensity: 1, diffusion: 1.2, halfLife: 4, persistence: 0 },
};
export const CONFIG_LIMITS = {
  intensity: [0, 3, 0.05], diffusion: [0, 3, 0.05], halfLife: [1, 600, 1], persistence: [0, 0.95, 0.05],
};
// ritmo de actualización por canal (s): los rápidos más a menudo
const PERIOD = { trail: 1, recruit: 0.25, alarm: 0.2, nest: 1, food: 0.25 };
// colores: convención visual para la jugadora, no lo que percibe una hormiga
export const CHANNEL_COLORS = { trail: 0x58e0c0, recruit: 0xd86bff, alarm: 0xff4a26, nest: 0x8fb4ff, food: 0xf2d36b };
const COL = Object.fromEntries(Object.entries(CHANNEL_COLORS).map(([k, v]) => [k, new THREE.Color(v)]));

export function cloneConfig(c = DEFAULT_CONFIG) { return Object.fromEntries(CHANNELS.map(k => [k, { ...DEFAULT_CONFIG[k], ...(c[k] || {}) }])); }

export class PheromoneField {
  constructor(grid, cell = 2, config = DEFAULT_CONFIG) {
    this.grid = grid;
    this.cell = cell;
    this.min = { ...grid.min };
    this.nx = Math.ceil((grid.max.x - grid.min.x) / cell) + 1;
    this.ny = Math.ceil((grid.max.y - grid.min.y) / cell) + 1;
    this.nz = Math.ceil((grid.max.z - grid.min.z) / cell) + 1;
    const n = this.n = this.nx * this.ny * this.nz;
    this.config = cloneConfig(config);
    this.ch = {}; this.bound = {}; this.box = {}; this.acc = {};
    for (const c of CHANNELS) { this.ch[c] = new Float32Array(n); this.bound[c] = null; this.box[c] = null; this.acc[c] = Math.random() * PERIOD[c]; }
    this.tmp = new Float32Array(n);
    // máscara de aire (la difusión no entra en el sólido)
    this.air = new Uint8Array(n);
    // 0.5: celdas del exterior (lluvia, viento y calor aceleran allí la evaporación)
    const S = grid.surface || null;
    this.out = S ? new Uint8Array(n) : null;
    this.outMul = 1;
    const base = grid.sampleBase ? (x, y, z) => grid.sampleBase(x, y, z) : (x, y, z) => grid.sample(x, y, z);
    for (let z = 0; z < this.nz; z++) for (let y = 0; y < this.ny; y++) for (let x = 0; x < this.nx; x++) {
      const px = this.min.x + x * cell, py = this.min.y + y * cell, pz = this.min.z + z * cell;
      const f = base(px, py, pz);
      const i = x + this.nx * (y + this.ny * z);
      if (f < 1.0) this.air[i] = 1;
      if (S && py > S.height(px, pz) - 1.5) this.out[i] = 1;
    }
    this.rr = 0;
    this.visAcc = 0;
    this.visible = 0;
    this.cost = { ms: 0, n: 0 };
    this.buildVisuals();
  }

  // 0.6: tras excavar o construir, recalcular la máscara de aire en una caja (coordenadas de mundo)
  refreshAir(x0, y0, z0, x1, y1, z1) {
    const c = this.cell, g = this.grid;
    const base = g.sampleBase ? (x, y, z) => g.sampleBase(x, y, z) : (x, y, z) => g.sample(x, y, z);
    const i0 = Math.max(0, Math.floor((x0 - this.min.x) / c)), i1 = Math.min(this.nx - 1, Math.ceil((x1 - this.min.x) / c));
    const j0 = Math.max(0, Math.floor((y0 - this.min.y) / c)), j1 = Math.min(this.ny - 1, Math.ceil((y1 - this.min.y) / c));
    const k0 = Math.max(0, Math.floor((z0 - this.min.z) / c)), k1 = Math.min(this.nz - 1, Math.ceil((z1 - this.min.z) / c));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = i + this.nx * (j + this.ny * k);
      const a = base(this.min.x + i * c, this.min.y + j * c, this.min.z + k * c) < 1.0 ? 1 : 0;
      if (!a) for (const ch of CHANNELS) this.ch[ch][n] = 0;
      this.air[n] = a;
    }
  }

  setConfig(cfg) {
    for (const c of CHANNELS) if (cfg[c]) Object.assign(this.config[c], cfg[c]);
  }

  index(x, y, z) {
    const ix = Math.round((x - this.min.x) / this.cell), iy = Math.round((y - this.min.y) / this.cell), iz = Math.round((z - this.min.z) / this.cell);
    if (ix < 1 || iy < 1 || iz < 1 || ix >= this.nx - 1 || iy >= this.ny - 1 || iz >= this.nz - 1) return -1;
    return ix + this.nx * (iy + this.ny * iz);
  }

  grow(c, ix, iy, iz) {
    const b = this.box[c];
    if (!b) { this.box[c] = [ix, iy, iz, ix, iy, iz]; return; }
    if (ix < b[0]) b[0] = ix; if (iy < b[1]) b[1] = iy; if (iz < b[2]) b[2] = iz;
    if (ix > b[3]) b[3] = ix; if (iy > b[4]) b[4] = iy; if (iz > b[5]) b[5] = iz;
  }

  deposit(channel, p, amount) {
    const cfg = this.config[channel];
    amount *= cfg.intensity;
    if (amount <= 0) return;
    const i = this.index(p.x, p.y, p.z);
    if (i < 0) return;
    const ix = Math.round((p.x - this.min.x) / this.cell), iy = Math.round((p.y - this.min.y) / this.cell), iz = Math.round((p.z - this.min.z) / this.cell);
    this.grow(channel, ix - 1, iy - 1, iz - 1); this.grow(channel, ix + 1, iy + 1, iz + 1);
    const per = cfg.persistence;
    if (per > 0) {
      if (!this.bound[channel]) this.bound[channel] = new Float32Array(this.n);
      const B = this.bound[channel];
      B[i] = Math.min(50, B[i] + amount * per);
      amount *= 1 - per;
    }
    const A = this.ch[channel], nx = this.nx, nxy = this.nx * this.ny;
    A[i] += amount * 0.5;
    const side = amount * 0.5 / 6;
    A[i + 1] += side; A[i - 1] += side; A[i + nx] += side; A[i - nx] += side; A[i + nxy] += side; A[i - nxy] += side;
    if (A[i] > 50) A[i] = 50;
  }

  // muestreo trilineal (parte volátil + parte fijada al sustrato)
  sample(channel, x, y, z) {
    let fx = (x - this.min.x) / this.cell, fy = (y - this.min.y) / this.cell, fz = (z - this.min.z) / this.cell;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= this.nx - 1 || fy >= this.ny - 1 || fz >= this.nz - 1) return 0;
    const ix = fx | 0, iy = fy | 0, iz = fz | 0; fx -= ix; fy -= iy; fz -= iz;
    const nx = this.nx, nxy = nx * this.ny, i = ix + nx * iy + nxy * iz;
    const tri = (A) => {
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(A[i], A[i + 1], fx), l(A[i + nx], A[i + nx + 1], fx), fy),
        l(l(A[i + nxy], A[i + nxy + 1], fx), l(A[i + nxy + nx], A[i + nxy + nx + 1], fx), fy), fz);
    };
    const B = this.bound[channel];
    return tri(this.ch[channel]) + (B ? tri(B) : 0);
  }

  // gradiente por diferencias centrales (unidades/mm)
  gradient(channel, p, out = new THREE.Vector3(), e = 1.5) {
    const s = (x, y, z) => this.sample(channel, x, y, z);
    return out.set(s(p.x + e, p.y, p.z) - s(p.x - e, p.y, p.z), s(p.x, p.y + e, p.z) - s(p.x, p.y - e, p.z), s(p.x, p.y, p.z + e) - s(p.x, p.y, p.z - e)).divideScalar(2 * e);
  }

  // evaporación + difusión de un canal dentro de su caja activa
  stepChannel(c, dt) {
    const b = this.box[c];
    if (!b) return;
    const cfg = this.config[c];
    const A = this.ch[c], T = this.tmp, air = this.air, nx = this.nx, nxy = nx * this.ny;
    const x0 = Math.max(1, b[0] - 1), y0 = Math.max(1, b[1] - 1), z0 = Math.max(1, b[2] - 1);
    const x1 = Math.min(nx - 2, b[3] + 1), y1 = Math.min(this.ny - 2, b[4] + 1), z1 = Math.min(this.nz - 2, b[5] + 1);
    const k = Math.pow(0.5, dt / Math.max(0.5, cfg.halfLife));
    const D = Math.min(0.9, cfg.diffusion * dt) / 6;
    let any = false, nb = [1e9, 1e9, 1e9, -1, -1, -1];
    if (D > 0) {
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
        let i = x0 + nx * y + nxy * z;
        for (let x = x0; x <= x1; x++, i++) {
          const v = A[i];
          if (!air[i]) { T[i] = v * k; continue; }
          let flow = 0;
          if (air[i + 1]) flow += A[i + 1] - v; if (air[i - 1]) flow += A[i - 1] - v;
          if (air[i + nx]) flow += A[i + nx] - v; if (air[i - nx]) flow += A[i - nx] - v;
          if (air[i + nxy]) flow += A[i + nxy] - v; if (air[i - nxy]) flow += A[i - nxy] - v;
          T[i] = (v + D * flow) * k;
        }
      }
    }
    const B = this.bound[c], kb = Math.pow(0.5, dt / Math.max(0.5, cfg.halfLife * 5));
    // exterior: pérdida extra por lluvia/viento/calor (outMul > 1 multiplica la tasa de evaporación)
    const O = this.outMul > 1.001 ? this.out : null;
    const ko = O ? Math.pow(0.5, dt * (this.outMul - 1) / Math.max(0.5, cfg.halfLife)) : 1;
    const kbo = O ? Math.pow(0.5, dt * (this.outMul - 1) / Math.max(0.5, cfg.halfLife * 5)) : 1;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      let i = x0 + nx * y + nxy * z;
      for (let x = x0; x <= x1; x++, i++) {
        let v = D > 0 ? T[i] : A[i] * k;
        if (O && O[i]) v *= ko;
        if (v < 0.002) v = 0;
        A[i] = v;
        let w = 0;
        if (B) { w = B[i]; if (w !== 0) { w = w < 0.002 ? 0 : w * (O && O[i] ? kb * kbo : kb); B[i] = w; } }
        if (v > 0 || w > 0) {
          any = true;
          if (x < nb[0]) nb[0] = x; if (y < nb[1]) nb[1] = y; if (z < nb[2]) nb[2] = z;
          if (x > nb[3]) nb[3] = x; if (y > nb[4]) nb[4] = y; if (z > nb[5]) nb[5] = z;
        }
      }
    }
    this.box[c] = any ? nb : null;
  }

  update(dt, sensing, camPos) {
    const t0 = performance.now();
    for (const c of CHANNELS) this.acc[c] += dt;
    // como mucho dos canales por fotograma, por turnos
    let done = 0;
    for (let k = 0; k < CHANNELS.length && done < 2; k++) {
      const c = CHANNELS[(this.rr + k) % CHANNELS.length];
      if (this.acc[c] >= PERIOD[c]) { this.stepChannel(c, Math.min(this.acc[c], 2)); this.acc[c] = 0; done++; }
    }
    this.rr = (this.rr + 1) % CHANNELS.length;
    this.cost.ms += performance.now() - t0; this.cost.n++;
    // vista sensorial
    this.visible += ((sensing ? 1 : 0) - this.visible) * Math.min(1, dt * 5);
    const on = this.visible > 0.02;
    this.points.visible = on; this.streaks.visible = on;
    this.pointsMat.uniforms.uOpacity.value = this.visible;
    this.pointsMat.uniforms.uTime.value += dt;
    this.streakMat.opacity = this.visible;
    this.stain.on.value = this.visible;
    if (on) {
      this.visAcc += dt;
      if (this.visAcc > 0.25) { this.visAcc = 0; this.rebuild(camPos); }
    }
  }

  // ---------------- visualización (modo sensorial) ----------------
  buildVisuals() {
    // 1) partículas: una por canal y celda con señal; derivan suavemente
    this.maxPts = 9000;
    const geo = new THREE.BufferGeometry();
    this.posArr = new Float32Array(this.maxPts * 3);
    this.colArr = new Float32Array(this.maxPts * 4);
    this.phaseArr = new Float32Array(this.maxPts);
    for (let i = 0; i < this.maxPts; i++) this.phaseArr[i] = Math.random() * 100;
    geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    geo.setAttribute('acolor', new THREE.BufferAttribute(this.colArr, 4));
    geo.setAttribute('phase', new THREE.BufferAttribute(this.phaseArr, 1));
    geo.setDrawRange(0, 0);
    this.pointsMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uScale: { value: 420 } },
      vertexShader: `attribute vec4 acolor; attribute float phase; uniform float uTime; uniform float uScale; varying vec4 vC;
        void main(){ vec3 p = position + 0.45*vec3(sin(uTime*0.7+phase), sin(uTime*0.9+phase*1.7), cos(uTime*0.6+phase*2.3));
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = uScale*(0.35+acolor.a*0.9)/max(0.5,-mv.z); vC = acolor; }`,
      fragmentShader: `uniform float uOpacity; varying vec4 vC;
        void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d)*4.0; if (r>1.0) discard;
          float a = (1.0-r)*(1.0-r)*uOpacity*(0.25+0.75*vC.a); gl_FragColor = vec4(vC.rgb*a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.points = new THREE.Points(geo, this.pointsMat);
    this.points.frustumCulled = false;
    this.points.name = 'pheromones';
    this.points.visible = false;
    // 2) trazos: segmentos por donde se depositó rastro, reclutamiento u orientación;
    //    brillan según lo que queda de señal en ese punto (se apagan al evaporarse)
    this.maxSeg = 6000;
    this.seg = new Float32Array(this.maxSeg * 6);
    this.segCh = new Uint8Array(this.maxSeg);
    this.segN = 0; this.segHead = 0;
    this.lastMark = new Map();
    const sg = new THREE.BufferGeometry();
    this.segPos = new Float32Array(this.maxSeg * 6);
    this.segCol = new Float32Array(this.maxSeg * 6);
    sg.setAttribute('position', new THREE.BufferAttribute(this.segPos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.segCol, 3));
    sg.setDrawRange(0, 0);
    this.streakMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.streaks = new THREE.LineSegments(sg, this.streakMat);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
    this.group = new THREE.Group();
    this.group.add(this.points, this.streaks);
    // 3) manchas y gradientes sobre el terreno: textura 3D que lee el shader del terreno
    this.texData = new Uint8Array(this.n * 4);
    this.tex = new THREE.Data3DTexture(this.texData, this.nx, this.ny, this.nz);
    this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.UnsignedByteType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.unpackAlignment = 1;
    this.tex.needsUpdate = true;
    this.stain = {
      tex: { value: this.tex }, on: { value: 0 },
      min: { value: new THREE.Vector3(this.min.x, this.min.y, this.min.z) },
      size: { value: new THREE.Vector3(this.nx * this.cell, this.ny * this.cell, this.nz * this.cell) },
      half: { value: new THREE.Vector3(0.5 / this.nx, 0.5 / this.ny, 0.5 / this.nz) },
    };
  }

  // Depósito con trazo visible (para rastros que dibujan rutas). key identifica a quien deposita.
  mark(channel, p, amount, key) {
    this.deposit(channel, p, amount);
    const last = this.lastMark.get(key);
    if (last && last.c === channel) {
      const d = last.p.distanceTo(p);
      if (d < 0.7) return;
      if (d < 5) {
        const s = this.segHead, o = s * 6;
        this.seg[o] = last.p.x; this.seg[o + 1] = last.p.y; this.seg[o + 2] = last.p.z;
        this.seg[o + 3] = p.x; this.seg[o + 4] = p.y; this.seg[o + 5] = p.z;
        this.segCh[s] = CHANNELS.indexOf(channel);
        this.segHead = (s + 1) % this.maxSeg; this.segN = Math.min(this.maxSeg, this.segN + 1);
      }
      last.p.copy(p);
    } else this.lastMark.set(key, { c: channel, p: p.clone() });
  }
  endMark(key) { this.lastMark.delete(key); }

  rebuild(camPos) {
    // partículas
    let n = 0;
    const R = 46, cell = this.cell;
    const x0 = Math.max(1, Math.floor((camPos.x - R - this.min.x) / cell)), x1 = Math.min(this.nx - 2, Math.ceil((camPos.x + R - this.min.x) / cell));
    const y0 = Math.max(1, Math.floor((camPos.y - R - this.min.y) / cell)), y1 = Math.min(this.ny - 2, Math.ceil((camPos.y + R - this.min.y) / cell));
    const z0 = Math.max(1, Math.floor((camPos.z - R - this.min.z) / cell)), z1 = Math.min(this.nz - 2, Math.ceil((camPos.z + R - this.min.z) / cell));
    const seedJ = (i) => ((i * 2654435761) >>> 0) / 4294967296;
    const show = ['trail', 'recruit', 'alarm', 'food', 'nest'];
    const thr = { trail: 0.05, recruit: 0.05, alarm: 0.05, food: 0.08, nest: 0.6 };
    const scale = { trail: 1.2, recruit: 1.2, alarm: 1.2, food: 1.5, nest: 8 };
    for (let ci = 0; ci < show.length; ci++) {
      const c = show[ci], A = this.ch[c], B = this.bound[c], col = COL[c];
      const step = c === 'nest' ? 2 : 1; // el olor de nido está en todas partes: muestreo más disperso
      const bx = this.box[c];
      if (!bx) continue;
      const ax0 = Math.max(x0, bx[0]), ay0 = Math.max(y0, bx[1]), az0 = Math.max(z0, bx[2]);
      const ax1 = Math.min(x1, bx[3]), ay1 = Math.min(y1, bx[4]), az1 = Math.min(z1, bx[5]);
      for (let z = az0; z <= az1 && n < this.maxPts; z += step) for (let y = ay0; y <= ay1 && n < this.maxPts; y += step) for (let x = ax0; x <= ax1 && n < this.maxPts; x += step) {
        const i = x + this.nx * (y + this.ny * z);
        const v = A[i] + (B ? B[i] : 0);
        if (v < thr[c] || !this.air[i]) continue;
        this.posArr[n * 3] = this.min.x + (x + seedJ(i + ci) - 0.5) * cell;
        this.posArr[n * 3 + 1] = this.min.y + (y + seedJ(i + 7 + ci) - 0.5) * cell;
        this.posArr[n * 3 + 2] = this.min.z + (z + seedJ(i + 13 + ci) - 0.5) * cell;
        const inten = Math.min(1, v / scale[c]);
        this.colArr[n * 4] = col.r; this.colArr[n * 4 + 1] = col.g; this.colArr[n * 4 + 2] = col.b;
        this.colArr[n * 4 + 3] = c === 'nest' ? inten * 0.35 : inten;
        n++;
      }
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.acolor.needsUpdate = true;
    this.pointCount = n;
    // trazos
    let m = 0;
    for (let s = 0; s < this.segN; s++) {
      const o = s * 6, c = CHANNELS[this.segCh[s]];
      const mx = (this.seg[o] + this.seg[o + 3]) / 2, my = (this.seg[o + 1] + this.seg[o + 4]) / 2, mz = (this.seg[o + 2] + this.seg[o + 5]) / 2;
      if (Math.abs(mx - camPos.x) > 60 || Math.abs(my - camPos.y) > 60 || Math.abs(mz - camPos.z) > 60) continue;
      const v = this.sample(c, mx, my, mz);
      const a = Math.min(1, v / (c === 'nest' ? 8 : 1.5));
      if (a < 0.03) continue;
      const col = COL[c], q = m * 6;
      for (let k = 0; k < 6; k++) this.segPos[q + k] = this.seg[o + k];
      this.segCol[q] = this.segCol[q + 3] = col.r * a; this.segCol[q + 1] = this.segCol[q + 4] = col.g * a; this.segCol[q + 2] = this.segCol[q + 5] = col.b * a;
      m++;
    }
    const sg = this.streaks.geometry;
    sg.setDrawRange(0, m * 2);
    sg.attributes.position.needsUpdate = true;
    sg.attributes.color.needsUpdate = true;
    this.streakCount = m;
    // textura 3D para el terreno: R rastro, G reclutamiento, B alarma, A olor de nido
    const T = this.texData, tr = this.ch.trail, trB = this.bound.trail, rc = this.ch.recruit, al = this.ch.alarm, ne = this.ch.nest, neB = this.bound.nest;
    // escala logarítmica: se distinguen tanto señales débiles como rutas muy reforzadas.
    // Sólo se recorre la unión de las cajas activas (y se limpia la del pase anterior).
    const LN = 255 / Math.log(1 + 50);
    const q8 = (v) => (v <= 0.002 ? 0 : Math.min(255, Math.log(1 + v) * LN) | 0);
    let u = null;
    for (const c of ['trail', 'recruit', 'alarm', 'nest']) {
      const bx = this.box[c]; if (!bx) continue;
      if (!u) u = bx.slice(); else for (let k = 0; k < 3; k++) { u[k] = Math.min(u[k], bx[k]); u[k + 3] = Math.max(u[k + 3], bx[k + 3]); }
    }
    const prev = this.texBox;
    const nx = this.nx, nxy = nx * this.ny;
    if (prev) {
      for (let z = prev[2]; z <= prev[5]; z++) for (let y = prev[1]; y <= prev[4]; y++) {
        const o = (prev[0] + nx * y + nxy * z) * 4;
        T.fill(0, o, o + (prev[3] - prev[0] + 1) * 4);
      }
    }
    if (u) {
      for (let k = 0; k < 3; k++) { u[k] = Math.max(0, u[k]); }
      u[3] = Math.min(nx - 1, u[3]); u[4] = Math.min(this.ny - 1, u[4]); u[5] = Math.min(this.nz - 1, u[5]);
      for (let z = u[2]; z <= u[5]; z++) for (let y = u[1]; y <= u[4]; y++) {
        let i = u[0] + nx * y + nxy * z, o = i * 4;
        for (let x = u[0]; x <= u[3]; x++, i++, o += 4) {
          T[o] = q8(tr[i] + (trB ? trB[i] : 0)); T[o + 1] = q8(rc[i]); T[o + 2] = q8(al[i]); T[o + 3] = q8(ne[i] + (neB ? neB[i] : 0));
        }
      }
    }
    this.texBox = u;
    this.tex.needsUpdate = true;
  }

  // Guardado compacto: rastro y olor de nido (las demás señales son efímeras)
  serialize() {
    const pack = (c) => {
      const A = this.ch[c], B = this.bound[c], out = [];
      for (let i = 0; i < A.length; i++) { const v = A[i] + (B ? B[i] : 0); if (v > (c === 'nest' ? 0.3 : 0.05)) out.push(i, Math.round(v * 100) / 100); }
      return out;
    };
    return { v: 3, dims: [this.nx, this.ny, this.nz, this.min.x, this.min.y, this.min.z, this.cell], trail: pack('trail'), nest: pack('nest') };
  }
  load(d) {
    // guardados anteriores a 0.5: rejilla del nido de ±62 mm (63×44×63 celdas de 2 mm)
    const dims = d && !Array.isArray(d) && d.dims ? d.dims : [63, 44, 63, -62, -82, -62, 2];
    const same = dims[0] === this.nx && dims[1] === this.ny && dims[2] === this.nz && dims[3] === this.min.x && dims[4] === this.min.y && dims[5] === this.min.z && dims[6] === this.cell;
    const remap = (i) => {
      if (same) return i;
      const x = i % dims[0], y = ((i / dims[0]) | 0) % dims[1], z = (i / (dims[0] * dims[1])) | 0;
      return this.index(dims[3] + x * dims[6], dims[4] + y * dims[6], dims[5] + z * dims[6]);
    };
    const put = (c, arr) => {
      if (!Array.isArray(arr)) return;
      const A = this.ch[c];
      for (let k = 0; k + 1 < arr.length; k += 2) {
        const i = remap(arr[k]);
        if (i >= 0 && i < A.length) { A[i] = arr[k + 1]; const x = i % this.nx, y = ((i / this.nx) | 0) % this.ny, z = (i / (this.nx * this.ny)) | 0; this.grow(c, x, y, z); }
      }
    };
    if (Array.isArray(d)) put('trail', d); // guardados de 0.3 o anteriores
    else if (d) { put('trail', d.trail); put('nest', d.nest); }
  }
}

// Campo de distancia con signo (SDF) muestreado en una rejilla 3D.
// Convención: f(p) < 0 → aire (cavidad), f(p) > 0 → suelo sólido.
// La misma rejilla se usa para generar la malla y para las colisiones / caminar sobre superficies.

import { Noise3 } from './noise.js';

const SOLID = 6;

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function ellipsoidSDF(px, py, pz, l) {
  // rotación en Y
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw);
  const x = c * px - s * pz, z = s * px + c * pz;
  // suelo más plano: semieje inferior reducido
  const ry = py < 0 ? l.ry * 0.62 : l.ry;
  const k0 = Math.hypot(x / l.rx, py / ry, z / l.rz);
  const k1 = Math.hypot(x / (l.rx * l.rx), py / (ry * ry), z / (l.rz * l.rz));
  return k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(l.rx, ry, l.rz);
}

function segDist(px, py, pz, a, b) {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const qx = px - a.x, qy = py - a.y, qz = pz - a.z;
  const bb = bx * bx + by * by + bz * bz;
  let t = bb > 0 ? (qx * bx + qy * by + qz * bz) / bb : 0;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(qx - bx * t, qy - by * t, qz - bz * t), t };
}

export class SDFGrid {
  constructor(layout, opts = {}) {
    this.res = opts.res ?? 0.75;
    this.min = { x: -62, y: -82, z: -62 };
    this.max = { x: 62, y: 4, z: 62 };
    this.nx = Math.ceil((this.max.x - this.min.x) / this.res) + 1;
    this.ny = Math.ceil((this.max.y - this.min.y) / this.res) + 1;
    this.nz = Math.ceil((this.max.z - this.min.z) / this.res) + 1;
    this.data = new Float32Array(this.nx * this.ny * this.nz).fill(SOLID);
    this.noise = new Noise3(layout.seed);
    this.layout = layout;
    this.build();
  }

  idx(x, y, z) { return x + this.nx * (y + this.ny * z); }
  pos(i, axis) { return this.min[axis] + i * this.res; }

  forBox(minX, minY, minZ, maxX, maxY, maxZ, fn) {
    const r = this.res;
    const x0 = Math.max(0, Math.floor((minX - this.min.x) / r)), x1 = Math.min(this.nx - 1, Math.ceil((maxX - this.min.x) / r));
    const y0 = Math.max(0, Math.floor((minY - this.min.y) / r)), y1 = Math.min(this.ny - 1, Math.ceil((maxY - this.min.y) / r));
    const z0 = Math.max(0, Math.floor((minZ - this.min.z) / r)), z1 = Math.min(this.nz - 1, Math.ceil((maxZ - this.min.z) / r));
    for (let z = z0; z <= z1; z++) {
      const pz = this.min.z + z * r;
      for (let y = y0; y <= y1; y++) {
        const py = this.min.y + y * r;
        let i = this.idx(x0, y, z);
        for (let x = x0; x <= x1; x++, i++) fn(i, this.min.x + x * r, py, pz);
      }
    }
  }

  build() {
    const D = this.data, L = this.layout, K = 2.2, PAD = 4;
    // Cámaras (con lóbulos)
    for (const c of L.chambers) {
      const parts = [{ center: c.center, rx: c.rx, ry: c.ry, rz: c.rz, yaw: c.yaw }, ...c.lobes];
      for (const l of parts) {
        const m = Math.max(l.rx, l.rz) + PAD;
        this.forBox(l.center.x - m, l.center.y - l.ry - PAD, l.center.z - m, l.center.x + m, l.center.y + l.ry + PAD, l.center.z + m,
          (i, x, y, z) => { D[i] = smin(D[i], ellipsoidSDF(x - l.center.x, y - l.center.y, z - l.center.z, l), K); });
      }
    }
    // Túneles: cápsulas con radio interpolado
    for (const t of L.tunnels) {
      for (let s = 0; s < t.points.length - 1; s++) {
        const a = t.points[s], b = t.points[s + 1], ra = t.radii[s], rb = t.radii[s + 1];
        const m = Math.max(ra, rb) + PAD;
        this.forBox(Math.min(a.x, b.x) - m, Math.min(a.y, b.y) - m, Math.min(a.z, b.z) - m,
          Math.max(a.x, b.x) + m, Math.max(a.y, b.y) + m, Math.max(a.z, b.z) + m,
          (i, x, y, z) => {
            const { d, t: tt } = segDist(x, y, z, a, b);
            // sección algo aplanada: el suelo de los túneles tiende a ser más plano
            D[i] = smin(D[i], d - (ra + (rb - ra) * tt), 1.2);
          });
      }
    }
    // Rugosidad orgánica cerca de la superficie
    const N = this.noise;
    this.forBox(this.min.x, this.min.y, this.min.z, this.max.x, this.max.y, this.max.z, (i, x, y, z) => {
      const d = D[i];
      if (d > 3.2 || d < -3.2) return;
      D[i] = d + N.fbm(x * 0.16, y * 0.22, z * 0.16, 3) * 1.25 + N.noise(x * 0.9, y * 0.9, z * 0.9) * 0.22;
    });
    // Tapón de tierra de la entrada
    if (L.plug) {
      const pl = L.plug, m = pl.r + 2;
      this.forBox(pl.c.x - m, pl.c.y - m, pl.c.z - m, pl.c.x + m, pl.c.y + m, pl.c.z + m, (i, x, y, z) => {
        const d = Math.hypot(x - pl.c.x, (y - pl.c.y) * 1.3, z - pl.c.z) - pl.r + N.noise(x * 0.8, y * 0.8, z * 0.8) * 0.4;
        D[i] = Math.max(D[i], -d);
      });
    }
    // Piedras (sólidas, algo irregulares)
    for (const st of L.stones || []) {
      const m = st.r + 1.5;
      this.forBox(st.c.x - m, st.c.y - m, st.c.z - m, st.c.x + m, st.c.y + m, st.c.z + m, (i, x, y, z) => {
        const d = Math.hypot(x - st.c.x, (y - st.c.y) * 1.25, z - st.c.z) - st.r * (1 + N.noise(x * 0.9 + 31, y * 0.9, z * 0.9) * 0.22);
        D[i] = Math.max(D[i], -d);
      });
    }
    // Raíces (sólidas dentro de la cavidad)
    for (const rt of L.roots) {
      const m = rt.r + 2;
      this.forBox(Math.min(rt.a.x, rt.b.x) - m, Math.min(rt.a.y, rt.b.y) - m, Math.min(rt.a.z, rt.b.z) - m,
        Math.max(rt.a.x, rt.b.x) + m, Math.max(rt.a.y, rt.b.y) + m, Math.max(rt.a.z, rt.b.z) + m,
        (i, x, y, z) => {
          const { d, t } = segDist(x, y, z, rt.a, rt.b);
          const rr = rt.r * (1 - 0.35 * t) + N.noise(x * 1.3, y * 1.3, z * 1.3) * 0.12;
          D[i] = Math.max(D[i], -(d - rr));
        });
    }
    this.ensurePassages();
  }

  // Garantía de paso: tras piedras, raíces y ruido, se reabre un núcleo mínimo
  // a lo largo del eje de cada túnel para que ninguno quede bloqueado.
  ensurePassages(core = 1.5) {
    const D = this.data;
    for (const t of this.layout.tunnels) {
      for (let s = 0; s < t.points.length - 1; s++) {
        const a = t.points[s], b = t.points[s + 1], m = core + 2;
        this.forBox(Math.min(a.x, b.x) - m, Math.min(a.y, b.y) - m, Math.min(a.z, b.z) - m,
          Math.max(a.x, b.x) + m, Math.max(a.y, b.y) + m, Math.max(a.z, b.z) + m,
          (i, x, y, z) => {
            if (this.layout.plug && t.from === 'entrance' && y > this.layout.plug.c.y - this.layout.plug.r) return; // no reabrir el tapón (versiones < 0.5)
            D[i] = smin(D[i], segDist(x, y, z, a, b).d - core, 0.8);
          });
      }
    }
  }

  // 0.5: el suelo exterior se «hornea» en la parte alta de la rejilla: por encima del relieve
  // todo es aire, y el pozo de entrada queda abierto al exterior.
  bakeSurface(surface) {
    const D = this.data;
    this.forBox(this.min.x, -16, this.min.z, this.max.x, this.max.y, this.max.z, (i, x, y, z) => {
      const g = (surface.height(x, z) - y) * 0.92;
      if (g < D[i]) D[i] = g;
    });
  }

  // Muestreo trilineal. Fuera de la rejilla: sólido, salvo por encima (aire exterior).
  sample(x, y, z) {
    const r = this.res;
    let fx = (x - this.min.x) / r, fy = (y - this.min.y) / r, fz = (z - this.min.z) / r;
    if (fy >= this.ny - 1) return -SOLID;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= this.nx - 1 || fz >= this.nz - 1) return SOLID;
    const ix = fx | 0, iy = fy | 0, iz = fz | 0;
    fx -= ix; fy -= iy; fz -= iz;
    const D = this.data, nx = this.nx, nxy = this.nx * this.ny;
    const i = ix + nx * iy + nxy * iz;
    const c00 = D[i] + (D[i + 1] - D[i]) * fx;
    const c10 = D[i + nx] + (D[i + nx + 1] - D[i + nx]) * fx;
    const c01 = D[i + nxy] + (D[i + nxy + 1] - D[i + nxy]) * fx;
    const c11 = D[i + nxy + nx] + (D[i + nxy + nx + 1] - D[i + nxy + nx]) * fx;
    const c0 = c00 + (c10 - c00) * fy, c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  }

  // Normal hacia el aire (−∇f). Escribe en out {x,y,z}.
  normal(x, y, z, out, e = 0.45) {
    const gx = this.sample(x + e, y, z) - this.sample(x - e, y, z);
    const gy = this.sample(x, y + e, z) - this.sample(x, y - e, z);
    const gz = this.sample(x, y, z + e) - this.sample(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    out.x = -gx / l; out.y = -gy / l; out.z = -gz / l;
    return out;
  }

  // Raymarch simple por el aire; devuelve distancia hasta superficie (o maxDist)
  raycast(o, d, maxDist, margin = 0) {
    let t = 0;
    while (t < maxDist) {
      const f = this.sample(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) + margin;
      if (f >= 0) return t;
      t += Math.max(0.12, -f * 0.8);
    }
    return maxDist;
  }
}

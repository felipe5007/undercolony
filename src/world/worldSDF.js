// Campo de distancia del mundo completo (0.5): une sin costuras
//   - la rejilla fina del nido (SDFGrid, ±61,5 mm, con el suelo ya «horneado» encima),
//   - el relieve exterior (Surface.height) fuera de esa región,
//   - los objetos de la superficie (primitivas analíticas).
// Expone la misma interfaz que SDFGrid (sample, normal, raycast, min/max) para que la
// locomoción, la cámara, la percepción y el campo químico funcionen igual dentro y fuera.

import { WALK, UNDER } from './surface.js';

export class WorldSDF {
  constructor(under, surface) {
    this.under = under;
    this.surface = surface;
    this.noise = under.noise;
    this.layout = under.layout;
    this.res = under.res;
    // extensión del campo químico (y de cualquier rejilla derivada)
    this.min = { x: -WALK, y: under.min.y, z: -WALK };
    this.max = { x: WALK, y: 36, z: WALK };
    this.walk = { r: WALK - 1, top: 140 };
    this.objY = -6; // por debajo no hay objetos de superficie
    this.underTop = under.max.y - 0.8;
  }

  // sólo suelo y nido (sin objetos): para máscaras de celdas
  sampleBase(x, y, z) {
    if (x > -UNDER && x < UNDER && z > -UNDER && z < UNDER && y < this.underTop) return this.under.sample(x, y, z);
    if (y < this.under.min.y + 1) return 6;
    return this.surface.groundF(x, y, z);
  }

  sample(x, y, z) {
    const f = this.sampleBase(x, y, z);
    if (y < this.objY || f > 2.5) return f;
    return this.surface.objectsF(x, y, z, f, false);
  }

  // versión para la cámara y la oclusión visual: ignora briznas, tallos y guijarros
  sampleCam(x, y, z) {
    const f = this.sampleBase(x, y, z);
    if (y < this.objY || f > 2.5) return f;
    return this.surface.objectsF(x, y, z, f, true);
  }

  normal(x, y, z, out, e = 0.45) {
    const gx = this.sample(x + e, y, z) - this.sample(x - e, y, z);
    const gy = this.sample(x, y + e, z) - this.sample(x, y - e, z);
    const gz = this.sample(x, y, z + e) - this.sample(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    out.x = -gx / l; out.y = -gy / l; out.z = -gz / l;
    return out;
  }

  // cam=true: atraviesa la vegetación fina (para cámara y visibilidad)
  raycast(o, d, maxDist, margin = 0, cam = false) {
    let t = 0;
    while (t < maxDist) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      const f = (cam ? this.sampleCam(x, y, z) : this.sample(x, y, z)) + margin;
      if (f >= 0) return t;
      t += Math.max(0.12, -f * 0.8);
    }
    return maxDist;
  }
}

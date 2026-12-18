// Extracción de superficie por "Surface Nets" (naive) sobre la rejilla SDF.
// Produce una malla suave y orgánica sin tablas de marching cubes.

export function surfaceNets(grid) {
  const { nx, ny, nz, data: D, res, min } = grid;
  const vertIndex = new Int32Array(nx * ny * nz).fill(-1);
  const positions = [];
  const cornerOff = [];
  for (let c = 0; c < 8; c++) {
    cornerOff.push([(c & 1), (c >> 1) & 1, (c >> 2) & 1]);
  }
  const edges = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
    const d = a ^ b; if (d === 1 || d === 2 || d === 4) edges.push([a, b]);
  }
  const vals = new Float32Array(8);
  const nxy = nx * ny;

  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i0 = x + nx * y + nxy * z;
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const o = cornerOff[c];
      const v = D[i0 + o[0] + nx * o[1] + nxy * o[2]];
      vals[c] = v;
      if (v < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = vals[a], vb = vals[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      const oa = cornerOff[a], ob = cornerOff[b];
      sx += oa[0] + (ob[0] - oa[0]) * t;
      sy += oa[1] + (ob[1] - oa[1]) * t;
      sz += oa[2] + (ob[2] - oa[2]) * t;
      n++;
    }
    vertIndex[i0] = positions.length / 3;
    positions.push(min.x + (x + sx / n) * res, min.y + (y + sy / n) * res, min.z + (z + sz / n) * res);
  }

  const indices = [];
  // Para cada arista de la rejilla con cambio de signo, unir las 4 celdas que la comparten.
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + nx * y + nxy * z;
    const v0 = D[i];
    for (let a = 0; a < 3; a++) {
      const ax = axes[a];
      const j = i + ax[0] + nx * ax[1] + nxy * ax[2];
      if (x + ax[0] >= nx || y + ax[1] >= ny || z + ax[2] >= nz) continue;
      const v1 = D[j];
      if ((v0 < 0) === (v1 < 0)) continue;
      // dos ejes perpendiculares
      const b = (a + 1) % 3, c = (a + 2) % 3;
      const ob = axes[b][0] + nx * axes[b][1] + nxy * axes[b][2];
      const oc = axes[c][0] + nx * axes[c][1] + nxy * axes[c][2];
      const q0 = vertIndex[i], q1 = vertIndex[i - ob], q2 = vertIndex[i - ob - oc], q3 = vertIndex[i - oc];
      if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
      // orientar caras hacia el aire (lado negativo)
      if (v0 < 0) { indices.push(q0, q2, q1, q0, q3, q2); }
      else { indices.push(q0, q1, q2, q0, q2, q3); }
    }
  }
  return { positions: new Float32Array(positions), indices: positions.length / 3 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices) };
}

// 0.6: versión por bloques (para rehacer sólo la zona excavada). Genera los vértices de las
// celdas [c0-1, c1) y las caras de las aristas con base en [c0, c1): bloques contiguos
// comparten vértices idénticos en la costura, así que no hay grietas.
export function surfaceNetsBox(grid, x0, y0, z0, x1, y1, z1) {
  const { nx, ny, nz, data: D, res, min } = grid;
  const nxy = nx * ny;
  const vx0 = Math.max(0, x0 - 1), vy0 = Math.max(0, y0 - 1), vz0 = Math.max(0, z0 - 1);
  const vx1 = Math.min(nx - 1, x1), vy1 = Math.min(ny - 1, y1), vz1 = Math.min(nz - 1, z1);
  const bx = vx1 - vx0, by = vy1 - vy0, bz = vz1 - vz0;
  if (bx <= 0 || by <= 0 || bz <= 0) return null;
  const vertIndex = new Int32Array(bx * by * bz).fill(-1);
  const li = (x, y, z) => (x - vx0) + bx * ((y - vy0) + by * (z - vz0));
  const positions = [];
  const corner = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1];
  const cOff = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const d = a ^ b; if (d === 1 || d === 2 || d === 4) edges.push([a, b]); }
  const vals = new Float32Array(8);
  for (let z = vz0; z < vz1; z++) for (let y = vy0; y < vy1; y++) for (let x = vx0; x < vx1; x++) {
    const i0 = x + nx * y + nxy * z;
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = D[i0 + corner[c]]; vals[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = vals[a], vb = vals[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb), oa = cOff[a], ob = cOff[b];
      sx += oa[0] + (ob[0] - oa[0]) * t; sy += oa[1] + (ob[1] - oa[1]) * t; sz += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    vertIndex[li(x, y, z)] = positions.length / 3;
    positions.push(min.x + (x + sx / n) * res, min.y + (y + sy / n) * res, min.z + (z + sz / n) * res);
  }
  if (!positions.length) return null;
  const indices = [];
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const ex0 = Math.max(1, x0), ey0 = Math.max(1, y0), ez0 = Math.max(1, z0);
  const ex1 = Math.min(nx - 1, x1), ey1 = Math.min(ny - 1, y1), ez1 = Math.min(nz - 1, z1);
  for (let z = ez0; z < ez1; z++) for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const i = x + nx * y + nxy * z;
    const v0 = D[i];
    for (let a = 0; a < 3; a++) {
      const ax = axes[a];
      if (x + ax[0] >= nx || y + ax[1] >= ny || z + ax[2] >= nz) continue;
      const v1 = D[i + ax[0] + nx * ax[1] + nxy * ax[2]];
      if ((v0 < 0) === (v1 < 0)) continue;
      const b = axes[(a + 1) % 3], c = axes[(a + 2) % 3];
      const q0 = vertIndex[li(x, y, z)], q1 = vertIndex[li(x - b[0], y - b[1], z - b[2])];
      const q2 = vertIndex[li(x - b[0] - c[0], y - b[1] - c[1], z - b[2] - c[2])], q3 = vertIndex[li(x - c[0], y - c[1], z - c[2])];
      if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
      if (v0 < 0) indices.push(q0, q2, q1, q0, q3, q2); else indices.push(q0, q1, q2, q0, q2, q3);
    }
  }
  if (!indices.length) return null;
  return { positions: new Float32Array(positions), indices: positions.length / 3 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices) };
}

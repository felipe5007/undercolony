// Excavación y construcción (0.6): modifican el campo de distancia del nido y rehacen sólo
// los bloques de malla afectados. Cada operación se registra para guardarla y repetirla al
// cargar: los túneles excavados persisten.
//
// Biología real [Unverified: conocimiento general]: las obreras aflojan granos de suelo con las
// mandíbulas, forman bolitas y las sacan fuera, donde se acumulan en un cráter o montículo.
// También usan bolitas para levantar paredes y cerrar entradas. La excavación aumenta con la
// densidad de obreras, y el suelo húmedo se trabaja mejor que el seco.
// Simplificación: cada bolita retira una esfera de ~1 mm de radio (más que en la realidad);
// la piedra y las raíces no se pueden excavar; sólo se excava dentro de la rejilla del nido.

import * as THREE from 'three';

function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

export const DIG_R = 1.3, FILL_R = 0.85;

// aplica una operación a la rejilla del nido; devuelve la caja tocada
export function applyOp(under, op) {
  const [t, x, y, z, r] = op;
  const m = r + 1.2, N = under.noise, D = under.data;
  under.forBox(x - m, y - m, z - m, x + m, y + m, z + m, (i, px, py, pz) => {
    const d = Math.hypot(px - x, py - y, pz - z) - r * (1 + N.noise(px * 1.1, py * 1.1, pz * 1.1) * 0.12);
    if (t === 0) D[i] = smin(D[i], d, 0.5);          // excavar: unir aire
    else D[i] = -smin(-D[i], d, 0.4);                  // construir: unir sólido
  });
  return [x - m, y - m, z - m, x + m, y + m, z + m];
}

export class Excavation {
  constructor(W) {
    this.W = W;
    this.ops = [];
    this.opTimes = [];   // 0.7: momento de cada operación (las paredes se consolidan con el tiempo)
    this.dirty = [];
    this.dug = 0; this.built = 0; this.mound = 0; this.collapsed = 0;
    this.lastAI = -99;
    const U = W.under;
    this.U = U;
    this.volume0 = this.measureVolume();
    this.volume = this.volume0;
  }

  // volumen de aire bajo tierra (mm³), para la densidad de la colonia
  measureVolume() {
    const U = this.U, D = U.data, r3 = U.res ** 3;
    let n = 0;
    const iy1 = Math.floor((-2 - U.min.y) / U.res);
    for (let z = 0; z < U.nz; z++) for (let y = 0; y < Math.min(U.ny, iy1); y++) {
      let i = U.idx(0, y, z);
      for (let x = 0; x < U.nx; x++, i++) if (D[i] < 0) n++;
    }
    return n * r3;
  }

  // ¿se puede excavar aquí? devuelve null o el motivo
  digBlock(p) {
    const U = this.U, W = this.W;
    if (Math.abs(p.x) > 59 || Math.abs(p.z) > 59 || p.y < U.min.y + 3 || p.y > U.max.y - 1.2) return 'Aquí el suelo queda fuera de la zona que se puede excavar en esta versión.';
    const S = W.surface;
    if (S && S.objectsF && S.objectsF(p.x, p.y, p.z, 99, false) < 0.6) return 'Eso no es tierra: no se puede excavar.';
    const m = W.env.surfaceMaterial(p);
    if (m === 'stone') return 'Piedra: tus mandíbulas no pueden con ella.';
    if (m === 'root') return 'Una raíz viva: demasiado dura para excavarla.';
    return null;
  }

  // tiempo de excavación según la humedad del suelo
  soilFactor(p) {
    // 0.7: según la dureza y la humedad del suelo (world/soil.js)
    if (this.W.soil) return this.W.soil.digFactor(p);
    const h = this.W.env.humidity(p);
    return h < 50 ? 1.5 : h < 62 ? 1.2 : h > 85 ? 0.85 : 1;
  }

  airVolumeIn(box) {
    const U = this.U, D = U.data; let n = 0;
    U.forBox(box[0], box[1], box[2], box[3], Math.min(box[4], -2), box[5], (i) => { if (D[i] < 0) n++; });
    return n * U.res ** 3;
  }

  apply(op, record = true) {
    const W = this.W;
    const pre = this.airVolumeIn([op[1] - op[4] - 1.2, op[2] - op[4] - 1.2, op[3] - op[4] - 1.2, op[1] + op[4] + 1.2, op[2] + op[4] + 1.2, op[3] + op[4] + 1.2]);
    const box = applyOp(this.U, op);
    this.volume += this.airVolumeIn(box) - pre;
    if (record) { this.ops.push(op.map((v, k) => k === 0 ? v : Math.round(v * 100) / 100)); this.opTimes.push(Math.round(W.chronicle ? W.chronicle.age : W.time)); }
    W.terrain.addDig?.(op);
    if (W.terrain.rebuildBox) for (const c of W.terrain.rebuildBox(...box)) if (!this.dirty.some(d => d[0] === c[0] && d[1] === c[1] && d[2] === c[2])) this.dirty.push(c);
    W.field.refreshAir?.(...box);
    // 0.7: la navegación de las obreras se actualiza con la estructura
    if (W.nav.base) {
      if (op[0] === 0) W.nav.addDugNode(new THREE.Vector3(op[1], op[2], op[3]));
      const [nb, ub] = W.nav.recheck(box);
      if (nb.length || ub.length) W.arch?.onEdgesChanged(nb, ub);
    }
    this.hideDecor(op);
    // los objetos que reposaban cerca vuelven a caer o se reacomodan
    for (const it of W.items) if (!it.carriedBy && it.pos.distanceTo(new THREE.Vector3(op[1], op[2], op[3])) < op[4] + 1.6) it.body.wake();
    return box;
  }

  // granos y restos decorativos que quedan dentro del hueco (o enterrados) desaparecen
  hideDecor(op) {
    const [, x, y, z, r] = op;
    const T = this.W.terrain, m4 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of [T.grains, T.organic, T.twigs]) {
      const P = im && im.userData.pos; if (!P) continue;
      let ch = false;
      for (let i = 0; i < im.count; i++) {
        const s = P[i * 4 + 3]; if (s <= 0) continue;
        if (Math.hypot(P[i * 4] - x, P[i * 4 + 1] - y, P[i * 4 + 2] - z) < r + s + 0.15) { im.setMatrixAt(i, m4); P[i * 4 + 3] = 0; ch = true; }
      }
      if (ch) im.instanceMatrix.needsUpdate = true;
    }
  }

  // excavar en p (punto dentro de la pared); devuelve la bolita de tierra creada
  // loose: tierra suelta de un derrumbe (siempre se puede retirar, aunque haya piedras cerca)
  dig(center, surfacePoint, by, r = DIG_R, loose = false) {
    if (loose ? this.fillBlockStatic(center) : this.digBlock(center)) return null;
    this.apply([0, center.x, center.y, center.z, r]);
    if (loose) this.opTimes[this.opTimes.length - 1] = -1e6; // retirar escombros no abre hueco nuevo en tierra firme
    this.dug++;
    const W = this.W;
    const pellet = W.addItem('pellet', surfacePoint.clone());
    return pellet;
  }

  // construir: añadir tierra en p (punto en el aire junto a una pared)
  // límites geométricos (sin comprobar cuerpos): para derrumbes
  fillBlockStatic(c) {
    if (Math.abs(c.x) > 59 || Math.abs(c.z) > 59 || c.y < this.U.min.y + 3 || c.y > this.U.max.y - 1.2) return 'fuera';
    return null;
  }
  fillBlock(center, r = FILL_R) {
    const W = this.W;
    if (Math.abs(center.x) > 59 || Math.abs(center.z) > 59 || center.y < this.U.min.y + 3 || center.y > this.U.max.y - 1.2) return 'Aquí no se puede construir en esta versión.';
    const bodies = [W.player && !W.player.dead ? W.player : null, ...W.ants].filter(Boolean);
    for (const a of bodies) if (a.pos.distanceTo(center) < r + 0.9) return a === W.player ? 'Estás demasiado cerca: la bolita te enterraría.' : 'Hay una compañera en ese sitio.';
    for (const it of W.items) if (!it.carriedBy && !it.removed && it.category === 'brood' && it.pos.distanceTo(center) < r + 0.6) return 'No puedes enterrar la cría.';
    return null;
  }
  fill(center, r = FILL_R) {
    if (this.fillBlock(center, r)) return false;
    this.apply([1, center.x, center.y, center.z, r]);
    this.built++;
    return true;
  }

  // rehacer como mucho unos pocos bloques por fotograma
  update() {
    const W = this.W;
    if (!this.dirty.length) return;
    const t0 = performance.now();
    while (this.dirty.length && performance.now() - t0 < 12) W.terrain.buildChunk(this.dirty.shift());
  }

  // densidad: obreras (y algo de la cría) por volumen de nido
  occupancy() {
    const C = this.W.colony.stats || {};
    const n = (C.workers || 0) + ((C.eggs || 0) + (C.larvae || 0) + (C.pupae || 0)) * 0.25;
    return n / Math.max(1, this.volume / ANT_SPACE);
  }

  serialize() { return { ops: this.ops.flat(), times: this.opTimes, dug: this.dug, built: this.built, mound: this.mound, collapsed: this.collapsed }; }
  // las operaciones ya se aplicaron a la rejilla antes de construir la malla (ver main.js)
  loadMeta(d) {
    if (!d) return;
    this.dug = d.dug || 0; this.built = d.built || 0; this.mound = d.mound || 0; this.collapsed = d.collapsed || 0;
    this.opTimes = (d.times && d.times.length === this.ops.length) ? d.times.slice() : this.ops.map(() => null);
  }
}

// espacio de nido por obrera (mm³) — calibrado: un nido inicial típico (~15,5 cm³) admite ~45 obreras
export const ANT_SPACE = 340;

export function opsFromFlat(flat = []) {
  const ops = [];
  for (let i = 0; i + 4 < flat.length; i += 5) ops.push([flat[i], flat[i + 1], flat[i + 2], flat[i + 3], flat[i + 4]]);
  return ops;
}

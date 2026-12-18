// Derrumbes e inundaciones (0.7): acontecimientos que alteran rutas y cámaras.
//
// Base real [Unverified: conocimiento general]: las galerías recién excavadas en suelo poco
// cohesivo (arena seca o saturada) se desmoronan con más facilidad; las hormigas compactan y
// cementan las paredes con el tiempo y reparan los tramos derrumbados. Con lluvias fuertes el
// agua puede entrar por la boca y anegar las partes bajas del nido; el suelo permeable drena
// antes. Las obreras trasladan la cría y el alimento a zonas secas.
// Simplificación:
// - Derrumbe: cada pocos segundos se revisan algunos puntos excavados. El riesgo crece con la
//   anchura del hueco, con lo reciente de la excavación (las paredes se consolidan en ~10 min),
//   con la inestabilidad del suelo y con la saturación de agua. Un derrumbe rellena con tierra
//   un tramo del techo (una operación más del registro de excavación: persiste).
// - Inundación: con lluvia fuerte entra agua por la boca a un ritmo fijo y se acumula en la
//   cámara conectada más profunda que aún no está llena; cada cámara drena según la
//   permeabilidad de su suelo. El nivel de agua es un plano horizontal por cámara.

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

export class StructuralEvents {
  constructor(W) {
    this.W = W;
    this.checkT = 4; this.cool = 60;
    this.collapses = 0; this.floods = 0;
    this.water = {};      // id de cámara → volumen de agua (mm³)
    this.wasFlooded = {};
    this.meshes = {};
    this.group = new THREE.Group();
    this.group.name = 'floods';
    this.mat = new THREE.MeshPhysicalMaterial({ color: 0x4a4030, roughness: 0.08, transmission: 0, transparent: true, opacity: 0.72, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
    this.lastCollapse = null;
  }

  // ---------- derrumbes ----------
  width(p) {
    const G = this.W.grid, d = new THREE.Vector3();
    const r = (x, z) => G.raycast(p, d.set(x, 0, z), 16, 0);
    // luz del techo = la menor anchura horizontal (en un túnel, su sección; en una cámara, su eje corto)
    return Math.min(r(1, 0) + r(-1, 0), r(0, 1) + r(0, -1), r(0.707, 0.707) + r(-0.707, -0.707), r(0.707, -0.707) + r(-0.707, 0.707));
  }

  riskAt(p, fresh) {
    const s = this.W.soil.at(p);
    const w = this.width(p);
    const span = Math.max(0, Math.min(1.5, (w - 4) / 8));
    let risk = fresh * (1 - s.stability) ** 2 * span;
    if (s.moisture > 0.88) risk += (s.moisture - 0.88) * 3 * (1 - s.stability) * (0.3 + span);
    return { risk, w, s };
  }

  update(dt) {
    const W = this.W, X = W.excavation;
    this.cool -= dt;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 4;
      if (this.cool <= 0) {
        const now = W.chronicle ? W.chronicle.age : W.time;
        const cands = [];
        // puntos excavados (los recientes pesan más) …
        const ops = X.ops, times = X.opTimes;
        for (let k = 0; k < 6 && ops.length; k++) {
          const i = ops.length - 1 - Math.floor(Math.random() ** 2 * Math.min(ops.length, 400));
          const o = ops[i]; if (!o || o[0] !== 0) continue;
          const t = times[i]; const fresh = t == null ? 0 : Math.max(0, 1 - (now - t) / 600);
          cands.push([new THREE.Vector3(o[1], o[2], o[3]), fresh]);
        }
        // … y, con el suelo empapado, cualquier tramo del nido
        if (W.soil.soak > 0.5) for (let k = 0; k < 3; k++) { const n = W.nav.nodes[Math.floor(Math.random() * W.nav.nodes.length)]; if (n && n.chamberId !== 'entrance') cands.push([n.pos.clone(), 0]); }
        for (const [p, fresh] of cands) {
          if (W.grid.sample(p.x, p.y, p.z) > -0.3) continue; // ya no hay hueco
          const { risk } = this.riskAt(p, fresh);
          if (Math.random() < Math.min(0.5, risk * 0.25)) { this.collapse(p); break; }
        }
      }
    }
    this.updateFlood(dt);
  }

  // derrumbe del techo sobre p
  collapse(p, force = false) {
    const W = this.W, X = W.excavation, G = W.grid;
    const tUp = Math.min(8, G.raycast(p, UP, 8, 0)), tDown = Math.min(8, G.raycast(p, DOWN, 8, 0));
    const w = this.width(p), h = tUp + tDown;
    // túnel estrecho: la tierra del techo rellena la sección y corta el paso.
    // hueco ancho: cae una parte del techo (la bóveda sube) y forma un montón en el suelo.
    const narrow = w < 7;
    const r = narrow ? Math.max(1.6, Math.min(3.2, Math.max(w, h) * 0.62)) : 2.4;
    const c = narrow ? p.clone().addScaledVector(UP, (tUp - tDown) / 2) : p.clone().addScaledVector(DOWN, tDown - 0.6);
    if (!force && X.fillBlockStatic(c)) return false;
    if (!narrow) { const sc = p.clone().addScaledVector(UP, tUp + 0.5); if (!X.fillBlockStatic(sc)) { X.apply([0, sc.x, sc.y, sc.z, 1.6]); X.opTimes[X.opTimes.length - 1] = -1e6; } }
    // empujar fuera a quien quede debajo y herirlo
    const bodies = [W.player && !W.player.dead ? W.player : null, ...W.ants].filter(Boolean);
    for (const a of bodies) {
      const d = a.pos.distanceTo(c);
      if (d > r + 0.9) continue;
      const dir = a.pos.clone().sub(c); if (dir.lengthSq() < 1e-4) dir.set(0, -1, 0); dir.normalize();
      let np = c.clone().addScaledVector(dir, r + 1.1);
      if (G.sample(np.x, np.y, np.z) > -0.4) np = c.clone().addScaledVector(UP, -(r + 1.1));
      a.walker.pos.copy(np); a.walker.attached = false; a.walker.vel.set(0, 0, 0);
      if (a === W.player) { W.player.health = Math.max(0.01, W.player.health - 0.25); W.rig && (W.rig.shake = 0.8); W.hud?.notice('¡Se derrumba el techo! La tierra te golpea.', 2.5); }
      else a.hurt(0.35, 'derrumbe', null);
    }
    X.apply([1, c.x, c.y, c.z, r]);
    X.collapsed++;
    // restos sueltos: obstáculos que hay que sacar
    for (let i = 0; i < 3; i++) { const q = c.clone().add(new THREE.Vector3((Math.random() - 0.5) * r * 2.4, r * 0.2, (Math.random() - 0.5) * r * 2.4)); if (G.sample(q.x, q.y, q.z) < -0.4) W.addItem('pellet', q); }
    this.collapses++; this.cool = 90;
    this.lastCollapse = c.clone();
    const where = W.nav.locate(p).name;
    W.log(`Derrumbe en ${where.toLowerCase()}.`);
    W.chronicle?.add(`Un derrumbe de tierra cae en ${where.toLowerCase()}${narrow ? ' y corta el paso' : ' (techo demasiado ancho para ese suelo)'}.`, 'collapse');
    if (W.player && W.player.pos.distanceTo(c) < 30 && W.rig) W.rig.shake = Math.max(W.rig.shake || 0, 0.4);
    W.audio?.cue(90, 0.5, 0.12);
    return true;
  }

  // ---------- inundaciones ----------
  capacity(c) { return 4 / 3 * Math.PI * c.rx * c.ry * c.rz * 0.42; }
  levelOf(c) {
    const v = this.water[c.id] || 0; if (v <= 0) return -Infinity;
    const f = Math.min(1, v / this.capacity(c));
    const floor = c.center.y - c.ry * 0.62 - 0.3, top = c.center.y + c.ry;
    return floor + Math.pow(f, 0.7) * (top - floor);
  }

  // cámaras alcanzables desde la boca sin pasar por tramos bloqueados
  reachable() {
    const N = this.W.nav, start = N.chamberNode.entrance, seen = new Set([start]), q = [start], out = [];
    while (q.length) { const n = q.shift(); if (n.chamberId && n.chamberId !== 'entrance') out.push(this.W.layout.byId[n.chamberId]); for (const m of n.nb) if (!seen.has(m) && !N.isBlocked(n, m)) { seen.add(m); q.push(m); } }
    return out;
  }

  updateFlood(dt) {
    const W = this.W, Wx = W.weather;
    if (!Wx) return;
    this.fT = (this.fT || 0) - dt;
    let inflow = Wx.rain > 0.45 ? (Wx.rain - 0.45) * 40 * dt : 0;
    if (this.pendingInflow) { inflow += this.pendingInflow; this.pendingInflow = 0; }
    if (inflow > 0) {
      const ch = this.reachable().filter(c => c.type !== 'entrance').sort((a, b) => (a.center.y - a.ry) - (b.center.y - b.ry));
      for (const c of ch) {
        const cap = this.capacity(c), v = this.water[c.id] || 0;
        if (v >= cap) continue;
        const add = Math.min(inflow, cap - v);
        this.water[c.id] = v + add; inflow -= add;
        if (inflow <= 0) break;
      }
    }
    // drenaje por el suelo y evaporación
    for (const id in this.water) {
      const c = W.layout.byId[id]; if (!c) { delete this.water[id]; continue; }
      const perm = W.soil.at(c.center).permeability;
      this.water[id] = Math.max(0, this.water[id] - dt * (0.15 + perm * 5));
      const f = this.water[id] / this.capacity(c);
      if (f > 0.08 && !this.wasFlooded[id]) { this.wasFlooded[id] = true; this.floods++; W.log(`El agua de la lluvia anega ${c.name.toLowerCase()}.`); W.chronicle?.add(`Inundación: el agua de la lluvia entra por la boca y anega ${c.name.toLowerCase()}.`, 'flood'); }
      else if (f < 0.02 && this.wasFlooded[id]) { this.wasFlooded[id] = false; W.chronicle?.add(`El agua se retira de ${c.name.toLowerCase()}.`, 'flood'); W.ecology?.onFloodReceded(c); }
      if (this.water[id] <= 0) delete this.water[id];
    }
    if (this.fT <= 0) {
      this.fT = 0.5;
      // nodos anegados (más costosos para la navegación) y efectos sobre cría, alimento y obreras
      for (const n of W.nav.nodes) { n.flooded = false; n.deep = false; }
      for (const c of W.layout.chambers) c.flooded = (this.water[c.id] || 0) > this.capacity(c) * 0.15;
      for (const id in this.water) {
        const c = W.layout.byId[id], L = this.levelOf(c);
        for (const n of W.nav.nodes) if (n.pos.y < L - 0.3 && this.inside(c, n.pos)) { n.flooded = true; if (n.pos.y < L - 2.2) n.deep = true; } // 0.8: agua profunda = paso cortado
      }
      for (const it of W.items) {
        if (it.removed || it.carriedBy) { if (it) it.wetT = 0; continue; }
        const sub = this.submerged(it.pos);
        it.submerged = sub;
        if (!sub) { it.wetT = Math.max(0, (it.wetT || 0) - 0.5); continue; }
        it.wetT = (it.wetT || 0) + 0.5;
        if (it.category === 'food') it.food = Math.max(0, it.food - 0.004);
        if ((it.type === 'larva' || it.type === 'egg') && it.wetT > 90) { it.setType('corpse'); it.food = 0; W.log('Una larva se ha ahogado.'); W.chronicle?.death('cría ahogada'); W.chronicle?.add('Una larva muere ahogada en una cámara inundada.', 'death'); }
      }
      for (const a of W.ants) if (!a.dead && a.caste === 'worker' && this.submerged(a.pos)) { a.hp -= 0.5 / 240; if (a.hp <= 0) a.die('ahogada'); } // 0.8: ~4 min sumergida (antes 90 s)
      const P = W.player;
      if (P && !P.dead && this.submerged(P.pos)) {
        P.health = Math.max(0, P.health - 0.5 / 90); P.water = Math.min(1, (P.water ?? 1) + 0.02);
        if (!this.pNoteT || W.time - this.pNoteT > 6) { this.pNoteT = W.time; W.hud?.notice('Estás bajo el agua: sal de la cámara anegada antes de ahogarte.', 3); }
        if (P.health <= 0 && P.die) P.die('ahogada');
      }
    }
    this.syncMeshes();
  }

  inside(c, p, m = 2.5) {
    const cy = Math.cos(c.yaw || 0), sy = Math.sin(c.yaw || 0);
    const x = p.x - c.center.x, z = p.z - c.center.z;
    const lx = cy * x - sy * z, lz = sy * x + cy * z;
    const dx = lx / (c.rx + m), dy = (p.y - c.center.y) / (c.ry + m), dz = lz / (c.rz + m);
    return dx * dx + dy * dy + dz * dz < 1.25;
  }
  submerged(p) {
    for (const id in this.water) { const c = this.W.layout.byId[id]; if (c && p.y < this.levelOf(c) - 0.2 && this.inside(c, p)) return c; }
    return null;
  }
  // para la locomoción (mismo formato que los charcos: un centro del que alejarse)
  waterAt(x, y, z) {
    for (const id in this.water) {
      const c = this.W.layout.byId[id];
      if (!c || (this.water[id] || 0) < this.capacity(c) * 0.02) continue;
      const p = { x, y, z };
      if (y < this.levelOf(c) && this.inside(c, p)) return { x: c.center.x, z: c.center.z, flood: c };
    }
    return null;
  }

  syncMeshes() {
    const W = this.W;
    for (const id in this.meshes) if (!(id in this.water)) { this.group.remove(this.meshes[id]); this.meshes[id].geometry.dispose(); delete this.meshes[id]; }
    for (const id in this.water) {
      const c = W.layout.byId[id]; if (!c) continue;
      const L = this.levelOf(c);
      let m = this.meshes[id];
      if (!m) { m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), this.mat); m.renderOrder = 2; this.group.add(m); this.meshes[id] = m; }
      const k = Math.max(0.05, Math.sqrt(Math.max(0, 1 - ((L - c.center.y) / (c.ry + 0.6)) ** 2)));
      m.position.set(c.center.x, L, c.center.z);
      m.rotation.y = c.yaw || 0;
      m.scale.set((c.rx + 0.8) * k * 1.05, 1, (c.rz + 0.8) * k * 1.05);
      m.visible = (this.water[id] || 0) > this.capacity(c) * 0.01;
    }
  }

  serialize() { return { water: this.water, collapses: this.collapses, floods: this.floods, was: this.wasFlooded }; }
  load(d) { if (!d) return; this.water = { ...(d.water || {}) }; this.collapses = d.collapses || 0; this.floods = d.floods || 0; this.wasFlooded = { ...(d.was || {}) }; }
}

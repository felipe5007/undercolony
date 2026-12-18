// Navegación: grafo de puntos de paso derivado del trazado (cámaras + ejes de túneles)
// y búsqueda A*. Las hormigas reales no usan mapas globales: combinan feromonas,
// integración de trayectoria, memoria de rutas y señales táctiles. El grafo es una
// simplificación jugable para que la IA recorra un nido 3D de forma fiable.
//
// 0.7: el grafo es dinámico. Cada excavación añade puntos de paso en el aire nuevo y los une
// con los cercanos si hay paso libre; las cámaras nuevas se añaden con su nodo. Tras un
// derrumbe o una pared construida, se revisan las conexiones de la zona: las que dejan de
// tener paso quedan bloqueadas hasta que se reparan. Las zonas inundadas cuestan más.

import * as THREE from 'three';

export class NavGraph {
  constructor(layout) {
    this.layout = layout;
    this.nodes = [];
    this.chamberNode = {};
    for (const c of layout.chambers) {
      const n = this.addNode(new THREE.Vector3(c.center.x, c.center.y - c.ry * 0.3, c.center.z), c.type === 'entrance' ? 2.5 : Math.min(c.rx, c.rz) * 0.6, c.id);
      this.chamberNode[c.id] = n;
    }
    for (const t of layout.tunnels) {
      let prev = this.chamberNode[t.from];
      for (let i = 1; i < t.points.length - 1; i++) {
        const p = t.points[i];
        const n = this.addNode(new THREE.Vector3(p.x, p.y, p.z), 2.6, null, t);
        this.link(prev, n);
        prev = n;
      }
      this.link(prev, this.chamberNode[t.to]);
    }
  }

  addNode(pos, reach, chamberId, tunnel = null) {
    const n = { id: this.nodes.length, pos, reach, chamberId, tunnel, nb: [], flooded: false };
    this.nodes.push(n);
    return n;
  }
  link(a, b) { if (a === b || a.nb.includes(b)) return; a.nb.push(b); b.nb.push(a); }
  ekey(a, b) { return a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id; }
  edgeClear(a, b) {
    const d = a.pos.distanceTo(b.pos);
    if (d < 0.6) return true;
    const dir = b.pos.clone().sub(a.pos).divideScalar(d);
    return this.grid.raycast(a.pos, dir, d, 0.3) >= d - 0.45;
  }
  // conexiones con paso libre al empezar (las que no lo tienen nunca se marcan como bloqueadas)
  initBaseline() {
    this.blocked = new Set(); this.base = new Map();
    for (const a of this.nodes) for (const b of a.nb) if (a.id < b.id) this.base.set(this.ekey(a, b), this.edgeClear(a, b));
  }
  // nodo de paso en aire recién excavado
  addDugNode(p) {
    if (!this.grid || (this.surface && this.surface.isOutside(p))) return null;
    for (const n of this.nodes) if (n.pos.distanceToSquared(p) < 6.25) return null;
    const n = this.addNode(p.clone(), 2.0, null, null);
    n.dug = true;
    for (const m of this.nodes) {
      if (m === n || m.pos.distanceToSquared(p) > 64) continue;
      if (this.edgeClear(n, m)) { this.link(n, m); this.base?.set(this.ekey(n, m), true); }
    }
    return n;
  }
  // 0.7: cámara construida por la colonia
  addChamber(c) {
    this.layout.chambers.push(c); this.layout.byId[c.id] = c;
    const n = this.addNode(new THREE.Vector3(c.center.x, c.center.y - c.ry * 0.3, c.center.z), Math.min(c.rx, c.rz) * 0.6, c.id);
    this.chamberNode[c.id] = n;
    const R = Math.max(c.rx, c.rz) + 7;
    for (const m of this.nodes) {
      if (m === n || m.pos.distanceTo(n.pos) > R) continue;
      if (this.edgeClear(n, m)) { this.link(n, m); this.base?.set(this.ekey(n, m), true); }
    }
    return n;
  }
  // revisar las conexiones cerca de una caja que cambió; devuelve [nuevas bloqueadas, desbloqueadas]
  recheck(box) {
    if (!this.base) return [[], []];
    const cx = (box[0] + box[3]) / 2, cy = (box[1] + box[4]) / 2, cz = (box[2] + box[5]) / 2, R = Math.max(box[3] - box[0], box[4] - box[1]) / 2 + 2;
    const c = new THREE.Vector3(cx, cy, cz), tmp = new THREE.Vector3(), nb = [], ub = [];
    for (const a of this.nodes) for (const b of a.nb) {
      if (a.id > b.id) continue;
      // distancia del centro de la caja al segmento
      const ab = tmp.subVectors(b.pos, a.pos), L2 = ab.lengthSq();
      const t = L2 > 0 ? Math.max(0, Math.min(1, c.clone().sub(a.pos).dot(ab) / L2)) : 0;
      const q = a.pos.clone().addScaledVector(ab, t);
      if (q.distanceTo(c) > R) continue;
      const k = this.ekey(a, b);
      if (!this.base.get(k)) continue;
      const clear = this.edgeClear(a, b);
      if (!clear && !this.blocked.has(k)) { this.blocked.add(k); nb.push([a, b]); }
      else if (clear && this.blocked.has(k)) { this.blocked.delete(k); ub.push([a, b]); }
    }
    return [nb, ub];
  }
  isBlocked(a, b) { return this.blocked ? this.blocked.has(this.ekey(a, b)) : false; }

  // ¿p está en la superficie, fuera del pozo de entrada?
  isOutdoor(p) {
    const S = this.surface;
    if (!S) return false;
    return S.isOutside(p) && Math.hypot(p.x - S.mouth.x, p.z - S.mouth.z) > 4.5;
  }

  // Nodo más cercano con línea de visión por el aire (si la rejilla está disponible)
  nearestNode(p, grid = this.grid) {
    // 0.5: en el exterior no hay grafo; el acceso al nido es siempre la boca
    if (this.isOutdoor(p)) return this.chamberNode.entrance;
    const sorted = this.nodes.map(n => [n.pos.distanceToSquared(p), n]).sort((a, b) => a[0] - b[0]);
    if (grid) {
      const dir = new THREE.Vector3();
      for (let k = 0; k < Math.min(6, sorted.length); k++) {
        const n = sorted[k][1], d = Math.sqrt(sorted[k][0]);
        if (d < 0.5) return n;
        dir.subVectors(n.pos, p).divideScalar(d);
        if (grid.raycast(p, dir, d, 0.15) >= d - 0.3) return n;
      }
    }
    return sorted[0] ? sorted[0][1] : null;
  }

  // A* entre el nodo más cercano a 'from' y la cámara destino. Devuelve lista de nodos.
  path(from, chamberId) {
    const start = this.nearestNode(from), goal = typeof chamberId === 'object' ? chamberId : this.chamberNode[chamberId];
    if (!start || !goal) return [];
    const open = new Set([start]);
    const g = new Map([[start, 0]]), f = new Map([[start, start.pos.distanceTo(goal.pos)]]), came = new Map();
    while (open.size) {
      let cur = null, bf = Infinity;
      for (const n of open) { const v = f.get(n); if (v < bf) { bf = v; cur = n; } }
      if (cur === goal) {
        const out = [cur];
        while (came.has(cur)) { cur = came.get(cur); out.unshift(cur); }
        return out;
      }
      open.delete(cur);
      for (const nb of cur.nb) {
        if (this.blocked && this.blocked.size && this.blocked.has(this.ekey(cur, nb))) continue;
        if (nb.deep && nb !== goal) continue; // 0.8: tramo cubierto por agua profunda
        const ng = g.get(cur) + cur.pos.distanceTo(nb.pos) * (nb.flooded ? 6 : 1);
        if (ng < (g.get(nb) ?? Infinity)) {
          came.set(nb, cur); g.set(nb, ng); f.set(nb, ng + nb.pos.distanceTo(goal.pos)); open.add(nb);
        }
      }
    }
    return [];
  }

  // ¿En qué lugar del nido está p? (para la interfaz y la IA)
  locate(p) {
    if (this.isOutdoor(p)) { const S = this.surface; return { chamber: null, outdoor: true, get name() { return S.placeName(p); } }; }
    let best = null, bv = Infinity;
    for (const c of this.layout.chambers) {
      const dx = (p.x - c.center.x) / (c.rx + 3), dy = (p.y - c.center.y) / (c.ry + 3), dz = (p.z - c.center.z) / (c.rz + 3);
      const v = dx * dx + dy * dy + dz * dz;
      if (v < bv) { bv = v; best = c; }
    }
    if (bv < 1.2) return { chamber: best, name: best.name };
    return { chamber: null, name: 'Túnel' };
  }

  randomPointIn(chamberId, rnd = Math.random) {
    const c = this.layout.byId[chamberId];
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.55;
    return new THREE.Vector3(c.center.x + Math.cos(a) * c.rx * r, c.center.y - c.ry * 0.35, c.center.z + Math.sin(a) * c.rz * r);
  }
}

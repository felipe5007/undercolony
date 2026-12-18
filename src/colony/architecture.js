// Arquitectura de la colonia (0.7): obras que nacen de necesidades colectivas.
//
// No hay un arquitecto: este módulo sólo traduce el estado de la colonia en «obras» con una
// forma (un túnel y una cámara, o el tramo derrumbado de un túnel) y unos puntos de trabajo.
// Las obreras que eligen construir (antAgent.taskDig) toman el punto de trabajo libre más
// cercano al aire ya excavado, excavan allí y dejan o sacan la tierra. El progreso es
// geométrico: cuenta lo que ya es aire, lo haya excavado una obrera o la jugadora.
//
// Base real [Unverified: conocimiento general]: la excavación de nuevas galerías y cámaras se
// asocia a la densidad de obreras y al crecimiento de la colonia; las obreras dividen el
// trabajo (unas excavan, otras transportan la tierra) y reparan los tramos dañados. En los
// nidos reales las cámaras suelen ser horizontales y aplanadas, unidas por pozos.
// Simplificación: una obra de cámara a la vez (dos con más de 60 obreras), formas elipsoidales
// fijas, y el tipo de cámara (cría, despensa o reposo) según la necesidad más fuerte.

import * as THREE from 'three';
import { CHAMBER_TYPES } from '../world/nestGenerator.js';

let projId = 1;

export class Architecture {
  constructor(W) {
    this.W = W;
    this.projects = [];
    this.built = [];       // cámaras construidas (definición)
    this.planT = 25; this.progT = 2;
    this.completed = 0; this.repaired = 0;
    this.requests = [];    // 0.8: reubicaciones pedidas tras una inundación
  }

  // ---------- necesidades ----------
  needs() {
    const W = this.W, st = W.colony.stats || {};
    const ch = W.layout.chambers;
    const brood = (st.eggs || 0) + (st.larvae || 0) + (st.pupae || 0);
    const nBrood = ch.filter(c => c.type === 'brood' && !c.flooded).length || 0.5; // 0.8: las anegadas no cuentan
    const nStore = ch.filter(c => c.type === 'storage' && !c.flooded).length || 0.5;
    let storeItems = 0;
    for (const it of W.items) if (!it.removed && !it.carriedBy && it.category === 'food') { const c = W.nav.locate(it.pos).chamber; if (c && c.type === 'storage') storeItems++; }
    return { occ: st.occupancy || 0, brood: brood / (nBrood * 12), store: storeItems / (nStore * 22) };
  }

  update(dt) {
    const W = this.W;
    this.planT -= dt; this.progT -= dt;
    if (this.planT <= 0) { this.planT = 15; this.plan(); }
    if (this.progT <= 0) { this.progT = 2; for (const p of [...this.projects]) this.refresh(p); }
  }

  plan() {
    const W = this.W, st = W.colony.stats || {};
    if ((st.workers || 0) < 6) return;
    const active = this.projects.filter(p => p.kind === 'chamber').length;
    const maxActive = (st.workers || 0) > 60 ? 2 : 1;
    if (active > maxActive || this.built.length >= 10) return;
    // 0.8: una cámara que se inundó se rehace más arriba (sustituye a la que quedó expuesta); tiene prioridad
    if (this.requests.length && !this.projects.some(p => p.relocation)) {
      const rq = this.requests.shift();
      const plan = this.siteFor(rq.type, { above: rq.above });
      if (plan) {
        plan.relocation = rq.from;
        this.projects.push(plan);
        W.log(`Tras la inundación, las obreras empiezan ${plan.title} más arriba.`);
        W.chronicle?.add(`Tras inundarse ${rq.from.toLowerCase()}, las obreras empiezan a excavar ${plan.title} a menos profundidad.`, 'build');
        return;
      }
    }
    if (active >= maxActive || this.built.length >= 8) return;
    if ((W.colony.famine || 0) > 0.5) return; // 0.8: con hambre no se empiezan cámaras nuevas
    const n = this.needs();
    let type = null;
    if (n.brood > 1) type = 'brood';
    else if (n.store > 1) type = 'storage';
    else if (n.occ > 0.85) type = 'rest';
    if (!type) return;
    const plan = this.siteFor(type);
    if (!plan) return;
    this.projects.push(plan);
    W.log(`Las obreras empiezan a excavar ${plan.title}.`);
    W.chronicle?.add(`Obra nueva: ${plan.title} (${type === 'brood' ? 'la cría no cabe' : type === 'storage' ? 'la despensa está llena' : 'el nido está abarrotado'}).`, 'build');
  }

  // elegir sitio: junto a una cámara existente, en suelo excavable y estable, sin chocar con huecos
  // 0.8: pedir una cámara del mismo tipo más arriba que la que se inundó
  requestRelocation(c) {
    if (this.requests.some(r => r.type === c.type) || this.projects.some(p => p.relocation)) return false;
    if (this.built.filter(b => b.relocated).length >= 3) return false;
    this.requests.push({ type: c.type, above: c.center.y, from: c.name });
    this.planT = Math.min(this.planT, 5);
    return true;
  }

  siteFor(type, opts = {}) {
    const W = this.W, G = W.grid, U = W.under, soil = W.soil;
    const parents = W.layout.chambers.filter(c => c.type !== 'entrance' && c.type !== 'midden' && !c.flooded && (type !== 'brood' || c.type !== 'storage') && (opts.above == null || c.center.y > opts.above + 3));
    if (!parents.length) return null;
    let best = null, bs = -Infinity;
    const rx = 6 + Math.random() * 1.5, ry = 2.4 + Math.random() * 0.4, rz = 4.5 + Math.random() * 1.2, yaw = Math.random() * Math.PI;
    for (let tries = 0; tries < 40; tries++) {
      const par = parents[Math.floor(Math.random() * parents.length)];
      const a = Math.random() * Math.PI * 2, dist = Math.max(par.rx, par.rz) + 12 + Math.random() * 8;
      const c = new THREE.Vector3(par.center.x + Math.cos(a) * dist, par.center.y - par.ry * 0.55 + ry * 0.35 + (-2.5 + Math.random() * 2), par.center.z + Math.sin(a) * dist);
      if (Math.abs(c.x) > 50 || Math.abs(c.z) > 50 || c.y < U.min.y + 8 || c.y > -9) continue;
      if (opts.above != null && c.y < opts.above + 2) continue;
      // el volumen debe ser tierra (no aire de otra cámara), sin piedras ni raíces
      let air = 0, bad = 0, stab = 0, k = 0;
      for (let i = 0; i < 26; i++) {
        const q = new THREE.Vector3((Math.random() * 2 - 1) * (rx + 2), (Math.random() * 2 - 1) * (ry + 2), (Math.random() * 2 - 1) * (rz + 2)).add(c);
        if (G.sample(q.x, q.y, q.z) < 0.5) air++;
        const s = soil.at(q); if (s.root || s.stone) bad++;
        stab += s.stability; k++;
      }
      if (air > 1 || bad > 2) continue;
      // salida en la pared de la cámara madre, hacia el sitio
      // 0.7: la boca del túnel sale a ras del suelo de la cámara madre, para que las obreras lleguen caminando
      const o = new THREE.Vector3(par.center.x, par.center.y - par.ry * 0.55, par.center.z);
      const dir = c.clone().sub(o).normalize();
      const t = G.raycast(o, dir, 40, 0);
      if (t >= 40) continue;
      const attach = o.clone().addScaledVector(dir, t);
      const tunLen = attach.distanceTo(c) - rx * 0.7;
      if (tunLen < 3 || tunLen > 22) continue;
      // el túnel tampoco debe cruzar otros huecos ni piedras
      let blocked = false;
      for (let s = 0.6; s <= tunLen + 0.6; s += 0.9) { const q = attach.clone().addScaledVector(dir, s); if ((s > 1.5 && G.sample(q.x, q.y, q.z) < 0) || W.excavation.digBlock(q)) { blocked = true; break; } }
      if (blocked) continue;
      const T = W.env.temperature(c);
      let score = stab / k - tunLen * 0.01 - Math.abs(c.y - par.center.y) * 0.02;
      if (type === 'brood') score += Math.max(0, 1 - Math.abs(T - 24) / 6) * 0.3; // la cría, mejor en zonas templadas
      if (score > bs) { bs = score; best = { par, c, attach, dir, tunLen }; }
    }
    if (!best) return null;
    const { par, c, attach, dir, tunLen } = best;
    const n = this.built.length + this.projects.filter(p => p.kind === 'chamber').length + 1;
    const id = `new${projId++}`;
    const samples = [];
    // túnel: una muestra por milímetro desde la pared de la cámara madre
    for (let s = 0.6; s <= tunLen + 0.6; s += 0.9) samples.push({ p: attach.clone().addScaledVector(dir, s), done: false, tun: true });
    // cámara: rejilla dentro del elipsoide (aplanado por debajo, como las del nido)
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let x = -rx * 0.8; x <= rx * 0.8; x += 1.8) for (let z = -rz * 0.8; z <= rz * 0.8; z += 1.8) for (let y = -ry * 0.35; y <= ry * 0.5; y += 1.4) {
      if ((x / (rx * 0.85)) ** 2 + (z / (rz * 0.85)) ** 2 + (y / (ry * 0.9)) ** 2 > 1) continue;
      // (x,z) locales → mundo con la misma convención que nestGenerator/sdfGrid
      const wx = cy * x + sy * z, wz = -sy * x + cy * z;
      const q = new THREE.Vector3(c.x + wx, c.y + y, c.z + wz);
      if (W.excavation.digBlock(q)) continue; // piedra o raíz dentro: la cámara la rodea
      samples.push({ p: q, done: false, tun: false });
    }
    const title = `una nueva ${CHAMBER_TYPES[type].toLowerCase()} (${n})`;
    return { id, kind: 'chamber', type, title, name: `${CHAMBER_TYPES[type]} nueva (${n})`, parent: par.id, center: c, rx, ry, rz, yaw, attach, dir, samples, claims: new Map(), started: W.chronicle?.age || 0, progress: 0 };
  }

  // tramo bloqueado por un derrumbe o una pared: obra de reparación
  onEdgesChanged(blocked, unblocked) {
    const W = this.W;
    for (const [a, b] of blocked) {
      if (this.projects.some(p => p.kind === 'repair' && ((p.a === a.id && p.b === b.id) || (p.a === b.id && p.b === a.id)))) continue;
      const samples = [];
      const d = a.pos.distanceTo(b.pos);
      for (let s = 0; s <= d; s += 0.9) { const q = a.pos.clone().lerp(b.pos, s / d); if (W.grid.sample(q.x, q.y, q.z) > -0.6) samples.push({ p: q, done: false, tun: true }); }
      if (!samples.length) samples.push({ p: a.pos.clone().lerp(b.pos, 0.5), done: false, tun: true });
      const where = W.nav.locate(a.pos.clone().lerp(b.pos, 0.5)).name.toLowerCase();
      this.projects.unshift({ id: `rep${projId++}`, kind: 'repair', title: `reparar ${where}`, a: a.id, b: b.id, samples, claims: new Map(), started: W.chronicle?.age || 0, progress: 0 });
    }
    for (const [a, b] of unblocked) {
      const p = this.projects.find(p => p.kind === 'repair' && ((p.a === a.id && p.b === b.id) || (p.a === b.id && p.b === a.id)));
      if (p) this.finishRepair(p);
    }
  }

  finishRepair(p) {
    const W = this.W;
    this.projects = this.projects.filter(q => q !== p);
    this.repaired++;
    W.log(`Paso reabierto: ${p.title.replace('reparar ', '')}.`);
    W.chronicle?.add(`Las obreras reabren el paso derrumbado (${p.title.replace('reparar ', '')}).`, 'build');
  }

  refresh(p) {
    const W = this.W, U = W.under;
    let done = 0;
    const thr = p.kind === 'repair' ? -0.6 : -0.25;
    for (const s of p.samples) { if (!s.done && U.sample(s.p.x, s.p.y, s.p.z) < thr) s.done = true; if (s.done) done++; }
    p.progress = done / p.samples.length;
    if (p.kind === 'repair') {
      const a = W.nav.nodes[p.a], b = W.nav.nodes[p.b];
      if (!a || !b) { this.projects = this.projects.filter(q => q !== p); return; }
      if (W.nav.edgeClear(a, b)) { W.nav.blocked.delete(W.nav.ekey(a, b)); this.finishRepair(p); }
      else if (p.progress >= 1) { // aún sin paso: añadir puntos más finos donde más estorba
        const d = a.pos.distanceTo(b.pos);
        const G = W.grid; let added = 0;
        for (let s = 0.3; s < d; s += 0.45) { const q = a.pos.clone().lerp(b.pos, s / d); if (G.sample(q.x, q.y, q.z) > -0.55) { p.samples.push({ p: q, done: false, tun: true }); added++; } }
        // nada que excavar en la línea y aun así sin paso (geometría rara): se da por reabierto
        if (!added) { W.nav.blocked.delete(W.nav.ekey(a, b)); this.finishRepair(p); }
      }
      return;
    }
    const cs = p.samples.filter(s => !s.tun), cd = cs.filter(s => s.done).length;
    if (cs.length && cd / cs.length >= 0.85 && p.samples.filter(s => s.tun).every(s => s.done)) this.complete(p);
  }

  complete(p) {
    const W = this.W;
    this.projects = this.projects.filter(q => q !== p);
    const c = { id: p.id, type: p.type, name: p.name, relocated: !!p.relocation, center: p.center.clone(), rx: p.rx, ry: p.ry, rz: p.rz, yaw: p.yaw, lobes: [], built: true };
    this.built.push(c);
    W.nav.addChamber(c);
    this.completed++;
    W.log(`Las obreras terminan ${p.title}.`);
    W.chronicle?.add(`Terminada ${p.title}, tras ${Math.round(((W.chronicle?.age || 0) - p.started) / 60)} min de trabajo.`, 'build');
  }

  // punto de trabajo para una obrera: la muestra pendiente junto al aire ya abierto
  workFor(ant) {
    const W = this.W, now = W.time;
    for (const p of this.projects) {
      const limit = p.kind === 'repair' ? 3 : 4;
      let busy = 0; for (const [, t] of p.claims) if (now - t < 8) busy++;
      if (busy >= limit) continue;
      const open = p.samples.filter(s => s.done);
      let pick = null, stand = null;
      if (p.kind === 'repair') {
        // desde el extremo más cercano a la obrera
        const a = W.nav.nodes[p.a], b = W.nav.nodes[p.b];
        const fromA = !b || (a && a.pos.distanceTo(ant.pos) <= b.pos.distanceTo(ant.pos));
        const list = fromA ? p.samples : [...p.samples].reverse();
        const k = list.findIndex(s => !s.done && !(p.claims.get(s) > now - 8));
        if (k < 0) continue;
        pick = list[k]; stand = k > 0 && list[k - 1].done ? list[k - 1].p.clone() : (fromA ? a : b).pos.clone();
      } else {
        const tun = p.samples.filter(s => s.tun);
        const k = tun.findIndex(s => !s.done);
        if (k >= 0) {
          if (p.claims.get(tun[k]) > now - 8) continue;
          pick = tun[k]; stand = k > 0 ? tun[k - 1].p.clone() : p.attach.clone().addScaledVector(p.dir, -1.4);
        } else {
          // la pendiente de la cámara más cercana a algo ya abierto
          let bd = Infinity;
          for (const s of p.samples) {
            if (s.done || s.tun || p.claims.get(s) > now - 8) continue;
            for (const o of open) { const d = o.p.distanceToSquared(s.p); if (d < bd) { bd = d; pick = s; stand = o.p.clone(); } }
          }
          if (!pick) continue;
        }
      }
      p.claims.set(pick, now);
      return { proj: p, sample: pick, stand };
    }
    return null;
  }

  activeSummary() {
    return this.projects.map(p => `${p.kind === 'repair' ? 'Reparar' : 'Excavar'} ${p.kind === 'repair' ? p.title.replace('reparar ', '') : p.title.replace(/^una /, '')}: ${Math.round(p.progress * 100)} %`);
  }

  // obra cercana a p (para avisar a la jugadora)
  // obra cuyo frente está cerca (estigmergia: la obrera se topa con el derrumbe o con la galería a medio hacer)
  anchorNear(p, r) {
    const W = this.W, r2 = r * r;
    for (const q of this.projects) {
      const o = q.kind === 'repair' ? W.nav.nodes[q.a]?.pos : q.attach;
      if (o && o.distanceToSquared(p) < r2) return q;
    }
    return null;
  }
  near(p, r = 5) {
    for (const q of this.projects) for (const s of q.samples) if (!s.done && s.p.distanceTo(p) < r) return q;
    return null;
  }

  serialize() {
    const V = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
    return {
      next: projId, completed: this.completed, repaired: this.repaired, built: this.built, requests: this.requests,
      projects: this.projects.map(p => ({ ...p, claims: undefined, center: p.center && V(p.center), attach: p.attach && V(p.attach), dir: p.dir && V(p.dir), samples: p.samples.map(s => [...V(s.p), s.done ? 1 : 0, s.tun ? 1 : 0]) })),
    };
  }
  load(d) {
    if (!d) return;
    const W = this.W, A = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    projId = Math.max(projId, d.next || 1);
    this.completed = d.completed || 0; this.repaired = d.repaired || 0; this.requests = d.requests || [];
    this.built = (d.built || []).map(c => ({ ...c, center: new THREE.Vector3(c.center.x, c.center.y, c.center.z) }));
    for (const c of this.built) if (!W.layout.byId[c.id]) W.nav.addChamber(c);
    // las reparaciones se vuelven a generar a partir de los tramos bloqueados
    this.projects = this.projects.filter(p => p.kind === 'repair').concat((d.projects || []).filter(p => p.kind === 'chamber').map(p => ({ ...p, claims: new Map(), center: A(p.center), attach: A(p.attach), dir: A(p.dir), samples: p.samples.map(s => ({ p: new THREE.Vector3(s[0], s[1], s[2]), done: !!s[3], tun: !!s[4] })) })));
  }
}

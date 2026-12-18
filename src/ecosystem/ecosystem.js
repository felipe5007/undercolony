// Ecosistema mínimo del subsuelo.
// - Aporte de alimento: aparece en la antecámara (simplificación: representa lo que
//   traen las forrajeadoras del exterior, que aún no está implementado).
// - Colémbolos (Collembola): artrópodos del suelo muy comunes, también dentro de nidos.
//   Real: escapan saltando con la fúrcula, un apéndice ventral que actúa como resorte.
//   Algunas hormigas los cazan; aquí la jugadora puede capturarlos.
// - Olor del alimento: cada pieza emite olor al campo químico.

import * as THREE from 'three';
import { SurfaceWalker } from '../physics/surfaceWalker.js';
import { Intruder } from './intruder.js';
import { Spider, Beetle, AphidColony, Caterpillar, Mite, RivalAnt } from './creatures.js';

const stMat = new THREE.MeshPhysicalMaterial({ color: 0x8b93a8, roughness: 0.55, clearcoat: 0.3 });
const stDark = new THREE.MeshStandardMaterial({ color: 0x3d4250, roughness: 0.6 });
const sph = new THREE.SphereGeometry(1, 12, 8);

function springtailModel() {
  const g = new THREE.Group();
  const add = (m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(sph, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); g.add(o); return o; };
  add(stMat, 0.22, 0.2, 0.55, 0, 0.05, -0.1);
  add(stMat, 0.2, 0.18, 0.18, 0, 0.08, 0.5);
  add(stDark, 0.05, 0.05, 0.05, 0.12, 0.14, 0.58); add(stDark, 0.05, 0.05, 0.05, -0.12, 0.14, 0.58);
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.55, 4), stDark);
    a.position.set(s * 0.12, 0.2, 0.85); a.rotation.set(1.1, 0, -s * 0.4); g.add(a);
  }
  const furca = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.5, 4), stDark);
  furca.position.set(0, -0.12, -0.35); furca.rotation.x = 1.4; g.add(furca);
  return g;
}

export class Springtail {
  constructor(world, pos) {
    this.world = world;
    this.walker = new SurfaceWalker(world.grid, pos, 0.4);
    this.walker.forward.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.mesh = springtailModel();
    world.scene.add(this.mesh);
    this.turnT = 0; this.jumpCd = 0; this.dir = new THREE.Vector3(); this.pause = 0;
    this.removed = false;
  }
  get pos() { return this.walker.pos; }

  update(dt, threats) {
    this.jumpCd -= dt;
    // huida por salto si una hormiga se acerca
    if (this.jumpCd <= 0 && this.walker.attached) {
      for (const t of threats) {
        const d = t.distanceTo(this.pos);
        if (d < 3.6) {
          const away = this.pos.clone().sub(t).normalize();
          this.walker.detach(0);
          this.walker.vel.copy(away).multiplyScalar(22).addScaledVector(this.walker.up, 24);
          this.jumpCd = 2.5;
          this.world.audio?.cue(2400, 0.04, 0.03);
          break;
        }
      }
    }
    this.turnT -= dt;
    if (this.turnT <= 0) { this.turnT = 0.5 + Math.random() * 2; this.pause = Math.random() < 0.35 ? 1 + Math.random() * 2 : 0; this.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(); }
    this.pause -= dt;
    const move = this.pause > 0 ? new THREE.Vector3() : this.dir.clone().multiplyScalar(2.2);
    this.walker.step(dt, move, 4);
    this.mesh.position.copy(this.walker.pos).addScaledVector(this.walker.up, -0.2);
    this.mesh.quaternion.slerp(this.walker.quat, Math.min(1, dt * 10));
  }

  // 0.8.1: libera las geometrías propias (antenas y fúrcula); esfera y materiales son compartidos
  remove() { if (this.removed) return; this.removed = true; this.world.scene.remove(this.mesh); this.mesh.traverse(o => { if (o.geometry && o.geometry !== sph) o.geometry.dispose(); }); }
}

export class Ecosystem {
  constructor(world) {
    this.world = world;
    this.springtails = [];
    this.foodTimer = 20;
    this.springTimer = 30;
    this.odorT = 0;
    this.intruder = null;
    this.carcassTimer = 45 + Math.random() * 30;
    this.intruderTimer = 120 + Math.random() * 60;
    this.intrudersEnabled = true;
    // 0.5: exterior
    this.critters = [];      // arañas, escarabajos, orugas, hormigas ajenas
    this.mites = [];
    this.aphids = [];
    this.outFoodT = 8; this.outCarcassT = 60 + Math.random() * 60; this.rivalT = 25; this.critterT = 90;
    this.outdoorEnabled = true;
  }

  // ---------- exterior (0.5) ----------
  outdoorSpot(minMouth = 14) {
    const W = this.world, S = W.surface;
    for (let k = 0; k < 40; k++) {
      const x = (W.rnd() * 2 - 1) * 118, z = (W.rnd() * 2 - 1) * 118;
      if (Math.hypot(x - S.mouth.x, z - S.mouth.z) < minMouth) continue;
      const y = S.height(x, z);
      if (S.waterAt(x, y + 0.3, z)) continue;
      return new THREE.Vector3(x, y + 2, z);
    }
    return new THREE.Vector3(S.mouth.x + 30, S.height(S.mouth.x + 30, S.mouth.z) + 2, S.mouth.z);
  }
  // alimento del exterior: semillas que caen de la hierba y las flores, insectos muertos
  spawnOutdoorFood(type) {
    const W = this.world, S = W.surface;
    let p;
    if (type === 'seed') {
      const src = S.objects.filter(o => o.kind === 'tuft' || o.kind === 'flower');
      const o = src[Math.floor(W.rnd() * src.length)];
      const a = W.rnd() * 6.28, d = 3 + W.rnd() * 10;
      const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
      p = new THREE.Vector3(x, S.height(x, z) + 6, z);
      if (S.waterAt(x, S.height(x, z) + 0.3, z) || Math.abs(x) > 120 || Math.abs(z) > 120) p = this.outdoorSpot();
    } else p = this.outdoorSpot();
    return W.addItem(type, p);
  }
  spawnCritter(kind, pos) {
    const W = this.world, S = W.surface;
    let c;
    if (kind === 'rival') { const h = S.rivalNest; c = new RivalAnt(W, new THREE.Vector3(h.x, h.y + 1.5, h.z)); }
    else {
      const p = pos || this.outdoorSpot(30);
      c = kind === 'spider' ? new Spider(W, p) : kind === 'beetle' ? new Beetle(W, p) : new Caterpillar(W, p);
    }
    this.critters.push(c);
    return c;
  }
  populateOutdoor() {
    const W = this.world, S = W.surface;
    for (let i = 0; i < 2; i++) this.spawnCritter('spider');
    for (let i = 0; i < 2; i++) this.spawnCritter('beetle');
    for (let i = 0; i < 2; i++) this.spawnCritter('caterpillar');
    for (let i = 0; i < 3; i++) this.spawnCritter('rival');
    this.ensureAphids();
    // ácaros en el mantillo y el musgo
    this.respawnMites();
    // alimento inicial
    for (let i = 0; i < 10; i++) this.spawnOutdoorFood('seed');
    for (let i = 0; i < 3; i++) this.spawnOutdoorFood('insect');
    for (const d of S.decay.slice(0, 2)) W.addItem('fruit', new THREE.Vector3(d.x + 3, S.height(d.x + 3, d.z) + 3, d.z));
  }
  // pulgones en los tallos de las flores
  ensureAphids() {
    const W = this.world;
    if (this.aphids.length) return;
    for (const o of W.surface.objects) if (o.kind === 'flower' && this.aphids.length < 4) this.aphids.push(new AphidColony(W, o.prims[1], 5 + Math.floor(W.rnd() * 4)));
  }
  respawnMites() {
    const W = this.world, S = W.surface;
    const homes = [...S.decay, ...S.mossPatches];
    while (this.mites.length < 16 && homes.length) {
      const h = homes[Math.floor(W.rnd() * homes.length)];
      const a = W.rnd() * 6.28, d = W.rnd() * h.r * 0.8, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      const home = new THREE.Vector3(x, S.height(x, z) + 0.5, z);
      this.mites.push(new Mite(W, home.clone().setY(home.y + 1), home));
    }
  }
  // amenazas activas para las obreras (intruso del nido, arañas, hormigas ajenas)
  threats() {
    const out = [];
    if (this.intruder && !this.intruder.dead && !this.intruder.fled) out.push(this.intruder);
    for (const c of this.critters) if (c.isThreat && !c.dead && !c.removed && c.state !== 'retreat') out.push(c);
    return out;
  }
  // cuerpos grandes con los que no se puede solapar (empujan a las hormigas)
  bodies() { return this.critters.filter(c => !c.dead && !c.removed && c.radius >= 2); }

  updateOutdoor(dt) {
    const W = this.world;
    // alimento
    this.outFoodT -= dt;
    if (this.outFoodT <= 0) {
      // 0.8: el ritmo y el tipo de alimento dependen de la estación, la sequía y las plagas (ecology.js)
      const E = W.ecology, sm = E ? E.seedMul : 1, im = E ? E.insectMul : 1;
      this.outFoodT = (14 + W.rnd() * 12) / Math.max(0.1, sm * 0.7 + im * 0.3);
      const loose = W.items.filter(i => !i.removed && i.category === 'food' && !i.carriedBy && !i.info.heavy && W.nav.isOutdoor(i.pos)).length;
      if (loose < 16) this.spawnOutdoorFood(W.rnd() < 0.7 * sm / (0.7 * sm + 0.3 * im) ? 'seed' : 'insect');
    }
    this.outCarcassT -= dt;
    if (this.outCarcassT <= 0) {
      this.outCarcassT = (120 + W.rnd() * 120) / Math.max(0.15, W.ecology ? W.ecology.insectMul : 1);
      const n = W.items.filter(i => !i.removed && i.info.heavy && W.nav.isOutdoor(i.pos)).length;
      if (n < 3) { W.addItem('carcass', this.outdoorSpot(25)); W.log('Ha caído un insecto grande en el prado.'); }
    }
    // criaturas: repoblación lenta
    this.rivalT -= dt;
    const night = W.weather && W.weather.daylight < 0.3;
    if (this.rivalT <= 0) { this.rivalT = 35 + W.rnd() * 30; if (!night && this.critters.filter(c => c.kind === 'rival').length < (W.ecology ? W.ecology.rivalCap() : 5)) this.spawnCritter('rival'); }
    this.critterT -= dt;
    if (this.critterT <= 0) {
      this.critterT = 120;
      const E = W.ecology;
      for (const k of ['spider', 'beetle', 'caterpillar']) {
        const n = E ? E.critterTarget(k) : 2, have = this.critters.filter(c => c.kind === k && !c.invader);
        if (have.length < n) { this.spawnCritter(k); break; }
        // 0.8: fuera de estación las criaturas sobrantes se van (invernan, mueren o pupan)
        if (have.length > n && Math.random() < 0.5) { have[0].remove(); break; }
      }
    }
    this.bodyList = this.bodies();
    // actualizar (lejos de la cámara, a menor ritmo; las hormigas ajenas siempre)
    const cam = W.camera.position;
    this.frame = (this.frame || 0) + 1;
    for (const c of this.critters) {
      const far = c.kind !== 'rival' && cam.distanceTo(c.pos) > 90;
      if (far) { c.acc = (c.acc || 0) + dt; if ((this.frame + (c.kind.length)) % 4) continue; c.update(Math.min(0.1, c.acc)); c.acc = 0; }
      else c.update(dt);
    }
    this.critters = this.critters.filter(c => !c.removed);
    for (const a of this.aphids) a.update(dt);
    const threats = W.ants.filter(a => !a.dead && a.camD !== undefined && a.camD < 60).map(a => a.pos);
    if (W.player && !W.player.dead) threats.push(W.player.pos);
    for (const m of this.mites) { if (cam.distanceTo(m.pos) < 70) m.update(dt, threats); }
    this.mites = this.mites.filter(m => !m.removed);
    if (this.mites.length < 10 && W.rnd() < dt * 0.05) this.respawnMites();
  }

  // punto para alimento nuevo: antecámara o un punto de túnel lejos de la despensa
  foodSpot(ante) {
    const W = this.world;
    if (!ante) {
      const st = W.layout.byId.storage.center;
      const nodes = W.nav.nodes.filter(n => n.tunnel && Math.hypot(n.pos.x - st.x, n.pos.y - st.y, n.pos.z - st.z) > 22);
      if (nodes.length) return nodes[Math.floor(W.rnd() * nodes.length)].pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    }
    return W.nav.randomPointIn('ante', W.rnd).add(new THREE.Vector3(0, 2.5, 0));
  }

  // Un ciempiés aparece en un punto de túnel alejado de la cría (grieta del suelo)
  spawnIntruder(pos) {
    const W = this.world;
    if (this.intruder && !this.intruder.removed) return this.intruder;
    let p = pos;
    if (!p) {
      const far = new Set(['ante', 'midden', 'storage', 'rest', 'entrance']);
      const nodes = W.nav.nodes.filter(n => n.tunnel && far.has(n.tunnel.from) && far.has(n.tunnel.to) && n.tunnel.from !== 'entrance' && n.tunnel.to !== 'entrance');
      const pool = nodes.length ? nodes : W.nav.nodes.filter(n => n.tunnel);
      const n = pool[Math.floor(W.rnd() * pool.length)];
      p = n.pos.clone();
    }
    this.intruder = new Intruder(W, p);
    W.colony.counters.intruders++;
    W.log('Algo largo y con muchas patas se abre paso por un túnel…');
    return this.intruder;
  }

  populate() {
    for (let i = 0; i < 5; i++) this.spawnSpringtail();
    if (this.world.surface) this.populateOutdoor();
  }

  spawnSpringtail(pos) {
    const W = this.world;
    const ids = ['ante', 'midden', 'rest', 'storage', 'brood2'];
    const p = pos || W.nav.randomPointIn(ids[Math.floor(W.rnd() * ids.length)], W.rnd).add(new THREE.Vector3(0, 0.6, 0));
    const s = new Springtail(W, p);
    this.springtails.push(s);
    return s;
  }

  update(dt) {
    const W = this.world;
    // aporte de alimento (0.4): piezas sueltas repartidas por túneles alejados y la antecámara,
    // y de vez en cuando una presa grande que exige muchos viajes (simplificación: llega por
    // grietas; el exterior aún no existe)
    this.foodTimer -= dt;
    if (this.foodTimer <= 0) {
      const k = Math.max(1, (W.colony.pop || 14) / 14);
      // 0.5: el alimento llega sobre todo del exterior; dentro sólo cae algo por grietas (más escaso)
      this.foodTimer = (22 + W.rnd() * 16) / k * (W.surface ? 3 : 1) / Math.max(0.15, W.ecology ? W.ecology.availability : 1);
      const loose = W.items.filter(i => !i.removed && i.category === 'food' && !i.carriedBy && i.type !== 'carcass' && W.nav.locate(i.pos).chamber?.type !== 'storage').length;
      if (loose < 5 * k) W.addItem(W.rnd() < 0.6 ? 'seed' : 'insect', this.foodSpot(W.rnd() < 0.35));
    }
    if (W.surface && this.outdoorEnabled) this.updateOutdoor(dt);
    this.carcassTimer -= dt;
    if (this.carcassTimer <= 0 && !W.surface) {
      this.carcassTimer = 90 + W.rnd() * 90;
      const n = W.items.filter(i => !i.removed && i.type === 'carcass').length;
      if (n < 2) { W.addItem('carcass', this.foodSpot(false)); W.log('Ha caído una presa grande en algún túnel.'); }
    }
    // intruso (depredador del suelo)
    if (this.intruder) {
      this.intruder.update(dt);
      if (this.intruder.removed) { this.intruder = null; this.intruderTimer = (150 + W.rnd() * 90) * (W.surface ? 1.6 : 1) / Math.max(0.3, W.ecology ? W.ecology.predMul : 1) * (W.ecology?.invasion ? 0.3 : 1); }
    } else if (this.intrudersEnabled) {
      this.intruderTimer -= dt;
      if (this.intruderTimer <= 0) this.spawnIntruder();
    }
    // colémbolos
    const threats = W.ants.filter(a => !a.dead && (a.camD ?? 0) < 120).map(a => a.pos);
    if (W.player && !W.player.dead) threats.push(W.player.pos);
    for (const s of this.springtails) {
      const camD = W.camera.position.distanceTo(s.pos);
      if (camD > 120) continue; // fuera de alcance perceptivo: congelado (optimización)
      s.update(dt, threats);
    }
    this.springtails = this.springtails.filter(s => !s.removed);
    this.springTimer -= dt;
    if (this.springTimer <= 0) { this.springTimer = 60; if (this.springtails.length < 5) this.spawnSpringtail(); }
    // olor del alimento
    this.odorT -= dt;
    if (this.odorT <= 0) {
      this.odorT = 0.25;
      for (const it of W.items) if (!it.removed && it.category === 'food' && !it.carriedBy) W.field.deposit('food', it.pos, 0.35 * Math.min(2.5, it.food));
    }
  }

  serialize() {
    return {
      springtails: this.springtails.map(s => [+s.pos.x.toFixed(2), +s.pos.y.toFixed(2), +s.pos.z.toFixed(2)]), foodTimer: this.foodTimer, carcassTimer: Math.round(this.carcassTimer), intruderTimer: Math.round(this.intruderTimer),
      critters: this.critters.filter(c => !c.removed && !c.dead).map(c => c.serialize()), aphids: this.aphids.map(a => +a.honeydew.toFixed(2)), outdoor: true,
    };
  }
  load(d) {
    if (!d) return;
    for (const s of this.springtails) s.remove();
    this.springtails = [];
    for (const p of d.springtails || []) this.spawnSpringtail(new THREE.Vector3(p[0], p[1], p[2]));
    if (typeof d.foodTimer === 'number') this.foodTimer = d.foodTimer;
    if (typeof d.carcassTimer === 'number') this.carcassTimer = d.carcassTimer;
    if (typeof d.intruderTimer === 'number') this.intruderTimer = d.intruderTimer;
    if (this.world.surface) {
      for (const c of this.critters) c.remove();
      this.critters = [];
      if (d.outdoor) {
        for (const c of d.critters || []) { const x = this.spawnCritter(c.kind, new THREE.Vector3(c.p[0], c.p[1], c.p[2])); if (c.kind === 'rival') x.walker.pos.set(c.p[0], c.p[1], c.p[2]); x.hp = c.hp ?? x.hp; }
        this.ensureAphids(); this.respawnMites();
        (d.aphids || []).forEach((h, i) => { if (this.aphids[i]) this.aphids[i].honeydew = h; });
      } else {
        // partida de una versión anterior: el exterior se puebla por primera vez
        this.populateOutdoor();
      }
    }
  }
}

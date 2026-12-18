// Criaturas del exterior (0.5) con comportamiento autónomo.
//
// Base biológica general ([Unverified]: no se ha consultado bibliografía en esta versión):
// - Arañas errantes (p. ej. licósidos): cazadoras al acecho o al paso, más activas al
//   anochecer; muchas evitan grupos de hormigas, que se defienden en masa.
// - Escarabajos de suelo: cuerpo acorazado (élitros); para una hormiga pequeña son casi
//   invulnerables. Muchos comen semillas o restos y compiten por ese alimento.
// - Pulgones: chupan savia y excretan melaza azucarada; muchas hormigas los «ordeñan»
//   (trofobiosis), una relación mutualista bien conocida.
// - Orugas: herbívoras lentas; varias se defienden sacudiendo el cuerpo al ser atacadas.
// - Ácaros: diminutos y muy abundantes en el mantillo y el musgo.
// - Hormigas de otras colonias: compiten por el alimento y se reconocen por el olor de
//   colonia; el encuentro suele acabar en mordiscos.
// Simplificaciones: tamaños, vida, daño y ritmos son valores de juego; las criaturas usan la
// misma locomoción adherida a superficies que las hormigas.

import * as THREE from 'three';
import { SurfaceWalker } from '../physics/surfaceWalker.js';
import { createAntModel } from '../animation/antModel.js';

const sph = new THREE.SphereGeometry(1, 14, 10);
const legGeo = new THREE.CylinderGeometry(1, 0.7, 1, 5); legGeo.translate(0, -0.5, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

function blob(mat, sx, sy, sz, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(sph, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; }
function leg(mat, r, len) { const m = new THREE.Mesh(legGeo, mat); m.scale.set(r, len, r); return m; }

// Patas articuladas simples (dos segmentos) animadas por fase; lado alternado
function addLegs(g, mat, n, spread, len, r, y, zs, phaseOffset = 0) {
  const legs = [];
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * spread, y, zs[i]);
    // fémur hacia fuera y arriba (rodilla alta), tibia hacia fuera y abajo hasta el suelo
    const L1 = len * 0.5, L2 = len * 0.7;
    const up = leg(mat, r, L1); up.rotation.z = side * 2.2; hip.add(up);
    const knee = new THREE.Group(); knee.position.set(side * 0.81 * L1, 0.59 * L1, 0); hip.add(knee);
    const lo = leg(mat, r * 0.8, L2); lo.rotation.z = side * 0.5; knee.add(lo);
    hip.userData = { side, i, ph: (i % 2 === 0 ? 0 : Math.PI) + (side > 0 ? Math.PI : 0) + phaseOffset };
    g.add(hip); legs.push(hip);
  }
  return legs;
}
function animLegs(legs, t, amp) {
  for (const h of legs) { const p = h.userData.ph + t; h.rotation.y = Math.sin(p) * amp * h.userData.side; h.rotation.x = Math.max(0, Math.cos(p)) * amp * 0.5; }
}

// ---------------- base ----------------
class Critter {
  constructor(world, pos, height, opts = {}) {
    this.world = world;
    this.walker = new SurfaceWalker(world.grid, pos, height);
    this.walker.forward.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.group = new THREE.Group();
    this.dead = false; this.removed = false; this.fled = false;
    this.goal = null; this.goalT = 0; this.pauseT = 0; this.t = Math.random() * 10;
    this.hp = this.maxHp = opts.hp ?? 5;
    this.speed = opts.speed ?? 3;
    this.radius = opts.radius ?? 1.5;
    this.home = pos.clone();
    this.stuckT = 0; this.stuckPos = pos.clone();
    world.scene.add(this.group);
  }
  get pos() { return this.walker.pos; }
  get vibration() { return this.dead ? 0 : 0.4 + Math.min(1, this.walker.speed / 6) * 0.6; }
  nearestPoint(p, out) { out.copy(this.pos); return Math.max(0, p.distanceTo(this.pos) - this.radius * 0.7); }
  get closest() { return this.pos; }
  // 0.8.1: los materiales propios de cada criatura se liberan al retirarla
  remove() { if (this.removed) return; this.removed = true; this.world.scene.remove(this.group); if (this.ownMats) for (const m of this.ownMats) m.dispose(); }

  // punto aleatorio del exterior cerca de c
  randomPoint(c, r) {
    const S = this.world.surface;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
      const x = Math.max(-120, Math.min(120, c.x + Math.cos(a) * d)), z = Math.max(-120, Math.min(120, c.z + Math.sin(a) * d));
      const y = S.height(x, z);
      if (S.waterAt(x, y + 0.2, z)) continue;
      if (Math.hypot(x - S.mouth.x, z - S.mouth.z) < 8) continue;
      return new THREE.Vector3(x, y + 0.5, z);
    }
    return c.clone();
  }

  // avanzar hacia this.goal (o hacia dir) con giros suaves y salida del agua
  move(dt, speed, dir = null) {
    const W = this.walker;
    const m = _v.set(0, 0, 0);
    if (dir) m.copy(dir);
    else if (this.goal) m.subVectors(this.goal, this.pos);
    if (W.inWater) { const p = W.inWater; m.set(this.pos.x - p.x, 0, this.pos.z - p.z); }
    if (m.lengthSq() > 1e-4) {
      m.normalize();
      const n = W.up;
      const tang = _w.copy(m).addScaledVector(n, -m.dot(n));
      if (tang.lengthSq() < 0.1) m.copy(W.forward);
      m.y -= 0.3 * (1 - Math.abs(n.y)); // preferir el suelo
      m.normalize().multiplyScalar(speed);
    }
    // atasco: girar al azar
    this.stuckT += dt;
    if (this.stuckT > 3) { if (this.pos.distanceTo(this.stuckPos) < 1 && speed > 0) { this.goal = null; } this.stuckT = 0; this.stuckPos.copy(this.pos); }
    W.step(dt, m, 5);
    const hz = this.world.weather?.hazards(W, dt);
    void hz;
  }
  syncMesh(dt, lift = 0) {
    this.group.position.copy(this.walker.pos).addScaledVector(this.walker.up, lift);
    this.group.quaternion.slerp(this.walker.quat, Math.min(1, dt * 8));
  }
  // jugadora y obreras cercanas que están fuera del nido
  preyNear(r) {
    const W = this.world, out = [];
    const P = W.player;
    if (P && !P.dead && P.pos.distanceTo(this.pos) < r && W.nav.isOutdoor(P.pos)) out.push(P);
    for (const a of W.ants) if (!a.dead && a.caste === 'worker' && a.pos.distanceTo(this.pos) < r && W.nav.isOutdoor(a.pos)) out.push(a);
    return out;
  }
  serialize() { const p = this.pos; return { kind: this.kind, p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], hp: +this.hp.toFixed(2) }; }
}

// daño a la jugadora o a una obrera
function bitePrey(world, prey, amount, cause, from) {
  if (prey === world.player) {
    prey.health = Math.max(0, prey.health - amount);
    world.rig && (world.rig.shake = 0.35);
    world.hud?.notice(`¡${cause[0].toUpperCase() + cause.slice(1)} te muerde!`, 1.6);
    world.audio?.cue(220, 0.15, 0.08);
    if (prey.health <= 0) prey.die(cause);
  } else prey.hurt(amount, cause, from);
}

// ---------------- araña ----------------
export class Spider extends Critter {
  constructor(world, pos) {
    super(world, pos, 1.1, { hp: 9, speed: 4.5, radius: 2.2 });
    this.kind = 'spider'; this.label = 'Araña'; this.isThreat = true;
    this.state = 'ambush'; this.stateT = 10 + Math.random() * 20;
    this.biteCd = 0; this.target = null; this.hits = [];
    const body = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 0.7 });
    const eye = new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: 0.1, clearcoat: 1 });
    this.ownMats = [body, dark, eye];
    const g = this.body = new THREE.Group(); this.group.add(g);
    g.add(blob(body, 1.15, 0.7, 1.35, 0, 0.9, 0.9));
    const ab = blob(body, 1.5, 1.15, 2.0, 0, 1.15, -1.8); g.add(ab);
    for (let i = 0; i < 3; i++) g.add(blob(dark, 0.9 - i * 0.2, 0.06, 0.25, 0, 2.15 - i * 0.12, -1.2 - i * 0.7)); // bandas dorsales
    for (const [x, z, r] of [[-0.35, 2.15, 0.2], [0.35, 2.15, 0.2], [-0.6, 1.95, 0.13], [0.6, 1.95, 0.13]]) g.add(blob(eye, r, r, r, x, 1.3, z));
    this.legs = addLegs(g, dark, 4, 0.8, 4.6, 0.13, 1.0, [1.6, 1.0, 0.4, -0.2]);
    for (const h of this.legs) h.rotation.z = 0;
    this.group.scale.setScalar(1);
  }
  damage(amount, by) {
    if (this.dead) return;
    this.hp -= amount;
    const now = this.world.time;
    if (by && !this.hits.some(h => h.by === by)) this.hits.push({ by, t: now });
    this.hits = this.hits.filter(h => now - h.t < 4);
    if (this.hp <= 0) { this.die(); return; }
    // las arañas abandonan ante varias atacantes o heridas
    if ((this.hp < this.maxHp * 0.45 || this.hits.length >= 3) && this.state !== 'retreat') {
      this.state = 'retreat'; this.stateT = 12; this.target = null;
      this.goal = this.randomPoint(this.pos, 60);
      this.world.log?.('La araña se retira.');
    }
  }
  die() {
    this.dead = true;
    this.world.addItem('spider', this.pos.clone().addScaledVector(this.walker.up, 0.5));
    this.world.log?.('La araña ha muerto: ahora es una presa enorme para la colonia.');
    this.world.colony.counters.predatorsKilled = (this.world.colony.counters.predatorsKilled || 0) + 1;
    this.remove();
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt; this.biteCd -= dt; this.stateT -= dt;
    const Wx = this.world.weather;
    const night = Wx ? Wx.daylight < 0.35 : false;
    let speed = 0;
    if (this.state === 'ambush' || this.state === 'wander') {
      const prey = this.preyNear(night ? 16 : 9);
      if (prey.length) { this.target = prey.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0]; this.state = 'stalk'; this.stateT = 18; }
    }
    switch (this.state) {
      case 'ambush':
        if (this.stateT <= 0) { this.state = 'wander'; this.stateT = 10 + Math.random() * 15; this.goal = this.randomPoint(this.home, 45); }
        break;
      case 'wander':
        speed = night ? 4 : 2.5;
        if (!this.goal || this.pos.distanceTo(this.goal) < 2) this.goal = this.randomPoint(this.home, 45);
        if (this.stateT <= 0) { this.state = 'ambush'; this.stateT = 15 + Math.random() * 30; this.goal = null; }
        break;
      case 'stalk': {
        const T = this.target;
        if (!T || T.dead || this.stateT <= 0 || T.pos.distanceTo(this.pos) > 24) { this.state = 'ambush'; this.stateT = 8; this.target = null; break; }
        this.goal = T.pos;
        const d = T.pos.distanceTo(this.pos);
        speed = d < 4 && this.biteCd <= 0 ? 16 : 3.2; // acercamiento lento y embestida final
        if (d < 2.6 && this.biteCd <= 0) {
          this.biteCd = 2.2;
          bitePrey(this.world, T, T === this.world.player ? 0.28 : 0.6, 'la araña', this);
          this.world.field.deposit('alarm', T.pos, 0.6);
          if (T.dead) { this.state = 'feed'; this.stateT = 25; this.target = null; this.goal = null; this.world.log?.('Una araña ha cazado a una obrera.'); }
        }
        break;
      }
      case 'feed':
        if (this.stateT <= 0) {
          // se lleva (consume) el cadáver más cercano
          const c = this.world.items.find(i => !i.removed && !i.carriedBy && i.type === 'corpse' && i.pos.distanceTo(this.pos) < 5);
          if (c) c.remove();
          this.state = 'wander'; this.stateT = 20;
        }
        break;
      case 'retreat':
        speed = 7;
        if (!this.goal || this.pos.distanceTo(this.goal) < 3) this.goal = this.randomPoint(this.pos, 50);
        if (this.stateT <= 0) { this.state = 'ambush'; this.stateT = 30; this.home.copy(this.pos); this.hits = []; }
        break;
    }
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.02);
    this.move(dt, speed);
    this.syncMesh(dt, -0.3);
    animLegs(this.legs, this.t * (speed > 0 ? 7 + speed : 0), speed > 0 ? 0.35 : 0.05);
  }
}

// ---------------- escarabajo ----------------
export class Beetle extends Critter {
  constructor(world, pos) {
    super(world, pos, 1.6, { hp: 40, speed: 3, radius: 3.2 });
    this.kind = 'beetle'; this.label = 'Escarabajo';
    this.eatT = 0; this.disturbT = 0;
    const shell = new THREE.MeshPhysicalMaterial({ color: 0x1b2a24, roughness: 0.25, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15, iridescence: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f1210, roughness: 0.6 });
    this.ownMats = [shell, dark];
    const g = this.body = new THREE.Group(); this.group.add(g);
    g.add(blob(shell, 2.3, 1.5, 3.6, 0, 1.6, -1.2));
    g.add(blob(shell, 1.7, 1.1, 1.3, 0, 1.5, 2.2));
    g.add(blob(dark, 1.0, 0.8, 0.9, 0, 1.4, 3.6));
    const line = blob(dark, 0.05, 0.05, 3.4, 0, 3.08, -1.2); g.add(line);
    for (const s of [-1, 1]) { const a = leg(dark, 0.08, 3.2); a.position.set(s * 0.6, 1.6, 4.1); a.rotation.set(-1.2, 0, s * 0.6); g.add(a); }
    this.legs = addLegs(g, dark, 3, 1.3, 3.6, 0.16, 1.2, [2.2, 0.6, -1.0]);
  }
  damage(amount) { this.hp -= amount * 0.05; this.disturbT = 3; if (this.hp <= 0) { this.dead = true; this.world.addItem('carcass', this.pos.clone()); this.remove(); } }
  update(dt) {
    if (this.dead) return;
    this.t += dt; this.disturbT -= dt;
    const W = this.world;
    let speed = W.weather && W.weather.daylight < 0.35 ? 3.4 : 2.4;
    if (this.eatT > 0) {
      this.eatT -= dt; speed = 0;
      if (this.eatT <= 0 && this.meal && !this.meal.removed && !this.meal.carriedBy) { this.meal.food -= 0.5; if (this.meal.food <= 0.05) this.meal.remove(); }
    } else {
      if (this.disturbT > 0) speed = 6;
      // compite por las semillas
      if (Math.random() < dt * 2) {
        const s = W.items.find(i => !i.removed && !i.carriedBy && (i.type === 'seed' || i.type === 'pulp' || i.type === 'fruit' || i.type === 'crumb' || i.type === 'insect') && i.pos.distanceTo(this.pos) < 14 && W.nav.isOutdoor(i.pos));
        if (s) { this.goal = s.pos.clone(); this.meal = s; }
      }
      if (this.meal && !this.meal.removed && this.meal.pos.distanceTo(this.pos) < 3.2) { this.eatT = 6; this.goal = null; }
      if (this.pauseT > 0) { this.pauseT -= dt; speed = 0; }
      else if (!this.goal || this.pos.distanceTo(this.goal) < 3) { this.goal = this.randomPoint(this.pos, 50); if (Math.random() < 0.3) this.pauseT = 3 + Math.random() * 6; }
    }
    this.move(dt, speed);
    this.syncMesh(dt, -0.6);
    animLegs(this.legs, this.t * (speed > 0 ? 6 + speed : 0), speed > 0 ? 0.3 : 0.03);
  }
}

// ---------------- pulgones (colonia en un tallo) ----------------
export class AphidColony {
  constructor(world, stemPrim, n = 6) {
    this.world = world;
    this.kind = 'aphids'; this.label = 'Pulgones';
    this.honeydew = 1.5; this.max = 3;
    this.dead = false; this.removed = false;
    this.group = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x8fbf4a, roughness: 0.4, clearcoat: 0.5, transparent: true, opacity: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a4a1a, roughness: 0.5 });
    const drop = this.dropMat = new THREE.MeshPhysicalMaterial({ color: 0xffe9a8, roughness: 0.05, transparent: true, opacity: 0.6, clearcoat: 1 });
    this.ownMats = [mat, dark, drop];
    const a = new THREE.Vector3(stemPrim.a.x, stemPrim.a.y, stemPrim.a.z), b = new THREE.Vector3(stemPrim.b.x, stemPrim.b.y, stemPrim.b.z);
    const axis = b.clone().sub(a).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(axis).normalize();
    this.aphids = [];
    for (let i = 0; i < n; i++) {
      const t = 0.25 + (i / n) * 0.6 + Math.random() * 0.05, ang = Math.random() * 6.28;
      const r0 = stemPrim.r0 + (stemPrim.r1 - stemPrim.r0) * t;
      const dir = side.clone().applyAxisAngle(axis, ang);
      const p = a.clone().lerp(b, t).addScaledVector(dir, r0 + 0.55);
      const g = new THREE.Group();
      const s = 0.75 + Math.random() * 0.5;
      g.add(blob(mat, 0.55 * s, 0.45 * s, 0.85 * s, 0, 0, -0.2 * s));
      g.add(blob(mat, 0.3 * s, 0.28 * s, 0.3 * s, 0, 0.05, 0.6 * s));
      for (const sx of [-1, 1]) { const c = leg(dark, 0.06 * s, 0.5 * s); c.position.set(sx * 0.25 * s, 0.25 * s, -0.75 * s); c.rotation.x = 2.3; g.add(c); } // sifones
      const d = blob(drop, 0.22, 0.22, 0.22, 0, 0, -1.15 * s); d.visible = false; g.add(d);
      g.position.copy(p);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.rotateY(Math.random() * 0.6 - 0.3 + (axis.y > 0 ? Math.PI : 0));
      g.userData.drop = d;
      this.group.add(g);
      this.aphids.push({ g, p, base: g.quaternion.clone() });
    }
    this.center = a.clone().lerp(b, 0.55);
    world.scene.add(this.group);
    this.t = 0;
  }
  get pos() { return this.center; }
  nearestAphid(p) { let best = null, bd = Infinity; for (const a of this.aphids) { const d = a.p.distanceTo(p); if (d < bd) { bd = d; best = a; } } return { a: best, d: bd }; }
  // ordeñar: devuelve la cantidad de melaza obtenida
  milk(amount = 0.3) { const t = Math.min(this.honeydew, amount); this.honeydew -= t; return t; }
  update(dt) {
    this.t += dt;
    this.honeydew = Math.min(this.max, this.honeydew + dt * 0.012 * (this.world.ecology ? this.world.ecology.plantVigor : 1)); // 0.8: la savia depende del vigor de la planta
    const k = this.honeydew / this.max;
    for (let i = 0; i < this.aphids.length; i++) {
      const A = this.aphids[i];
      A.g.userData.drop.visible = k > (i + 1) / (this.aphids.length + 1);
    }
  }
  remove() { if (this.removed) return; this.removed = true; this.world.scene.remove(this.group); if (this.ownMats) for (const m of this.ownMats) m.dispose(); }
  serialize() { return { kind: 'aphids', honeydew: +this.honeydew.toFixed(2) }; }
}

// ---------------- oruga ----------------
const N_SEG = 10;
export class Caterpillar extends Critter {
  constructor(world, pos) {
    super(world, pos, 1.3, { hp: 16, speed: 1.6, radius: 2 });
    this.kind = 'caterpillar'; this.label = 'Oruga'; this.isThreat = false;
    this.thrashT = 0; this.provoked = 0;
    const mat = new THREE.MeshStandardMaterial({ color: 0x6a9a34, roughness: 0.55 });
    const stripe = new THREE.MeshStandardMaterial({ color: 0xe8e0a0, roughness: 0.6 });
    const head = new THREE.MeshPhysicalMaterial({ color: 0x4a5a20, roughness: 0.35, clearcoat: 0.5 });
    this.ownMats = [mat, stripe, head];
    this.segs = [];
    for (let i = 0; i < N_SEG; i++) {
      const g = new THREE.Group();
      const s = i === 0 ? 0.95 : 1.15 - Math.abs(i - 4) * 0.04;
      g.add(blob(i === 0 ? head : mat, s, s * 0.95, 0.85));
      if (i > 0) g.add(blob(stripe, 0.12, 0.12, 0.7, s * 0.75, 0.35, 0));
      if (i > 0) g.add(blob(stripe, 0.12, 0.12, 0.7, -s * 0.75, 0.35, 0));
      this.world.scene.add(g);
      this.segs.push(g);
    }
    this.trail = Array.from({ length: N_SEG * 4 + 1 }, () => ({ p: pos.clone(), up: new THREE.Vector3(0, 1, 0) }));
  }
  remove() { if (this.removed) return; this.removed = true; for (const s of this.segs) this.world.scene.remove(s); this.world.scene.remove(this.group); if (this.ownMats) for (const m of this.ownMats) m.dispose(); }
  nearestPoint(p, out) {
    let bd = Infinity;
    for (const s of this.segs) { const d = s.position.distanceTo(p); if (d < bd) { bd = d; out.copy(s.position); } }
    return Math.max(0, bd - 1);
  }
  damage(amount, by) {
    if (this.dead) return;
    this.hp -= amount;
    this.provoked += amount;
    if (this.thrashT <= 0 && this.provoked > 0.6) {
      // defensa: sacudidas violentas que despegan a quien esté encima o al lado
      this.thrashT = 1.4; this.provoked = 0;
      const W = this.world, out = new THREE.Vector3();
      const hit = (w) => { w.detach(2); w.vel.set((Math.random() - 0.5) * 18, 10, (Math.random() - 0.5) * 18); };
      if (W.player && !W.player.dead && this.nearestPoint(W.player.pos, out) < 2.2) { hit(W.player.walker); W.hud?.notice('La oruga se sacude y te lanza lejos.', 1.8); }
      for (const a of W.ants) if (!a.dead && this.nearestPoint(a.pos, out) < 2.2) hit(a.walker);
    }
    if (this.hp <= 0) {
      this.dead = true;
      this.world.addItem('caterpillar', this.segs[4].position.clone());
      this.world.log?.('La oruga ha muerto: una presa enorme.');
      this.remove();
    }
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt; this.thrashT -= dt;
    let speed = 1.4;
    if (this.thrashT > 0) speed = 0;
    else if (this.pauseT > 0) { this.pauseT -= dt; speed = 0; }
    else if (!this.goal || this.pos.distanceTo(this.goal) < 2.5) { this.goal = this.randomPoint(this.pos, 35); if (Math.random() < 0.4) this.pauseT = 4 + Math.random() * 8; }
    this.move(dt, speed);
    // cuerpo: segmentos que siguen el rastro de la cabeza
    const head = this.trail[0];
    if (head.p.distanceTo(this.pos) > 0.35) { const last = this.trail.pop(); last.p.copy(this.pos); last.up.copy(this.walker.up); this.trail.unshift(last); }
    for (let i = 0; i < N_SEG; i++) {
      const tr = this.trail[Math.min(this.trail.length - 1, i * 4)];
      const s = this.segs[i];
      const wob = this.thrashT > 0 ? Math.sin(this.t * 30 + i) * 0.8 : Math.sin(this.t * 3 - i * 0.6) * 0.12 * (speed > 0 ? 1 : 0);
      s.position.copy(tr.p).addScaledVector(tr.up, 0.2 + Math.max(0, wob));
      const nx = this.trail[Math.max(0, i * 4 - 2)].p;
      if (nx.distanceToSquared(tr.p) > 1e-4) { s.up.copy(tr.up); s.lookAt(nx); }
    }
  }
}

// ---------------- ácaro ----------------
const miteMat = new THREE.MeshStandardMaterial({ color: 0x9a2c18, roughness: 0.45 });
const miteLeg = new THREE.MeshStandardMaterial({ color: 0x5a1a0c, roughness: 0.6 });
export class Mite extends Critter {
  constructor(world, pos, home) {
    super(world, pos, 0.25, { hp: 0.3, speed: 1.2, radius: 0.35 });
    this.kind = 'mite'; this.label = 'Ácaro';
    this.home = (home || pos).clone();
    this.group.add(blob(miteMat, 0.32, 0.24, 0.38, 0, 0.12, 0));
    this.legs = addLegs(this.group, miteLeg, 4, 0.2, 0.5, 0.025, 0.1, [0.18, 0.06, -0.06, -0.18]);
  }
  damage() { this.dead = true; this.remove(); }
  update(dt, threats) {
    if (this.dead) return;
    this.t += dt;
    let speed = 1.1, dir = null;
    for (const p of threats) if (p.distanceToSquared(this.pos) < 9) { dir = _w.subVectors(this.pos, p).normalize().clone(); speed = 2.2; break; }
    if (!dir && (!this.goal || this.pos.distanceTo(this.goal) < 0.8)) this.goal = this.randomPoint(this.home, 10);
    this.move(dt, speed, dir);
    this.syncMesh(dt, -0.1);
    animLegs(this.legs, this.t * 18, 0.4);
  }
}

// ---------------- hormigas de otra colonia ----------------
export class RivalAnt extends Critter {
  constructor(world, pos) {
    super(world, pos, 0.85, { hp: 2.5, speed: 7.5, radius: 1.2 });
    this.kind = 'rival'; this.label = 'Hormiga de otra colonia'; this.isThreat = true;
    this.model = createAntModel('rival', { lowDetail: true, variation: (Math.random() - 0.5) * 2, scale: 1.12 });
    this.group.add(this.model.root);
    this.state = 'search'; this.stateT = 40 + Math.random() * 40; this.carrying = null; this.biteCd = 0;
    this.heading = Math.random() * 6.28;
    this.velocity = new THREE.Vector3(); this.prev = pos.clone();
  }
  damage(amount, by) {
    if (this.dead) return;
    this.hp -= amount;
    if (by) this.foe = by;
    if (this.hp <= 0) {
      this.dead = true;
      if (this.carrying) { this.carrying.drop(this.pos.clone()); this.carrying = null; }
      this.world.addItem('rivalAnt', this.pos.clone().addScaledVector(this.walker.up, 0.3));
      this.world.colony.counters.rivalsKilled = (this.world.colony.counters.rivalsKilled || 0) + 1;
      this.remove();
    } else if (this.hp < 1 && this.state !== 'home') { this.state = 'home'; if (this.carrying) { this.carrying.drop(this.pos.clone()); this.carrying = null; } }
  }
  // 0.8: avance asistido dentro del nido: si no se acerca al siguiente nodo de la ruta en 4 s
  // (pozos verticales, que el caminante simple de las criaturas no sabe trepar), se adelanta un poco
  // hacia él (simplificación declarada en ERRORES_CONOCIDOS)
  nudge(node, dt) {
    const d = node.pos.distanceTo(this.pos);
    if (this.nudgeNode !== node || d < this.nudgeBest - 0.4) { this.nudgeNode = node; this.nudgeBest = d; this.nudgeT = 0; return; }
    this.nudgeT += dt;
    if (this.nudgeT > 4) { this.walker.pos.lerp(node.pos, Math.min(1, 1.5 / Math.max(d, 0.01))); this.walker.attached = false; this.walker.vel?.set(0, 0, 0); this.nudgeT = 2.5; this.nudgeBest = node.pos.distanceTo(this.pos); }
  }
  update(dt) {
    if (this.dead) return;
    const W = this.world, S = W.surface;
    this.t += dt; this.biteCd -= dt; this.stateT -= dt;
    let speed = this.speed * (W.weather && W.weather.rain > 0.4 ? 1.2 : 1), dir = null;
    const home = S.rivalNest;
    if (W.weather && W.weather.rain > 0.4 && this.state === 'search') this.state = 'home';
    // pelea: cualquiera con otro olor de colonia al alcance
    let foe = null, fd = 2.4;
    const P = W.player;
    if (P && !P.dead && P.pos.distanceTo(this.pos) < fd) { foe = P; fd = P.pos.distanceTo(this.pos); }
    for (const a of W.ants) { if (a.dead) continue; const d = a.pos.distanceTo(this.pos); if (d < fd) { fd = d; foe = a; } }
    if (foe && this.hp >= 1) {
      speed = 0;
      this.look = foe.pos;
      if (this.biteCd <= 0) {
        this.biteCd = 1.1;
        bitePrey(W, foe, foe === P ? 0.06 : 0.14, 'una hormiga de otra colonia', this);
        W.field.deposit('alarm', this.pos, 0.5);
      }
    } else if (this.state === 'search') {
      // búsqueda: paseo correlacionado alrededor de su nido
      this.heading += (Math.random() - 0.5) * dt * 2.2;
      const toHome = _v.set(home.x - this.pos.x, 0, home.z - this.pos.z);
      if (toHome.length() > 85) this.heading = Math.atan2(toHome.z, toHome.x) + (Math.random() - 0.5);
      dir = _w.set(Math.cos(this.heading), 0, Math.sin(this.heading));
      if (Math.random() < dt * 3) {
        const it = W.items.find(i => !i.removed && !i.carriedBy && !i.claimedBy && i.category === 'food' && i.pos.distanceTo(this.pos) < 4 && W.nav.isOutdoor(i.pos));
        if (it) {
          if (it.info.heavy) { const take = Math.min(it.food, 0.5); it.food -= take; if (it.food <= 0.05) it.remove(); this.carrying = W.addItem(it.info.frag || 'insect', this.pos.clone(), { food: take }); }
          else this.carrying = it;
          this.carrying.attachTo(this);
          this.state = 'home';
        }
      }
      if (this.stateT <= 0) this.state = 'home';
    } else if (this.state === 'raid') {
      // 0.8: incursión: bajar por la boca hasta nuestra despensa, coger alimento y volver
      const M = S.mouth, inside = !W.nav.isOutdoor(this.pos);
      if (inside || Math.hypot(this.pos.x - M.x, this.pos.z - M.z) < 6) {
        this.alarmT = (this.alarmT || 0) - dt;
        if (this.alarmT <= 0) { this.alarmT = 2; W.field.deposit('alarm', this.pos, 0.6); }
      }
      if (!this.route) {
        this.goal = _v.set(M.x, S.height(M.x, M.z) + 0.5, M.z).clone();
        if (inside || Math.hypot(this.pos.x - M.x, this.pos.z - M.z) < 5) { this.route = W.nav.path(this.pos, W.colony.storageFor(this.pos, 'eat')); this.ri = 0; this.progT = 0; this.bestD = Infinity; }
      } else {
        const ch = inside ? W.nav.locate(this.pos).chamber : null;
        const target = this.route[this.route.length - 1];
        const loot = ch && ch.type === 'storage' ? W.items.find(i => !i.removed && !i.carriedBy && i.category === 'food' && !i.info.heavy && i.pos.distanceTo(this.pos) < 9) : null;
        if (loot) {
          this.goal = loot.pos.clone();
          if (loot.pos.distanceTo(this.pos) < 1.8) { W.ecology?.stolen(this, loot); this.carrying = loot; loot.attachTo(this); this.state = 'home'; this.route = null; }
        } else {
          const node = this.route[this.ri];
          if (node) { this.goal = node.pos.clone(); if (node.pos.distanceTo(this.pos) < 2.6) this.ri++; else if (inside || this.ri > 0) this.nudge(node, dt); }
          else if (target && (!this.goal || this.goal.distanceTo(this.pos) < 2)) this.goal = W.nav.randomPointIn(target.chamberId || 'storage', Math.random);
        }
        // sin avanzar hacia la despensa durante 30 s: abandona
        const d = target ? target.pos.distanceTo(this.pos) : 0;
        this.progT += dt;
        if (d < this.bestD - 1) { this.bestD = d; this.progT = 0; }
        if (this.progT > 30) { this.state = 'home'; this.route = null; }
      }
      if (this.stateT <= 0) { this.state = 'home'; this.route = null; }
    } else if (this.state === 'home' && !W.nav.isOutdoor(this.pos)) {
      // 0.8: dentro de nuestro nido: salir por la ruta hasta la boca
      if (!this.exitRoute) { this.exitRoute = W.nav.path(this.pos, 'entrance'); this.ei = 0; this.insideT = 0; }
      const node = this.exitRoute[this.ei];
      const M = S.mouth;
      if (node) { this.goal = node.pos.clone(); if (node.pos.distanceTo(this.pos) < 2.6) this.ei++; else this.nudge(node, dt); }
      else { this._mouthNode = this._mouthNode || { pos: new THREE.Vector3() }; this._mouthNode.pos.set(M.x, S.height(M.x, M.z) + 1, M.z); this.nudge(this._mouthNode, dt); }
      if (!node) this.goal = _v.set(M.x, S.height(M.x, M.z) + 1, M.z).clone();
      this.insideT += dt;
      if (this.insideT > 150) { if (this.carrying) { this.carrying.drop(this.pos.clone()); this.carrying = null; } this.fled = true; this.remove(); return; } // perdida: se da por escapada
    } else if (this.state === 'home') {
      this.exitRoute = null;
      this.goal = _v.set(home.x, home.y + 0.5, home.z).clone();
      if (Math.hypot(this.pos.x - home.x, this.pos.z - home.z) < 3) {
        if (this.carrying) { this.carrying.remove(); this.carrying = null; W.colony.counters.stolen = (W.colony.counters.stolen || 0) + 1; }
        this.fled = true; this.remove(); // entra en su nido
        return;
      }
    }
    this.move(dt, speed, dir);
    this.syncMesh(dt, 0);
    this.velocity.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, 1e-4)); this.prev.copy(this.pos);
    const camD = W.camera.position.distanceTo(this.pos);
    if (camD < 60) this.model.update(dt, { speed: this.walker.speed, carrying: !!this.carrying, look: this.look || _v.copy(this.pos).addScaledVector(this.walker.forward, 5), alarm: !!foe, mandible: foe ? (Math.random() < 0.2 ? 'snap' : 'open') : null, ik: null });
    this.look = null;
    if (this.carrying) this.carrying.followGrip(this.model.root.localToWorld(this.model.gripLocal.clone()), this.group.quaternion);
  }
}

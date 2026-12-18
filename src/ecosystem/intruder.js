// Intruso: un ciempiés del suelo (Chilopoda) que entra en el nido por una grieta.
//
// Base biológica general ([Unverified]: no se ha consultado bibliografía en esta versión):
// los ciempiés del suelo son depredadores de pequeños artrópodos; tienen un par de patas
// por segmento y un primer par transformado en forcípulas venenosas. Las colonias de
// hormigas defienden el nido con mordiscos y feromona de alarma.
// Simplificaciones jugables: un único intruso a la vez; aparece en un túnel cada pocos
// minutos; busca la cría por el grafo de navegación; huye herido o saciado; al morir se
// convierte en fragmentos de alimento. Valores de vida y daño elegidos para el juego.

import * as THREE from 'three';
import { SurfaceWalker } from '../physics/surfaceWalker.js';

const N_SEG = 14, SEG_GAP = 0.8;
const segMat = new THREE.MeshPhysicalMaterial({ color: 0x7a3a12, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 });
const headMat = new THREE.MeshPhysicalMaterial({ color: 0x4e200a, roughness: 0.3, clearcoat: 0.7 });
const legMat = new THREE.MeshStandardMaterial({ color: 0xb0743a, roughness: 0.6 });
const sph = new THREE.SphereGeometry(1, 12, 8);
const legGeo = new THREE.CylinderGeometry(0.035, 0.025, 1, 4); legGeo.translate(0, -0.5, 0);
const antGeo = new THREE.CylinderGeometry(0.03, 0.015, 1.6, 4); antGeo.translate(0, 0.8, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export class Intruder {
  constructor(world, pos) {
    this.world = world;
    this.walker = new SurfaceWalker(world.grid, pos, 0.45);
    this.walker.forward.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.spawn = pos.clone();
    this.maxHp = 16; this.hp = this.maxHp;
    this.dead = false; this.fled = false; this.removed = false;
    this.state = 'seek'; // seek | eat | flee
    this.target = null; this.eaten = 0; this.eatT = 0;
    this.path = []; this.pathIdx = 0; this.repathT = 0;
    this.biteCd = 1.5;
    this.stuckT = 0; this.stuckPos = pos.clone(); this.wiggleT = 0; this.wiggleDir = new THREE.Vector3();
    this.age = 0;
    this.closest = new THREE.Vector3();
    // rastro del cuerpo (posiciones pasadas de la cabeza)
    this.trail = [];
    for (let i = 0; i <= N_SEG * 3; i++) this.trail.push({ p: pos.clone(), up: new THREE.Vector3(0, 1, 0) });
    this.segPos = Array.from({ length: N_SEG }, () => pos.clone());
    this.buildMesh();
    world.scene.add(this.group);
  }

  get pos() { return this.walker.pos; }
  get vibration() { return this.dead ? 0 : 1.6 + Math.min(1.5, this.walker.speed / 4); }

  buildMesh() {
    this.group = new THREE.Group();
    this.segs = [];
    for (let i = 0; i < N_SEG; i++) {
      const g = new THREE.Group();
      const taper = i === 0 ? 1 : 1 - (i / N_SEG) * 0.35;
      const body = new THREE.Mesh(sph, i === 0 ? headMat : segMat);
      body.scale.set(0.55 * taper, 0.22 * taper, 0.48);
      g.add(body);
      const legs = [];
      if (i > 0) for (const s of [-1, 1]) {
        const l = new THREE.Mesh(legGeo, legMat);
        l.position.set(s * 0.45 * taper, 0, 0);
        l.scale.set(1, 0.85, 1);
        g.add(l); legs.push({ m: l, s });
      }
      if (i === 0) {
        for (const s of [-1, 1]) {
          const a = new THREE.Mesh(antGeo, legMat); a.position.set(s * 0.2, 0.05, 0.4); a.rotation.set(1.2, 0, -s * 0.45); g.add(a);
          const f = new THREE.Mesh(sph, headMat); f.scale.set(0.07, 0.06, 0.3); f.position.set(s * 0.18, -0.08, 0.5); f.rotation.y = -s * 0.5; g.add(f); // forcípulas
        }
      }
      this.group.add(g);
      this.segs.push({ g, legs });
    }
  }

  // punto del cuerpo más cercano a p (para morderlo); devuelve la distancia
  nearestPoint(p, out) {
    let bd = Infinity;
    for (const s of this.segPos) { const d = s.distanceToSquared(p); if (d < bd) { bd = d; out.copy(s); } }
    this.closest.copy(out);
    return Math.sqrt(bd);
  }

  damage(amount, by) {
    if (this.dead || this.fled) return;
    this.hp -= amount;
    if (this.hp < this.maxHp * 0.35 && this.state !== 'flee') { this.state = 'flee'; this.path = []; this.world.log('El ciempiés, herido, intenta huir.'); }
    if (this.hp <= 0) this.die(by);
  }

  die() {
    const W = this.world;
    this.dead = true;
    // el cuerpo se convierte en alimento para la colonia (fragmentos)
    for (let i = 2; i < N_SEG; i += 5) W.addItem('insect', this.segPos[i].clone().addScaledVector(this.walker.up, 0.4));
    W.colony.counters.intrudersKilled++;
    W.log('Las obreras han abatido al ciempiés. Sus restos serán alimento.');
    this.remove();
  }

  remove() { if (this.removed) return; this.removed = true; this.world.scene.remove(this.group); }

  pickTarget() {
    const W = this.world;
    let best = null, bd = Infinity;
    for (const it of W.items) {
      if (it.removed || it.carriedBy || it.category !== 'brood') continue;
      const d = it.pos.distanceToSquared(this.pos);
      if (d < bd) { bd = d; best = it; }
    }
    this.target = best;
    if (best) this.repath(best.pos);
  }

  repath(p) {
    const nav = this.world.nav;
    const g = nav.nearestNode(p);
    this.path = g ? nav.path(this.pos, g) : [];
    this.pathIdx = 0;
  }

  update(dt) {
    if (this.dead || this.fled) return;
    const W = this.world;
    this.age += dt;
    this.biteCd -= dt;
    let goal = null, speed = 5;
    if (this.state === 'seek') {
      if (!this.target || this.target.removed || this.target.carriedBy) this.pickTarget();
      if (!this.target) { this.state = 'flee'; this.path = []; }
      else {
        goal = this.target.pos;
        this.repathT -= dt;
        if (this.repathT <= 0) { this.repathT = 5; this.repath(goal); }
        if (this.pos.distanceTo(goal) < 1.8) { this.state = 'eat'; this.eatT = 4; }
      }
    }
    if (this.state === 'eat') {
      speed = 0;
      this.eatT -= dt;
      if (!this.target || this.target.removed || this.target.carriedBy) { this.state = 'seek'; this.target = null; }
      else if (this.eatT <= 0) {
        const name = this.target.info.name.toLowerCase();
        this.target.remove();
        this.target = null;
        this.eaten++;
        W.log(`El ciempiés ha devorado ${name === 'huevo' ? 'un huevo' : name === 'larva' ? 'una larva' : 'una pupa'}.`);
        W.field.deposit('alarm', this.pos, 1.5);
        this.state = this.eaten >= 2 ? 'flee' : 'seek';
        if (this.state === 'flee') this.path = [];
      }
    }
    if (this.state === 'flee') {
      speed = 7.5;
      goal = this.spawn;
      if (!this.path.length) this.repath(this.spawn);
      if (this.pos.distanceTo(this.spawn) < 2.5) {
        this.fled = true; this.remove();
        W.log('El ciempiés ha escapado por una grieta del túnel.');
        return;
      }
    }
    // mordiscos a quien esté cerca de la cabeza
    if (this.biteCd <= 0) {
      const head = this.pos;
      let victim = null, vd = 2.2;
      for (const a of W.ants) { if (a.dead || a.caste === 'queen') continue; const d = a.pos.distanceTo(head); if (d < vd) { vd = d; victim = a; } }
      const P = W.player;
      if (P && !P.dead && P.pos.distanceTo(head) < vd) victim = P;
      if (victim) {
        this.biteCd = 1.6;
        W.audio?.cue(220, 0.15, 0.06);
        if (victim === P) {
          P.health -= 0.22;
          W.rig && (W.rig.shake = 0.35);
          W.hud?.notice('¡El ciempiés te ha mordido!', 1.5);
          W.field.deposit('alarm', P.pos, 1.0);
          if (P.health <= 0) { P.health = 0; P.die('mordedura de un ciempiés'); }
        } else victim.hurt(0.3, 'mordedura de un ciempiés', this);
      }
    }
    // dirección de avance
    const move = new THREE.Vector3();
    if (goal && speed > 0) {
      let tgt = goal;
      if (this.pathIdx < this.path.length) {
        const n = this.path[this.pathIdx];
        tgt = n.pos;
        if (this.pos.distanceTo(tgt) < n.reach + 1) this.pathIdx++;
      }
      move.subVectors(tgt, this.pos).normalize();
      // serpenteo
      _a.crossVectors(this.walker.up, move).normalize();
      move.addScaledVector(_a, Math.sin(this.age * 5) * 0.35).normalize().multiplyScalar(speed);
      if (this.wiggleT > 0) { this.wiggleT -= dt; move.copy(this.wiggleDir).multiplyScalar(speed); }
      else {
        this.stuckT += dt;
        if (this.stuckT > 2.5) {
          if (this.pos.distanceTo(this.stuckPos) < 1) { this.wiggleT = 1; this.wiggleDir.set(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).normalize(); this.repathT = 0; this.repath(goal); }
          this.stuckT = 0; this.stuckPos.copy(this.pos);
        }
      }
    }
    this.walker.step(dt, move, 6);
    this.updateBody(dt);
  }

  updateBody() {
    const W = this.walker;
    // registrar rastro cada ~0.25 mm
    if (this.trail[0].p.distanceTo(W.pos) > 0.25) {
      const last = this.trail.pop();
      last.p.copy(W.pos); last.up.copy(W.up);
      this.trail.unshift(last);
    }
    // colocar segmentos a lo largo del rastro
    let acc = 0, k = 0;
    this.segPos[0].copy(W.pos);
    for (let i = 1; i < N_SEG; i++) {
      const want = i * SEG_GAP;
      while (k < this.trail.length - 1) {
        const d = this.trail[k].p.distanceTo(this.trail[k + 1].p);
        if (acc + d >= want) { const t = d > 1e-5 ? (want - acc) / d : 0; this.segPos[i].lerpVectors(this.trail[k].p, this.trail[k + 1].p, t); break; }
        acc += d; k++;
      }
      if (k >= this.trail.length - 1) this.segPos[i].copy(this.trail[this.trail.length - 1].p);
    }
    for (let i = 0; i < N_SEG; i++) {
      const g = this.segs[i].g;
      const up = this.trail[Math.min(this.trail.length - 1, i * 3)].up;
      g.position.copy(this.segPos[i]).addScaledVector(up, 0.15);
      const fwd = i === 0 ? _b.copy(W.forward) : _b.subVectors(this.segPos[i - 1], this.segPos[i]);
      if (fwd.lengthSq() < 1e-6) fwd.copy(W.forward);
      fwd.normalize();
      _a.crossVectors(up, fwd).normalize();
      const upO = new THREE.Vector3().crossVectors(fwd, _a);
      _m.makeBasis(_a, upO, fwd);
      _q.setFromRotationMatrix(_m);
      g.quaternion.copy(_q);
      for (const l of this.segs[i].legs) l.m.rotation.set(Math.sin(this.age * 14 + i * 0.9) * 0.6, 0, l.s * 1.0);
    }
  }
}

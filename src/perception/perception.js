// Percepción de la hormiga jugadora.
//
// Base biológica (general; [Unverified] sin bibliografía consultada en esta versión):
// - Vibraciones del sustrato: las hormigas las captan sobre todo con órganos de las patas
//   (órgano subgenual); sólo llegan si las patas están apoyadas.
// - Contacto antenal: las antenas tocan y palpan; además llevan la mayoría de los
//   receptores químicos (olores de compañeras, rastros, alimento).
// - Comparar la concentración entre las dos antenas ayuda a orientarse en un rastro.
// - Termo/higrorreceptores en las antenas: perciben temperatura y humedad.
// Simplificaciones: alcance y atenuación fijos; sin ruido sensorial; valores numéricos.

import * as THREE from 'three';
import { MATERIAL_NAMES } from '../ecosystem/environment.js';

const _d = new THREE.Vector3(), _r = new THREE.Vector3();

export class Perception {
  constructor(world) {
    this.world = world;
    this.tips = [new THREE.Vector3(), new THREE.Vector3()]; // [derecha, izquierda]
    this.contacts = [null, null];
    this.contactAmt = [0, 0];
    this.lastContactKey = ['', ''];
    this.chem = [{ trail: 0, alarm: 0, food: 0, recruit: 0, nest: 0 }, { trail: 0, alarm: 0, food: 0, recruit: 0, nest: 0 }];
    this.nestDir = '';
    this.colonyOdor = 0;
    this.vibration = 0;
    this.sources = []; // {kind, pos, amp, angle, dist}
    this.nearby = [];
    this.env = { t: 20, h: 70, tDir: '', hDir: '' };
    this.envT = 0;
    this.vibAcc = new Map();
    this.ripples = []; // eventos de vibración para la vista sensorial: {pos, amp}
    this.events = []; // nuevos contactos: {side, label}
  }

  update(dt, P) {
    const W = this.world;
    P.model.antennaTips(this.tips);
    this.events.length = 0;
    this.ripples.length = 0;

    // ---- contacto antenal ----
    for (let i = 0; i < 2; i++) {
      const tip = this.tips[i];
      let c = null;
      for (const a of W.ants) {
        if (a.dead) continue;
        if (a.pos.distanceTo(tip) < (a.caste === 'queen' ? 2.2 : 1.1)) { c = { kind: a.caste, label: a.caste === 'queen' ? 'la reina' : 'una compañera', key: 'a' + a.id, ref: a }; break; }
      }
      if (!c) for (const it of W.items) {
        if (it.removed || it.carriedBy === P) continue;
        if (it.pos.distanceTo(tip) < it.info.radius + 0.4) { c = { kind: 'item', label: it.info.name.toLowerCase(), key: 'i' + it.id, ref: it }; break; }
      }
      const intr = W.eco.intruder;
      if (!c && intr && !intr.dead && intr.nearestPoint(tip, _d) < 0.9) c = { kind: 'intruder', label: 'un ciempiés (¡intruso!)', key: 'x' };
      // 0.5: criaturas del exterior
      if (!c && W.eco.critters) {
        const NAMES = { spider: 'una araña (¡depredadora!)', beetle: 'un escarabajo (coraza dura)', caterpillar: 'una oruga', rival: 'una hormiga con otro olor de colonia (¡extraña!)' };
        for (const cr of W.eco.critters) if (!cr.dead && !cr.removed && cr.nearestPoint(tip, _d) < 0.9) { c = { kind: cr.kind === 'rival' || cr.kind === 'spider' ? 'intruder' : 'creature', label: NAMES[cr.kind] || cr.label, key: 'c' + cr.kind }; break; }
        if (!c) for (const m of W.eco.mites) if (!m.removed && m.pos.distanceTo(tip) < 0.6) { c = { kind: 'creature', label: 'un ácaro diminuto', key: 'mite' }; break; }
        if (!c) for (const ap of W.eco.aphids) { const n = ap.nearestAphid(tip); if (n.d < 1.0) { c = { kind: 'creature', label: 'un pulgón (huele a melaza)', key: 'aph' }; break; } }
      }
      if (!c) for (const s of W.eco.springtails) {
        if (s.pos.distanceTo(tip) < 0.8) { c = { kind: 'springtail', label: 'un colémbolo', key: 's' }; break; }
      }
      if (!c && W.grid.sample(tip.x, tip.y, tip.z) > -0.18) {
        const m = W.env.surfaceMaterial(tip);
        c = { kind: 'surface', label: MATERIAL_NAMES[m], key: 'm' + m, material: m };
      }
      this.contacts[i] = c;
      this.contactAmt[i] = c ? 1 : 0;
      const key = c ? c.key : '';
      if (key && key !== this.lastContactKey[i]) {
        this.events.push({ side: i, label: c.label, kind: c.kind });
        if (c.kind !== 'surface' || Math.random() < 0.3) W.audio?.cue(c.kind === 'surface' ? (c.material === 'stone' ? 3200 : 1800) : 1200, 0.03, 0.025);
      }
      this.lastContactKey[i] = key;
    }

    // ---- química en cada antena ----
    const f = W.field;
    for (let i = 0; i < 2; i++) {
      const t = this.tips[i];
      this.chem[i].trail = f.sample('trail', t.x, t.y, t.z);
      this.chem[i].alarm = f.sample('alarm', t.x, t.y, t.z);
      this.chem[i].food = f.sample('food', t.x, t.y, t.z);
      this.chem[i].recruit = f.sample('recruit', t.x, t.y, t.z);
      this.chem[i].nest = f.sample('nest', t.x, t.y, t.z);
    }
    let odor = 0;
    for (const a of W.ants) { if (a.dead) continue; const d2 = a.pos.distanceToSquared(P.pos); odor += Math.exp(-d2 / 30); }
    this.colonyOdor = odor;

    // ---- vibraciones del sustrato (sólo con las patas apoyadas) ----
    const fw = P.walker.forward, up = P.walker.up;
    _r.crossVectors(up, fw).normalize(); // +x local de la hormiga (su izquierda)
    const sources = [];
    const add = (kind, pos, amp, ref) => {
      const dist = pos.distanceTo(P.pos);
      if (dist > 40 || amp <= 0.01) return;
      const att = amp / (1 + (dist / 7) ** 2);
      if (att < 0.01) return;
      _d.subVectors(pos, P.pos).addScaledVector(up, -_d.dot(up));
      const angle = Math.atan2(-_d.dot(_r), _d.dot(fw)); // 0 = delante, + = derecha
      sources.push({ kind, pos, amp: att, angle, dist });
      // acumulador para "pulsos" visibles en la vista sensorial
      const acc = (this.vibAcc.get(ref) || 0) + amp * dt * 2.2;
      if (acc > 1) { this.ripples.push({ pos: pos.clone(), amp: Math.min(1.5, amp) }); this.vibAcc.set(ref, 0); } else this.vibAcc.set(ref, acc);
    };
    if (P.walker.attached) {
      for (const a of W.ants) if (!a.dead) add(a.caste, a.pos, (a.walker.speed / 7) * (a.caste === 'queen' ? 1.6 : 1), a);
      if (W.eco.intruder && !W.eco.intruder.dead) add('intruder', W.eco.intruder.pos, W.eco.intruder.vibration, W.eco.intruder);
      for (const s of W.eco.springtails) add('springtail', s.pos, s.walker.attached ? s.walker.speed / 3 : 2.5, s);
      for (const cr of W.eco.critters || []) if (!cr.dead && !cr.removed) add(cr.kind === 'rival' || cr.kind === 'spider' ? 'intruder' : 'creature', cr.pos, cr.kind === 'spider' ? cr.vibration * 0.4 : cr.vibration * (cr.kind === 'beetle' ? 1.6 : 1), cr);
      for (const it of W.items) if (!it.removed && !it.carriedBy && !it.body.resting) add('item', it.pos, 1.2, it);
    }
    sources.sort((a, b) => b.amp - a.amp);
    this.sources = sources.slice(0, 12);
    this.vibration = sources.reduce((s, x) => s + x.amp, 0);
    this.nearby = sources.filter(s => s.dist < 10);

    // ---- temperatura y humedad (a 4 Hz) ----
    this.envT -= dt;
    if (this.envT <= 0) {
      this.envT = 0.25;
      const E = W.env, p = P.pos, k = 4;
      const t0 = E.temperature(p), h0 = E.humidity(p);
      const axes = [['delante', fw], ['detrás', fw.clone().negate()], ['a la izquierda', _r.clone()], ['a la derecha', _r.clone().negate()], ['arriba', new THREE.Vector3(0, 1, 0)], ['abajo', new THREE.Vector3(0, -1, 0)]];
      let bt = 0, bh = 0, tDir = '', hDir = '', bn = 0, nDir = '';
      const n0 = W.field.sample('nest', p.x, p.y, p.z);
      for (const [name, v] of axes) {
        const q = p.clone().addScaledVector(v, k);
        const dt1 = E.temperature(q) - t0, dh = E.humidity(q) - h0;
        if (dt1 > bt + 0.05) { bt = dt1; tDir = name; }
        if (dh > bh + 0.3) { bh = dh; hDir = name; }
        const dn = W.field.sample('nest', q.x, q.y, q.z) - n0;
        if (dn > bn + 0.02 * (n0 + 1)) { bn = dn; nDir = name; }
      }
      this.env = { t: t0, h: h0, tDir, hDir };
      this.nestDir = nDir; this.nestLevel = n0;
    }
  }

  // diferencia entre antenas para el rastro: >0 → más a la izquierda
  trailBias() {
    const l = this.chem[1].trail + this.chem[1].food * 0.5, r = this.chem[0].trail + this.chem[0].food * 0.5;
    const s = l + r;
    if (s < 0.08) return 0;
    return (l - r) / s;
  }
}

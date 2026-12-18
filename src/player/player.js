// La hormiga jugadora: locomoción, necesidades, acciones físicas y sociales.
//
// Biología real usada como base:
// - Buche social: las obreras almacenan alimento líquido en el buche y lo comparten
//   boca a boca (trofalaxis). Aquí se simplifica a una barra de 0 a 1.
// - Antenación: el contacto antenal permite reconocer compañeras por su olor
//   (hidrocarburos cuticulares). Aquí muestra información de la compañera.
// - Feromona de rastro: se deposita arrastrando la punta del gáster.
// - Feromona de alarma: volátil, atrae y agita a compañeras cercanas.
// Simplificaciones: tasas de hambre/salud lineales; renacer en otra obrera.
//
// 0.6 («A Life Within the Colony»): variables de supervivencia individual (energía, agua,
// alimentación, salud, fatiga, edad y capacidad de carga), experiencia por tipo de tarea,
// excavación y construcción con bolitas de tierra (B), reposo (Z) y, al morir, elegir con qué
// obrera de la colonia continuar (1–4). Ver colony/lifecycle.js.

import * as THREE from 'three';
import { SurfaceWalker } from '../physics/surfaceWalker.js';
import { createAntModel } from '../animation/antModel.js';
import { Perception } from '../perception/perception.js';
import { LIFESPAN, CALLOW_TIME, BASE_CAPACITY, randomLifespan, stageOf, skill, xpFromHist, dominantSkill, SKILL_NAMES, SKILL_ROLE, daysText } from '../colony/lifecycle.js';
import { DEV_TIME } from '../colony/colony.js';

const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Vector3();

export class Player {
  constructor(world, pos) {
    this.world = world;
    this.walker = new SurfaceWalker(world.grid, pos, 0.8);
    this.model = createAntModel('player');
    world.scene.add(this.model.root);
    this.hunger = 0.25; this.crop = 0.4; this.health = 1;
    this.carrying = null;
    this.generation = 1;
    this.dead = false; this.awaitingRebirth = false; this.deadT = 0;
    this.alarmCd = 0;
    this.sensing = false; this.laying = false; this.antennate = false;
    this.senseToggle = false; this.qDownT = 0;
    this.mandibleEvent = null;
    this.velocity = new THREE.Vector3();
    this.lookPoint = new THREE.Vector3();
    this.perception = new Perception(world);
    this.walker.gripTest = (p, up) => world.env.gripFailure(p, up);
    this.inspect = null; this.inspectT = 0;
    this.context = null;
    this.distance = 0;
    this.age = 0;
    // 0.5: agua corporal (fuera se pierde con el calor y el aire seco) e integración de trayectoria
    this.water = 1;
    this.piErr = new THREE.Vector3();
    this.homeVec = new THREE.Vector3();
    this.outside = false;
    // 0.6: supervivencia individual, edad y experiencia
    this.energy = 1; this.fatigue = 0.05;
    this.lifespan = randomLifespan();
    this.xp = { care: 0, build: 0, defense: 0, explore: 0, forage: 0 };
    this.visited = new Set();
    this.life = { fed: 0, dug: 0, built: 0, food: 0, bites: 0, cells: 0, start: 0 };
    this.resting = false; this.digT = 0; this.waitPupa = false; this.candidates = []; this.digMsgT = 0;
  }

  get stage() { return stageOf(this.age, this.lifespan); }
  get maxEnergy() { return this.stage.maxEnergy * (1 - 0.55 * this.fatigue); }
  // capacidad de carga (mg): edad, energía, fatiga y práctica en la recolección
  get capacity() { return BASE_CAPACITY * this.stage.carry * (0.6 + 0.4 * this.energy) * (1 - 0.3 * this.fatigue) * (1 + 0.25 * skill(this.xp.forage)); }
  get load() { return this.carrying ? this.carrying.mass : 0; }
  get roleName() { const k = dominantSkill(this.xp); return k ? SKILL_ROLE[k] : 'Sin especializar'; }
  gainXp(k, amt) {
    const before = skill(this.xp[k]);
    this.xp[k] = (this.xp[k] || 0) + amt;
    const after = skill(this.xp[k]);
    for (const th of [0.25, 0.5, 0.75]) if (before < th && after >= th) {
      this.world.log(`Ganas soltura: ${SKILL_NAMES[k].toLowerCase()} (${Math.round(after * 100)} %).`);
      this.world.chronicle?.add(`Tu obrera gana experiencia en ${SKILL_NAMES[k].toLowerCase()}.`, 'player');
    }
  }

  get pos() { return this.walker.pos; }

  // En primera persona se ocultan cabeza y ojos para que no tapen la vista; patas, antenas y mandíbulas siguen visibles.
  setFirstPerson(fp) {
    this.firstPerson = fp;
    for (const m of this.model.headMeshes) m.visible = !fp;
  }

  headPoint(out = new THREE.Vector3()) {
    return out.copy(this.walker.pos).addScaledVector(this.walker.forward, 1.6).addScaledVector(this.walker.up, -0.3);
  }

  // ---------- percepción de objetivos cercanos ----------
  scanContext() {
    const W = this.world, head = this.headPoint(_m);
    let item = null, id = 2.8;
    for (const it of W.items) {
      if (it.removed || it.carriedBy) continue;
      const d = it.pos.distanceTo(head);
      if (d < id) { id = d; item = it; }
    }
    let ant = null, ad = 3.4;
    for (const a of W.ants) {
      if (a.dead) continue;
      const d = a.pos.distanceTo(head) - (a.caste === 'queen' ? 1.6 : 0);
      if (d < ad) { ad = d; ant = a; }
    }
    let spring = null, sd = 2.8;
    for (const s of W.eco.springtails) {
      const d = s.pos.distanceTo(head);
      if (d < sd && s.walker.attached) { sd = d; spring = s; }
    }
    const intr = W.eco.intruder;
    const intrD = intr && !intr.dead ? intr.nearestPoint(head, new THREE.Vector3()) : Infinity;
    // 0.5: criaturas del exterior al alcance
    let crit = null, cd = 2.6;
    const tmp = new THREE.Vector3();
    for (const c of W.eco.critters || []) { if (c.dead || c.removed) continue; const d = c.nearestPoint(head, tmp); if (d < cd) { cd = d; crit = c; } }
    let mite = null, md = 1.8;
    for (const m of W.eco.mites || []) { if (m.removed) continue; const d = m.pos.distanceTo(head); if (d < md) { md = d; mite = m; } }
    const ctx = { item, ant, spring, intruder: intrD < 2.6 ? intr : (crit && cd < intrD ? crit : null), crit, mite, e: null, f: null, r: null };
    const ART = { spider: 'a la araña', beetle: 'al escarabajo', caterpillar: 'a la oruga', rival: 'a la hormiga de otra colonia' };
    // E: morder al intruso / tomar / soltar
    if (intrD < 2.6 && !this.carrying) ctx.e = { label: 'Morder al ciempiés', act: () => this.biteIntruder(intr) };
    else if (crit && !this.carrying) ctx.e = { label: `Morder ${ART[crit.kind] || 'a la criatura'}`, act: () => this.biteIntruder(crit) };
    else if (mite && !this.carrying && (!item || md < id)) ctx.e = { label: 'Atrapar ácaro', act: () => this.catchMite(mite) };
    else if (this.carrying) ctx.e = { label: `Soltar ${this.carrying.info.name.toLowerCase()}`, act: () => this.dropCarried() };
    else if (spring && (!item || sd < id)) ctx.e = { label: 'Atrapar colémbolo', act: () => this.catchSpringtail(spring) };
    else if (item && item.info.heavy) ctx.e = { label: 'Cortar un fragmento de la presa', act: () => this.cutFragment(item) };
    else if (item) ctx.e = { label: `Tomar ${item.info.name.toLowerCase()} (${fmtMg(item.mass)}${item.mass > this.capacity ? ': demasiado pesado' : ''})`, act: () => this.pick(item) };
    // B: excavar / colocar una bolita de tierra (0.6)
    const X = W.excavation;
    if (X) {
      const tg = this.digTarget();
      this.digTgt = tg;
      if (this.carrying && this.carrying.type === 'pellet') { if (tg) ctx.b = { label: 'Colocar la bolita en la pared (construir)' }; }
      else if (!this.carrying && tg) {
        // 0.7: propiedades del suelo delante de las mandíbulas y obra de la colonia cercana (se refresca 2 veces/s)
        if (!this.soilInfo || W.time - this.soilInfo.t > 0.5) {
          const pj = W.arch ? W.arch.near(tg.h, 3) : null;
          this.soilInfo = { t: W.time, txt: W.soil ? W.soil.describe(tg.h) : '', proj: pj };
        }
        const si = this.soilInfo;
        const base = this.digT > 0 ? `Excavando… ${Math.round(Math.min(1, this.digT / this.digTime(tg)) * 100)} %` : 'Excavar (mantén B)';
        ctx.b = { label: `${base}${si.txt ? ' — ' + si.txt : ''}${si.proj ? ` — obra de la colonia: ${si.proj.kind === 'repair' ? si.proj.title : 'excavar ' + si.proj.title.replace(/^una /, '')}` : ''}` };
      }
    }
    // F: comer / trofalaxis / alimentar
    if (!this.carrying && item && item.category === 'food' && (this.hunger > 0.05 || this.crop < 0.98)) {
      ctx.f = { label: 'Comer y llenar el buche', act: () => this.eat(item) };
    } else if (item && item.type === 'pupa' && item.age >= DEV_TIME.pupa * 0.85 && !item.carriedBy) {
      ctx.f = { label: 'Ayudar a salir del capullo', act: () => this.helpEclose(item) };
    } else if (item && item.type === 'larva' && this.crop > 0.08) {
      ctx.f = { label: 'Alimentar a la larva', act: () => this.feedLarva(item) };
    } else if (ant && ant.caste === 'queen' && this.crop > 0.08) {
      ctx.f = { label: 'Alimentar a la reina (trofalaxis)', act: () => this.feedAnt(ant) };
    } else if (ant && ant.caste === 'worker') {
      if (this.crop > 0.08 && ant.hunger > 0.2) ctx.f = { label: 'Ofrecer alimento (trofalaxis)', act: () => this.feedAnt(ant) };
      else if (ant.crop > 0.2 && this.crop < 0.8) ctx.f = { label: 'Pedir alimento (trofalaxis)', act: () => this.beg(ant) };
    }
    // 0.5: beber y ordeñar en el exterior
    if (!ctx.f) {
      const S = W.surface;
      let ap = null;
      for (const a of W.eco.aphids || []) { const n = a.nearestAphid(head); if (n.d < 2.4) { ap = a; break; } }
      if (ap && ap.honeydew > 0.05 && (this.crop < 0.98 || this.hunger > 0.05)) ctx.f = { label: 'Ordeñar pulgones (melaza)', act: () => this.milkAphids(ap) };
      if (!ctx.f) for (const o of S?.objects || []) if (o.kind === 'flower' && o.head && o.nectar > 0.05 && head.distanceTo(o.head) < 3.5) { ctx.f = { label: 'Beber néctar', act: () => this.drinkNectar(o) }; break; }
      if (!ctx.f && W.weather && W.weather.dewLevel > 0.1) {
        for (const d of W.outdoor?.dewSites || []) if (d.amount > 0.15 && head.distanceTo(d.p) < d.r + 1.6) { ctx.f = { label: 'Beber una gota de rocío', act: () => this.drinkDew(d) }; break; }
      }
      if (!ctx.f && S) for (const pd of S.puddles) {
        if (pd.fill < 0.03) continue;
        const r = Math.hypot(head.x - pd.x, head.z - pd.z), rw = S.puddleRadius(pd);
        if (r < rw + 1.2 && head.y < S.puddleLevel(pd) + 1.5 && !this.walker.inWater) { ctx.f = { label: 'Beber agua del charco', act: () => this.drinkWater(0.45) }; break; }
      }
    }
    // R: antenar
    if (ant && (!item || ad < id)) ctx.r = { label: 'Antenar', act: () => this.inspectTarget({ ant }) };
    else if (item) ctx.r = { label: 'Antenar', act: () => this.inspectTarget({ item }) };
    else if (ant) ctx.r = { label: 'Antenar', act: () => this.inspectTarget({ ant }) };
    return ctx;
  }

  // ---------- acciones ----------
  pick(item) {
    if (item.carriedBy) return false;
    if (item.mass > this.capacity) {
      this.world.hud?.notice(`Demasiado pesado: ${fmtMg(item.mass)} y ahora puedes con ${fmtMg(this.capacity)}${this.energy < 0.4 || this.fatigue > 0.6 ? ' (estás cansada)' : this.stage.id === 'callow' ? ' (aún eres muy joven)' : ''}.`, 2.2);
      return false;
    }
    this.mandibleEvent = 'snap';
    if (item.claimedBy) item.claimedBy = null;
    item.attachTo(this);
    this.carrying = item;
    this.world.audio?.cue(420, 0.08, 0.05);
    return true;
  }
  cutFragment(item) {
    if (item.food < 0.05) return;
    const take = Math.min(item.food, 0.6);
    item.food -= take;
    if (item.food <= 0.05) item.setType('husk');
    const frag = this.world.addItem('insect', this.headPoint(new THREE.Vector3()), { food: take });
    this.pick(frag);
  }
  dropCarried() {
    if (!this.carrying) return;
    const grip = this.model.root.localToWorld(this.model.gripLocal.clone()).addScaledVector(this.walker.up, 0.3);
    const it = this.carrying;
    it.drop(grip);
    this.carrying = null;
    // 0.6: experiencia según dónde se deja (despensa, cámara de cría, fuera del nido)
    const W = this.world, ch = W.nav.locate(grip).chamber;
    if (it.category === 'food' && ch && ch.type === 'storage' && !it.delivered) { it.delivered = true; this.gainXp('forage', 1); this.life.food += it.food; }
    else if (it.category === 'brood' && ch && (ch.type === 'brood' || ch.type === 'queen') && !it.placedBy) { it.placedBy = 1; this.gainXp('care', 0.5); }
    else if (it.type === 'pellet' && W.nav.isOutdoor(grip)) { this.gainXp('build', 0.5); W.colony.counters.pelletsOut++; }
  }
  catchSpringtail(s) {
    const pos = s.pos.clone();
    s.remove();
    const it = this.world.addItem('springtail', pos);
    this.pick(it);
    this.world.log('Has atrapado un colémbolo.');
  }
  catchMite(m) {
    const pos = m.pos.clone();
    m.dead = true; m.remove();
    const it = this.world.addItem('mite', pos);
    this.pick(it);
    this.world.log('Has atrapado un ácaro.');
    this.gainXp('forage', 0.2);
  }
  milkAphids(ap) {
    const got = ap.milk(0.3);
    this.crop = Math.min(1, this.crop + got * 2); this.hunger = Math.max(0, this.hunger - got * 0.6); this.water = Math.min(1, this.water + got * 0.3);
    this.antennate = true; this.mandibleEvent = 'snap';
    this.world.log('Antenas a los pulgones y recoges una gota de melaza.');
    this.gainXp('forage', 0.5);
    this.world.audio?.cue(520, 0.1, 0.04);
  }
  drinkNectar(o) {
    const got = Math.min(o.nectar, 0.25); o.nectar -= got;
    this.crop = Math.min(1, this.crop + got * 1.6); this.hunger = Math.max(0, this.hunger - got * 0.8); this.water = Math.min(1, this.water + got);
    this.antennate = true;
    this.world.log('Bebes néctar del centro de la flor.');
    this.gainXp('forage', 0.3);
  }
  drinkDew(d) {
    const got = Math.min(d.amount, 0.5); d.amount -= got;
    this.drinkWater(got * 0.8);
    this.world.log('Bebes de una gota de rocío casi tan grande como tú.');
  }
  drinkWater(a) { this.water = Math.min(1, this.water + a); this.mandibleEvent = 'snap'; this.world.audio?.cue(260, 0.12, 0.04); }
  eat(item) {
    this.mandibleEvent = 'snap';
    const take = (amt) => { const t = Math.min(item.food, amt); item.food -= t; return t; };
    const a = take(0.25); this.hunger = Math.max(0, this.hunger - a * 3);
    const b = take(0.25); this.crop = Math.min(1, this.crop + b * 2.4);
    if (item.food <= 0.01) item.setType('husk');
    this.antennate = true;
    this.world.audio?.cue(300, 0.12, 0.05);
  }
  feedLarva(l) {
    const sk = skill(this.xp.care);
    l.hunger = Math.max(0, l.hunger - 0.6 * (1 + 0.3 * sk));
    this.crop = Math.max(0, this.crop - 0.25 * (1 - 0.4 * sk));
    this.gainXp('care', 1); this.life.fed++;
    this.antennate = true;
    this.world.log('Has alimentado a una larva.');
  }
  feedAnt(a) {
    const amt = Math.min(this.crop, 0.25);
    this.crop -= amt;
    a.hunger = Math.max(0, a.hunger - amt * 2);
    this.antennate = true;
    this.gainXp('care', a.caste === 'queen' ? 1 : 0.5);
    this.world.log(a.caste === 'queen' ? 'Has alimentado a la reina.' : `Compartes alimento con la ${a.label.toLowerCase()}.`);
  }
  beg(a) {
    const amt = Math.min(a.crop, 0.25);
    a.crop -= amt; this.crop = Math.min(1, this.crop + amt);
    this.antennate = true;
    this.world.log(`La ${a.label.toLowerCase()} comparte alimento contigo.`);
  }
  biteIntruder(intr) {
    if (this.biteCd > 0) return;
    this.biteCd = 0.35;
    this.mandibleEvent = 'snap';
    if (this.energy < 0.05) { this.world.hud?.notice('Sin energía para morder: retírate y descansa.', 1.6); return; }
    // 0.6: fuerza del mordisco según edad, energía y práctica en defensa
    intr.damage(1.2 * this.stage.bite * (0.5 + 0.5 * Math.min(1, this.energy / 0.4)) * (1 + 0.6 * skill(this.xp.defense)), this);
    this.energy = Math.max(0, this.energy - 0.012);
    this.gainXp('defense', 0.3); this.life.bites++;
    if (intr.kind === 'beetle' && this.world.hud && this.world.hud.noticeT <= 0) this.world.hud.notice('Tus mandíbulas resbalan sobre la coraza del escarabajo.', 2);
    this.world.field.deposit('alarm', this.pos, 0.8);
    this.world.audio?.cue(380, 0.06, 0.06);
  }
  inspectTarget(t) {
    this.inspect = t; this.inspectT = 6;
    this.antennate = true;
  }

  // ---------- 0.6: cuidado, construcción, reposo ----------
  helpEclose(pupa) {
    const W = this.world;
    this.antennate = true; this.mandibleEvent = 'snap';
    this.gainXp('care', 2);
    W.log('Abres el capullo con las mandíbulas y ayudas a salir a una obrera nueva.');
    W.colony.eclose(pupa);
  }
  // punto de pared o suelo delante de la cabeza
  digTarget() {
    const W = this.world, head = this.headPoint(new THREE.Vector3());
    const f = this.walker.forward, u = this.walker.up;
    // primero hacia donde mira la cámara (apuntar con el ratón), luego delante y hacia el suelo
    const look = W.rig ? W.rig.lookDir(new THREE.Vector3()) : null;
    const dirs = [...(look && look.dot(f) > -0.2 ? [look] : []), f.clone(), f.clone().multiplyScalar(0.55).addScaledVector(u, -1).normalize(), u.clone().negate()];
    for (const d of dirs) {
      const t = W.grid.raycast(head, d, 2.6, 0);
      if (t < 2.6) {
        const h = head.clone().addScaledVector(d, t);
        const n = W.grid.normal(h.x, h.y, h.z, new THREE.Vector3());
        return { h, n: new THREE.Vector3(n.x, n.y, n.z), d };
      }
    }
    return null;
  }
  digTime(tg) {
    const X = this.world.excavation;
    return 1.6 * (tg ? X.soilFactor(tg.h) : 1) * (1 - 0.45 * skill(this.xp.build)) * (this.energy < 0.2 ? 1.6 : 1) * (this.stage.id === 'callow' ? 1.4 : 1);
  }
  handleBuild(dt, input) {
    const W = this.world, X = W.excavation;
    if (!X) return;
    this.digMsgT -= dt;
    const say = (m) => { if (this.digMsgT <= 0) { W.hud?.notice(m, 2.2); this.digMsgT = 2.2; } };
    if (this.carrying && this.carrying.type === 'pellet') {
      this.digT = 0;
      if (!input.hit('KeyB')) return;
      const tg = this.digTgt;
      if (!tg) { say('No hay pared ni suelo al alcance de las mandíbulas.'); return; }
      const c = tg.h.clone().addScaledVector(tg.n, 0.3);
      const why = X.fillBlock(c);
      if (why) { say(why); return; }
      const pel = this.carrying; this.carrying = null; pel.remove();
      X.fill(c);
      this.mandibleEvent = 'snap';
      this.energy = Math.max(0, this.energy - 0.015); this.fatigue = Math.min(1, this.fatigue + 0.004);
      this.gainXp('build', 1); this.life.built++;
      W.audio?.cue(220, 0.1, 0.05);
      this.digLatch = true; // 0.8.1: la misma pulsación que coloca la bolita no empieza a excavar
      return;
    }
    if (this.digLatch) { if (input.down('KeyB')) { this.digT = 0; return; } this.digLatch = false; }
    if (!input.down('KeyB') || this.carrying) { this.digT = 0; return; }
    const tg = this.digTgt;
    if (!tg) { say('No hay pared ni suelo al alcance de las mandíbulas.'); this.digT = 0; return; }
    const c = tg.h.clone().addScaledVector(tg.n, -0.45);
    const why = X.digBlock(c);
    if (why) { say(why); this.digT = 0; return; }
    if (this.energy < 0.04) { say('Sin energía para excavar: descansa (Z).'); this.digT = 0; return; }
    this.digT += dt;
    this.antennate = Math.random() < 0.1;
    if (Math.random() < dt * 5) this.mandibleEvent = 'snap';
    if (this.digT >= this.digTime(tg)) {
      this.digT = 0;
      const pel = X.dig(c, tg.h.clone().addScaledVector(tg.n, 0.5), this);
      if (!pel) return;
      this.energy = Math.max(0, this.energy - 0.035); this.fatigue = Math.min(1, this.fatigue + 0.008);
      this.gainXp('build', 1); this.life.dug++;
      // 0.7: si el bocado cae en una obra de la colonia, cuenta para ella (las muestras se marcan solas al quedar aire)
      const pj = W.arch ? W.arch.near(c, 2.2) : null;
      if (pj) { this.life.projectDigs = (this.life.projectDigs || 0) + 1; this.gainXp('build', 0.5); if (this.life.projectDigs === 1) W.chronicle?.add(`Tu obrera ayuda a excavar una obra de la colonia (${pj.title}).`, 'player'); }
      W.audio?.cue(180, 0.12, 0.06);
      if (!this.pick(pel)) W.log('La bolita de tierra queda en el suelo.');
      if (X.dug === 1 || X.dug % 25 === 0) W.chronicle?.add(X.dug === 1 ? 'Se excava la primera bolita de tierra de un túnel nuevo.' : `La colonia lleva ${X.dug} bolitas de tierra excavadas.`, 'build');
    }
  }

  // candidatas para continuar la historia: la más cercana, la más joven ya endurecida y la más experta
  pickCandidates() {
    const W = this.world;
    const ws = W.ants.filter(a => !a.dead && a.caste === 'worker');
    const out = [];
    const add = (a, why) => { if (a && !out.some(o => o.ant === a)) out.push({ ant: a, why }); };
    add([...ws].sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0], 'la más cercana');
    add([...ws].filter(a => a.age > CALLOW_TIME).sort((a, b) => a.age - b.age)[0], 'la más joven');
    const tot = (a) => Object.values(a.hist || {}).reduce((x, y) => x + y, 0);
    add([...ws].sort((a, b) => tot(b) - tot(a))[0], 'la más experimentada');
    add([...ws].filter(a => a.role === 'forager').sort((a, b) => tot(b) - tot(a))[0], 'forrajeadora');
    return out.slice(0, 3);
  }

  takeOver(a) {
    const W = this.world;
    const p = a.pos.clone(), f = a.walker.forward.clone(), u = a.walker.up.clone();
    const prev = { age: a.age, lifespan: a.lifespan, hunger: a.hunger, crop: a.crop, energy: a.energy, hp: a.hp, hist: { ...a.hist }, id: a.id };
    if (W.followed === a) W.followed = null;
    W.removeAnt(a);
    this.rebirth(p, prev);
    this.walker.forward.copy(f); this.walker.up.copy(u);
    W.log(`Continúas la historia de la colonia como la obrera nº ${prev.id}.`);
    W.chronicle?.add(`Tu vida nº ${this.generation} continúa en la obrera nº ${prev.id} (${stageOf(prev.age, prev.lifespan).name.toLowerCase()}, ${daysText(prev.age)}).`, 'player');
  }

  die(cause) {
    if (this.dead) return;
    const W = this.world;
    // registro de la vida que termina (0.6)
    const rec = { gen: this.generation, age: Math.round(this.age), stage: this.stage.name, cause, role: this.roleName, ...this.life, day: W.weather?.day ?? 1 };
    if (W.chronicle) { W.chronicle.lives.push(rec); W.chronicle.death(cause); W.chronicle.add(`Muere tu obrera (vida nº ${this.generation}): ${cause}, a los ${daysText(this.age)}. ${this.roleName}; ${this.life.fed} larvas alimentadas, ${this.life.dug} bolitas excavadas, ${this.life.food.toFixed(1).replace('.', ',')} de alimento traído.`, 'player'); }
    this.dead = true; this.awaitingRebirth = true; this.deadT = 0; this.waitPupa = false;
    this.candidates = this.pickCandidates(); this.candT = 2;
    this.resting = false; this.digT = 0;
    this.dropCarried();
    const corpse = this.world.addItem('corpse', this.pos.clone().addScaledVector(this.walker.up, 0.4));
    corpse.mesh.quaternion.copy(this.model.root.quaternion);
    this.model.root.visible = false;
    this.world.log(`Tu obrera ha muerto (${cause}). La colonia continúa.`);
  }

  rebirth(pos, from = null) {
    this.dead = false; this.awaitingRebirth = false; this.waitPupa = false; this.candidates = [];
    this.walker.pos.copy(pos); this.walker.vel.set(0, 0, 0); this.walker.attached = false;
    this.hunger = 0.35; this.crop = 0; this.health = 1; this.age = 0; this.water = 1; this.piErr.set(0, 0, 0);
    this.energy = 0.8; this.fatigue = 0.05; this.lifespan = randomLifespan();
    this.xp = { care: 0, build: 0, defense: 0, explore: 0, forage: 0 };
    if (from) {
      // continuar en una obrera existente: hereda su cuerpo, su edad y su experiencia
      this.age = from.age; this.lifespan = from.lifespan; this.hunger = from.hunger; this.crop = from.crop;
      this.energy = from.energy; this.health = Math.max(0.2, from.hp); this.fatigue = 0.2;
      this.xp = xpFromHist(from.hist);
    }
    this.visited = new Set();
    this.life = { fed: 0, dug: 0, built: 0, food: 0, bites: 0, cells: 0, start: this.world.chronicle ? this.world.chronicle.age : 0 };
    this.generation++;
    this.model.root.visible = true;
    this.model.resetFeet();
    this.world.rig?.snapTo(this.walker);
  }

  // ---------- bucle ----------
  update(dt, input, rig) {
    const W = this.world;
    if (this.dead) {
      this.deadT += dt;
      // 0.6: elegir con qué obrera continuar (1–3), o esperar a la próxima pupa (4)
      this.candT -= dt;
      if (this.candT <= 0) { this.candT = 2; this.candidates = this.pickCandidates(); }
      const hasPupa = W.items.some(i => !i.removed && i.type === 'pupa');
      for (let k = 0; k < this.candidates.length; k++) if (input.hit('Digit' + (k + 1)) || input.hit('Numpad' + (k + 1))) { const c = this.candidates[k]; if (c && !c.ant.dead) { this.takeOver(c.ant); return; } }
      if (hasPupa && (input.hit('Digit4') || input.hit('Numpad4'))) { this.waitPupa = true; W.log('Esperas a que emerja la próxima obrera.'); }
      if (!hasPupa) this.waitPupa = false;
      // sin elección en 90 s: se continúa con la primera candidata
      if (!this.waitPupa && this.deadT > 90 && this.candidates[0]) { this.takeOver(this.candidates[0].ant); return; }
      W.extinct = !this.candidates.length && !hasPupa;
      return;
    }
    this.age += dt;
    // movimiento
    const run = input.down('ShiftLeft') || input.down('ShiftRight');
    rig.moveBasis(this.walker, _f, _r);
    const move = new THREE.Vector3();
    if (input.down('KeyW')) move.add(_f);
    if (input.down('KeyS')) move.sub(_f);
    if (input.down('KeyD')) move.add(_r);
    if (input.down('KeyA')) move.sub(_r);
    // 0.6: reposo (Z) y velocidad según edad, energía, fatiga y carga
    if (input.hit('KeyZ')) { this.resting = !this.resting; W.hud?.notice(this.resting ? 'Reposas. La fatiga baja y recuperas energía. (Z o moverte: seguir)' : 'Dejas de reposar.', 2); }
    if (this.resting && move.lengthSq() > 0) this.resting = false;
    if (this.resting) move.set(0, 0, 0);
    const weak = this.hunger >= 1 ? 0.55 : 1;
    const loadR = this.carrying ? Math.min(1, this.load / Math.max(0.1, this.capacity)) : 0;
    const load = this.carrying ? 1 - 0.45 * loadR : 1;
    const canRun = run && this.energy > 0.12;
    const ef = this.energy < 0.1 ? 0.65 : 1, ff = this.fatigue > 0.8 ? 0.85 : 1;
    if (move.lengthSq() > 0) move.normalize().multiplyScalar((canRun ? 13 : 7) * weak * load * this.stage.speed * ef * ff);
    const moving = move.lengthSq() > 0;
    if (input.hit('Space') && this.walker.attached) this.walker.detach(4);
    const prevPos = this.walker.pos.clone();
    this.walker.step(dt, move, 9);
    this.velocity.subVectors(this.walker.pos, prevPos).divideScalar(Math.max(dt, 1e-4));
    if (this.walker.slipped) { W.hud?.notice(this.walker.slipped + '.', 2.2); this.walker.slipped = null; W.audio?.cue(500, 0.12, 0.05); }
    this.distance += this.walker.speed * dt;

    // sentidos y feromonas
    // Q: pulsación corta = alternar modo sensorial; mantener = modo sensorial momentáneo
    if (input.hit('KeyQ')) this.qDownT = 0;
    if (input.down('KeyQ')) this.qDownT += dt;
    else if (this.qDownT > 0) { if (this.qDownT < 0.3) this.senseToggle = !this.senseToggle; this.qDownT = 0; }
    this.sensing = this.senseToggle || (input.down('KeyQ') && this.qDownT >= 0.3);
    // señales químicas de la jugadora
    this.laying = input.down('KeyG');
    const gaster = _m.copy(this.pos).addScaledVector(this.walker.forward, -2);
    if (this.laying) W.field.mark('trail', gaster, 3.5 * dt, 'player-trail'); else W.field.endMark('player-trail');
    this.marking = input.down('KeyX');
    if (this.marking) W.field.mark('nest', gaster, 12 * dt, 'player-nest'); else W.field.endMark('player-nest');
    this.recruitCd = (this.recruitCd || 0) - dt;
    if (input.hit('KeyC') && this.recruitCd <= 0) {
      this.recruitCd = 3;
      for (let i = 0; i < 16; i++) W.field.deposit('recruit', new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(Math.random() * 3.5).add(this.pos), 0.6);
      W.audio?.cue(640, 0.18, 0.05);
      W.log('Emites una señal de reclutamiento.');
    }
    this.odorT = (this.odorT || 0) - dt;
    if (this.odorT <= 0) { this.odorT = 0.5; W.field.deposit('nest', this.pos, 0.15); } // olor de colonia (como las demás obreras)
    this.alarmCd -= dt;
    this.biteCd = (this.biteCd || 0) - dt;
    if (input.hit('KeyH') && this.alarmCd <= 0) {
      this.alarmCd = 4;
      // nube volátil alrededor de la hormiga (radio ~5 mm)
      for (let i = 0; i < 40; i++) {
        const o = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(Math.random() * 5);
        W.field.deposit('alarm', o.add(this.pos), 1.2);
      }
      W.audio?.cue(900, 0.25, 0.06);
      rig.shake = 0.3;
      W.log('Liberas feromona de alarma.');
    }

    // acciones contextuales
    this.context = this.scanContext();
    if (input.hit('KeyE') && this.context.e) this.context.e.act();
    if (input.hit('KeyF') && this.context.f) this.context.f.act();
    if (input.hit('KeyR') && this.context.r) this.context.r.act();
    this.handleBuild(dt, input);
    if (this.inspectT > 0) this.inspectT -= dt; else this.inspect = null;

    // 0.5: exterior: lluvia, ráfagas, agua y deshidratación
    const S = W.surface;
    this.outside = !!S && W.nav.isOutdoor(this.pos);
    if (W.weather) {
      const hz = W.weather.hazards(this.walker, dt);
      if (hz === 'drop') { this.health = Math.max(0, this.health - 0.03); rig.shake = 0.5; W.hud?.notice('¡Una gota de lluvia te golpea y te derriba!', 1.8); W.audio?.cue(160, 0.2, 0.1); this.dropCarried(); }
      else if (hz === 'gust') { W.hud?.notice('Una ráfaga de viento te arranca de la planta.', 1.8); this.dropCarried(); }
    }
    if (this.walker.inWater) {
      this.health -= dt / 45;
      this.water = Math.min(1, this.water + dt * 0.05);
      if (W.hud && W.hud.noticeT <= 0) W.hud.notice('Atrapada en el agua: la tensión superficial apenas te deja avanzar. Sal hacia la orilla.', 2.2);
    }
    {
      const env = this.perception.env || { t: 20, h: 70 };
      let loss = this.outside ? (this.stage.id === 'callow' ? 1.5 : 1) * (1 / 900) * (1 + Math.max(0, env.t - 22) / 8) * (env.h < 50 ? 1.4 : env.h > 85 ? 0.5 : 1) : 1 / 1800;
      if (this.outside && W.weather && W.weather.rain > 0.2) loss = -0.004;
      this.water = Math.max(0, Math.min(1, this.water - loss * dt));
      if (this.water <= 0) { this.health -= dt / 70; if (W.hud && W.hud.noticeT <= 0) W.hud.notice('Te estás deshidratando: busca rocío, un charco, néctar o vuelve al nido.', 2.5); }
      else if (!this.outside && this.water < 1) this.water = Math.min(1, this.water + dt / 400); // humedad del nido
    }
    // integración de trayectoria: vector de regreso a la boca con un error que crece con lo recorrido
    if (S) {
      if (this.outside) { const k = this.walker.speed * dt * 0.035 * (1 - 0.6 * skill(this.xp.explore)); this.piErr.x += (Math.random() - 0.5) * k; this.piErr.z += (Math.random() - 0.5) * k; }
      else this.piErr.set(0, 0, 0);
      this.homeVec.set(S.mouth.x - this.pos.x + this.piErr.x, 0, S.mouth.z - this.pos.z + this.piErr.z);
    }
    if (this.health <= 0) { this.health = 0; this.die(this.walker.inWater ? 'ahogada' : this.water <= 0 ? 'deshidratación' : this.lastHurt && this.age - this.lastHurt.t < 10 ? this.lastHurt.cause : 'inanición'); return; }

    // necesidades
    // en aire seco se pierde agua más deprisa (simplificación: aumenta el hambre)
    const dry = this.perception.env.h < 62 ? 1.3 : 1;
    this.hunger = Math.min(1, this.hunger + dt / 360 * (run && move.lengthSq() > 0 ? 2 : 1) * dry);
    if (this.hunger > 0.7 && this.crop > 0) { const t = Math.min(this.crop, dt * 0.05); this.crop -= t; this.hunger -= t * 2; }
    if (this.hunger >= 1) this.health -= dt / 50;
    else if (this.hunger < 0.6) this.health = Math.min(this.stage.maxHealth, this.health + dt / 120);
    if (this.health > this.stage.maxHealth) this.health = Math.max(this.stage.maxHealth, this.health - dt / 300);
    if (this.health <= 0) { this.health = 0; this.die('inanición'); return; }
    // 0.6: energía (esfuerzo inmediato) y fatiga (cansancio acumulado que sólo baja reposando)
    if (moving) this.energy -= dt * (0.0025 + (canRun ? 0.012 : 0) + 0.004 * loadR);
    else {
      const inRest = W.nav.locate(this.pos).chamber?.id === 'rest';
      const k = (this.hunger < 0.85 ? 1 : 0.3) * (this.water > 0.1 ? 1 : 0.3) * (this.resting ? 2 : 1);
      this.energy += dt * 0.025 * k;
      if (this.resting) this.fatigue -= dt / 60 * (inRest ? 1.6 : 1);
    }
    if (!this.resting) this.fatigue += dt / 1800 + (moving ? dt / 2400 : 0);
    this.fatigue = Math.max(0, Math.min(1, this.fatigue));
    this.energy = Math.max(0, Math.min(this.maxEnergy, this.energy));
    if (this.fatigue >= 0.95 && W.hud && W.hud.noticeT <= 0 && Math.random() < dt * 0.2) W.hud.notice('Agotada: tu cuerpo apenas responde. Reposa (Z), mejor en la cámara de reposo.', 2.5);
    // exploración: celdas de 8 mm visitadas por primera vez en esta vida
    const ck = `${Math.floor(this.pos.x / 8)},${Math.floor(this.pos.y / 8)},${Math.floor(this.pos.z / 8)}`;
    if (!this.visited.has(ck)) { this.visited.add(ck); if (this.visited.size > 1) { this.gainXp('explore', 0.4); this.life.cells++; } }
    // vejez
    if (this.age > this.lifespan) { this.die('vejez'); return; }

    // modelo
    const m = this.model.root;
    m.position.copy(this.walker.pos);
    m.quaternion.slerp(this.walker.quat, Math.min(1, dt * 22));
    // la cabeza sigue la dirección de la mirada (cámara) o el objeto al alcance
    const tgt = this.context && (this.context.intruder ? { pos: this.context.intruder.closest } : (this.context.item || this.context.ant || this.context.spring || this.context.mite));
    if (tgt && !this.carrying) this.lookPoint.copy(tgt.pos);
    else this.lookPoint.copy(rig.camera.position).addScaledVector(rig.lookDir(), rig.firstPerson ? 12 : 12 + rig.curDist);
    const mand = this.mandibleEvent || (this.context && this.context.e && !this.carrying && (this.context.item || this.context.spring) ? 'open' : null);
    this.mandibleEvent = null;
    this.model.update(dt, {
      speed: this.walker.speed, carrying: !!this.carrying, laying: this.laying || this.marking, sensing: this.sensing, antennate: this.antennate,
      look: this.lookPoint, mandible: mand, contacts: this.perception.contactAmt,
      ik: { grid: W.grid, up: this.walker.up, vel: this.velocity, attached: this.walker.attached },
    });
    this.perception.update(dt, this);
    this.antennate = false;
    if (this.carrying) this.carrying.followGrip(m.localToWorld(this.model.gripLocal.clone()), m.quaternion);
  }

  serialize() {
    const p = this.pos, f = this.walker.forward, u = this.walker.up;
    return { p: [p.x, p.y, p.z].map(v => +v.toFixed(2)), f: [f.x, f.y, f.z].map(v => +v.toFixed(3)), u: [u.x, u.y, u.z].map(v => +v.toFixed(3)), hunger: +this.hunger.toFixed(3), crop: +this.crop.toFixed(3), health: +this.health.toFixed(3), generation: this.generation, carrying: this.carrying ? this.carrying.id : null, age: Math.round(this.age), distance: Math.round(this.distance), water: +this.water.toFixed(3),
      energy: +this.energy.toFixed(3), fatigue: +this.fatigue.toFixed(3), lifespan: this.lifespan, xp: this.xp, visited: [...this.visited].slice(-3000), life: this.life };
  }
}

function fmtMg(v) { return v < 1 ? `${v.toFixed(2).replace('.', ',')} mg` : `${v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} mg`; }

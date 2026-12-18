// Colonia: reina, ciclo de la cría, estímulos colectivos y población.
//
// Biología real: desarrollo holometábolo (huevo → larva → pupa → adulta); las larvas
// dependen de las nodrizas para alimentarse; la reina es alimentada por las obreras.
// Simplificación jugable: tiempos de desarrollo comprimidos (minutos en lugar de semanas)
// y valores de hambre lineales.

import * as THREE from 'three';
import { Item } from './items.js';
import { AntAgent } from '../ai/antAgent.js';
import { LIFESPAN, randomLifespan } from './lifecycle.js';

export const DEV_TIME = { egg: 70, larva: 150, pupa: 100 }; // segundos de juego
export const MAX_WORKERS = 30; // límites mínimos; desde 0.3 escalan con la población inicial
export const MAX_BROOD = 20;
export const POP_MIN = 5, POP_MAX = 120, POP_DEFAULT = 20;
export const WORKER_CAP = 160; // 0.6: tope técnico (rendimiento); por debajo, la población la regulan los recursos y el espacio

export class Colony {
  constructor(world) {
    this.world = world;
    this.queen = null;
    this.layTimer = 30;
    this.stimuli = { dig: 0, carrySoil: 0, forage: 0, nurse: 0, feedQueen: 0, clean: 0, removeWaste: 0, feedNestmate: 0, defend: 0, patrol: 0.3, rest: 0.35 };
    this.stimT = 0;
    this.stats = {};
    this.counters = { encounters: 0, trophallaxis: 0, waste: 0, intruders: 0, intrudersKilled: 0, dugByAnts: 0, pelletsOut: 0, cannibal: 0, rescued: 0, broodMoved: 0, pelletsLeft: 0 };
    this.famineT = 30;
    this.layInfo = { rate: 1, why: '' };
    this.setPopulation(14);
  }

  setPopulation(n) {
    this.pop = Math.max(POP_MIN, Math.min(POP_MAX, Math.round(n)));
    this.maxWorkers = Math.min(WORKER_CAP, Math.max(MAX_WORKERS, Math.ceil(this.pop * 2)));
    this.maxBrood = Math.max(MAX_BROOD, Math.ceil(this.pop * 0.9));
  }

  // Estado inicial de una colonia nueva
  populate(nWorkers = 14) {
    const W = this.world, nav = W.nav;
    this.setPopulation(nWorkers);
    const k = Math.max(1, nWorkers / 14); // la cría y la despensa inicial crecen con la población
    this.queen = W.addAnt(nav.randomPointIn('queen', W.rnd), { caste: 'queen', hunger: 0.2 });
    this.queen.hunger = 0.2;
    for (let i = 0; i < nWorkers; i++) {
      const ids = ['rest', 'brood1', 'brood2', 'storage', 'ante', 'queen', 'midden'];
      // 0.6: edades repartidas a lo largo de la vida (las mayores morirán antes de vejez)
      const ls = randomLifespan(W.rnd);
      W.addAnt(nav.randomPointIn(ids[i % ids.length], W.rnd), { age: 200 + W.rnd() * ls * 0.75, lifespan: ls });
    }
    const brood = [['egg', 'brood1'], ['egg', 'brood1'], ['egg', 'brood2'], ['larva', 'brood1'], ['larva', 'brood1'], ['larva', 'brood2'], ['larva', 'brood2'], ['pupa', 'brood2'], ['pupa', 'brood2']];
    const nb = Math.min(this.maxBrood - 2, Math.round(brood.length * k));
    for (let i = 0; i < nb; i++) { const [t, c] = brood[i % brood.length]; W.addItem(t, nav.randomPointIn(c, W.rnd).add(new THREE.Vector3(0, 1, 0)), { age: W.rnd() * DEV_TIME[t] * 0.6, hunger: W.rnd() * 0.5 }); }
    for (let i = 0; i < Math.round(5 * k); i++) W.addItem(W.rnd() < 0.7 ? 'seed' : 'insect', nav.randomPointIn('storage', W.rnd).add(new THREE.Vector3(0, 1, 0)));
    for (let i = 0; i < 2; i++) W.addItem('seed', nav.randomPointIn('ante', W.rnd).add(new THREE.Vector3(0, 1, 0)));
    W.addItem('husk', nav.randomPointIn('storage', W.rnd).add(new THREE.Vector3(0, 1, 0)));
  }

  // 0.7: cámaras de cría dinámicas (las construidas por la colonia cuentan) y sin las anegadas
  broodChambers() {
    const L = this.world.layout.chambers;
    let ids = L.filter(c => c.type === 'brood' && !c.flooded).map(c => c.id);
    if (!ids.length) ids = L.filter(c => (c.type === 'brood' || c.type === 'rest' || c.type === 'queen') && !c.flooded).map(c => c.id);
    return ids.length ? ids : ['brood1'];
  }
  broodCounts() {
    const ids = this.broodChambers(), n = {};
    for (const id of ids) n[id] = 0;
    for (const it of this.world.items) {
      if (it.category !== 'brood' || it.removed || it.carriedBy) continue;
      const id = this.world.nav.locate(it.pos).chamber?.id;
      if (id in n) n[id]++;
    }
    return n;
  }
  broodChamberFor() {
    // cámara de cría con menos cría por volumen (reparto simple)
    const n = this.broodCounts(), L = this.world.layout.byId;
    let best = null, bc = Infinity;
    for (const id in n) { const c = L[id], v = n[id] / (c.rx * c.rz); if (v < bc) { bc = v; best = id; } }
    return best || 'brood1';
  }
  busiestBroodChamber() {
    const n = this.broodCounts();
    let best = null, bc = -1;
    for (const id in n) if (n[id] > bc) { bc = n[id]; best = id; }
    return best || 'brood1';
  }
  // diferencia grande de ocupación entre cámaras de cría → trasladar parte de la cría
  broodImbalance() {
    const n = this.broodCounts(), ids = Object.keys(n);
    if (ids.length < 2) return null;
    ids.sort((a, b) => n[b] - n[a]);
    const from = ids[0], to = ids[ids.length - 1];
    return n[from] - n[to] >= 6 ? { from, to } : null;
  }
  // 0.7: despensa más cercana no anegada (las construidas cuentan). 'eat' prefiere la que tenga alimento.
  storageFor(pos, mode = 'store') {
    const W = this.world;
    const list = W.layout.chambers.filter(c => c.type === 'storage' && !c.flooded);
    // sin despensa utilizable, el alimento se guarda provisionalmente en otra cámara seca
    this.tempStore = list.length ? null : (W.layout.chambers.find(c => c.type === 'rest' && !c.flooded)?.id || 'ante');
    if (!list.length) return W.layout.byId.storage && !W.layout.byId.storage.flooded ? 'storage' : (W.layout.chambers.find(c => c.type === 'rest' && !c.flooded)?.id || 'ante');
    if (list.length === 1) return list[0].id;
    let best = list[0].id, bs = Infinity;
    for (const c of list) {
      let s = Math.hypot(c.center.x - pos.x, c.center.y - pos.y, c.center.z - pos.z);
      if (mode === 'eat') { let f = 0; for (const it of W.items) if (it.category === 'food' && !it.removed && !it.carriedBy && W.nav.locate(it.pos).chamber === c) f++; if (!f) s += 200; }
      else { let f = 0; for (const it of W.items) if (it.category === 'food' && !it.removed && !it.carriedBy && W.nav.locate(it.pos).chamber === c) f++; s += f * 3; }
      if (s < bs) { bs = s; best = c.id; }
    }
    return best;
  }

  update(dt) {
    const W = this.world;
    // reina
    const q = this.queen;
    if (q && !q.dead) {
      q.hunger = Math.min(1, q.hunger + dt / 160);
      this.layTimer -= dt;
      const brood = W.items.filter(i => i.category === 'brood' && !i.removed).length;
      if (this.layTimer <= 0) {
        // 0.6: la puesta depende de lo bien alimentada que esté la reina, de las reservas,
        // de la temperatura de su cámara y del espacio disponible (densidad del nido)
        const st = this.stats || {};
        const kPop = Math.max(1, (this.pop || 14) / 14);
        const fStore = 0.4 + 0.6 * Math.min(1, (st.stored || 0) / (3 * kPop));
        const T = W.env.temperature(q.pos);
        const fTemp = T < 14 ? 0.3 : T < 18 ? 0.7 : 1;
        const occ = W.excavation ? W.excavation.occupancy() : 0.5;
        const fSpace = occ > 1 ? 1 / (occ * occ) : 1;
        const fFed = q.hunger < 0.3 ? 1.2 : 1;
        const rate = fStore * fTemp * fSpace * fFed;
        this.layInfo = { rate, why: fStore < 0.6 ? 'pocas reservas' : fTemp < 1 ? 'frío en la cámara de la reina' : fSpace < 0.8 ? 'nido abarrotado' : '' };
        this.layTimer = (45 + W.rnd() * 20) * Math.max(0.35, 14 / Math.max(14, this.pop)) / Math.max(0.15, rate); // colonias mayores: reina más prolífica (simplificación)
        if (q.hunger < 0.7 && brood < this.maxBrood) {
          const back = q.pos.clone().addScaledVector(q.walker.forward, -3.5).addScaledVector(q.walker.up, 0.5);
          W.addItem('egg', back);
          W.log('La reina ha puesto un huevo.');
          if (W.chronicle) W.chronicle.totals.eggs++;
        }
      }
    }
    // cría
    for (const it of W.items) {
      if (it.removed || it.category !== 'brood') continue;
      if (it.type === 'larva') {
        it.hunger = Math.min(1, it.hunger + dt / 110);
        if (it.hunger >= 1) {
          it.starve += dt;
          if (it.starve > 50) { it.setType('corpse'); it.food = 0; W.log('Una larva ha muerto de hambre.'); W.chronicle?.death('larva sin alimentar'); W.chronicle?.add('Una larva muere de hambre: no hubo nodrizas o alimento suficiente.', 'death'); continue; }
        } else it.starve = 0;
        if (it.hunger < 0.75) it.age += dt * W.env.broodRate(it.pos);
      } else it.age += dt * W.env.broodRate(it.pos);
      if (it.age >= DEV_TIME[it.type]) {
        if (it.type === 'egg') { it.age = 0; it.hunger = 0.4; it.setType('larva'); }
        else if (it.type === 'larva') { it.age = 0; it.setType('pupa'); }
        else if (it.type === 'pupa') this.eclose(it);
      }
    }
    // 0.6: hambruna: sin reservas y con las obreras hambrientas, las nodrizas se comen huevos
    // (canibalismo de la cría, documentado en muchas especies como reciclaje de nutrientes)
    this.famineT -= dt;
    if (this.famineT <= 0) {
      this.famineT = 30;
      const st = this.stats || {};
      if ((st.stored || 0) < 0.3 && (st.meanHunger || 0) > 0.65) {
        const egg = W.items.find(i => !i.removed && !i.carriedBy && i.type === 'egg');
        if (egg) {
          for (const a of W.ants) if (!a.dead && a.caste === 'worker' && a.pos.distanceTo(egg.pos) < 25) a.hunger = Math.max(0, a.hunger - 0.25);
          egg.remove();
          this.counters.cannibal++;
          W.log('Hambruna: las nodrizas se comen un huevo para sobrevivir.');
          W.chronicle?.add('Hambruna: sin reservas en la despensa, las nodrizas se comen un huevo.', 'famine');
        }
      }
    }
    // estímulos colectivos (cada segundo) y olor de la cría (reconocimiento y orientación)
    this.stimT -= dt;
    if (this.stimT <= 0) {
      this.stimT = 1; this.computeStimuli(); this.settleMound(1);
      for (const it of W.items) if (!it.removed && !it.carriedBy && it.category === 'brood') W.field.deposit('nest', it.pos, 0.4);
    }
  }

  eclose(pupa) {
    const W = this.world;
    if (W.player && W.player.awaitingRebirth && W.player.waitPupa) {
      W.player.rebirth(pupa.pos.clone());
      pupa.remove();
      W.log('Emerges de tu capullo como una obrera nueva.');
      if (W.chronicle) { W.chronicle.totals.born++; W.chronicle.add(`Tu vida nº ${W.player.generation} empieza: emerges de un capullo.`, 'player'); }
      return;
    }
    if (W.ants.filter(a => !a.dead && a.caste === 'worker').length >= this.maxWorkers) { pupa.age = DEV_TIME.pupa * 0.8; return; }
    const a = W.addAnt(pupa.pos.clone().addScaledVector(pupa.body.normal, 0.6), { age: 0, hunger: 0.4, crop: 0, lifespan: randomLifespan(W.rnd) });
    pupa.remove();
    W.log('Una nueva obrera ha emergido de su capullo.');
    if (W.chronicle) { W.chronicle.totals.born++; W.chronicle.add(`Nace la obrera nº ${a.id}.`, 'birth'); }
  }

  computeStimuli() {
    const W = this.world, nav = W.nav;
    let soil = 0, starving = 0, husks = 0, waste = 0, loose = 0, refuse = 0, larvaeH = 0, larvae = 0, misplaced = 0, stored = 0, eggs = 0, pupae = 0, food = 0;
    for (const it of W.items) {
      if (it.removed) continue;
      const ch = it.carriedBy ? null : nav.locate(it.pos).chamber;
      if (it.category === 'food') {
        food += it.food;
        if (ch && ch.type === 'storage') stored += it.food; else if (!it.carriedBy) loose++;
      } else if (it.category === 'soil') {
        if (!it.carriedBy && !nav.isOutdoor(it.pos)) soil++;
      } else if (it.category === 'refuse') {
        // 0.5: los desechos que quedan fuera del nido no se recogen (ya están fuera)
        if (!it.carriedBy && !(ch && ch.id === 'midden') && !nav.isOutdoor(it.pos)) {
          refuse++;
          if (it.type === 'husk' && ch) husks++; else waste++;
        }
      }
      else if (it.category === 'brood') {
        if (it.type === 'larva') { larvae++; larvaeH += it.hunger; if (it.hunger > 0.75) starving++; }
        if (it.type === 'egg') eggs++;
        if (it.type === 'pupa') pupae++;
        if (!it.carriedBy && !(ch && (ch.type === 'brood' || ch.type === 'queen'))) misplaced++;
      }
    }
    const s = this.stimuli;
    // la colonia no «sabe» dónde hay comida suelta: el estímulo de forrajeo es la escasez en la despensa
    // y, en parte, el alimento suelto (que se huele y se comunica en encuentros)
    const k = Math.max(1, (this.pop || 14) / 14);
    s.forage = Math.min(1, loose / (4 * k) * 0.6 + Math.max(0, 1 - stored / (6 * k)) * 0.6);
    s.nurse = Math.min(1, Math.max(larvae ? larvaeH / larvae * 1.3 + starving / larvae : 0, misplaced ? 0.8 : 0));
    s.feedQueen = this.queen && !this.queen.dead ? this.queen.hunger : 0;
    s.clean = Math.min(1, husks / 3);
    s.removeWaste = Math.min(1, waste / 2);
    // 0.6: construcción: bolitas sueltas dentro del nido y densidad (espacio por obrera)
    s.carrySoil = Math.min(1, soil / 3);
    const occ = W.excavation ? W.excavation.occupancy() : 0;
    s.dig = Math.max(0, Math.min(1, (occ - 0.8) / 0.5));
    // 0.7: obras abiertas (necesidades colectivas → crecimiento del nido; derrumbes → reparación urgente)
    // 0.8: con hambre en la colonia, las obras nuevas pasan a segundo plano (las reparaciones no)
    // 0.8.1: el hambre colectiva se mide con las reservas y el hambre real de las obreras. Antes se derivaba del
    // estímulo de forrajeo, que sube con el alimento suelto (también el del prado): con comida tirada fuera la
    // colonia figuraba «hambrienta» aun con la despensa llena y no empezaba cámaras nuevas; con la despensa
    // vacía y nada suelto, apenas contaba (0,25).
    const reserveLack = Math.max(0, 1 - stored / (6 * k));
    const mh = this.stats && this.stats.meanHunger != null ? this.stats.meanHunger : 0;
    const famine = Math.max(0, Math.min(1, Math.max((reserveLack - 0.5) / 0.4, (mh - 0.45) / 0.35)));
    s.dig *= 1 - 0.5 * famine;
    if (W.arch) for (const p of W.arch.projects) s.dig = Math.max(s.dig, p.kind === 'repair' ? 0.9 : 0.6 * (1 - 0.7 * famine));
    this.famine = famine;
    let workers = 0, hungry = 0, hsum = 0, esum = 0, asum = 0;
    const roles = {};
    for (const a of W.ants) {
      if (a.dead || a.caste !== 'worker') continue;
      workers++; hsum += a.hunger; esum += a.energy; asum += a.alert;
      if (a.hunger > 0.5) hungry++;
      roles[a.role] = (roles[a.role] || 0) + 1;
    }
    // compañeras con hambre lejos de la despensa: estímulo para repartir alimento
    s.feedNestmate = workers ? Math.min(1, hungry / Math.max(2, workers * 0.25)) : 0;
    const intr = W.eco?.intruder;
    s.defend = intr && !intr.dead && !intr.fled ? 0.8 : 0;
    this.stats = { workers, eggs, larvae, pupae, stored, loose, refuse, queenHunger: s.feedQueen, larvaeHunger: larvae ? larvaeH / larvae : 0,
      meanHunger: workers ? hsum / workers : 0, meanEnergy: workers ? esum / workers : 0, meanAlert: workers ? asum / workers : 0, roles, husks, waste, soil, occupancy: occ };
  }

  // 0.6: las bolitas de tierra que quedan fuera se integran en el montículo de la entrada
  settleMound(dt) {
    const W = this.world;
    for (const it of W.items) {
      if (it.removed || it.carriedBy || it.type !== 'pellet' || !W.nav.isOutdoor(it.pos)) continue;
      it.outT = (it.outT || 0) + dt;
      if (it.outT > 60) { it.remove(); if (W.excavation) W.excavation.mound++; }
    }
  }

  serialize() { return { layTimer: this.layTimer, pop: this.pop, counters: this.counters }; }
  load(d) {
    if (!d) return;
    if (typeof d.layTimer === 'number') this.layTimer = d.layTimer;
    if (typeof d.pop === 'number') this.setPopulation(d.pop);
    if (d.counters) Object.assign(this.counters, d.counters);
  }
}

export { AntAgent };

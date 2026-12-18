// UNDERCOLONY 0.8 — «The Living Ecosystem»
// Director ecológico: estaciones, sequías, escasez, recursos que aparecen y se agotan,
// colonia rival con población propia (incursiones), invasiones de depredadores,
// obstáculos naturales y alteraciones humanas. No hay misiones: cada acontecimiento
// nace del estado del mundo (estación, lluvia acumulada, hambre de la colonia rival…)
// y actúa sobre los sistemas existentes (clima, suelo, agua del nido, navegación,
// obras de la colonia, alimento, criaturas), de modo que sus consecuencias se encadenan.
//
// Simplificaciones (ver docs/BIOLOGIA.md): una estación dura 2 días de juego (40 min
// reales); las cifras de temperatura y productividad son orientativas, no mediciones.
import * as THREE from 'three';
import { DAY_SECONDS } from './weather.js';
import { colonyName } from '../colony/chronicle.js';

export const SEASON_DAYS = 2;
export const SEASONS = [
  { id: 'spring', name: 'Primavera', temp: 0, rain: 0.5, seed: 1.0, insect: 1.0, plants: 1.15, pred: 1.0, rival: 1.0, beetles: 1, caterpillars: 2 },
  { id: 'summer', name: 'Verano', temp: 5, rain: 0.28, seed: 1.2, insect: 1.4, plants: 1.0, pred: 1.35, rival: 1.25, beetles: 2, caterpillars: 2 },
  { id: 'autumn', name: 'Otoño', temp: -2.5, rain: 0.6, seed: 1.5, insect: 0.75, plants: 0.65, pred: 0.85, rival: 1.0, beetles: 2, caterpillars: 0 },
  { id: 'winter', name: 'Invierno', temp: -8, rain: 0.45, seed: 0.3, insect: 0.25, plants: 0.2, pred: 0.35, rival: 0.45, beetles: 0, caterpillars: 0 },
];
const NUM = ['temp', 'rain', 'seed', 'insect', 'plants', 'pred', 'rival'];
// pérdida de alimento a la intemperie (unidades de alimento por segundo): se pudre o se seca
const DECAY = { seed: 0.00006, insect: 0.0005, pulp: 0.0012, fruit: 0.0007, carcass: 0.00035, crumb: 0.0004, springtail: 0.0008, mite: 0.0008, rivalAnt: 0.0005, spider: 0.0003, caterpillar: 0.0003 };

const smooth01 = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export class Ecology {
  constructor(W) {
    this.W = W;
    this.dryness = 0;                 // 0 normal … 1 sequía plena
    this.drought = null;              // { until, started }
    this.blight = null;               // { until } semillas podridas por hongos (escasez)
    this.lastRainT = 0;               // segundo de juego en que llovió por última vez
    this.rainAcc = 0;                 // lluvia intensa acumulada (para el barro en la boca)
    this.patches = [];                // recursos que han aparecido { id, kind, name, x, z, until, items:[ids] }
    this.invasion = null;             // { until, spiders:[...] }
    this.raid = null;                 // { until, n }
    this.cool = { drought: 600, blight: 900, patch: 120, invasion: 700, raid: 500, mud: 300, foot: 500, crumbs: 400, water: 700 };
    this.step = null;                 // pisada humana en curso { x, z, t, rot }
    this.footprints = [];             // huellas visibles { x, z, rot, until, mesh }
    this.counters = { steps: 0, crushed: 0, crumbs: 0, waterings: 0, droughts: 0, blights: 0, patches: 0, invasions: 0, raids: 0, raidStolen: 0, mud: 0, rotted: 0, spoiledStore: 0, relocations: 0 };
    this.rival = { name: colonyName((W.seed || 1) * 7 + 3), pop: 32, food: 8, alive: true, killedSeen: 0, stolenSeen: 0, refoundAt: 0, birthT: 0 };
    this.checkT = 6; this.decayT = 2; this.rivalT = 5;
    this.applyParams(this.seasonParams());
    this.group = new THREE.Group(); this.group.name = 'ecology';
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
    this.printMat = new THREE.MeshStandardMaterial({ color: 0x2a1d12, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.footGeo = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(this.footGeo, this.shadowMat); this.shadow.visible = false; this.shadow.renderOrder = 3;
    this.group.add(this.shadow);
  }

  // ---------- tiempo y estación ----------
  get gameT() { const Wx = this.W.weather; return Wx ? (Wx.day - 1) * DAY_SECONDS + Wx.tod / 24 * DAY_SECONDS : this.W.time; }
  get seasonPos() { const Wx = this.W.weather; const d = Wx ? (Wx.day - 1) + Wx.tod / 24 : 0; return d / SEASON_DAYS; }
  get season() { return SEASONS[Math.floor(this.seasonPos) % 4]; }
  get seasonDay() { const Wx = this.W.weather; return Wx ? ((Wx.day - 1) % SEASON_DAYS) + 1 : 1; }
  // parámetros de la estación con transición suave durante el último 30 % de cada una
  seasonParams() {
    const sp = this.seasonPos, i = Math.floor(sp) % 4, f = sp - Math.floor(sp);
    const a = SEASONS[i], b = SEASONS[(i + 1) % 4], k = smooth01((f - 0.7) / 0.3);
    const o = {};
    for (const n of NUM) o[n] = a[n] + (b[n] - a[n]) * k;
    o.beetles = a.beetles; o.caterpillars = a.caterpillars;
    return o;
  }
  applyParams(p) {
    const dry = this.dryness;
    this.tempOffset = p.temp + dry * 2.5;
    this.rainChance = this.drought ? 0.03 : p.rain;
    this.plantVigor = Math.max(0.05, p.plants * (1 - 0.7 * dry));
    this.seedMul = Math.max(0.05, p.seed * (1 - 0.5 * dry) * (this.blight ? 0.35 : 1));
    this.insectMul = Math.max(0.05, p.insect * (1 - 0.4 * dry));
    this.predMul = p.pred;
    this.rivalMul = p.rival;
    this.availability = Math.min(1.5, (this.seedMul * 0.6 + this.insectMul * 0.4));
    this.params = p;
  }
  get scarcity() { return this.availability < 0.55; }

  // ---------- bucle ----------
  update(dt) {
    const W = this.W, Wx = W.weather;
    if (!Wx) return;
    const now = this.gameT;
    const prevSeason = this.lastSeason;
    const s = this.season;
    if (prevSeason && prevSeason !== s.id) this.onSeason(s);
    this.lastSeason = s.id;
    // lluvia, sequía y sequedad
    if (Wx.rain > 0.15) this.lastRainT = now;
    this.rainAcc = Wx.rain > 0.55 ? this.rainAcc + dt * Wx.rain : Math.max(0, this.rainAcc - dt * 0.2);
    const target = this.drought ? 1 : 0;
    this.dryness += (target - this.dryness) * Math.min(1, dt / (DAY_SECONDS * (target ? 0.45 : 0.3)));
    if (Wx.rain > 0.3) this.dryness = Math.max(0, this.dryness - dt * 0.004);
    if (this.drought && (now > this.drought.until || Wx.rain > 0.4)) this.endDrought(Wx.rain > 0.4 ? 'llueve por fin' : 'vuelve el tiempo húmedo');
    if (this.blight && now > this.blight.until) { this.blight = null; W.chronicle?.add('Las semillas del prado vuelven a madurar sanas.', 'eco'); }
    this.applyParams(this.seasonParams());
    const sc = this.scarcity;
    if (sc !== this.wasScarce && this.wasScarce !== undefined) W.chronicle?.add(sc ? 'Escasea el alimento en el prado: llegan pocas semillas e insectos nuevos.' : 'El alimento vuelve a abundar en el prado.', 'eco');
    this.wasScarce = sc;
    // las flores rehacen el néctar según el vigor de las plantas
    if (W.surface) for (const o of W.surface.objects) if (o.kind === 'flower' && o.nectar != null && o.nectar < 1) o.nectar = Math.min(1, o.nectar + dt * 0.0025 * this.plantVigor);
    // alimento a la intemperie: se pudre o se seca y acaba desapareciendo
    this.decayT -= dt;
    if (this.decayT <= 0) { const k = 2 - this.decayT; this.decayT = 2; this.decay(k); }
    this.rivalT -= dt;
    if (this.rivalT <= 0) { const k = 5 - this.rivalT; this.rivalT = 5; this.updateRival(k); }
    this.updateStep(dt);
    this.updateFootprints(now);
    if (this.invasion && now > this.invasion.until) this.endInvasion();
    if (this.raid && now > this.raid.until) { this.raid = null; }
    for (const k in this.cool) this.cool[k] -= dt;
    this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 20; this.rollEvents(now); }
  }

  onSeason(s) {
    const W = this.W;
    const txt = {
      spring: 'Llega la primavera: el suelo se templa, las plantas rebrotan y vuelven los insectos.',
      summer: 'Llega el verano: calor, más insectos y presas, y menos lluvia.',
      autumn: 'Llega el otoño: las plantas sueltan semillas, los insectos escasean y vuelven las lluvias.',
      winter: 'Llega el invierno: frío, casi nada que recolectar fuera; la colonia vive de sus reservas.',
    }[s.id];
    W.chronicle?.add(txt, 'season');
    W.log(`${s.name}.`);
    W.hud?.notice(txt, 4);
  }

  // ---------- acontecimientos (dependen del estado, no de un guion) ----------
  rollEvents(now) {
    const W = this.W, Wx = W.weather, s = this.season, R = Math.random;
    const daysDry = (now - this.lastRainT) / DAY_SECONDS;
    // sequía: más probable en verano y tras muchos días sin lluvia
    if (!this.drought && this.cool.drought <= 0 && daysDry > 0.8) {
      const p = (s.id === 'summer' ? 0.08 : s.id === 'winter' ? 0.005 : 0.025) * Math.min(2, daysDry);
      if (R() < p) this.startDrought();
    }
    // plaga de hongos en las semillas: con humedad alta en otoño o primavera (escasez)
    if (!this.blight && this.cool.blight <= 0 && Wx.wet > 0.6 && (s.id === 'autumn' || s.id === 'spring') && R() < 0.03) this.startBlight();
    // recursos que aparecen
    if (this.cool.patch <= 0 && this.patches.length < 3 && R() < 0.12 * Math.max(0.2, this.availability)) this.spawnPatch();
    // invasión de depredadores: cuando hay muchas presas fuera y la estación lo favorece
    if (!this.invasion && this.cool.invasion <= 0) {
      const outside = W.ants.filter(a => !a.dead && W.nav.isOutdoor(a.pos)).length;
      if (R() < 0.02 * this.predMul * Math.min(2.5, outside / 8)) this.startInvasion();
    }
    // incursión de la colonia rival: si es grande y está hambrienta (o en verano)
    const rv = this.rival;
    if (rv.alive && !this.raid && this.cool.raid <= 0 && rv.pop >= 26 && (rv.food < rv.pop * 0.2 || s.id === 'summer') && R() < 0.08 * this.rivalMul) this.startRaid();
    // barro arrastrado por la lluvia intensa que tapa la boca del nido
    if (this.cool.mud <= 0 && this.rainAcc > 45 && R() < 0.35) this.mudPlug();
    // personas: pisada, migas, riego
    const day = Wx.daylight > 0.4, warm = s.id !== 'winter';
    if (day && warm && !this.step && this.cool.foot <= 0 && R() < 0.015) this.startStep();
    if (day && warm && this.cool.crumbs <= 0 && R() < 0.025) this.dropCrumbs();
    if (day && this.cool.water <= 0 && (this.drought || (s.id === 'summer' && daysDry > 0.6)) && R() < 0.05) this.waterGarden();
  }

  startDrought() {
    const W = this.W;
    this.drought = { started: this.gameT, until: this.gameT + DAY_SECONDS * (1.2 + Math.random() * 0.9) };
    this.cool.drought = DAY_SECONDS * 3; this.counters.droughts++;
    if (W.weather.state === 'rain') { W.weather.state = 'clear'; W.weather.stateT = 300; }
    W.chronicle?.add('Comienza una sequía: días sin lluvia, el suelo se seca y los charcos desaparecen.', 'eco');
    W.log('Sequía.');
  }
  endDrought(why) {
    const W = this.W;
    if (!this.drought) return;
    W.chronicle?.add(`Termina la sequía: ${why}.`, 'eco');
    this.drought = null;
  }
  startBlight() {
    const W = this.W;
    this.blight = { until: this.gameT + DAY_SECONDS * (0.8 + Math.random() * 0.6) };
    this.cool.blight = DAY_SECONDS * 3; this.counters.blights++;
    // hongos: parte de las semillas sueltas del prado se pudren
    let n = 0;
    for (const it of W.items) if (!it.removed && !it.carriedBy && it.type === 'seed' && W.nav.isOutdoor(it.pos) && Math.random() < 0.6) { it.remove(); n++; }
    W.chronicle?.add(`Con la humedad, un hongo pudre las semillas del prado (${n} perdidas). Escasea el alimento.`, 'eco');
  }

  // ---------- recursos que aparecen y se agotan ----------
  spawnPatch(kind) {
    const W = this.W, S = W.surface, E = W.eco, s = this.season;
    if (!S || !E) return null;
    if (!kind) {
      const opts = [];
      if (s.id !== 'winter') opts.push(['swarm', this.insectMul]);
      if (s.id === 'summer' || s.id === 'autumn') opts.push(['fruit', 1]);
      if (s.id === 'autumn' || s.id === 'summer') opts.push(['seedrain', this.seedMul]);
      if (!opts.length) return null;
      let sum = 0; for (const o of opts) sum += o[1];
      let r = Math.random() * sum; kind = opts[0][0];
      for (const o of opts) { r -= o[1]; if (r <= 0) { kind = o[0]; break; } }
    }
    let c;
    if (kind === 'seedrain') {
      const fl = S.objects.filter(o => o.kind === 'flower' || o.kind === 'tuft');
      const o = fl[Math.floor(Math.random() * fl.length)];
      c = new THREE.Vector3(o.x, 0, o.z);
    } else c = E.outdoorSpot(25);
    const items = [];
    const put = (type, r, extra) => { const a = Math.random() * 6.28, d = Math.random() * r; const x = Math.max(-118, Math.min(118, c.x + Math.cos(a) * d)), z = Math.max(-118, Math.min(118, c.z + Math.sin(a) * d)); const it = W.addItem(type, new THREE.Vector3(x, S.height(x, z) + 3, z), extra); items.push(it.id); return it; };
    let name;
    if (kind === 'swarm') { name = 'insectos muertos tras un enjambre'; for (let i = 0; i < 6 + Math.floor(Math.random() * 5); i++) put('insect', 9); }
    else if (kind === 'fruit') { name = 'bayas caídas'; for (let i = 0; i < 2; i++) put('fruit', 6); }
    else if (kind === 'seedrain') { name = 'semillas que suelta una planta madura'; for (let i = 0; i < 8 + Math.floor(Math.random() * 6); i++) put('seed', 8); }
    else if (kind === 'crumbs') { name = 'migas de pan'; for (let i = 0; i < 7 + Math.floor(Math.random() * 6); i++) put('crumb', 10); }
    const p = { id: (this.patchId = (this.patchId || 0) + 1), kind, name, x: +c.x.toFixed(1), z: +c.z.toFixed(1), items, t: this.gameT };
    this.patches.push(p);
    this.cool.patch = 240 + Math.random() * 240; this.counters.patches++;
    W.chronicle?.add(`Aparece un recurso en el prado: ${name}.`, 'eco');
    return p;
  }
  decay(k) {
    const W = this.W, S = W.surface;
    if (!S) return;
    const Wx = W.weather, heat = Math.max(0, (Wx.airTemp() - 12) / 12), wet = Wx.wet;
    let gone = 0;
    for (const it of W.items) {
      if (it.removed || it.carriedBy || it.category !== 'food') continue;
      const out = W.nav.isOutdoor(it.pos);
      let r = DECAY[it.type] || 0.0003;
      if (out) r *= (0.6 + heat) * (1 + wet * 1.2);
      else {
        // dentro del nido: sólo lo sumergido se estropea deprisa; las reservas secas duran mucho
        if (!it.submerged) continue;
        r = 0.006;
      }
      it.food -= r * k * (it.info.food || 1);
      if (it.food <= 0.04) {
        if (out) { it.remove(); gone++; }
        else { it.setType('husk'); it.food = 0; this.counters.spoiledStore++; if (!this.spoilNoteT || this.gameT - this.spoilNoteT > 300) { this.spoilNoteT = this.gameT; W.chronicle?.add('El agua pudre parte de las reservas de la despensa.', 'flood'); W.log('El agua pudre parte de las reservas.'); } }
      }
    }
    this.counters.rotted += gone;
    // recursos agotados o podridos
    const alive = new Set(W.items.filter(i => !i.removed).map(i => i.id));
    for (const p of this.patches) p.items = p.items.filter(id => alive.has(id));
    const done = this.patches.filter(p => !p.items.length);
    for (const p of done) W.chronicle?.add(`Se acaba el recurso del prado (${p.name}).`, 'eco');
    this.patches = this.patches.filter(p => p.items.length);
  }

  // ---------- colonia rival ----------
  rivalCap() { const rv = this.rival; if (!rv.alive) return 0; return Math.max(0, Math.min(8, Math.round(rv.pop / 7 * this.rivalMul))); }
  updateRival(k) {
    const W = this.W, rv = this.rival, c = W.colony.counters;
    const killed = c.rivalsKilled || 0, stolen = c.stolen || 0;
    if (!rv.alive) {
      if (this.gameT > rv.refoundAt && this.season.id !== 'winter') {
        Object.assign(rv, { alive: true, pop: 6, food: 4, name: colonyName(Math.floor(Math.random() * 1e6)) });
        W.chronicle?.add(`Una reina joven funda una colonia nueva en el nido abandonado: ${rv.name}.`, 'eco');
      }
      rv.killedSeen = killed; rv.stolenSeen = stolen;
      return;
    }
    // bajas y botín observados en el prado
    rv.pop = Math.max(0, rv.pop - (killed - rv.killedSeen));
    rv.food += (stolen - rv.stolenSeen) * 1.2;
    rv.killedSeen = killed; rv.stolenSeen = stolen;
    // forrajeo propio (fuera de la vista), consumo y crecimiento
    rv.food += this.availability * rv.pop * 0.0009 * k * this.rivalMul;
    rv.food -= rv.pop * 0.0007 * k * (this.season.id === 'winter' ? 0.35 : 1);
    rv.birthT += k;
    if (rv.birthT > 60) {
      rv.birthT = 0;
      if (rv.food > 3 && this.season.id !== 'winter' && rv.pop < 120) { rv.pop += 1; rv.food -= 2; }
      if (rv.food < 0) { rv.pop -= 1 + Math.floor(rv.pop / 30); rv.food = 0; }
    }
    if (rv.pop <= 0) {
      rv.alive = false; rv.pop = 0; rv.refoundAt = this.gameT + DAY_SECONDS * 2;
      W.chronicle?.add(`La colonia rival ${rv.name} se extingue. Su nido queda vacío.`, 'eco');
      W.log('La colonia rival se ha extinguido.');
    }
  }
  startRaid() {
    const W = this.W, E = W.eco, rv = this.rival;
    const n = Math.min(8, 3 + Math.floor(rv.pop / 12));
    for (let i = 0; i < n; i++) { const a = E.spawnCritter('rival'); a.state = 'raid'; a.stateT = 240; a.raider = true; a.walker.pos.x += (Math.random() - 0.5) * 4; a.walker.pos.z += (Math.random() - 0.5) * 4; }
    this.raid = { until: this.gameT + 300, n };
    this.cool.raid = DAY_SECONDS * 1.2; this.counters.raids++;
    W.chronicle?.add(`Una columna de ${n} obreras de la colonia ${rv.name} marcha hacia nuestra boca para saquear la despensa.`, 'eco');
    W.hud?.notice(`¡Incursión de la colonia ${rv.name}!`, 3);
    W.log('Incursión de hormigas de otra colonia.');
  }
  // una saqueadora coge una pieza de nuestra despensa
  stolen(raider, it) {
    const W = this.W;
    this.counters.raidStolen++;
    if (this.counters.raidStolen === 1 || this.counters.raidStolen % 5 === 0) W.chronicle?.add(`Las saqueadoras sacan ${it.info.name.toLowerCase()} de nuestra despensa (${this.counters.raidStolen} robos en total).`, 'eco');
  }

  // ---------- depredadores ----------
  startInvasion() {
    const W = this.W, E = W.eco, S = W.surface;
    const n = 2 + Math.floor(Math.random() * 2);
    const spiders = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = 18 + Math.random() * 18;
      const x = S.mouth.x + Math.cos(a) * d, z = S.mouth.z + Math.sin(a) * d;
      const sp = E.spawnCritter('spider', new THREE.Vector3(x, S.height(x, z) + 2, z));
      sp.invader = true; spiders.push(sp);
    }
    E.intruderTimer = Math.min(E.intruderTimer, 30);
    this.invasion = { until: this.gameT + DAY_SECONDS * 0.6, n, centipedes: 1 };
    this.cool.invasion = DAY_SECONDS * 2; this.counters.invasions++;
    W.chronicle?.add(`Invasión de depredadores: ${n} arañas cazadoras se instalan cerca de la boca y un ciempiés busca grietas hacia el nido.`, 'eco');
    W.hud?.notice('Hay arañas cazando cerca de la boca del nido.', 3);
  }
  endInvasion() {
    const W = this.W;
    let left = 0;
    for (const c of W.eco.critters) if (c.invader && !c.dead && !c.removed) { c.remove(); left++; }
    W.chronicle?.add(left ? `Las arañas cazadoras se dispersan (${left} se marchan).` : 'La invasión de depredadores termina: no queda ninguna araña cazadora.', 'eco');
    this.invasion = null;
  }
  // objetivo de población de cada criatura según estación e invasión (lo usa el ecosistema al repoblar)
  critterTarget(kind) {
    const p = this.params || SEASONS[0];
    if (kind === 'spider') return Math.max(1, Math.round(2 * this.predMul));
    if (kind === 'beetle') return p.beetles;
    if (kind === 'caterpillar') return p.caterpillars;
    return 2;
  }

  // ---------- obstáculos naturales ----------
  mudPlug() {
    const W = this.W, S = W.surface, X = W.excavation, N = W.nav;
    const en = N.chamberNode.entrance;
    if (!en || !X) return false;
    // un punto en el pozo, unos milímetros por debajo de la boca
    let best = null;
    for (const m of en.nb) if (!best || m.pos.y > best.pos.y) best = m;
    const top = new THREE.Vector3(S.mouth.x, S.height(S.mouth.x, S.mouth.z), S.mouth.z);
    const p = best ? en.pos.clone().lerp(best.pos, 0.35) : en.pos.clone();
    if (p.y > top.y - 1.5) p.y = top.y - 2;
    if (X.fillBlockStatic(p)) return false;
    X.apply([1, p.x, p.y, p.z, 2.3]);
    X.opTimes[X.opTimes.length - 1] = -1e6;
    this.rainAcc = 0; this.cool.mud = DAY_SECONDS * 0.8; this.counters.mud++;
    W.chronicle?.add('El agua de la lluvia arrastra barro y tapa el pozo de entrada. Hay que reabrirlo.', 'eco');
    W.log('El barro tapa la entrada del nido.');
    return true;
  }

  // ---------- personas ----------
  // pisada: una sombra avisa unos segundos antes; luego aplasta todo lo que hay en la superficie
  // bajo la suela, compacta los túneles poco profundos y deja la huella.
  startStep(x, z) {
    const W = this.W, S = W.surface;
    if (!S) return;
    if (x == null) { const a = Math.random() * 6.28, d = 20 + Math.random() * 70; x = S.mouth.x + Math.cos(a) * d; z = S.mouth.z + Math.sin(a) * d; }
    this.step = { x: Math.max(-110, Math.min(110, x)), z: Math.max(-110, Math.min(110, z)), t: 0, rot: Math.random() * Math.PI, rx: 48, rz: 120 };
    this.cool.foot = DAY_SECONDS * 1.5;
    this.shadow.visible = true;
    this.shadow.rotation.y = this.step.rot;
    W.audio?.cue(60, 0.6, 0.05);
  }
  inFoot(st, x, z, m = 0) {
    const dx = x - st.x, dz = z - st.z, c = Math.cos(st.rot), s = Math.sin(st.rot);
    const lx = c * dx - s * dz, lz = s * dx + c * dz;
    return (lx / (st.rx + m)) ** 2 + (lz / (st.rz + m)) ** 2 < 1;
  }
  updateStep(dt) {
    const st = this.step; if (!st) return;
    const W = this.W, S = W.surface;
    st.t += dt;
    const WARN = 3.2;
    const k = Math.min(1, st.t / WARN);
    const h = S.height(st.x, st.z) + 0.6;
    this.shadow.position.set(st.x, h, st.z);
    this.shadow.scale.set(st.rx * (1.6 - 0.6 * k), 1, st.rz * (1.6 - 0.6 * k));
    this.shadowMat.opacity = 0.15 + 0.45 * k;
    const P = W.player;
    if (P && !P.dead && st.t < WARN && !st.warned && this.inFoot(st, P.pos.x, P.pos.z, 25) && W.nav.isOutdoor(P.pos)) { st.warned = true; W.hud?.notice('Una sombra enorme se acerca y el suelo vibra: ¡apártate!', 2.5); }
    if (st.t >= WARN) { this.impact(st); this.step = null; this.shadow.visible = false; }
  }
  impact(st) {
    const W = this.W, S = W.surface;
    const near = (p, m = 0) => this.inFoot(st, p.x, p.z, m) && p.y - S.height(p.x, p.z) < 25 && p.y > S.height(p.x, p.z) - 1.5;
    let dead = 0, items = 0;
    const P = W.player;
    if (P && !P.dead && near(P.pos)) { P.health = 0; P.die('aplastada por una pisada'); }
    for (const a of [...W.ants]) if (!a.dead && near(a.pos)) { a.hurt(5, 'aplastada por una pisada', null); dead++; }
    for (const c of W.eco.critters) if (!c.dead && !c.removed && near(c.pos)) { if (c.kind === 'rival') c.damage(99); else { c.remove(); } dead++; }
    for (const m of W.eco.mites) if (!m.removed && near(m.pos)) m.remove();
    for (const it of W.items) if (!it.removed && !it.carriedBy && near(it.pos) && it.category === 'food') { if (Math.random() < 0.5) { it.remove(); items++; } }
    for (const a of W.eco.aphids) if (near(a.pos)) a.honeydew = 0;
    // compactación: los tramos del nido a poca profundidad bajo la suela se hunden
    let sunk = 0;
    const cand = W.nav.nodes.filter(n => !n.chamberId && n.tunnel && this.inFoot(st, n.pos.x, n.pos.z) && S.height(n.pos.x, n.pos.z) - n.pos.y < 14).sort(() => Math.random() - 0.5);
    for (const n of cand.slice(0, 2)) if (W.events.collapse(n.pos.clone(), true)) sunk++;
    // la tierra queda pisada: huella visible un día
    const m = new THREE.Mesh(this.footGeo, this.printMat);
    m.position.set(st.x, S.height(st.x, st.z) + 0.25, st.z); m.rotation.y = st.rot; m.scale.set(st.rx * 0.95, 1, st.rz * 0.95);
    m.renderOrder = 1; this.group.add(m);
    this.footprints.push({ x: st.x, z: st.z, rot: st.rot, rx: st.rx, rz: st.rz, until: this.gameT + DAY_SECONDS, mesh: m });
    this.counters.steps++; this.counters.crushed += dead;
    if (W.rig) W.rig.shake = Math.max(W.rig.shake || 0, P && P.pos.distanceTo(new THREE.Vector3(st.x, P.pos.y, st.z)) < 160 ? 1 : 0.3);
    W.audio?.cue(45, 0.9, 0.2);
    W.chronicle?.add(`Una persona pisa el prado: ${dead} animales aplastados${sunk ? `, ${sunk} tramo${sunk > 1 ? 's' : ''} de túnel hundido${sunk > 1 ? 's' : ''}` : ''}${items ? `, ${items} piezas de alimento perdidas` : ''}.`, 'human');
    W.log('Una pisada humana sacude el suelo.');
  }
  updateFootprints(now) {
    for (const f of this.footprints) if (now > f.until && f.mesh) { this.group.remove(f.mesh); f.mesh = null; }
    this.footprints = this.footprints.filter(f => f.mesh);
  }
  dropCrumbs() {
    const W = this.W;
    this.cool.crumbs = DAY_SECONDS * 1.2; this.counters.crumbs++;
    const p = this.spawnPatch('crumbs');
    if (p) W.chronicle?.add('Alguien merienda en el jardín y caen migas de pan al prado.', 'human');
    return p;
  }
  waterGarden() {
    const W = this.W, Wx = W.weather;
    this.cool.water = DAY_SECONDS * 1.5; this.counters.waterings++;
    // riego: un chaparrón local corto (moja el suelo, llena charcos, puede inundar el nido)
    Wx.state = 'rain'; Wx.stateT = 50 + Math.random() * 30; Wx.rainPeak = 0.85; Wx.watering = true;
    this.dryness = Math.max(0, this.dryness - 0.35);
    W.chronicle?.add(this.drought ? 'Alguien riega el jardín en plena sequía: el agua empapa el suelo y entra por la boca del nido.' : 'Alguien riega el jardín: el agua empapa el suelo y entra por la boca del nido.', 'human');
    W.log('Alguien riega el jardín.');
  }

  // ---------- consecuencias de inundación: reubicar cámaras más arriba ----------
  onFloodReceded(c) {
    const W = this.W;
    if (!W.arch || !(c.type === 'storage' || c.type === 'brood')) return;
    if (W.arch.requestRelocation(c)) { this.counters.relocations++; }
  }

  // ---------- resumen para la interfaz ----------
  summary() {
    const out = [];
    if (this.drought) out.push('sequía');
    if (this.blight) out.push('semillas podridas');
    if (this.scarcity) out.push('escasez de alimento');
    if (this.invasion) out.push('arañas cazadoras junto a la boca');
    if (this.raid) out.push('incursión de la colonia rival');
    if (this.step) out.push('sombra de una pisada');
    for (const p of this.patches) out.push('recurso: ' + p.name);
    return out;
  }

  serialize() {
    return {
      dryness: +this.dryness.toFixed(3), drought: this.drought, blight: this.blight, lastRainT: Math.round(this.lastRainT), rainAcc: +this.rainAcc.toFixed(1),
      patches: this.patches, invasion: this.invasion ? { until: this.invasion.until, n: this.invasion.n } : null, raid: this.raid, cool: Object.fromEntries(Object.entries(this.cool).map(([k, v]) => [k, Math.round(v)])),
      counters: this.counters, rival: this.rival, lastSeason: this.lastSeason, patchId: this.patchId || 0,
      footprints: this.footprints.map(f => ({ x: f.x, z: f.z, rot: f.rot, rx: f.rx, rz: f.rz, until: f.until })),
    };
  }
  load(d) {
    if (!d) return;
    const W = this.W;
    this.dryness = d.dryness || 0; this.drought = d.drought || null; this.blight = d.blight || null;
    this.lastRainT = d.lastRainT || 0; this.rainAcc = d.rainAcc || 0;
    this.patches = d.patches || []; this.raid = d.raid || null; this.patchId = d.patchId || 0;
    Object.assign(this.cool, d.cool || {}); Object.assign(this.counters, d.counters || {});
    if (d.rival) Object.assign(this.rival, d.rival);
    this.lastSeason = d.lastSeason;
    // las arañas de una invasión se guardan como arañas normales; la invasión termina al cargar
    this.invasion = null;
    const S = W.surface;
    for (const f of d.footprints || []) {
      if (!S) break;
      const m = new THREE.Mesh(this.footGeo, this.printMat);
      m.position.set(f.x, S.height(f.x, f.z) + 0.25, f.z); m.rotation.y = f.rot; m.scale.set(f.rx * 0.95, 1, f.rz * 0.95); m.renderOrder = 1;
      this.group.add(m); this.footprints.push({ ...f, mesh: m });
    }
    this.applyParams(this.seasonParams());
  }
}

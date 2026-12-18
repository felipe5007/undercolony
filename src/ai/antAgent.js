// Inteligencia artificial de las obreras (y la reina).
//
// Organización sin control central: cada obrera elige tareas por su cuenta según
// estímulos locales/colectivos y umbrales de respuesta individuales
// (modelo de umbrales de respuesta, propuesto en la literatura de insectos sociales
// para explicar la división del trabajo). Edad → sesgo de tareas (polietismo por edad:
// jóvenes cuidan cría, mayores forrajean; tendencia real, aquí muy comprimida en el tiempo).
//
// Simplificaciones jugables: el grafo de navegación, la percepción de objetos por radio
// y la duración de las tareas.
//
// Desde 0.3 («The Living Colony»): cada obrera tiene estados internos propios
// (energía, alimentación, edad, función, actividad, estímulos del entorno, memoria
// espacial local y nivel de alerta) y elige su próxima tarea con un sistema de utilidad:
// utilidad = respuesta por umbral × modificadores internos (energía, alerta, memoria,
// edad, especialización), y elección aleatoria ponderada (softmax). Los umbrales se
// refuerzan con la práctica (modelo de umbral variable; [Unverified] referencia general a
// la literatura de división del trabajo, no consultada en esta versión). La «función»
// no se asigna: se deduce del tiempo que cada obrera ha dedicado a cada tipo de tarea.
// Los encuentros antenales comparten alerta, memoria de alimento/amenaza y, si hay
// hambre, alimento (trofalaxis). No hay ningún controlador central.
//
// Desde 0.4 («Chemical Language»): la búsqueda de alimento es química. La forrajeadora que
// vuelve con comida deja rastro; al descargar emite reclutamiento si la fuente sigue rica.
// Las demás detectan el rastro con las antenas (sondeo a varios ángulos) y lo siguen alejándose
// del olor de nido; el olor del alimento las lleva los últimos milímetros. Las rutas que llevan
// a comida se refuerzan con cada vuelta; las abandonadas se evaporan. El olor de nido sirve
// para orientarse de vuelta cuando la navegación falla y para reconocer a quien no es de la colonia.
//
// Desde 0.6 («A Life Within the Colony»): cada obrera tiene una longevidad propia, envejece
// (más lenta y frágil al final) y muere de vejez. Cuando el nido se queda pequeño para la
// población, algunas obreras amplían las cámaras excavando y sacan las bolitas de tierra fuera;
// también sacan las bolitas que deja la jugadora.

import * as THREE from 'three';
import { SurfaceWalker } from '../physics/surfaceWalker.js';
import { createAntModel } from '../animation/antModel.js';
import { randomLifespan, stageOf } from '../colony/lifecycle.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3();

let nextAntId = 1;
export function resetAntIds(n = 1) { nextAntId = n; }

const TASK_NAMES = {
  rest: 'Reposando', nurse: 'Cuidando la cría', forage: 'Buscando alimento', carryFood: 'Transportando alimento',
  feedQueen: 'Alimentando a la reina', clean: 'Limpiando cámaras', patrol: 'Patrullando', eat: 'Comiendo',
  alarm: '¡Alarma!', queen: 'Reina', idle: 'Inactiva', moveBrood: 'Trasladando cría',
  fillCrop: 'Llenando el buche en la despensa', explore: 'Explorando túneles', feedNestmate: 'Alimentando a una compañera', removeWaste: 'Retirando residuos y cadáveres',
  investigate: 'Investigando un estímulo', defend: 'Defendiendo la colonia', encounter: 'Antenando a una compañera',
  flee: 'Huyendo herida', escapeWater: 'Saliendo del agua', followTrail: 'Siguiendo un rastro de alimento', search: 'Buscando alimento por el olor', homing: 'Orientándose por el olor de nido',
  searchOut: 'Buscando alimento en el exterior', tendAphids: 'Ordeñando pulgones (melaza)', shelter: 'Refugiándose de la lluvia', carryCrop: 'Volviendo con el buche lleno',
  dig: 'Ampliando el nido (excavando)', carrySoil: 'Sacando tierra excavada', build: 'Excavando una obra de la colonia', repair: 'Reabriendo un paso derrumbado',
};

// Tipo de función (rol emergente) asociado a cada tarea
const ROLE_OF = {
  nurse: 'nurse', moveBrood: 'nurse', feedQueen: 'nurse',
  forage: 'forager', carryFood: 'forager', followTrail: 'forager', search: 'forager', searchOut: 'forager', tendAphids: 'forager', carryCrop: 'forager', explore: 'explorer', feedNestmate: 'distributor',
  clean: 'cleaner', removeWaste: 'cleaner', dig: 'builder', carrySoil: 'builder', build: 'builder', repair: 'builder',
  patrol: 'guard', investigate: 'guard', defend: 'guard', alarm: 'guard',
  rest: 'reserve',
};
export const ROLE_NAMES = {
  nurse: 'Nodriza', forager: 'Forrajeadora', explorer: 'Exploradora', distributor: 'Repartidora de alimento',
  cleaner: 'Limpiadora', builder: 'Constructora', guard: 'Guardiana', reserve: 'Reserva (inactiva)', none: 'Sin especializar', queen: 'Reina (reproductora)',
};
const resp = (s, th) => (s * s) / (s * s + th * th + 1e-6);

export class AntAgent {
  constructor(world, pos, opts = {}) {
    this.world = world;
    this.id = opts.id ?? nextAntId++;
    if (this.id >= nextAntId) nextAntId = this.id + 1;
    this.caste = opts.caste ?? 'worker';
    const isQ = this.caste === 'queen';
    this.walker = new SurfaceWalker(world.grid, pos, isQ ? 1.3 : 0.8);
    this.walker.forward.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.model = createAntModel(isQ ? 'queen' : 'worker', { lowDetail: !isQ, variation: (Math.random() - 0.5) * 2 });
    world.scene.add(this.model.root);
    this.hunger = opts.hunger ?? Math.random() * 0.3;
    this.crop = opts.crop ?? Math.random() * 0.5;
    this.age = opts.age ?? Math.random() * 600;
    this.lifespan = opts.lifespan ?? randomLifespan();
    this.starve = 0;
    this.carrying = null;
    this.thresholds = opts.thresholds ?? {
      forage: 0.2 + Math.random() * 0.6, nurse: 0.2 + Math.random() * 0.6, feedQueen: 0.25 + Math.random() * 0.6,
      clean: 0.3 + Math.random() * 0.6, patrol: 0.3 + Math.random() * 0.5, rest: 0.25 + Math.random() * 0.4,
    };
    this.taskType = 'idle';
    this.task = null;
    this.path = []; this.pathIdx = 0; this.finalPoint = null; this.arrived = false; this.failed = false;
    this.speedBase = isQ ? 1.6 : 6.5 + Math.random() * 1.5;
    this.speedMul = 1;
    this.moving = false;
    this.laying = false;
    this.sensing = false;
    this.antennate = false;
    this.alarmed = false;
    this.followTrail = false;
    this.stuckT = 0; this.stuckPos = this.walker.pos.clone(); this.stuckCount = 0; this.wiggleT = 0; this.wiggleDir = new THREE.Vector3();
    this.alarmCheck = Math.random();
    this.dead = false;
    this.dt = 0.016;
    this.velocity = new THREE.Vector3();
    this.prevPos = this.walker.pos.clone();
    this.look = new THREE.Vector3();
    this.lookT = 0;
    this.walker.gripTest = (p, up) => world.env ? world.env.gripFailure(p, up) : null;
    if (this.thresholds.explore == null) this.thresholds.explore = 0.25 + Math.random() * 0.5;
    if (this.thresholds.feedNestmate == null) this.thresholds.feedNestmate = 0.25 + Math.random() * 0.5;
    if (this.thresholds.removeWaste == null) this.thresholds.removeWaste = 0.25 + Math.random() * 0.6;
    if (this.thresholds.defend == null) this.thresholds.defend = 0.2 + Math.random() * 0.6;
    if (this.thresholds.dig == null) this.thresholds.dig = 0.25 + Math.random() * 0.6;
    // ---- estados internos (0.3) ----
    this.energy = opts.energy ?? 0.55 + Math.random() * 0.45; // 0 agotada … 1 descansada
    this.alert = opts.alert ?? 0;                            // 0 calma … 1 máxima alerta
    this.hp = opts.hp ?? 1;                                  // integridad física (mordeduras)
    this.hist = opts.hist ? { ...opts.hist } : {};           // segundos (con olvido) por tipo de función
    this.memory = { food: [], visits: {}, threat: null };    // memoria espacial local
    this.stim = { alarm: 0, vib: 0, temp: 20, hum: 70, point: null, kind: null, trail: 0, recruit: 0, nest: 0, food: 0 };
    this.chemDir = null; this.chemMode = null; this.chemT = 0; this.recruited = 0;
    this.trailKey = 'ant' + this.id;
    this.senseT = Math.random() * 0.5;
    this.encT = 0; this.encCd = 1 + Math.random() * 4; this.encCheck = Math.random() * 0.4; this.partner = null;
    this.utils = [];
    this.lastBite = 0;
    this.lod = { every: 1, acc: 0, n: 0 };
  }

  get pos() { return this.walker.pos; }
  get taskName() { return TASK_NAMES[this.taskType] || this.taskType; }
  get label() { return this.caste === 'queen' ? 'Reina' : `Obrera nº ${this.id}`; }
  get role() {
    if (this.caste === 'queen') return 'queen';
    let best = 'none', bv = 25; // hace falta algo de historia para hablar de especialización
    let tot = 0;
    for (const k in this.hist) tot += this.hist[k];
    for (const k in this.hist) if (this.hist[k] > bv && this.hist[k] > tot * 0.3) { bv = this.hist[k]; best = k; }
    return best;
  }
  get roleName() { return ROLE_NAMES[this.role] || this.role; }
  get time() { return this.world.time || 0; }

  // ---------- navegación ----------
  setGoalChamber(id) {
    const nav = this.world.nav;
    this.path = nav.path(this.pos, id);
    this.pathIdx = 0;
    this.finalPoint = nav.randomPointIn(id, this.world.rnd);
    this.arrived = false; this.failed = false; this.stuckCount = 0;
    this.goalFails = 0; this.tightIdx = -1;
  }
  setGoalPoint(p) {
    const nav = this.world.nav;
    // 0.5: de un punto del exterior a otro se va en línea recta (trepando lo que haya en medio)
    const direct = nav.isOutdoor(p) && nav.isOutdoor(this.pos);
    const goalNode = direct ? null : nav.nearestNode(p);
    this.path = goalNode ? nav.path(this.pos, goalNode) : [];
    this.pathIdx = 0; this.tightIdx = -1;
    this.finalPoint = p.clone();
    this.arrived = false; this.failed = false; this.stuckCount = 0;
  }

  *goTo(id) {
    this.setGoalChamber(id);
    let retried = false;
    // 0.8.1: plazo total del trayecto. Sin él, una obrera que se atascaba de forma intermitente podía pasar
    // minutos «yendo a comer» (y morir de hambre) porque cada recuperación reiniciaba el control de progreso.
    let t = 0, limit = 30 + 7 * this.path.length;
    while (!this.arrived) {
      t += this.dt || 0;
      if (t > limit && !this.failed) { this.failed = true; this.world.colony.counters.navTimeouts = (this.world.colony.counters.navTimeouts || 0) + 1; }
      if (this.failed) {
        t = 0; limit = 30 + 7 * this.path.length;
        if (retried || this.caste === 'queen') return false;
        // perdida: orientarse unos segundos hacia más olor de nido y reintentar
        retried = true;
        const prev = this.taskType;
        yield* this.homeByOdor(5);
        this.taskType = prev;
        this.setGoalChamber(id);
      }
      this.moving = true; yield;
    }
    this.moving = false;
    return true;
  }
  *homeByOdor(sec) {
    this.taskType = 'homing';
    this.path = []; this.finalPoint = null; this.chemMode = 'home'; this.chemT = 0;
    let t = 0;
    while (t < sec) { t += this.dt; this.moving = true; this.updateChemDir(); yield; }
    this.chemMode = null; this.chemDir = null; this.moving = false;
  }
  *goToPos(getPos, reach = 1.8, timeout = 40) {
    let t = 0, repath = 0;
    const p0 = getPos();
    if (!p0) return false; // el objetivo desapareció (p. ej. devorado por el intruso)
    this.setGoalPoint(p0);
    this.goalFails = 0; this.tightIdx = -1;
    while (true) {
      const p = getPos();
      if (!p) return false;
      if (this.pos.distanceTo(p) < reach) { this.moving = false; return true; }
      t += this.dt; repath += this.dt;
      if (t > timeout || this.failed) { this.moving = false; return false; }
      if (repath > 4) { repath = 0; this.setGoalPoint(p); }
      this.finalPoint.copy(p);
      this.moving = true;
      yield;
    }
  }
  *wait(sec, antennate = false) {
    let t = 0; this.moving = false;
    while (t < sec) { t += this.dt; this.antennate = antennate && Math.random() < 0.02; yield; }
    this.antennate = false;
  }
  *roam(sec) {
    let t = 0;
    this.path = []; this.finalPoint = null; this.followTrail = true;
    while (t < sec) { t += this.dt; this.moving = true; yield; }
    this.followTrail = false; this.moving = false;
  }

  // ---------- percepción ----------
  inChamber(item, id) { const c = this.world.nav.locate(item.pos).chamber; return c && c.id === id; }

  findItem(filter, radius) {
    let best = null, bd = radius * radius;
    for (const it of this.world.items) {
      if (it.removed || it.carriedBy || (it.claimedBy && it.claimedBy !== this)) continue;
      if (!filter(it)) continue;
      const d = it.pos.distanceToSquared(this.pos);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  pick(item) {
    if (!item || item.carriedBy || item.removed || item.info.heavy) return false;
    item.attachTo(this);
    this.carrying = item;
    return true;
  }
  drop() {
    if (!this.carrying) return;
    const grip = this.model.root.localToWorld(this.model.gripLocal.clone());
    this.carrying.drop(grip.addScaledVector(this.walker.up, 0.3));
    this.carrying = null;
  }
  consume(item, amount) {
    const taken = Math.min(item.food, amount);
    item.food -= taken;
    if (item.food <= 0.01) item.setType('husk');
    return taken;
  }

  // ---------- tareas ----------
  *taskEat(fillCrop = false) {
    this.taskType = fillCrop ? 'fillCrop' : 'eat';
    if (!(yield* this.goTo(this.world.colony.storageFor(this.pos, 'eat')))) return;
    const food = this.findItem(it => it.category === 'food' && this.inStorage(it) && !it.submerged, 40);
    if (!food) { yield* this.wait(2, true); return; }
    food.claimedBy = this;
    if (!(yield* this.goToPos(() => food.removed ? null : food.pos, 1.8, 20))) { food.claimedBy = null; return; }
    yield* this.wait(1.5);
    if (food.category === 'food') {
      const got = this.consume(food, 0.25);
      this.hunger = Math.max(0, this.hunger - got * 3);
      if (fillCrop && food.category === 'food') this.crop = Math.min(1, this.crop + this.consume(food, 0.25) * 2.4);
    }
    food.claimedBy = null;
  }

  *taskForage() {
    this.taskType = 'forage';
    // 0.7: el alimento sumergido en una despensa inundada también se rescata
    const isLoose = it => it.category === 'food' && (!this.inStorage(it) || it.submerged);
    // 1) al alcance de antenas y olor inmediato
    let item = this.findItem(isLoose, 5);
    // 2) memoria espacial: volver al último lugar donde se encontró (o le contaron) alimento
    const mem = !item && !this.recruited && this.bestFoodMemory();
    if (mem) {
      const target = mem.p.clone();
      yield* this.goToPos(() => target, 3, 35);
      item = this.findItem(isLoose, 6);
      // 0.5: el lugar recordado puede ser una colonia de pulgones
      const ap = !item && this.crop < 0.7 ? this.aphidsNear(8) : null;
      if (ap) { if (yield* this.tendAphids(ap)) { yield* this.returnWithCrop(); return; } }
      if (!item) this.forgetFood(mem);
    }
    // 3) rastro químico: seguirlo alejándose del nido. Una obrera reclutada sin rastro a mano
    //    va primero a la despensa, donde desembocan los rastros de las que vuelven con comida.
    if (!item && this.recruited > 0.1 && this.chemSignalHere() <= 0.06) {
      this.taskType = 'forage';
      yield* this.goTo(this.world.colony.storageFor(this.pos, 'eat'));
    }
    if (!item && this.chemSignalHere() > 0.06) item = yield* this.followChem('trail', 40, isLoose);
    // 4) búsqueda: en el exterior (0.5) o, si fuera no conviene, en zonas alejadas del nido
    if (!item && this.wantsOutside()) {
      const res = yield* this.searchOutside(isLoose);
      if (res && res.aphids) { if (yield* this.tendAphids(res.aphids)) yield* this.returnWithCrop(); this.recruited = 0; return; }
      item = res;
      if (!item) { this.recruited = 0; this.taskType = 'forage'; yield* this.goTo('ante'); return; }
    } else if (!item) {
      const W = this.world;
      const store = W.layout.byId.storage.center;
      const far = W.nav.nodes.filter(n => (n.tunnel || n.chamberId === 'ante') && Math.hypot(n.pos.x - store.x, n.pos.y - store.y, n.pos.z - store.z) > 18);
      const n = far.length ? far[Math.floor(Math.random() * far.length)] : W.nav.chamberNode.ante;
      this.taskType = 'forage';
      yield* this.goToPos(() => n.pos, 3, 40);
      item = this.findItem(isLoose, 5) || (yield* this.followChem('search', 14, isLoose));
    }
    this.recruited = 0;
    if (!item) return;
    item.claimedBy = this;
    this.taskType = 'forage';
    const heavy = !!item.info.heavy;
    const ok = yield* this.goToPos(() => (item.removed || item.carriedBy) ? null : item.pos, heavy ? 1.2 + item.info.radius : 1.9, 35);
    if (!ok) { if (item.claimedBy === this) item.claimedBy = null; return; }
    let load = item;
    if (heavy) {
      // presa grande (o baya): cortar un fragmento y llevárselo
      item.claimedBy = null;
      yield* this.wait(1.6, true);
      if (item.removed || item.food < 0.05) return;
      const take = Math.min(item.food, 0.6);
      item.food -= take;
      load = this.world.addItem(item.info.frag || 'insect', this.pos.clone().addScaledVector(this.walker.up, 0.4), { food: take });
      if (item.food <= 0.05) { if (item.type === 'fruit') item.remove(); else item.setType('husk'); }
    }
    if (!this.pick(load)) { if (load.claimedBy === this) load.claimedBy = null; return; }
    // ¿queda más comida donde la encontró? (decide si reclutará al volver)
    const src = item.pos.clone();
    const rich = (heavy && item.food > 0.5) || !!this.findItemAt(src, 8, it => it.category === 'food' && it !== load);
    this.taskType = 'carryFood';
    this.rememberFood(src);
    // rastro de alimento al volver: más intenso cuanto mejor es la comida (simplificación)
    this.laying = true;
    this.layAmount = 0.7 + 0.3 * Math.min(1, (load.food || 0.5) / 1.4);
    yield* this.goTo(this.world.colony.storageFor(this.pos, 'store'));
    this.laying = false;
    this.world.field.endMark(this.trailKey);
    this.drop();
    if (rich) {
      // reclutamiento: nube breve en la despensa que excita a las compañeras cercanas
      const f = this.world.field;
      for (let i = 0; i < 6; i++) f.deposit('recruit', _r.set(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(3).add(this.pos), 0.8);
      this.world.colony.counters.recruit = (this.world.colony.counters.recruit || 0) + 1;
    }
  }

  // ---------- exterior (0.5) ----------
  // ¿salir a buscar fuera? No con lluvia fuerte; de noche, con menos ganas (simplificación:
  // la especie del juego forrajea sobre todo de día)
  wantsOutside() {
    const W = this.world;
    if (!W.surface || !W.eco.outdoorEnabled) return false;
    if (W.nav.isOutdoor(this.pos)) return true;
    const wx = W.weather;
    if (wx.rain > 0.3) return false;
    // 0.8: con frío las obreras no salen (ectotermas); con el suelo abrasador, tampoco
    const T = wx.airTemp(), Ts = wx.surfaceTemp();
    if (T < 9 || Ts > 42) return false;
    return Math.random() < (wx.daylight > 0.3 ? 0.8 : 0.35) * Math.min(1, (T - 9) / 5);
  }
  aphidsNear(r) {
    for (const a of this.world.eco.aphids) if (a.honeydew > 0.3 && a.pos.distanceTo(this.pos) < r) return a;
    return null;
  }
  // Búsqueda en el exterior: paseo correlacionado en un sector preferido (fidelidad de
  // sector, real en muchas forrajeadoras) atraído por el olor de alimento y los rastros.
  *searchOutside(isLoose) {
    const W = this.world;
    this.taskType = 'forage';
    if (!W.nav.isOutdoor(this.pos)) { if (!(yield* this.goTo('entrance'))) return null; }
    if (this.outHeading == null || Math.random() < 0.3) this.outHeading = Math.random() * Math.PI * 2;
    this.taskType = 'searchOut';
    this.path = []; this.finalPoint = null; this.chemMode = 'out'; this.chemT = 0;
    let t = 0, found = null;
    const maxT = 35 + Math.random() * 30;
    while (t < maxT) {
      t += this.dt; this.moving = true;
      this.updateChemDir();
      if (W.weather.rain > 0.35) break;
      if (Math.random() < 0.15) {
        found = this.findItem(isLoose, 4.5);
        if (found) break;
        if (this.crop < 0.7) { const ap = this.aphidsNear(7); if (ap) { found = { aphids: ap }; break; } }
      }
      yield;
    }
    this.chemMode = null; this.chemDir = null; this.moving = false;
    if (found && !found.aphids) this.world.colony.counters.foundOutside = (this.world.colony.counters.foundOutside || 0) + 1;
    return found;
  }
  // Trofobiosis: antenar a los pulgones y recoger la melaza en el buche
  *tendAphids(ap) {
    this.taskType = 'tendAphids';
    const target = ap.nearestAphid(this.pos).a.p.clone();
    if (!(yield* this.goToPos(() => target, 2.4, 25))) return false;
    yield* this.wait(2.5, true);
    const got = ap.milk(0.35);
    if (got <= 0) return false;
    this.crop = Math.min(1, this.crop + got * 2);
    this.hunger = Math.max(0, this.hunger - got * 0.5);
    this.rememberFood(ap.pos);
    this.world.colony.counters.honeydew = (this.world.colony.counters.honeydew || 0) + 1;
    return true;
  }
  // vuelta al nido con alimento líquido: deja rastro y luego lo reparte por trofalaxis
  *returnWithCrop() {
    this.taskType = 'carryCrop';
    this.laying = true; this.cropTrail = true; this.layAmount = 0.8;
    yield* this.goTo(this.world.colony.storageFor(this.pos, 'eat'));
    this.laying = false; this.cropTrail = false;
    this.world.field.endMark(this.trailKey);
  }
  *taskShelter() {
    this.taskType = 'shelter';
    this.speedMul = 1.4;
    yield* this.goTo('ante');
    this.speedMul = 1;
    yield* this.wait(5 + Math.random() * 10, true);
  }
  // amenaza más cercana dentro de r (intruso, araña, hormiga ajena)
  nearThreat(r) {
    let best = null, bd = r;
    for (const t of this.world.eco?.threats?.() || []) { const d = t.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = t; } }
    return best;
  }

  findItemAt(p, radius, filter) {
    for (const it of this.world.items) if (!it.removed && !it.carriedBy && filter(it) && it.pos.distanceTo(p) < radius) return it;
    return null;
  }

  // Seguir señales químicas. mode 'trail': rastro + reclutamiento + olor de alimento, alejándose
  // del nido; 'search': paseo correlacionado atraído por el olor de alimento. Devuelve el
  // alimento encontrado o null si pierde la señal / se acaba el tiempo.
  *followChem(mode, maxT, isLoose) {
    this.taskType = mode === 'trail' ? 'followTrail' : 'search';
    this.path = []; this.finalPoint = null; this.chemMode = mode; this.chemT = 0;
    let t = 0, lost = 0;
    let found = null;
    while (t < maxT) {
      t += this.dt; this.moving = true;
      const sig = this.updateChemDir();
      if (mode === 'trail') { if (sig < 0.04) lost += this.dt; else lost = 0; if (lost > 4) break; }
      if (Math.random() < 0.15) { found = this.findItem(isLoose, 3.5); if (found) break; }
      yield;
    }
    this.chemMode = null; this.chemDir = null; this.moving = false;
    if (found) this.world.colony.counters.foundByChem = (this.world.colony.counters.foundByChem || 0) + 1;
    return found;
  }

  chemSignalHere() {
    const f = this.world.field, p = this.pos;
    return f.sample('trail', p.x, p.y, p.z) + 0.6 * f.sample('recruit', p.x, p.y, p.z) + f.sample('food', p.x, p.y, p.z);
  }

  // Sondeo antenal: compara la señal a varios ángulos delante (en el plano de la superficie)
  // y elige el rumbo; se recalcula cada 0,25 s. Devuelve la señal máxima percibida.
  updateChemDir() {
    this.chemT -= this.dt;
    if (this.chemT > 0 && this.chemDir) return this.chemSig || 0;
    this.chemT = 0.25;
    const f = this.world.field, W = this.walker, n = W.up, p = this.pos;
    const fw = _v.copy(W.forward).addScaledVector(n, -W.forward.dot(n)).normalize();
    const nestHere = f.sample('nest', p.x, p.y, p.z);
    let best = null, bs = -Infinity, maxSig = 0;
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.45 + (Math.random() - 0.5) * 0.2;
      const d = _w.copy(fw).applyAxisAngle(n, a);
      const q = _r.copy(p).addScaledVector(d, 2.4).addScaledVector(n, 0.2);
      const tr = f.sample('trail', q.x, q.y, q.z), rc = f.sample('recruit', q.x, q.y, q.z), fo = f.sample('food', q.x, q.y, q.z);
      const ne = f.sample('nest', q.x, q.y, q.z);
      const dn = (ne - nestHere) / (nestHere + 1);
      let sc;
      if (this.chemMode === 'home') sc = dn * 4 + 0.05 * Math.cos(a);
      else if (this.chemMode === 'out') {
        const sig = 1.5 * fo + 0.6 * tr; maxSig = Math.max(maxSig, sig);
        sc = sig + 0.22 * (d.x * Math.cos(this.outHeading) + d.z * Math.sin(this.outHeading)) + 0.1 * Math.cos(a) + (Math.random() - 0.5) * 0.1;
        if (this.world.surface.waterAt(q.x, q.y, q.z)) sc -= 2;
      }
      else if (this.chemMode === 'trail') { const sig = tr + 0.6 * rc + 1.2 * fo; maxSig = Math.max(maxSig, sig); sc = sig - 0.8 * dn + 0.06 * Math.cos(a); }
      else { const sig = 1.5 * fo + 0.5 * tr; maxSig = Math.max(maxSig, sig); sc = sig - 0.3 * dn + 0.12 * Math.cos(a) + (Math.random() - 0.5) * 0.08; }
      if (this.world.grid.sample(q.x, q.y, q.z) > 0.3) sc -= 0.15; // sonda dentro del sustrato
      if (sc > bs) { bs = sc; best = d.clone(); }
    }
    this.chemDir = best; this.chemSig = maxSig;
    if (this.chemMode === 'out') {
      // el rumbo deriva poco a poco; cerca del límite del prado, vuelta hacia el centro
      this.outHeading += (Math.random() - 0.5) * 0.35;
      if (Math.abs(p.x) > 108 || Math.abs(p.z) > 108) this.outHeading = Math.atan2(-p.z, -p.x) + (Math.random() - 0.5);
    }
    return maxSig;
  }

  *taskNurse() {
    this.taskType = 'nurse';
    const W = this.world;
    // 1) cría fuera de su sitio → devolverla a la cámara de cría
    const misplaced = this.findItem(it => it.category === 'brood' && !this.inBrood(it), 120);
    if (misplaced) {
      this.taskType = 'moveBrood';
      misplaced.claimedBy = this;
      const ok = yield* this.goToPos(() => (misplaced.removed || misplaced.carriedBy) ? null : misplaced.pos, 1.9, 45);
      if (!ok || !this.pick(misplaced)) { if (misplaced.claimedBy === this) misplaced.claimedBy = null; return; }
      const wasWet = !!misplaced.submerged;
      yield* this.goTo(W.colony.broodChamberFor(misplaced));
      this.drop();
      if (wasWet) W.colony.counters.rescued = (W.colony.counters.rescued || 0) + 1;
      return;
    }
    // 1b) 0.7: repartir huevos y larvas si una cámara de cría está mucho más llena que otra (p. ej. una nueva)
    const reb = Math.random() < 0.35 ? W.colony.broodImbalance() : null;
    if (reb) {
      const it = this.findItem(i => i.category === 'brood' && i.type !== 'pupa' && W.nav.locate(i.pos).chamber?.id === reb.from, 150);
      if (it) {
        this.taskType = 'moveBrood';
        it.claimedBy = this;
        const ok = yield* this.goToPos(() => (it.removed || it.carriedBy) ? null : it.pos, 1.9, 45);
        if (!ok || !this.pick(it)) { if (it.claimedBy === this) it.claimedBy = null; return; }
        yield* this.goTo(reb.to);
        this.drop();
        W.colony.counters.broodMoved = (W.colony.counters.broodMoved || 0) + 1;
        return;
      }
    }
    // 2) alimentar a las larvas más hambrientas: con el buche lleno, una nodriza reparte
    //    su contenido entre varias larvas seguidas (hasta 4) antes de volver a la despensa
    const pickLarva = () => {
      let best = null, bs = 0.3;
      for (const it of W.items) {
        if (it.type !== 'larva' || it.carriedBy || it.removed || it.claimedBy || it.hunger <= 0.3) continue;
        const sc = it.hunger - it.pos.distanceTo(this.pos) / 250;
        if (sc > bs) { bs = sc; best = it; }
      }
      return best;
    };
    let fed = 0, refilled = false;
    while (fed < 4) {
      const larva = pickLarva();
      if (!larva) break;
      if (this.crop < 0.2) {
        if (refilled || fed > 0) break;
        refilled = true;
        yield* this.taskEat(true); this.taskType = 'nurse';
        if (this.crop < 0.2) return;
        continue; // al volver, elegir de nuevo la larva más necesitada
      }
      larva.claimedBy = this;
      const ok = yield* this.goToPos(() => (larva.removed || larva.carriedBy) ? null : larva.pos, 1.9, 45);
      if (ok) {
        yield* this.wait(1.8, true);
        if (!larva.removed) { larva.hunger = Math.max(0, larva.hunger - 0.6); this.crop = Math.max(0, this.crop - 0.25); }
      }
      if (larva.claimedBy === this) larva.claimedBy = null;
      if (!ok) break;
      fed++;
    }
    if (fed === 0 && !refilled) {
      if (!(yield* this.goTo(W.colony.busiestBroodChamber()))) return;
      yield* this.wait(4 + Math.random() * 4, true); // aseo/antenación de la cría
    }
  }

  inBrood(it) { if (it.submerged) return false; const c = this.world.nav.locate(it.pos).chamber; return c && (c.type === 'brood' || c.type === 'queen'); }
  // 0.7: estímulo local de construcción: un derrumbe o una obra a la vista atrae a las obreras cercanas
  localWork() {
    const A = this.world.arch;
    if (!A || !A.projects.length) return 0;
    if ((this._lwT = (this._lwT || 0) - 1) > 0) return this._lw;
    this._lwT = 4;
    const q = A.anchorNear(this.pos, 22);
    return (this._lw = q ? (q.kind === 'repair' ? 0.7 : 0.35) : 0);
  }
  inStorage(it) { const c = this.world.nav.locate(it.pos).chamber; return !!c && (c.type === 'storage' || c.id === this.world.colony.tempStore); }

  *taskFeedQueen() {
    this.taskType = 'feedQueen';
    if (this.crop < 0.3) { yield* this.taskEat(true); this.taskType = 'feedQueen'; if (this.crop < 0.25) return; }
    const q = this.world.colony.queen;
    if (!q) return;
    if (!(yield* this.goTo('queen'))) return;
    if (!(yield* this.goToPos(() => q.pos, 2.6, 20))) return;
    yield* this.wait(2.2, true);
    q.hunger = Math.max(0, q.hunger - 0.5);
    this.crop = Math.max(0, this.crop - 0.3);
  }

  // Limpiar cámaras: restos (cáscaras, restos de semilla) dentro de cámaras habitadas
  *taskClean() {
    this.taskType = 'clean';
    const ref = this.findItem(it => it.type === 'husk' && this.inLivingChamber(it), 120);
    if (!ref) return;
    ref.claimedBy = this;
    const ok = yield* this.goToPos(() => (ref.removed || ref.carriedBy) ? null : ref.pos, 1.9, 45);
    if (!ok || !this.pick(ref)) { if (ref.claimedBy === this) ref.claimedBy = null; return; }
    yield* this.goTo('midden');
    this.drop();
  }

  inLivingChamber(it) { const c = this.world.nav.locate(it.pos).chamber; return !!c && c.id !== 'midden'; }

  // Retirar residuos: cadáveres (necroforesis) y desechos fuera de las cámaras, al basurero
  *taskRemoveWaste() {
    this.taskType = 'removeWaste';
    const inside = (it) => !this.world.nav.isOutdoor(it.pos); // 0.5: lo que está fuera ya está fuera del nido
    let ref = this.findItem(it => it.type === 'corpse' && !this.inChamber(it, 'midden') && inside(it), 150);
    if (!ref) ref = this.findItem(it => it.category === 'refuse' && !this.inChamber(it, 'midden') && !this.inLivingChamber(it) && inside(it), 150);
    if (!ref) return;
    ref.claimedBy = this;
    const ok = yield* this.goToPos(() => (ref.removed || ref.carriedBy) ? null : ref.pos, 1.9, 45);
    if (!ok || !this.pick(ref)) { if (ref.claimedBy === this) ref.claimedBy = null; return; }
    this.speedMul = 0.85; // los cadáveres pesan
    yield* this.goTo('midden');
    this.speedMul = 1;
    this.drop();
    this.world.colony.counters.waste++;
  }

  // Explorar: ir a la zona que hace más tiempo que no visita (memoria local) y recorrerla
  *taskExplore() {
    this.taskType = 'explore';
    const W = this.world, now = this.time;
    const cands = W.layout.chambers.filter(c => c.type !== 'entrance').map(c => ({ id: c.id, last: this.memory.visits[c.id] ?? -1e9 }));
    cands.sort((a, b) => a.last - b.last);
    const pick = cands[Math.floor(Math.random() * Math.min(2, cands.length))];
    // a veces, un punto intermedio de túnel en vez de una cámara
    const tnodes = W.nav.nodes.filter(n => n.tunnel);
    if (tnodes.length && Math.random() < 0.4) {
      const n = tnodes[Math.floor(Math.random() * tnodes.length)];
      yield* this.goToPos(() => n.pos, 2.5, 40);
    } else if (pick) yield* this.goTo(pick.id);
    yield* this.roam(4 + Math.random() * 6);
    this.memory.lastExplore = now;
  }

  // Alimentar a otra obrera (trofalaxis) — reparto del alimento del buche social
  *taskFeedNestmate() {
    this.taskType = 'feedNestmate';
    if (this.crop < 0.35) { yield* this.taskEat(true); this.taskType = 'feedNestmate'; if (this.crop < 0.3) return; }
    let tgt = null, best = 0.45;
    for (const a of this.world.ants) {
      if (a === this || a.dead || a.caste !== 'worker' || a.encT > 0) continue;
      const d = a.pos.distanceTo(this.pos);
      if (d > 70) continue;
      const v = a.hunger - d / 400;
      if (v > best) { best = v; tgt = a; }
    }
    if (!tgt) return;
    const ok = yield* this.goToPos(() => tgt.dead ? null : tgt.pos, 2.2, 30);
    if (!ok) return;
    tgt.encT = 1.8; tgt.partner = this; this.partner = tgt;
    yield* this.wait(1.6, true);
    this.partner = null;
    this.trophallaxis(tgt);
  }

  trophallaxis(receiver) {
    const amt = Math.min(this.crop, 0.3);
    if (amt <= 0.01) return 0;
    this.crop -= amt;
    receiver.hunger = Math.max(0, receiver.hunger - amt * 2);
    receiver.crop = Math.min(1, receiver.crop + amt * 0.2);
    this.world.colony.counters.trophallaxis++;
    return amt;
  }

  // Investigar un estímulo (vibración desconocida, rastro de alarma débil)
  *taskInvestigate() {
    this.taskType = 'investigate';
    const pt = this.stim.point && this.stim.point.clone();
    this.stim.point = null;
    if (!pt) return;
    this.speedMul = 1.25;
    yield* this.goToPos(() => pt, 3, 20);
    this.speedMul = 1;
    yield* this.wait(1.2, true);
    const W = this.world;
    const intr = this.nearThreat(10);
    if (intr) {
      this.noteThreat(intr.pos, this.time, intr);
      this.alert = Math.min(1, this.alert + 0.5);
      W.field.deposit('alarm', this.pos, 0.8);
      if (this.age > 200 && this.energy > 0.15 && this.hp > 0.4) yield* this.taskDefend();
      return;
    }
    const food = this.findItem(it => it.category === 'food' && !this.inStorage(it), 10);
    if (food) this.rememberFood(food.pos);
  }

  // Defender la colonia: acudir al intruso y morderlo mientras se esté en condiciones
  *taskDefend() {
    this.taskType = 'defend';
    const W = this.world;
    const tp = new THREE.Vector3();
    let spent = 0;
    this.alarmed = false;
    const mt = this.memory.threat;
    let intr = mt && mt.who && !mt.who.dead && !mt.who.fled && !mt.who.removed && mt.who.pos.distanceTo(this.pos) < 35 ? mt.who : this.nearThreat(30);
    while (spent < 40) {
      if (!intr || intr.dead || intr.fled || intr.removed || intr.state === 'retreat') break;
      if (this.hp < 0.3 || this.energy < 0.05) break; // retirada
      this.speedMul = 1.6;
      const d = intr.nearestPoint(this.pos, tp);
      if (d > 2.4) {
        this.biting = false;
        const ok = yield* this.goToPos(() => (intr.dead || intr.fled) ? null : (intr.nearestPoint(this.pos, tp) < 2.2 ? this.pos : tp), 2.2, 6);
        spent += ok ? 0.5 : 6;
        continue;
      }
      // mordisco
      this.moving = false;
      this.biting = true;
      this.look.copy(tp);
      intr.damage(this.dt * 0.4, this);
      this.alert = 1;
      this.noteThreat(intr.pos, this.time, intr);
      W.field.deposit('alarm', this.pos, 0.9 * this.dt);
      this.energy = Math.max(0, this.energy - this.dt * 0.01);
      spent += this.dt;
      yield;
    }
    this.biting = false; this.speedMul = 1;
  }

  // 0.6: construcción. Primero, sacar bolitas de tierra sueltas dentro del nido; si no hay y el nido
  // está abarrotado, ampliar una cámara habitada excavando su pared y sacar la tierra al cráter.
  *taskDig() {
    const W = this.world, X = W.excavation;
    if (!X) return;
    this.taskType = 'carrySoil';
    let pellet = this.findItem(it => it.type === 'pellet' && !W.nav.isOutdoor(it.pos), 150);
    // 0.7: obras de la colonia (túnel + cámara nueva, o reabrir un paso derrumbado)
    const work = W.arch && (!pellet || Math.random() < 0.5) ? W.arch.workFor(this) : null;
    if (work) {
      const { proj, sample, stand } = work;
      this.taskType = proj.kind === 'repair' ? 'repair' : 'build';
      this.project = proj;
      // acercarse al frente de excavación: basta con quedar al alcance de la cabeza y las mandíbulas
      // (≈3,4 mm desde el centro del cuerpo; simplificación) o junto al punto de apoyo
      {
        this.setGoalPoint(stand);
        let t = 0, best = Infinity, still = 0, reached = false;
        while (t < 45) {
          const ds = this.pos.distanceTo(sample.p);
          if (ds < 3.4 || this.pos.distanceTo(stand) < 2.4) { reached = true; break; }
          if (ds < best - 0.2) { best = ds; still = 0; } else still += this.dt;
          if (still > 6) { reached = ds < 4.4; break; } // atascada a la entrada del túnel
          if (this.failed) break;
          t += this.dt;
          this.finalPoint.copy(stand); this.moving = true;
          yield;
        }
        this.moving = false;
        if (!reached) { this.project = null; return; }
      }
      this.look.copy(sample.p);
      this.biting = true;
      yield* this.wait(2.0 * X.soilFactor(sample.p) * (this.age > this.lifespan * 0.88 ? 1.4 : 1));
      this.biting = false;
      this.project = null;
      if (sample.done || W.under.sample(sample.p.x, sample.p.y, sample.p.z) < (proj.kind === 'repair' ? -0.6 : -0.25)) { sample.done = true; return; }
      if (proj.kind !== 'repair' && X.digBlock(sample.p)) { sample.done = true; return; } // piedra o raíz: el punto se da por perdido y se rodea
      pellet = X.dig(sample.p, this.pos.clone().lerp(sample.p, 0.3), this, proj.kind === 'repair' ? 1.6 : 1.7, proj.kind === 'repair');
      if (!pellet) return;
      if (W.under.sample(sample.p.x, sample.p.y, sample.p.z) < (proj.kind === 'repair' ? -0.6 : -0.25)) sample.done = true;
      W.colony.counters.dugByAnts++;
      this.energy = Math.max(0, this.energy - 0.03);
      // reparto del trabajo: con poca tierra suelta alrededor la deja para las transportistas
      let pile = 0;
      for (const it of W.items) if (it.type === 'pellet' && !it.removed && !it.carriedBy && it.pos.distanceToSquared(this.pos) < 64) pile++;
      if (pile < 5) return;
      this.taskType = 'carrySoil';
    } else if (!pellet && (W.colony.stimuli.dig || 0) > 0.05 && W.time - X.lastAI > 1.5 && !(W.arch && W.arch.projects.length)) {
      this.taskType = 'dig';
      const ids = W.layout.chambers.filter(c => c.type !== 'entrance' && c.type !== 'midden' && !c.flooded).map(c => c.id);
      const ch = W.layout.byId[ids[Math.floor(Math.random() * ids.length)]];
      if (!(yield* this.goTo(ch.id))) return;
      // punto de la pared: desde el centro, en horizontal y algo por debajo, hasta tocar tierra
      const a = Math.random() * Math.PI * 2;
      const o = new THREE.Vector3(ch.center.x, ch.center.y - ch.ry * 0.25, ch.center.z);
      const d = new THREE.Vector3(Math.cos(a), -0.15, Math.sin(a)).normalize();
      const t = W.grid.raycast(o, d, 40, 0);
      if (t >= 40) return;
      const wall = o.clone().addScaledVector(d, t);
      const inside = wall.clone().addScaledVector(d, 0.9);
      if (X.digBlock(inside)) return;
      const stand = wall.clone().addScaledVector(d, -1.6);
      if (!(yield* this.goToPos(() => stand, 2.2, 25))) return;
      this.look.copy(wall);
      this.biting = true;
      yield* this.wait(2.2 * X.soilFactor(inside) * (this.age > this.lifespan * 0.88 ? 1.4 : 1));
      this.biting = false;
      if (W.time - X.lastAI < 0.75 || X.digBlock(inside)) return; // otra obrera acaba de excavar
      X.lastAI = W.time;
      pellet = X.dig(inside, wall.clone().addScaledVector(d, -0.6), this, 1.5); // ampliar cámaras: bocados algo mayores (simplificación)
      if (!pellet) return;
      W.colony.counters.dugByAnts++;
      this.energy = Math.max(0, this.energy - 0.03);
      this.taskType = 'carrySoil';
    } else if (pellet) {
      pellet.claimedBy = this;
      const ok = yield* this.goToPos(() => (pellet.removed || pellet.carriedBy) ? null : pellet.pos, 1.9, 45);
      if (!ok) { if (pellet.claimedBy === this) pellet.claimedBy = null; return; }
    } else return;
    if (!this.pick(pellet)) { if (pellet.claimedBy === this) pellet.claimedBy = null; return; }
    // sacar la bolita al cráter de la entrada
    const S = W.surface;
    if (S) {
      if (!(yield* this.goTo('ante'))) { this.drop(); return; }
      const ang = Math.random() * Math.PI * 2, r = 6 + Math.random() * 6;
      const p = new THREE.Vector3(S.mouth.x + Math.cos(ang) * r, 0, S.mouth.z + Math.sin(ang) * r);
      p.y = S.height(p.x, p.z) + 0.8;
      yield* this.goToPos(() => p, 2.4, 40);
    } else yield* this.goTo('midden');
    this.drop();
    W.colony.counters.pelletsOut++;
  }

  *taskPatrol() {
    this.taskType = 'patrol';
    const ids = this.world.layout.chambers.filter(c => c.type !== 'entrance').map(c => c.id);
    yield* this.goTo(ids[Math.floor(Math.random() * ids.length)]);
    yield* this.roam(6 + Math.random() * 8);
  }

  *taskRest() {
    this.taskType = 'rest';
    // 0.8: si la cámara de reposo está anegada, se reposa en otra seca
    const rest = this.world.layout.chambers.find(c => c.type === 'rest' && !c.flooded) || this.world.layout.chambers.find(c => !c.flooded && (c.type === 'ante' || c.type === 'storage'));
    if (!(yield* this.goTo(rest ? rest.id : 'ante'))) { yield* this.wait(6, false); return; }
    yield* this.wait(10 + Math.random() * 20 * (1.2 - this.energy), true);
  }

  *taskAlarm() {
    this.taskType = 'alarm';
    this.alarmed = true; this.speedMul = 1.9;
    let t = 0;
    this.path = []; this.finalPoint = null;
    while (t < 9) {
      t += this.dt; this.moving = true;
      const f = this.world.field;
      // seguir el gradiente de alarma
      const p = this.pos, e = 1.5;
      _v.set(f.sample('alarm', p.x + e, p.y, p.z) - f.sample('alarm', p.x - e, p.y, p.z),
        f.sample('alarm', p.x, p.y + e, p.z) - f.sample('alarm', p.x, p.y - e, p.z),
        f.sample('alarm', p.x, p.y, p.z + e) - f.sample('alarm', p.x, p.y, p.z - e));
      this.alarmDir = _v.lengthSq() > 1e-5 ? _v.clone().normalize() : null;
      yield;
    }
    this.alarmDir = null; this.alarmed = false; this.speedMul = 1;
  }

  *taskQueen() {
    this.taskType = 'queen';
    while (true) {
      this.setGoalPoint(this.world.nav.randomPointIn('queen', this.world.rnd));
      let t = 0;
      while (!this.arrived && t < 12 && !this.failed) { t += this.dt; this.moving = true; yield; }
      this.moving = false;
      yield* this.wait(8 + Math.random() * 12, true);
    }
  }

  // Elección por utilidad. Cada candidata: respuesta por umbral al estímulo (colectivo o
  // individual) × modificadores internos; se elige con softmax para conservar variabilidad.
  chooseTask() {
    if (this.caste === 'queen') return this.taskQueen();
    if (this.carrying) { const it = this.carrying; this.drop(); if (it) it.claimedBy = null; }
    if (this.hunger > 0.6) { this.utils = [['eat', 1]]; return this.taskEat(false); }
    const s = this.world.colony.stimuli;
    const young = this.age < this.lifespan * 0.3; // 0.6: polietismo relativo a la longevidad propia (etapas «recién emergida» y «joven»)
    const th = { ...this.thresholds };
    if (young) { th.nurse *= 0.5; th.forage *= 1.6; th.defend *= 1.8; th.explore *= 1.4; } else { th.forage *= 0.6; th.nurse *= 1.4; th.defend *= 0.8; }
    const en = this.energy, act = 0.25 + 0.75 * Math.min(1, en / 0.6); // actividad limitada por la energía
    const role = this.role;
    const spec = (k) => (ROLE_OF[k] === role ? 1.25 : 1); // especialización: práctica previa
    const mt = this.memory.threat;
    const threatKnown = mt && this.time - mt.t < 40 && ((mt.who && !mt.who.dead && !mt.who.fled && !mt.who.removed) || !!this.nearThreat(30));
    const novelty = this.explorationNeed();
    const U = {
      forage: resp(s.forage, th.forage) * act * spec('forage') + (this.bestFoodMemory() ? 0.15 : 0) + (this.hunger > 0.3 && this.crop < 0.2 ? 0.25 * act : 0)
        + resp(this.recruited, 0.3) * 0.9 * act + resp(this.stim.trail + this.stim.food * 0.5, 0.6) * 0.25 * act,
      nurse: resp(s.nurse, th.nurse) * act * spec('nurse') * (young ? 1.2 : 1),
      feedQueen: resp(s.feedQueen, th.feedQueen) * act * spec('feedQueen'),
      clean: resp(s.clean, th.clean) * act * spec('clean'),
      removeWaste: resp(s.removeWaste, th.removeWaste) * act * spec('removeWaste'),
      feedNestmate: this.crop > 0.3 || s.feedNestmate > 0.5 ? resp(s.feedNestmate, th.feedNestmate) * act * spec('feedNestmate') * (0.5 + this.crop) : 0,
      explore: resp(novelty * 0.45, th.explore) * 0.8 * act * spec('explore') * (1 - this.alert * 0.6),
      patrol: resp(s.patrol + this.alert * 0.4, th.patrol) * act * spec('patrol'),
      investigate: this.stim.point ? 0.35 + this.alert * 0.6 : 0,
      defend: threatKnown ? resp(s.defend + this.alert * 0.5, th.defend) * act * (this.hp > 0.4 ? 1.4 : 0.2) : 0,
      rest: resp(s.rest, th.rest) * 0.8 + (1 - en) * (1 - en) * 1.8 + (this.hp < 0.6 ? 0.4 : 0),
      // 0.6: construcción (ampliar el nido si está abarrotado; sacar bolitas sueltas)
      dig: this.age > 180 ? ((resp(s.dig || 0, th.dig) * 0.85 + resp(s.carrySoil || 0, th.dig) * 0.6) * act * spec('dig') + this.localWork() * act) : 0,
    };
    // softmax (temperatura baja = más determinista)
    const tau = 0.12;
    const keys = Object.keys(U);
    let max = -Infinity; for (const k of keys) max = Math.max(max, U[k]);
    let sum = 0; const w = keys.map(k => { const v = Math.exp((U[k] - max) / tau); sum += v; return v; });
    let r = Math.random() * sum, pick = 'rest';
    for (let i = 0; i < keys.length; i++) { r -= w[i]; if (r <= 0) { pick = keys[i]; break; } }
    this.utils = keys.map(k => [k, U[k]]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    this.reinforce(pick);
    switch (pick) {
      case 'forage': return this.taskForage();
      case 'nurse': return this.taskNurse();
      case 'feedQueen': return this.taskFeedQueen();
      case 'clean': return this.taskClean();
      case 'removeWaste': return this.taskRemoveWaste();
      case 'feedNestmate': return this.taskFeedNestmate();
      case 'explore': return this.taskExplore();
      case 'patrol': return this.taskPatrol();
      case 'investigate': return this.taskInvestigate();
      case 'defend': return this.taskDefend();
      case 'dig': return this.taskDig();
      default: return this.taskRest();
    }
  }

  // Umbral variable: la tarea elegida baja su umbral; las demás suben un poco (aprendizaje/olvido)
  reinforce(k) {
    const T = this.thresholds;
    for (const key in T) {
      if (key === k) T[key] = Math.max(0.08, T[key] - 0.025);
      else if (key !== 'rest') T[key] = Math.min(0.95, T[key] + 0.004);
    }
  }

  // Necesidad de explorar: cuánto tiempo hace que no visita la zona menos conocida
  explorationNeed() {
    const now = this.time;
    let oldest = 0;
    for (const c of this.world.layout.chambers) {
      if (c.type === 'entrance') continue;
      const last = this.memory.visits[c.id];
      const age = last == null ? 300 : now - last;
      if (age > oldest) oldest = age;
    }
    return Math.min(1, oldest / 300);
  }

  // ---------- memoria espacial local ----------
  rememberFood(p, t = this.time) {
    const m = this.memory.food;
    const near = m.find(e => e.p.distanceTo(p) < 5);
    if (near) { near.t = Math.max(near.t, t); return; }
    m.push({ p: p.clone(), t });
    if (m.length > 5) { m.sort((a, b) => b.t - a.t); m.length = 5; }
  }
  forgetFood(e) { this.memory.food = this.memory.food.filter(x => x !== e); }
  bestFoodMemory() {
    const now = this.time;
    this.memory.food = this.memory.food.filter(e => now - e.t < 240);
    let best = null;
    for (const e of this.memory.food) if (!best || e.t > best.t) best = e;
    return best;
  }
  noteThreat(p, t = this.time, who = null) {
    if (!this.memory.threat || this.memory.threat.t <= t) this.memory.threat = { p: p.clone(), t, who: who || this.memory.threat?.who || null };
  }

  // Percepción interna periódica (2 Hz): estímulos ambientales, alerta y memoria
  sense(dt) {
    const W = this.world, p = this.pos, now = this.time;
    const st = this.stim;
    const f = W.field;
    st.alarm = f.sample('alarm', p.x, p.y, p.z);
    st.trail = f.sample('trail', p.x, p.y, p.z);
    st.recruit = f.sample('recruit', p.x, p.y, p.z);
    st.nest = f.sample('nest', p.x, p.y, p.z);
    st.food = f.sample('food', p.x, p.y, p.z);
    // huella de olor de colonia (reconocimiento y orientación); la reina deja mucha más
    f.deposit('nest', p, this.caste === 'queen' ? 1.0 : 0.15);
    // reclutamiento: excita a la obrera (decae en ~20 s)
    if (st.recruit > 0.15) this.recruited = Math.min(1, Math.max(this.recruited, st.recruit));
    st.temp = W.env.temperature(p);
    st.hum = W.env.humidity(p);
    // vibraciones del sustrato (sólo con las patas apoyadas): intruso y movimiento intenso
    st.vib = 0; st.kind = null;
    // 0.5: cualquier amenaza (intruso del nido, araña, hormiga de otra colonia)
    for (const intr of W.eco?.threats?.() || []) {
      const d = intr.pos.distanceTo(p);
      if (d > 30) continue;
      if (this.walker.attached) {
        const a = intr.vibration / (1 + (d / 8) ** 2);
        if (a > 0.06 && a > st.vib) { st.vib = a; st.kind = 'intruder'; if (!st.point && this.taskType !== 'defend') st.point = intr.pos.clone(); }
      }
      if (d < 7) { this.noteThreat(intr.pos, now, intr); }
      // reconocimiento: al contacto, un cuerpo sin olor de colonia es un extraño
      if (intr.nearestPoint(p, _w) < 2.5) {
        if (this.alert < 0.9) W.field.deposit('alarm', p, 1.0);
        this.alert = 1;
        this.noteThreat(intr.pos, now, intr);
      }
    }
    // nivel de alerta: sube con alarma y vibraciones extrañas, baja con el tiempo
    this.alert = Math.min(1, this.alert + (st.alarm * 0.9 + st.vib * 0.8) * 0.5);
    // memoria: zona visitada y alimento a la vista (no en la despensa)
    const loc = W.nav.locate(p).chamber;
    if (loc) this.memory.visits[loc.id] = now;
    if (Math.random() < 0.5) {
      for (const it of W.items) {
        if (it.removed || it.carriedBy || it.category !== 'food') continue;
        if (it.pos.distanceToSquared(p) < 25 && !this.inStorage(it)) this.rememberFood(it.pos, now);
      }
    }
  }

  // Encuentro antenal: breve pausa cara a cara; se comparte alerta, memoria y, si hay hambre, alimento
  tryEncounter(ants) {
    if (this.encCd > 0 || this.encT > 0 || this.alarmed || this.biting || this.taskType === 'defend') return;
    let other = null, bd = 4.4;
    for (const o of ants) {
      if (o === this || o.dead || o.caste !== 'worker' || o.encT > 0 || o.encCd > 0 || o.biting || o.alarmed) continue;
      const d2 = o.pos.distanceToSquared(this.pos);
      if (d2 < bd) { bd = d2; other = o; }
    }
    if (!other) return;
    const dur = 0.7 + Math.random() * 0.5;
    this.encT = other.encT = dur;
    this.partner = other; other.partner = this;
    this.encCd = 6 + Math.random() * 8; other.encCd = 6 + Math.random() * 8;
    this.exchange(other);
    this.world.colony.counters.encounters++;
  }
  exchange(o) {
    // alerta: se contagia atenuada
    const a = Math.max(this.alert, o.alert) * 0.7;
    this.alert = Math.max(this.alert, a); o.alert = Math.max(o.alert, a);
    // 0.4: no se transmiten lugares (las hormigas no comunican coordenadas). Quien acaba de
    // encontrar comida (o la lleva) contagia excitación de forrajeo: la otra sale a buscar
    // y seguirá el rastro químico que encuentre.
    const fresh = (x) => !!x.carrying && x.carrying.category === 'food' || (x.bestFoodMemory() && this.time - x.bestFoodMemory().t < 60);
    if (fresh(this)) o.recruited = Math.max(o.recruited, 0.5);
    if (fresh(o)) this.recruited = Math.max(this.recruited, 0.5);
    // trofalaxis espontánea si una tiene hambre y la otra el buche lleno
    if (o.hunger > 0.45 && this.crop > 0.25) this.trophallaxis(o);
    else if (this.hunger > 0.45 && o.crop > 0.25) o.trophallaxis(this);
  }

  // Mordedura recibida (intruso)
  hurt(amount, cause, from) {
    if (this.dead) return;
    this.hp -= amount;
    this.alert = 1;
    if (from) this.noteThreat(from.pos);
    this.world.field.deposit('alarm', this.pos, 1.2);
    if (this.hp <= 0) { this.die(cause); return; }
    // herida y sin estar defendiendo (o ya muy débil): huir hacia el interior del nido
    if (this.caste === 'worker' && (this.taskType !== 'defend' || this.hp < 0.35) && this.taskType !== 'flee') {
      this.releaseClaims(); if (this.carrying) this.drop();
      this.biting = false;
      this.interruptWith(this.taskFlee(from));
    }
  }

  *taskEscapeWater() {
    this.taskType = 'escapeWater';
    this.speedMul = 1.3;
    const L = this.world.layout.chambers.filter(c => !c.flooded && c.type !== 'entrance' && c.type !== 'midden');
    let best = 'ante', bd = Infinity;
    for (const c of L) { const d = Math.hypot(c.center.x - this.pos.x, c.center.y - this.pos.y, c.center.z - this.pos.z) - (c.center.y > this.pos.y ? 6 : 0); if (d < bd) { bd = d; best = c.id; } }
    yield* this.goTo(best);
    this.speedMul = 1;
  }
  *taskFlee(from) {
    this.taskType = 'flee';
    this.speedMul = 1.7;
    const away = from ? this.pos.clone().sub(from.pos).normalize() : null;
    if (away) { this.wiggleDir.copy(away); this.wiggleT = 0.8; }
    yield* this.goTo(this.world.nav.isOutdoor(this.pos) ? 'ante' : this.age < 300 ? 'brood1' : 'rest');
    this.speedMul = 1;
  }

  // ---------- bucle ----------
  update(dt, ants) {
    this.dt = dt;
    if (this.dead) return;
    this.age += dt;
    if (this.caste === 'worker') {
      // alimentación: en aire seco se pierde agua más deprisa (simplificación: más hambre)
      const dry = this.stim.hum < 62 ? 1.2 : 1;
      // 0.6: metabolismo de ectotermo: se gasta menos en reposo y con frío (simplificación lineal)
      const met = (this.taskType === 'rest' && !this.moving ? 0.5 : 1) * Math.max(0.5, Math.min(1.15, (this.stim.temp - 8) / 14));
      // 0.8: las obreras adultas gastan poco (la mayor parte del alimento va a las larvas): 720 s (antes 420)
      this.hunger = Math.min(1, this.hunger + dt / 720 * dry * met);
      if (this.hunger > 0.75 && this.crop > 0) { const t = Math.min(this.crop, dt * 0.03); this.crop -= t; this.hunger -= t * 2; }
      // 0.8: con el buche y el hambre al límite la obrera tira de sus reservas corporales unos 8 min
      // (antes 1 min) y reduce su actividad; las colonias reales aguantan mucho más sin comer [Inference]
      if (this.hunger >= 1) { this.starve += dt; this.energy = Math.min(this.energy, 0.35); if (this.starve > 480) { this.die('inanición'); return; } } else this.starve = Math.max(0, this.starve - dt * 2);
      // 0.6: envejecimiento y muerte por vejez
      if (this.age > this.lifespan) { this.die('vejez'); return; }
      // energía: se gasta al moverse y trabajar, se recupera en reposo
      const resting = this.taskType === 'rest' && !this.moving;
      const stg = stageOf(this.age, this.lifespan);
      this.stage = stg;
      if (resting) this.energy = Math.min(stg.maxEnergy, this.energy + dt * (this.hunger < 0.9 ? 0.03 : 0.008));
      else this.energy = Math.max(0, this.energy - dt * (0.0012 + 0.0032 * Math.min(1.5, this.walker.speed / 7)));
      if (this.hp < stg.maxHealth && this.hunger < 0.6) this.hp = Math.min(stg.maxHealth, this.hp + dt / 240);
      this.alert = Math.max(0, this.alert - dt / 35);
      // función: historia de dedicación con olvido lento (~10 min)
      const rk = ROLE_OF[this.taskType];
      if (rk) this.hist[rk] = (this.hist[rk] || 0) + dt;
      if (Math.random() < dt) { for (const k in this.hist) this.hist[k] *= 0.9983; }
      // percepción interna
      this.senseT -= dt;
      if (this.senseT <= 0) { this.senseT = 0.5; this.sense(0.5); }
      // alarma: interrumpe la tarea actual (si se conoce una amenaza cercana, defensa)
      this.alarmCheck -= dt;
      if (this.alarmCheck <= 0) {
        this.alarmCheck = 0.5;
        if (!this.alarmed && this.taskType !== 'defend' && this.stim.alarm > 0.35) {
          const near = !!this.nearThreat(30);
          this.releaseClaims();
          if (this.carrying) this.drop();
          this.interruptWith(near && this.age > 150 && this.hp > 0.4 && this.energy > 0.1 ? this.taskDefend() : this.taskAlarm());
        }
      }
      // 0.5: exterior: impactos de lluvia, ráfagas y refugio cuando llueve
      const Wx = this.world.weather;
      if (Wx) {
        const hz = Wx.hazards(this.walker, dt);
        if (hz) this.world.colony.counters.weatherHits = (this.world.colony.counters.weatherHits || 0) + 1;
        this.shelterCheck = (this.shelterCheck || 0) - dt;
        if (this.shelterCheck <= 0) {
          this.shelterCheck = 1;
          if (Wx.rain > 0.35 && this.world.nav.isOutdoor(this.pos) && !['shelter', 'flee', 'carryFood', 'carryCrop', 'defend'].includes(this.taskType)) {
            this.releaseClaims(); if (this.carrying) this.drop();
            this.interruptWith(this.taskShelter());
          }
          // 0.8: bajo el agua de una cámara anegada: salir a una cámara seca (salvo quien rescata cría)
          else if (this.caste === 'worker' && this.world.events?.submerged(this.pos) && !['escapeWater', 'moveBrood', 'flee', 'defend'].includes(this.taskType) && !(this.carrying && this.carrying.category === 'brood')) {
            this.releaseClaims(); if (this.carrying) this.drop();
            this.interruptWith(this.taskEscapeWater());
          }
        }
      }
      // encuentros antenales
      this.encCd -= dt;
      this.encCheck -= dt;
      if (this.encCheck <= 0) { this.encCheck = 0.4; this.tryEncounter(ants); }
    }
    if (this.caste === 'queen') { this.senseT -= dt; if (this.senseT <= 0) { this.senseT = 0.5; this.world.field.deposit('nest', this.pos, 1.0); } }
    else this.recruited = Math.max(0, this.recruited - dt / 20);
    if (this.encT > 0) {
      // pausa del encuentro: la tarea queda suspendida (no cancelada)
      this.encT -= dt;
      this.moving = false;
      this.antennate = Math.random() < 0.25;
      if (this.partner && !this.partner.dead) this.look.copy(this.partner.pos);
      if (this.encT <= 0) { this.partner = null; this.antennate = false; }
    } else {
      if (!this.task) this.task = this.chooseTask();
      const r = this.task.next();
      if (r.done) { this.task = null; this.taskType = 'idle'; this.moving = false; this.clearTransient(); }
    }

    this.steer(dt, ants);
    if (this.laying && (this.carrying || this.cropTrail)) this.world.field.mark('trail', this.pos, 2.2 * dt * (this.layAmount || 1), this.trailKey);

    // modelo
    const m = this.model.root;
    m.position.copy(this.walker.pos);
    m.quaternion.slerp(this.walker.quat, Math.min(1, dt * 14));
    const camD = this.world.camera.position.distanceTo(this.pos);
    this.camD = camD;
    // visibilidad (malla completa / impostor / oculta por el terreno): la decide main.js cada fotograma
    this.velocity.subVectors(this.walker.pos, this.prevPos).divideScalar(Math.max(dt, 1e-4));
    this.prevPos.copy(this.walker.pos);
    if (camD < 55) {
      // mirada: objetivo cercano o algo delante, con pequeños cambios de atención
      this.lookT -= dt;
      if (this.encT > 0 || this.biting) { /* mira a la compañera o al intruso */ } else if (this.lookT <= 0) {
        this.lookT = 0.6 + Math.random() * 1.5;
        const tgt = this.carrying ? null : (this.finalPoint && this.finalPoint.distanceTo(this.pos) < 5 ? this.finalPoint : null);
        if (tgt) this.look.copy(tgt);
        else this.look.copy(this.pos).addScaledVector(this.walker.forward, 6).addScaledVector(_r.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), 4);
      }
      const near = this.finalPoint && !this.carrying && this.finalPoint.distanceTo(this.pos) < 2.6 && (this.taskType === 'forage' || this.taskType === 'clean' || this.taskType === 'removeWaste' || this.taskType === 'moveBrood');
      this.model.update(dt, {
        speed: this.walker.speed, carrying: !!this.carrying, laying: this.laying, sensing: this.followTrail || this.taskType === 'investigate', antennate: this.antennate || this.encT > 0, alarm: this.alarmed || this.biting || this.alert > 0.7,
        look: this.look, mandible: this.biting ? (Math.random() < 0.15 ? 'snap' : 'open') : near ? 'open' : null,
        ik: camD < 30 ? { grid: this.world.grid, up: this.walker.up, vel: this.velocity, attached: this.walker.attached } : null,
      });
    }
    if (this.carrying) {
      const grip = m.localToWorld(this.model.gripLocal.clone());
      this.carrying.followGrip(grip, m.quaternion);
    }
  }

  // 0.8.1: estado pasajero que pone cada tarea mientras dura. Al sustituir una tarea a medias (herida,
  // alarma, lluvia, agua) el generador anterior no llega a limpiarlo: una obrera herida durante la alarma
  // conservaba «alarmed» y corría en línea recta, ignorando su ruta, hasta el borde del prado.
  clearTransient() {
    this.alarmed = false; this.alarmDir = null; this.chemMode = null; this.chemDir = null;
    this.followTrail = false; this.biting = false; this.laying = false; this.speedMul = 1;
  }
  interruptWith(task) {
    if (this.task && this.task.return) { try { this.task.return(); } catch (_) { /* generador ya cerrado */ } }
    this.clearTransient();
    this.task = task;
  }

  releaseClaims() {
    for (const it of this.world.items) if (it.claimedBy === this) it.claimedBy = null;
  }

  steer(dt, ants) {
    const W = this.walker;
    const move = _w.set(0, 0, 0);
    // ectotermia: más lentas en zonas frías, algo más rápidas en las cálidas (simplificación lineal)
    const tf = Math.max(0.75, Math.min(1.12, 0.8 + (this.stim.temp - 17) * 0.035));
    const ef = this.energy < 0.1 ? 0.65 : 1;
    let speed = this.speedBase * this.speedMul * (this.hunger > 0.95 ? 0.6 : 1) * (this.caste === 'queen' ? 1 : tf * ef * (this.stage ? this.stage.speed : 1));
    if (this.moving) {
      let dir = null;
      if (this.alarmed) {
        dir = this.alarmDir ? _v.copy(this.alarmDir) : _v.copy(W.forward);
      } else if (this.chemMode && this.chemDir) {
        dir = _v.copy(W.forward).lerp(this.chemDir, 0.6).normalize();
      } else if (this.finalPoint || this.path.length) {
        let target;
        if (this.pathIdx < this.path.length) {
          const node = this.path[this.pathIdx];
          target = node.pos;
          // 0.8.1: tras una recuperación se vuelve al punto anterior y hay que alcanzarlo de verdad (tightIdx)
          const tight = this.tightIdx === this.pathIdx;
          if (this.pos.distanceTo(target) < (tight ? 1.5 : node.reach + 1.0)) { this.pathIdx++; if (tight) this.tightIdx = -1; }
          // atajo: si el siguiente nodo ya está cerca, saltar
          else if (!tight && this.pathIdx + 1 < this.path.length && this.pos.distanceTo(this.path[this.pathIdx + 1].pos) < this.path[this.pathIdx + 1].reach + 1.0) this.pathIdx += 2;
        } else if (this.finalPoint) {
          target = this.finalPoint;
          const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
          if (this.pos.distanceTo(target) < 2.0 || (Math.hypot(dx, dz) < 1.6 && Math.abs(target.y - this.pos.y) < 4)) { this.arrived = true; }
        } else this.arrived = true;
        if (target) {
          dir = _v.subVectors(target, this.pos).normalize();
          this.checkProgress(dt, target);
        }
      } else {
        dir = _v.copy(W.forward);
      }
      if (this.followTrail) {
        const tdir = this.trailDirection();
        if (tdir) dir = (dir || _v).lerp(tdir, 0.75).normalize();
        else dir.addScaledVector(_r.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), 0.6).normalize();
      }
      if (dir) {
        // si el objetivo queda casi en la normal (p. ej. un pozo encima), seguir avanzando
        const n = W.up;
        const tang = dir.clone().addScaledVector(n, -dir.dot(n));
        if (tang.length() < 0.35) {
          // el objetivo está "en el aire" delante de la superficie (típico desde el techo): dejarse caer hacia él
          if (dir.dot(n) > 0.6 && dir.y < 0.2 && !this.alarmed && (this.path.length || this.finalPoint)) W.leap(dir, 9);
          else if (dir.dot(n) > 0.6) dir.copy(this.wallToward(dt, dir)); // objetivo encima (abertura en el techo): buscar una pared por la que trepar
          else dir.copy(W.forward).addScaledVector(tang, 1);
        }
        move.addScaledVector(dir.normalize(), speed);
        // preferencia por el suelo cuando se está en una pared
        // (salvo si el objetivo está más arriba: ahí estorbaría la subida por un pozo)
        if (dir.y < 0.3) move.y -= speed * 0.3 * (1 - Math.abs(n.y));
      }
      // atasco
      if (this.wiggleT > 0) {
        this.wiggleT -= dt;
        move.copy(this.wiggleDir).multiplyScalar(speed);
      } else {
        this.stuckT += dt;
        if (this.stuckT > 2.5) {
          if (this.pos.distanceTo(this.stuckPos) < 1.2) {
            this.stuckCount++;
            this.wiggleT = 1.2;
            this.wiggleDir.set(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5).normalize();
            if (this.stuckCount > 5) this.failed = true;
            // 0.8.1: con una ruta de puntos de paso en curso no se recalcula (eso reiniciaba el control de progreso
            // y la obrera podía repetir el mismo atasco indefinidamente); de eso se encarga checkProgress
            else if (this.finalPoint && !this.followTrail && this.pathIdx >= this.path.length) { const fp = this.finalPoint.clone(); this.setGoalPoint(fp); this.stuckCount = Math.max(this.stuckCount, 1); }
          } else this.stuckCount = Math.max(0, this.stuckCount - 1);
          this.stuckT = 0; this.stuckPos.copy(this.pos);
        }
      }
    }
    // 0.5: en un charco, nadar hacia la orilla
    if (W.inWater) { const pd = W.inWater; move.set(this.pos.x - pd.x, 0, this.pos.z - pd.z).normalize().multiplyScalar(speed); }
    // criaturas grandes: no atravesarlas
    for (const b of this.world.eco?.bodyList || []) {
      const d = b.pos.distanceTo(this.pos), R = b.radius + 1.2;
      if (d < R && d > 1e-3) move.addScaledVector(_r.subVectors(this.pos, b.pos).normalize(), (R - d) * 6);
    }
    // separación entre hormigas
    for (const o of ants) {
      if (o === this) continue;
      const d2 = o.pos.distanceToSquared(this.pos);
      if (d2 < 3.2 && d2 > 1e-6) {
        _r.subVectors(this.pos, o.pos).multiplyScalar((3.2 - d2) * 0.9);
        move.add(_r);
      }
    }
    W.step(dt, move, this.caste === 'queen' ? 2 : 7);
  }

  // Dirección tangente hacia la pared más cercana (para subir a una abertura que queda encima).
  // Se recalcula cada 1,5 s para no oscilar.
  wallToward(dt, dir) {
    this.wallT = (this.wallT || 0) - dt;
    if (this.wallT > 0 && this.wallDir) return this.wallDir;
    const W = this.walker, n = W.up, g = this.world.grid;
    const o = this.pos.clone().addScaledVector(n, 0.5);
    const along = dir.clone().addScaledVector(n, -dir.dot(n));
    let best = null, bs = Infinity;
    for (let k = 0; k < 8; k++) {
      const t = W.forward.clone().addScaledVector(n, -W.forward.dot(n)).normalize().applyAxisAngle(n, k * Math.PI / 4);
      const d = g.raycast(o, t, 12, 0);
      const sc = d - 3 * t.dot(along); // preferir la pared del lado del objetivo
      if (sc < bs) { bs = sc; best = t; }
    }
    this.wallDir = best || W.forward.clone();
    this.wallT = 1.5;
    return this.wallDir;
  }

  // Recuperación por falta de progreso (0.3): detecta también los vaivenes en los que la
  // hormiga se mueve pero no se acerca a su siguiente punto (p. ej. al pie de un pozo empinado).
  checkProgress(dt, target) {
    const key = this.pathIdx + '/' + this.path.length;
    const d = this.pos.distanceTo(target);
    if (this.prog === undefined || this.prog.key !== key || this.prog.target !== target) {
      this.prog = { key, target, best: d, t: 0, fails: this.prog && this.prog.target === target ? this.prog.fails : 0 };
      return;
    }
    const P = this.prog;
    if (d < P.best - 0.8) { P.best = d; P.t = 0; return; }
    P.t += dt;
    if (P.t < (this.pathIdx >= this.path.length && d < 5 ? 3 : 6)) return;
    // último tramo hacia un punto cualquiera de una cámara: si ya está cerca, basta
    if (this.pathIdx >= this.path.length && target === this.finalPoint && d < 5) { this.arrived = true; P.t = 0; return; }
    P.t = 0; P.best = d; P.fails++;
    this.goalFails = (this.goalFails || 0) + 1;
    this.world.colony.counters.navRecoveries = (this.world.colony.counters.navRecoveries || 0) + 1;
    if (P.fails >= 3 || this.goalFails >= 5) { this.failed = true; P.fails = 0; this.goalFails = 0; return; }
    // 0.8.1: 1ª recuperación de un tramo: volver al punto de paso anterior y alcanzarlo de verdad (suele ser la
    // boca de un túnel que se dio por pasada desde la pared de debajo); después, saltarse este punto si hay otro.
    if (P.fails === 1 && this.pathIdx > 0 && this.pathIdx <= this.path.length - 1 && !this.path[this.pathIdx - 1].chamberId) { this.pathIdx--; this.tightIdx = this.pathIdx; }
    else if (this.pathIdx < this.path.length - 1) this.pathIdx++;
    this.wiggleT = 1.6;
    this.wiggleDir.subVectors(this.pos, target).normalize().add(_r.set(Math.random() - 0.5, 0.3, Math.random() - 0.5)).normalize();
  }

  trailDirection() {
    const f = this.world.field, W = this.walker;
    let best = null, bv = 0.12;
    for (const a of [-0.7, 0, 0.7]) {
      _r.copy(W.forward).applyAxisAngle(W.up, a);
      const p = this.pos;
      const v = f.sample('trail', p.x + _r.x * 2.2, p.y + _r.y * 2.2, p.z + _r.z * 2.2) + f.sample('food', p.x + _r.x * 2.2, p.y + _r.y * 2.2, p.z + _r.z * 2.2) * 0.8;
      if (v > bv) { bv = v; best = _r.clone(); }
    }
    return best;
  }

  die(cause = 'inanición') {
    if (this.dead) return;
    this.dead = true;
    this.world.field.endMark?.(this.trailKey);
    this.releaseClaims();
    this.drop();
    this.world.onAntDeath(this, cause);
  }

  info() {
    const th = this.memory.threat;
    return {
      label: this.label, task: this.taskName, hunger: this.hunger, crop: this.crop, stage: this.caste === 'queen' ? 'Reina' : stageOf(this.age, this.lifespan).name, lifespan: this.lifespan,
      carrying: this.carrying ? this.carrying.info.name : null, age: this.age,
      energy: this.energy, alert: this.alert, hp: this.hp, role: this.caste === 'queen' ? ROLE_NAMES.queen : this.roleName,
      temp: this.stim.temp, hum: this.stim.hum, alarm: this.stim.alarm, vib: this.stim.vib,
      foodMem: this.memory.food.length, places: Object.keys(this.memory.visits).length,
      threatAge: th ? this.time - th.t : null,
      utils: this.utils.map(([k, v]) => [TASK_NAMES[k] || k, v]),
      encounter: this.encT > 0,
      chem: { trail: this.stim.trail, recruit: this.stim.recruit, nest: this.stim.nest, food: this.stim.food, recruited: this.recruited },
    };
  }

  serialize() {
    const p = this.pos, f = this.walker.forward;
    return { id: this.id, caste: this.caste, p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], f: [+f.x.toFixed(3), +f.y.toFixed(3), +f.z.toFixed(3)], hunger: +this.hunger.toFixed(3), crop: +this.crop.toFixed(3), age: Math.round(this.age), th: this.thresholds, en: +this.energy.toFixed(3), al: +this.alert.toFixed(3), hp: +this.hp.toFixed(3), ls: this.lifespan, hist: Object.fromEntries(Object.entries(this.hist).map(([k, v]) => [k, Math.round(v)])) };
  }
}

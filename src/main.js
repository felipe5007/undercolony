// UNDERCOLONY — punto de entrada. Ensambla los módulos y gestiona menú, guardado y bucle.

import * as THREE from 'three';
import { Engine } from './engine/engine.js';
import { AmbientAudio } from './engine/audio.js';
import { generateNestLayout } from './world/nestGenerator.js';
import { SDFGrid } from './world/sdfGrid.js';
import { buildTerrain, createTerrainMaterial } from './world/terrain.js';
import { Surface, WALK } from './world/surface.js';
import { WorldSDF } from './world/worldSDF.js';
import { buildOutdoor } from './world/outdoorMeshes.js';
import { Weather } from './ecosystem/weather.js';
import { mulberry32 } from './world/noise.js';
import { NavGraph } from './navigation/navGraph.js';
import { PheromoneField, CHANNELS, CHANNEL_NAMES, DEFAULT_CONFIG, CONFIG_LIMITS, CHANNEL_COLORS, cloneConfig } from './pheromones/pheromoneField.js';
import { Colony, POP_DEFAULT, POP_MIN, POP_MAX } from './colony/colony.js';
import { AntImpostors } from './animation/antImpostors.js';
import { Item, resetItemIds } from './colony/items.js';
import { AntAgent, resetAntIds } from './ai/antAgent.js';
import { Ecosystem } from './ecosystem/ecosystem.js';
import { Environment } from './ecosystem/environment.js';
import { SenseView } from './perception/senseView.js';
import { Player } from './player/player.js';
import { Input } from './player/input.js';
import { CameraRig } from './camera/cameraRig.js';
import { HUD } from './ui/hud.js';
import { loadSave, writeSave, clearSave, storageAvailable } from './persistence/save.js';
import { Excavation, applyOp, opsFromFlat } from './world/excavation.js';
import { Chronicle } from './colony/chronicle.js';
import { Soil } from './world/soil.js';
import { StructuralEvents } from './world/structuralEvents.js';
import { Architecture } from './colony/architecture.js';
import { Ecology } from './ecosystem/ecology.js';

export const VERSION = '0.8.1';
const $ = (id) => document.getElementById(id);

const engine = new Engine($('view'));
const input = new Input(engine.renderer.domElement);
const audio = new AmbientAudio();
const hud = new HUD();
let world = null;
let state = 'menu'; // menu | playing | paused
let autosaveT = 30;
let lastSaveAt = null;
let saveFailed = false;
let worldFromSave = false; // el mundo actual se cargó del guardado y aún no se ha jugado

// población inicial elegida en el menú (se recuerda en este navegador)
const POP_KEY = 'undercolony.population';
function readPop() {
  let v = POP_DEFAULT;
  try { const r = parseInt(localStorage.getItem(POP_KEY), 10); if (r >= POP_MIN && r <= POP_MAX) v = r; } catch (_) { /* sin almacenamiento */ }
  return v;
}
let population = readPop();

// propiedades de las señales químicas (se recuerdan en este navegador)
const CHEM_KEY = 'undercolony.chem.v1';
function readChem() {
  try { const r = JSON.parse(localStorage.getItem(CHEM_KEY)); if (r && typeof r === 'object') return cloneConfig(r); } catch (_) { /* sin almacenamiento o dato inválido */ }
  return cloneConfig();
}
let chemConfig = readChem();

// niveles de simulación por distancia a la cámara (0.3)
// near/mid: IA cada fotograma / cada 2 / cada 3; impostor: más allá se dibuja la versión barata;
// far: más allá no se dibuja (la niebla del nido ya la oculta casi por completo).
export const LOD = { near: 25, mid: 50, impostor: 30, far: 90 };
const _cv = new THREE.Vector3(), _cp = new THREE.Vector3();

// Visibilidad de las hormigas: oclusión por el terreno (rayo contra el SDF, escalonado entre
// fotogramas), malla completa cerca, impostor instanciado lejos.
function updateAntVisibility(W) {
  const cam = engine.camera.position;
  W.visFrame = (W.visFrame || 0) + 1;
  for (const a of W.ants) {
    const d = cam.distanceTo(a.pos);
    a.camD = d;
    if ((W.visFrame + a.id) % 6 === 0 || a.occluded === undefined) {
      if (d < 4 || !W.lodEnabled) a.occluded = false;
      else {
        let occ = true;
        for (const h of [0.2, 1.3]) {
          _cp.copy(a.pos).addScaledVector(a.walker.up, h);
          const dd = cam.distanceTo(_cp);
          _cv.subVectors(_cp, cam).divideScalar(dd);
          if (W.grid.raycast(cam, _cv, dd, 0, true) >= dd - 0.9) { occ = false; break; }
        }
        a.occluded = occ;
      }
    }
    const near = d < (a.caste === 'queen' ? 110 : W.impostorDist);
    a.model.root.visible = a === W.followed || (!a.occluded && near);
  }
}

// ---------------- construcción del mundo ----------------
function buildWorld(seed, digOps = []) {
  if (world) disposeWorld();
  const t0 = performance.now();
  const scene = engine.scene;
  const layout = generateNestLayout(seed);
  const under = new SDFGrid(layout);
  // 0.5: superficie exterior continua con el nido (mismo campo de distancia, misma malla de suelo)
  const surface = new Surface(seed, layout);
  under.bakeSurface(surface);
  const grid = new WorldSDF(under, surface);
  // 0.7: grafo de navegación con su estado de referencia ANTES de repetir las excavaciones,
  // para que los derrumbes y rellenos guardados aparezcan como pasos bloqueados (reparables)
  const nav = new NavGraph(layout);
  nav.grid = grid; nav.surface = surface;
  nav.initBaseline();
  // 0.6: túneles excavados y paredes construidas en partidas anteriores
  for (const op of digOps) applyOp(under, op);
  for (const op of digOps) if (op[0] === 0) nav.addDugNode(new THREE.Vector3(op[1], op[2], op[3]));
  const pendingBlocked = digOps.some(o => o[0] === 1) ? nav.recheck([under.min.x, under.min.y, under.min.z, under.max.x, under.max.y, under.max.z])[0] : [];
  const terrainMat = createTerrainMaterial();
  // 0.6: índice espacial de lo excavado (para teñir la tierra recién removida)
  const digIdx = new Map(), DC = 4;
  const digKey = (i, j, k) => i + ',' + j + ',' + k;
  const addDig = (o) => {
    if (o[0] !== 0) return;
    const m = o[4] + 0.4;
    for (let i = Math.floor((o[1] - m) / DC); i <= Math.floor((o[1] + m) / DC); i++)
      for (let j = Math.floor((o[2] - m) / DC); j <= Math.floor((o[2] + m) / DC); j++)
        for (let k = Math.floor((o[3] - m) / DC); k <= Math.floor((o[3] + m) / DC); k++) {
          const key = digKey(i, j, k); let l = digIdx.get(key); if (!l) digIdx.set(key, l = []); l.push(o);
        }
  };
  const dugAt = (x, y, z) => {
    const l = digIdx.get(digKey(Math.floor(x / DC), Math.floor(y / DC), Math.floor(z / DC)));
    if (!l) return false;
    for (const o of l) if (Math.hypot(x - o[1], y - o[2], z - o[3]) < o[4] + 0.4) return true;
    return false;
  };
  for (const op of digOps) addDig(op);
  const terrain = buildTerrain(under, layout, surface, terrainMat, dugAt);
  terrain.addDig = addDig;
  scene.add(terrain.mesh, terrain.grains, terrain.organic, terrain.twigs);

  const outdoor = buildOutdoor(surface, terrainMat, under.noise);
  scene.add(outdoor.group);
  const field = new PheromoneField(grid, 2, chemConfig);
  scene.add(field.group);
  terrain.mesh.material.userData.chem = field.stain;

  const W = {
    seed, layout, grid, under, surface, outdoor, nav, field, scene, camera: engine.camera, audio,
    rnd: mulberry32(seed + 1), items: [], ants: [], player: null, eco: null, colony: null, rig: null,
    terrain, time: 0, frame: 0, followed: null, lodEnabled: true, impostorDist: LOD.impostor, perf: { ai: 0, n: 0 }, sceneObjects: [terrain.mesh, terrain.grains, terrain.organic, terrain.twigs, field.group, outdoor.group],
    addItem(type, pos, extra) { const it = new Item(W, type, pos, extra); W.items.push(it); return it; },
    addAnt(pos, opts) { const a = new AntAgent(W, pos, opts); W.ants.push(a); return a; },
    removeAnt(a) { a.dead = true; a.releaseClaims(); a.drop(); scene.remove(a.model.root); W.ants = W.ants.filter(x => x !== a); },
    onAntDeath(a, cause = 'inanición') {
      scene.remove(a.model.root);
      const c = W.addItem('corpse', a.pos.clone());
      c.mesh.quaternion.copy(a.model.root.quaternion);
      W.ants = W.ants.filter(x => x !== a);
      if (W.followed === a) stopFollow(`La ${a.label.toLowerCase()} ha muerto (${cause}).`);
      if (a.caste === 'queen') { W.log('La reina ha muerto. Sin reina la colonia no puede crecer.'); W.chronicle?.add(`Muere la reina (${cause}). Sin reina no habrá más huevos: la colonia está condenada a extinguirse.`, 'death'); }
      else {
        W.log(cause === 'inanición' ? 'Una obrera ha muerto de hambre.' : cause === 'vejez' ? 'Una obrera ha muerto de vejez.' : `Una obrera ha muerto (${cause}).`);
        W.chronicle?.add(`Muere la obrera nº ${a.id} (${cause}).`, 'death');
      }
      W.chronicle?.death(a.caste === 'queen' ? 'reina: ' + cause : cause);
    },
    log: (m) => hud.log(m),
  };
  W.hud = hud;
  W.env = new Environment(W);
  W.weather = new Weather(W, engine);
  scene.add(W.weather.group);
  W.sceneObjects.push(W.weather.group);
  // 0.8: director ecológico (estaciones, sequías, recursos, rivales, depredadores, personas)
  W.ecology = new Ecology(W);
  scene.add(W.ecology.group);
  W.sceneObjects.push(W.ecology.group);
  W.sense = new SenseView(W);
  W.sceneObjects.push(W.sense.group);
  W.colony = new Colony(W);
  W.eco = new Ecosystem(W);
  W.excavation = new Excavation(W);
  W.excavation.ops = digOps.map(o => o.slice());
  W.chronicle = new Chronicle(W);
  // 0.7: suelo, derrumbes/inundaciones y obras de la colonia
  W.soil = new Soil(W);
  W.events = new StructuralEvents(W);
  scene.add(W.events.group);
  W.sceneObjects.push(W.events.group);
  W.arch = new Architecture(W);
  if (pendingBlocked.length) W.arch.onEdgesChanged(pendingBlocked, []);
  // el agua de las cámaras anegadas cuenta como agua para beber y para el sonido/visión
  const swa = surface.waterAt.bind(surface);
  surface.waterAt = (x, y, z) => W.events.waterAt(x, y, z) || swa(x, y, z);
  W.rig = new CameraRig(engine.camera, grid);
  W.impostors = new AntImpostors(scene);
  W.sceneObjects.push(W.impostors.mesh);

  // Iluminación específica del nido
  const lights = new THREE.Group();
  // luz perceptiva alrededor de la jugadora (simplificación: las hormigas apenas ven en la oscuridad)
  W.perceptLight = new THREE.PointLight(0xffd0a0, 26, 46, 1.35);
  W.rimLight = new THREE.PointLight(0x8fa6c8, 5, 22, 1.4);
  lights.add(W.perceptLight, W.rimLight);
  // 0.5: la luz del día entra por la boca del nido y se apaga hacia el fondo del pozo
  const seep = new THREE.PointLight(0xdfe8ff, 14, 30, 1.5);
  seep.position.set(surface.mouth.x, surface.mouth.y - 3.5, surface.mouth.z);
  lights.add(seep);
  W.seep = seep;
  scene.add(lights);
  W.sceneObjects.push(lights);

  world = W;
  window.__uc = { world: W, engine, input, setChem: (c) => applyChem(c), newGame: (sd, pop) => { newGame(sd, pop); return window.__uc.world; }, follow: (a) => startFollow(a), stopFollow: () => stopFollow(), LOD, step: (n = 1, dt = 1 / 60, render = false) => { for (let i = 0; i < n; i++) engine.step(dt, render && i === n - 1); }, save: () => save(), load: () => { const d = loadSave(); if (d) continueGame(d); return window.__uc.world = world; }, VERSION };
  console.info(`[UNDERCOLONY] mundo generado (semilla ${seed}) en ${Math.round(performance.now() - t0)} ms; vértices: ${terrain.vertexCount}`);
  return W;
}

// 0.8.1: libera también la memoria de la GPU (geometrías, materiales, texturas y mapas de sombra).
// Antes sólo se quitaban los objetos de la escena y cada colonia nueva dejaba ~15–25 geometrías y 2 texturas sin liberar.
// Liberar un recurso compartido es seguro en Three.js: si se vuelve a usar, se sube de nuevo a la GPU.
function disposeTree(root, seen) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const v of Object.values(m)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); }
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture && !seen.has(u.value)) { seen.add(u.value); u.value.dispose(); }
      if (m.userData) for (const v of Object.values(m.userData)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); }
      m.dispose();
    }
    if (o.isLight && o.dispose) o.dispose();
  });
}
function disposeWorld() {
  const W = world;
  const roots = [];
  for (const it of W.items) { W.scene.remove(it.mesh); roots.push(it.mesh); }
  for (const a of W.ants) { W.scene.remove(a.model.root); roots.push(a.model.root); }
  for (const s of W.eco.springtails) { W.scene.remove(s.mesh); roots.push(s.mesh); }
  if (W.eco.intruder) { W.eco.intruder.remove(); roots.push(W.eco.intruder.group); }
  for (const c of [...W.eco.critters, ...W.eco.mites, ...W.eco.aphids]) { c.remove(); roots.push(c.group || c.mesh); }
  if (W.player) { W.scene.remove(W.player.model.root); roots.push(W.player.model.root); }
  for (const o of W.sceneObjects) { W.scene.remove(o); roots.push(o); }
  const seen = new Set();
  for (const r of roots) disposeTree(r, seen);
  if (W.field && W.field.tex && !seen.has(W.field.tex)) W.field.tex.dispose();
  if (W.field && W.field.stain && W.field.stain.isTexture && !seen.has(W.field.stain)) W.field.stain.dispose();
  world = null;
}

function newGame(fixedSeed, pop = population) {
  resetItemIds(); resetAntIds();
  const seed = fixedSeed ?? ((Math.random() * 1e9) | 0);
  const W = buildWorld(seed);
  W.colony.populate(pop);
  W.eco.populate();
  const start = W.nav.randomPointIn('brood1', W.rnd).add(new THREE.Vector3(0, 0.5, 0));
  W.player = new Player(W, start);
  W.rig.snapTo(W.player.walker);
  W.colony.computeStimuli();
  W.chronicle.add(`Comienza la crónica de la colonia ${W.chronicle.name}: una reina y ${pop} obreras.`, 'milestone');
  W.chronicle.add('Tu primera obrera emerge en una cámara de cría.', 'player');
  hud.log('Acabas de emerger en una cámara de cría. La colonia sigue su curso sin ti… y contigo.');
}

function continueGame(d) {
  resetItemIds(); resetAntIds();
  const W = buildWorld(d.seed, opsFromFlat(d.dig?.ops));
  W.excavation.loadMeta(d.dig);
  W.chronicle.load(d.chronicle);
  W.soil.load(d.soil);
  W.events.load(d.events);
  W.arch.load(d.arch);
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  for (const s of d.items || []) W.addItem(s.type, V(s.p), s);
  for (const a of d.ants || []) {
    const ant = W.addAnt(V(a.p), { id: a.id, caste: a.caste, hunger: a.hunger, crop: a.crop, age: a.age, thresholds: a.th, energy: a.en, alert: a.al, hp: a.hp, hist: a.hist, lifespan: a.ls });
    if (a.f) ant.walker.forward.copy(V(a.f));
    if (a.caste === 'queen') { W.colony.queen = ant; ant.hunger = d.queenHunger ?? a.hunger; }
  }
  W.colony.load(d.colony);
  if (!(d.colony && d.colony.pop)) W.colony.setPopulation(W.ants.filter(a => a.caste === 'worker').length);
  W.eco.load(d.eco);
  W.field.load(d.chem || d.trail);
  W.weather.load(d.weather);
  W.ecology.load(d.ecology);
  const p = d.player;
  W.player = new Player(W, V(p.p));
  Object.assign(W.player, { hunger: p.hunger, crop: p.crop, health: p.health, generation: p.generation || 1, age: p.age || 0, distance: p.distance || 0, water: p.water ?? 1 });
  if (p.energy != null) Object.assign(W.player, { energy: p.energy, fatigue: p.fatigue ?? 0, lifespan: p.lifespan || W.player.lifespan, xp: { ...W.player.xp, ...(p.xp || {}) }, visited: new Set(p.visited || []), life: { ...W.player.life, ...(p.life || {}) } });
  else W.player.lifespan = Math.max(W.player.lifespan, (W.player.age || 0) + 1200); // partidas < 0.6
  if (p.f) W.player.walker.forward.copy(V(p.f));
  if (p.u) W.player.walker.up.copy(V(p.u));
  if (p.carrying) { const it = W.items.find(i => i.id === p.carrying); if (it) W.player.pick(it); }
  W.rig.snapTo(W.player.walker);
  W.colony.computeStimuli();
  hud.log('Partida restaurada.');
}

function save() {
  if (!world || !world.player || world.player.dead) return false;
  const W = world;
  const ok = writeSave({
    seed: W.seed,
    player: W.player.serialize(),
    ants: W.ants.filter(a => !a.dead).map(a => a.serialize()),
    queenHunger: W.colony.queen?.hunger,
    items: W.items.filter(i => !i.removed).map(i => i.serialize()),
    colony: W.colony.serialize(), eco: W.eco.serialize(), chem: W.field.serialize(), weather: W.weather.serialize(),
    dig: W.excavation.serialize(), chronicle: W.chronicle.serialize(),
    soil: W.soil.serialize(), events: W.events.serialize(), arch: W.arch.serialize(), ecology: W.ecology.serialize(),
  });
  if (ok) lastSaveAt = new Date();
  saveFailed = !ok; // 0.8.1: p. ej. almacenamiento lleno; se avisa en el menú de pausa
  return ok;
}

// ---------------- observar y seguir a otras hormigas ----------------
function antInView(W) {
  // primero la que se tiene al alcance de las antenas; si no, la más centrada en la vista
  const ctxAnt = W.player.context && W.player.context.ant;
  if (ctxAnt && !ctxAnt.dead) return ctxAnt;
  const cam = engine.camera.position, dir = W.rig.lookDir(new THREE.Vector3());
  let best = null, bs = -Infinity;
  for (const a of W.ants) {
    if (a.dead) continue;
    const v = a.pos.clone().sub(cam); const d = v.length();
    if (d > 70) continue;
    const c = v.normalize().dot(dir);
    const score = c - d / 140;
    if (c > 0.85 && score > bs) { bs = score; best = a; }
  }
  if (best) return best;
  let nd = Infinity;
  for (const a of W.ants) { if (a.dead) continue; const d = a.pos.distanceTo(W.player.pos); if (d < nd) { nd = d; best = a; } }
  return best;
}
function setHeadHidden(a, hidden) { if (a && a.model.headMeshes) for (const m of a.model.headMeshes) m.visible = !hidden; }
function startFollow(a) {
  const W = world;
  if (!W || !a || a.dead) return;
  if (W.followed) setHeadHidden(W.followed, false);
  W.followed = a;
  setHeadHidden(a, W.rig.firstPerson);
  W.rig.snapTo(a.walker);
  hud.notice(`Siguiendo a la ${a.label.toLowerCase()} · T: volver a tu obrera · N: siguiente`, 2.2);
}
function stopFollow(msg) {
  const W = world;
  if (!W || !W.followed) return;
  setHeadHidden(W.followed, false);
  W.followed = null;
  W.rig.snapTo(W.player.walker);
  hud.notice(msg || 'Vuelves a tu obrera.', 1.8);
}
function nextFollow(step = 1) {
  const W = world;
  const list = W.ants.filter(a => !a.dead).sort((a, b) => a.id - b.id);
  if (!list.length) return;
  const i = W.followed ? list.indexOf(W.followed) : -1;
  startFollow(list[(i + step + list.length) % list.length]);
}
// mientras se observa, la jugadora queda quieta (sólo el modo sensorial sigue activo)
const followInput = { mdx: 0, mdy: 0, wheel: 0, down: (k) => k === 'KeyQ' && input.down(k), hit: (k) => k === 'KeyQ' && input.hit(k) };

// ---------------- bucle de simulación ----------------
engine.add((dt) => {
  if (!world) return;
  const W = world;
  if (state === 'playing') {
    W.time += dt;
    if (input.hit('Tab')) hud.toggleColony();
    if (input.hit('KeyJ')) hud.toggleChronicle();
    if (input.hit('KeyV')) { const fp = W.rig.toggleMode(); W.player.setFirstPerson(fp); if (W.followed) setHeadHidden(W.followed, fp); hud.notice(fp ? 'Primera persona' : 'Tercera persona', 1.2); }
    if (input.hit('KeyT')) { if (W.followed) stopFollow(); else if (!W.player.dead) startFollow(antInView(W)); }
    if (input.hit('KeyN')) nextFollow(input.down('ShiftLeft') || input.down('ShiftRight') ? -1 : 1);
    if (input.hit('KeyM')) hud.notice(audio.toggleMute() ? 'Sonido desactivado' : 'Sonido activado', 1.5);
    if (input.hit('KeyP') || input.hit('Escape')) { pause(); }
    W.player.update(dt, W.followed ? followInput : input, W.rig);
    if (W.player.walker.blockedByCeiling && hud.noticeT <= 0) hud.notice(W.player.pos.y > 100 ? 'No puedes subir más alto.' : `Límite del área explorable (${WALK * 2 / 10} × ${WALK * 2 / 10} cm de prado en esta versión).`, 2.5);
    // IA con niveles de simulación: completa cerca de la cámara; cada 2 o 3 fotogramas
    // (con el tiempo acumulado) lejos. La seguida y la reina siempre a pleno ritmo.
    W.frame++;
    const tAI = performance.now();
    for (let i = W.ants.length - 1; i >= 0; i--) {
      const a = W.ants[i];
      if (!a) continue;
      const d = a.camD ?? 0;
      const every = !W.lodEnabled || a === W.followed || a.caste === 'queen' ? 1 : d < LOD.near ? 1 : d < LOD.mid ? 2 : 3;
      a.lod.every = every;
      a.lod.acc += dt;
      if ((W.frame + a.id) % every === 0) { a.update(Math.min(a.lod.acc, 0.1), W.ants); a.lod.acc = 0; }
    }
    W.perf.ai += performance.now() - tAI; W.perf.n++;
    for (const it of W.items) it.update(dt);
    W.items = W.items.filter(i => !i.removed);
    W.colony.update(dt);
    W.eco.update(dt);
    W.excavation.update();
    W.soil.update(dt);
    W.events.update(dt);
    W.arch.update(dt);
    W.ecology.update(dt);
    W.chronicle.update(dt);
    W.field.update(dt, W.player.sensing, engine.camera.position);
    if (!W.player.dead) W.sense.update(dt, W.player.sensing, W.player.perception, W.player);
    audio.update(dt, W.player.dead ? 0 : W.player.walker.speed);
    autosaveT -= dt;
    if (autosaveT <= 0) { autosaveT = 30; save(); }
  } else if (state === 'menu' && W.player) {
    // en el menú: cámara orbitando lentamente
    W.rig.fwd.applyAxisAngle(W.rig.up, dt * 0.08);
  }
  if (W.player) {
    const focus = W.followed && !W.followed.dead ? W.followed.walker : W.player.walker;
    W.rig.update(dt, focus, state === 'playing' ? input : idleInput);
    const P = focus;
    W.perceptLight.position.copy(P.pos).addScaledVector(P.up, 4.5).addScaledVector(W.rig.fwd, -1.5);
    W.rimLight.position.copy(engine.camera.position);
    // 0.5: reloj, clima y transición de luz nido ↔ exterior (el reloj sólo corre jugando)
    if (state === 'playing') W.weather.update(dt, engine.camera.position, P.pos);
    else W.weather.updateVisuals(dt, engine.camera.position, P.pos);
    // la luz perceptiva (simplificación jugable) pierde peso a plena luz del día
    const od = W.weather.outdoorness, dl = W.weather.daylight;
    W.perceptLight.intensity = 26 * (1 - od * dl * 0.75);
    W.rimLight.intensity = 5 * (1 - od * dl * 0.8);
  }
  // modo olfativo: el mundo visual se apaga y dominan los olores
  const s = W.field.visible;
  engine.renderer.toneMappingExposure = (W.weather.exposure ?? 1.15) - s * 0.55;
  updateAntVisibility(W);
  W.impostors.update(W.ants, W.followed, LOD.far);
  hud.update(dt, W);
  input.endFrame();
});
const idleInput = { mdx: 0, mdy: 0, wheel: 0, down: () => false };

// ---------------- menú ----------------
function showMenu(mode) {
  const saveD = loadSave();
  $('menu').hidden = false;
  $('btn-resume').hidden = mode !== 'paused';
  $('btn-continue').hidden = mode === 'paused' || !saveD;
  $('btn-new').textContent = mode === 'paused' ? 'Abandonar y empezar una colonia nueva' : 'Nueva colonia';
  $('confirm-new').hidden = true;
  const st = $('save-status');
  if (!storageAvailable()) st.textContent = 'El guardado local no está disponible en este navegador: la partida no se conservará.';
  else if (mode === 'paused' && saveFailed) st.textContent = 'No se pudo guardar la partida (almacenamiento del navegador lleno o bloqueado)' + (lastSaveAt ? `; último guardado correcto: ${lastSaveAt.toLocaleTimeString()}.` : '.');
  else if (mode === 'paused') st.textContent = lastSaveAt ? `Guardado automático: ${lastSaveAt.toLocaleTimeString()}` : 'Se guarda automáticamente cada 30 s y al pausar.';
  else st.textContent = saveD ? `Hay una colonia guardada (${new Date(saveD.savedAt).toLocaleString()}).` : 'Se guarda automáticamente cada 30 s y al pausar.';
}

function play() {
  state = 'playing';
  $('menu').hidden = true;
  hud.show(true);
  input.enabled = true;
  audio.start();
  const el = engine.renderer.domElement;
  try { const r = el.requestPointerLock && el.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* sin bloqueo */ }
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  input.enabled = false; input.keys.clear();
  save();
  if (document.pointerLockElement) document.exitPointerLock();
  showMenu('paused');
}

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'playing') pause();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pause(); });
window.addEventListener('beforeunload', () => { if (state !== 'menu') save(); });

// población inicial
const popIn = $('pop'), popOut = $('pop-out');
popIn.value = String(population); popOut.textContent = String(population);
popIn.addEventListener('input', () => {
  population = Math.max(POP_MIN, Math.min(POP_MAX, parseInt(popIn.value, 10) || POP_DEFAULT));
  popOut.textContent = String(population);
  try { localStorage.setItem(POP_KEY, String(population)); } catch (_) { /* sin almacenamiento */ }
});

// panel de propiedades químicas (menú)
const LABELS = { intensity: 'Intensidad', diffusion: 'Difusión', halfLife: 'Evaporación (vida media, s)', persistence: 'Persistencia en el sustrato' };
function applyChem(c) {
  chemConfig = cloneConfig(c);
  if (world) world.field.setConfig(chemConfig);
  try { localStorage.setItem(CHEM_KEY, JSON.stringify(chemConfig)); } catch (_) { /* sin almacenamiento */ }
}
function buildChemPanel() {
  const box = $('chem-rows');
  box.innerHTML = '';
  for (const c of CHANNELS) {
    const sec = document.createElement('fieldset');
    const lg = document.createElement('legend');
    lg.innerHTML = `<i style="background:#${CHANNEL_COLORS[c].toString(16).padStart(6, '0')}"></i>${CHANNEL_NAMES[c]}`;
    sec.appendChild(lg);
    for (const k of Object.keys(LABELS)) {
      const [lo, hi, st] = CONFIG_LIMITS[k];
      const id = `chem-${c}-${k}`;
      const row = document.createElement('label');
      row.htmlFor = id;
      row.innerHTML = `<span>${LABELS[k]}</span><input id="${id}" type="range" min="${lo}" max="${hi}" step="${st}" value="${chemConfig[c][k]}"><output>${chemConfig[c][k]}</output>`;
      const inp = row.querySelector('input'), out = row.querySelector('output');
      inp.addEventListener('input', () => { const v = parseFloat(inp.value); out.textContent = String(v); const nc = cloneConfig(chemConfig); nc[c][k] = v; applyChem(nc); });
      sec.appendChild(row);
    }
    box.appendChild(sec);
  }
}
buildChemPanel();
// sombras del sol (se recuerdan en este navegador)
const SHADOW_KEY = 'undercolony.shadows';
function applyShadows(on) {
  engine.renderer.shadowMap.enabled = on;
  engine.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
  try { localStorage.setItem(SHADOW_KEY, on ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
}
{ let on = true; try { on = localStorage.getItem(SHADOW_KEY) !== '0'; } catch (_) { /* sin almacenamiento */ }
  $('opt-shadows').checked = on; engine.renderer.shadowMap.enabled = on;
  $('opt-shadows').addEventListener('change', (e) => applyShadows(e.target.checked)); }
$('chem-reset').onclick = () => { applyChem(DEFAULT_CONFIG); buildChemPanel(); };

$('btn-resume').onclick = () => play();
$('btn-continue').onclick = () => { if (worldFromSave) { worldFromSave = false; play(); return; } const d = loadSave(); if (d) { try { continueGame(d); } catch (e) { console.error(e); hud.log('La partida guardada no se pudo cargar; se crea una colonia nueva.'); newGame(); } } play(); };
$('btn-new').onclick = () => {
  if (loadSave() || state === 'paused') { $('confirm-new').hidden = false; return; }
  // el mundo nuevo ya se generó al arrancar; si se cambió la población, se regenera
  if (world && world.colony.pop !== population) newGame();
  play();
};
$('btn-confirm-new').onclick = () => { clearSave(); worldFromSave = false; newGame(); play(); };
$('btn-cancel-new').onclick = () => { $('confirm-new').hidden = true; };

// ---------------- arranque ----------------
function boot() {
  $('loading-text').textContent = 'Excavando el nido…';
  setTimeout(() => {
    try {
      const d = loadSave();
      if (d) { try { continueGame(d); worldFromSave = true; } catch (e) { console.error(e); newGame(); } }
      else newGame();
      $('loading').hidden = true;
      showMenu('menu');
      engine.start();
    } catch (e) {
      console.error(e);
      $('loading-text').textContent = 'Error al generar el mundo: ' + e.message;
    }
  }, 30);
}

if (!engine.renderer.getContext()) $('loading-text').textContent = 'WebGL no está disponible en este navegador.';
else boot();

// 0.8: estaciones, sequía, recursos, rival e incursión, invasión, barro, pisada, riego, reubicación; guardar/cargar
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  const out = {};
  __uc.newGame(7, 40); __uc.engine.stop();
  const W = __uc.world, E = W.ecology, Wx = W.weather, V = W.player.pos.constructor;
  out.ver = __uc.VERSION;
  const run = (s) => { for (let i = 0; i < s * 30; i++) __uc.step(1, 1/30); };
  run(10);
  const deep = new V(0, -50, 0);
  // estaciones: saltar días y medir temperatura y productividad
  out.seasons = [];
  for (const day of [1, 3, 5, 7]) {
    Wx.day = day; Wx.tod = 13; run(1);
    out.seasons.push(`${E.season.name}: aire ${Wx.airTemp().toFixed(1)} nido(-50) ${W.env.temperature(deep).toFixed(1)} semillas×${E.seedMul.toFixed(2)} insectos×${E.insectMul.toFixed(2)} plantas×${E.plantVigor.toFixed(2)} lluvia ${E.rainChance.toFixed(2)} arañas ${E.critterTarget('spider')} sale ${W.ants.find(a => a.caste === 'worker').wantsOutside()}`);
  }
  Wx.day = 3; Wx.tod = 13; run(1);  // verano
  // sequía
  const soilP = new V(10, W.surface.height(10, 10) - 6, 10);
  const m0 = W.soil.at(soilP).moisture, h0 = W.env.humidity(new V(0, -10, 0));
  E.startDrought(); E.dryness = 1; E.applyParams(E.seasonParams());
  out.drought = { moist: [m0.toFixed(2), W.soil.at(soilP).moisture.toFixed(2)], humNest: [h0.toFixed(0), W.env.humidity(new V(0, -10, 0)).toFixed(0)], rainChance: E.rainChance, seedMul: E.seedMul.toFixed(2), scarcity: E.scarcity, digF: W.soil.digFactor(soilP).toFixed(2) };
  // riego en sequía
  E.waterGarden(); run(40);
  out.watering = { state: Wx.state, rain: Wx.rain.toFixed(2), sky: Wx.skyName, dry: E.dryness.toFixed(2), water: JSON.stringify(Object.fromEntries(Object.entries(W.events.water).map(([k, v]) => [k, Math.round(v)]))) };
  E.endDrought('prueba'); E.dryness = 0;
  // recursos
  const pa = E.spawnPatch('swarm'), pb = E.dropCrumbs();
  out.patches = E.patches.map(p => `${p.name}: ${p.items.length}`);
  // descomposición: forzar 30 min de intemperie
  const ins = W.items.find(i => pa.items.includes(i.id)); const f0 = ins.food;
  for (let k = 0; k < 900; k++) E.decay(2);
  out.decay = { insectFood: [f0.toFixed(2), ins.removed ? 'desaparecido' : ins.food.toFixed(2)], rotted: E.counters.rotted, patchesLeft: E.patches.length };
  // rival: incursión
  // poner comida en la despensa para robar
  for (let i = 0; i < 6; i++) W.addItem('seed', W.nav.randomPointIn('storage', Math.random).add(new V(0, 1, 0)));
  E.rival.pop = 40; E.startRaid();
  const raiders = () => W.eco.critters.filter(c => c.raider && !c.removed && !c.dead).length;
  out.raid = { spawned: raiders() };
  const rr = []; for (let k = 0; k < 6; k++) { run(25); rr.push(W.eco.critters.filter(c => c.raider && !c.removed).map(c => `${c.state}${W.nav.isOutdoor(c.pos) ? 'F' : 'D'}${c.route ? c.ri + '/' + c.route.length : ''}`).join(' ')); }
  out.raid.track = rr;
  out.raid.after150 = { raidersLeft: raiders(), stolen: E.counters.raidStolen, rivalsKilled: W.colony.counters.rivalsKilled || 0, rivalPop: Math.round(E.rival.pop), rivalFood: E.rival.food.toFixed(1), alarmEvents: W.chronicle.events.filter(e => /saque|incursi|columna/i.test(e.text || '')).length };
  // invasión
  E.startInvasion();
  out.invasion = { spiders: W.eco.critters.filter(c => c.kind === 'spider' && !c.removed).length, invaders: W.eco.critters.filter(c => c.invader).length, intruderTimer: Math.round(W.eco.intruderTimer) };
  E.invasion.until = E.gameT - 1; run(1);
  out.invasion.afterEnd = W.eco.critters.filter(c => c.invader && !c.removed).length;
  // barro en la boca
  const b0 = W.nav.blocked.size;
  out.mud = { ok: E.mudPlug(), blocked: [b0, W.nav.blocked.size], repairs: W.arch.projects.filter(p => p.kind === 'repair').length };
  run(180);
  out.mud.after180 = { blocked: W.nav.blocked.size, repairs: W.arch.projects.filter(p => p.kind === 'repair').length, repaired: W.arch.repaired };
  // pisada sobre un grupo de obreras fuera (o junto a la boca)
  const M = W.surface.mouth;
  const ants0 = W.ants.length, cr0 = W.eco.critters.length;
  E.startStep(M.x + 30, M.z);
  run(1);
  out.step = { shadow: E.shadow.visible, opacity: E.shadowMat.opacity.toFixed(2) };
  run(3);
  out.step.after = { shadow: E.shadow.visible, steps: E.counters.steps, crushed: E.counters.crushed, footprints: E.footprints.length, antsLost: ants0 - W.ants.length, collapses: W.events.collapses, chron: W.chronicle.events.slice(-1)[0]?.text };
  // inundación de la despensa → reservas podridas y reubicación
  const st = W.layout.byId.storage;
  W.events.water[st.id] = W.events.capacity(st) * 0.7; run(1);
  const stored = W.items.filter(i => !i.removed && i.category === 'food' && W.nav.locate(i.pos).chamber === st).length;
  run(200);
  out.flood = { storedBefore: stored, spoiled: E.counters.spoiledStore, husks: W.items.filter(i => !i.removed && i.type === 'husk').length, deepNodes: W.nav.nodes.filter(n => n.deep).length };
  W.events.water[st.id] = 0.5; run(2);
  W.arch.update(16);
  out.flood.relocation = { active: W.arch.projects.map(p => p.kind + ':' + (p.title||'')), stY: st.center.y.toFixed(1), parentsAbove: W.layout.chambers.filter(c => c.center.y > st.center.y + 3 && c.type !== 'entrance' && c.type !== 'midden').map(c => c.id).join(','), requests: W.arch.requests.length, projects: W.arch.projects.filter(p => p.relocation).map(p => p.title + ' y=' + p.center.y.toFixed(1) + ' (antes ' + st.center.y.toFixed(1) + ')') };
  // guardar / cargar
  const before = JSON.stringify({ c: E.counters, rival: Math.round(E.rival.pop), season: E.season.id, fp: E.footprints.length, patches: E.patches.length });
  __uc.save(); const W2 = __uc.load(); __uc.engine.stop();
  const E2 = W2.ecology;
  out.saveLoad = { before, after: JSON.stringify({ c: E2.counters, rival: Math.round(E2.rival.pop), season: E2.season.id, fp: E2.footprints.length, patches: E2.patches.length }) };
  for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30);
  out.ms = (W2.perf.ai / Math.max(1, W2.perf.n)).toFixed(2);
  out.chron = W2.chronicle.events.filter(e => ['eco', 'season', 'human'].includes(e.kind || e.k)).slice(-12).map(e => e.text);
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.slice(0, 20).join('\n'));
await b.close();

// 0.7: derrumbe forzado → paso bloqueado → obra de reparación; inundación forzada; guardar/cargar
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  const out = {};
  __uc.newGame(7, 30); __uc.engine.stop();
  const W = __uc.world, nav = W.nav;
  for (let i = 0; i < 20 * 30; i++) __uc.step(1, 1/30);
  // derrumbe en el centro de un tramo de túnel entre dos nodos
  let edge = null;
  for (const a of nav.nodes) for (const b of a.nb) if (!edge && a.id < b.id && a.tunnel && b.tunnel && a.pos.distanceTo(b.pos) > 4 && nav.edgeClear(a, b) && a.pos.y < -15) edge = [a, b];
  const mid = edge[0].pos.clone().lerp(edge[1].pos, 0.5);
  out.edge = `${edge[0].id}-${edge[1].id} len ${edge[0].pos.distanceTo(edge[1].pos).toFixed(1)}`;
  out.riskHere = JSON.stringify(W.events.riskAt(mid, 1));
  const pathBefore = nav.path(edge[0].pos, edge[1]).length;
  W.events.collapse(mid, true);
  out.blockedAfter = nav.isBlocked(edge[0], edge[1]);
  out.blockedTotal = nav.blocked.size;
  out.repairs = W.arch.projects.filter(p => p.kind === 'repair').map(p => p.title + ' n=' + p.samples.length);
  out.pathBefore = pathBefore; out.pathAfter = nav.path(edge[0].pos, edge[1]).length;
  out.collapses = W.events.collapses; out.chron = W.chronicle.events.slice(-3).map(e => e.text || e.t || JSON.stringify(e)).join(' | ');
  const t = [];
  for (let m = 1; m <= 8; m++) {
    for (let i = 0; i < 60 * 30; i++) __uc.step(1, 1/30);
    t.push(`${m}min blocked=${nav.isBlocked(edge[0], edge[1])} repairs=${W.arch.projects.filter(p => p.kind === 'repair').map(p => Math.round(p.progress * 100) + '%').join(',')} repaired=${W.arch.repaired} collapses=${W.events.collapses}`);
    if (!nav.isBlocked(edge[0], edge[1]) && !W.arch.projects.some(p => p.kind === 'repair')) break;
  }
  out.repairLog = t;
  // inundación forzada de una cámara de cría
  const c = W.layout.byId.brood2 || W.layout.byId.brood1;
  W.events.water[c.id] = W.events.capacity(c) * 0.6;
  for (let i = 0; i < 2 * 30; i++) __uc.step(1, 1/30);
  out.flooded = c.flooded; out.floodNodes = nav.nodes.filter(n => n.flooded).length;
  out.subBrood = W.items.filter(i => i.category === 'brood' && i.submerged).length;
  out.broodFor = W.colony.broodChamberFor();
  out.waterAt = !!W.surface.waterAt(c.center.x, c.center.y - c.ry * 0.8, c.center.z);
  for (let i = 0; i < 60 * 30; i++) { W.events.water[c.id] = Math.max(W.events.water[c.id] || 0, W.events.capacity(c) * 0.6); __uc.step(1, 1/30); }
  out.after60 = { subBrood: W.items.filter(i => i.category === 'brood' && i.submerged).length, rescued: W.colony.counters.rescued, floods: W.events.floods };
  for (let i = 0; i < 120 * 30; i++) __uc.step(1, 1/30);
  out.after180 = { water: Math.round(W.events.water[c.id] || 0), flooded: c.flooded, subBrood: W.items.filter(i => i.category === 'brood' && i.submerged).length };
  // guardar y cargar
  __uc.saveNow && __uc.saveNow();
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.slice(0, 20).join('\n'));
await b.close();

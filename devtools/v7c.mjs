// 0.7: cámara nueva completa (colonia grande), guardar/cargar a mitad de obra y tras un derrumbe, captura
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
  const out = { log: [] };
  __uc.newGame(11, 60); __uc.engine.stop();
  let W = __uc.world;
  let saved = false;
  for (let m = 1; m <= 30; m++) {
    for (let i = 0; i < 60 * 30; i++) __uc.step(1, 1/30);
    out.log.push(`${m}min ${W.arch.activeSummary().join('; ')} built=${W.arch.built.map(c => c.name).join(',')} ants=${W.ants.length} collapses=${W.events.collapses} repaired=${W.arch.repaired} ms=${(W.perf.ai / Math.max(1, W.perf.n)).toFixed(2)}`);
    if (!saved && W.arch.projects.some(p => p.kind === 'chamber' && p.progress > 0.3)) {
      // derrumbe forzado y guardado a mitad de obra
      const e = W.nav.nodes.find(n => n.tunnel && n.pos.y < -20);
      W.events.collapse(e.pos.clone(), true);
      const before = { ops: W.excavation.ops.length, proj: W.arch.projects.map(p => p.id + ':' + Math.round(p.progress * 100)).join(','), blocked: W.nav.blocked.size, nodes: W.nav.nodes.length, vol: Math.round(W.excavation.volume), collapses: W.events.collapses };
      out.saveOk = __uc.save();
      W = __uc.load(); __uc.engine.stop();
      W.arch.update(2.1);
      out.saveLoad = { before, after: { ops: W.excavation.ops.length, proj: W.arch.projects.map(p => p.id + ':' + Math.round(p.progress * 100)).join(','), blocked: W.nav.blocked.size, nodes: W.nav.nodes.length, vol: Math.round(W.excavation.volume), collapses: W.events.collapses } };
      saved = true;
    }
    if (W.arch.built.length >= 2) break;
  }
  // guardar/cargar con cámara construida
  if (W.arch.built.length) {
    __uc.save(); W = __uc.load(); __uc.engine.stop();
    out.afterReload = { built: W.arch.built.map(c => c.id), inLayout: W.arch.built.every(c => !!W.layout.byId[c.id]), node: W.arch.built.every(c => !!W.nav.chamberNode[c.id]), path: W.nav.path(W.nav.chamberNode.entrance.pos, W.nav.chamberNode[W.arch.built[0].id]).length };
    for (let i = 0; i < 300 * 30; i++) __uc.step(1, 1/30);
    const c = W.layout.byId[W.arch.built[0].id];
    out.inNewChamber = { items: W.items.filter(i => !i.removed && W.nav.locate(i.pos).chamber === c).map(i => i.type).join(','), ants: W.ants.filter(a => W.nav.locate(a.pos).chamber === c).length };
    // mover a la jugadora para la captura
    const P = W.player, V = P.pos.constructor;
    const o = new V(c.center.x, c.center.y, c.center.z); const t = W.grid.raycast(o, new V(0, -1, 0), 10, 0);
    P.walker.pos.copy(o.clone().add(new V(0, -t + 0.6, 0))); P.walker.attached = false;
    out.counts = W.colony.broodCounts();
  }
  out.chron = W.chronicle.events.filter(e => ['build', 'collapse', 'flood'].includes(e.kind || e.k)).slice(-8).map(e => e.text || e.t);
  return out;
});
console.log(JSON.stringify(r, null, 1));
await p.evaluate(() => { const W = __uc.world; for (let i = 0; i < 40; i++) __uc.step(1, 1/30); W.rig.snapTo(W.player.walker); __uc.step(1, 1/30, true); });
await p.screenshot({ path: '/tmp/v7c.png' });
console.log(errs.slice(0, 20).join('\n'));
await b.close();

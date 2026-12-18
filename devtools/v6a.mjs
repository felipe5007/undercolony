import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'info') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new').catch(e => errs.push('click ' + e.message)); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  const out = {};
  for (const sd of [7, 11, 23]) { const t0 = performance.now(); __uc.newGame(sd, 20); out['build' + sd] = Math.round(performance.now() - t0); out['vol' + sd] = Math.round(__uc.world.excavation.volume); out['chunks' + sd] = __uc.world.terrain.chunkCount(); }
  __uc.engine.stop();
  const W = __uc.world, P = W.player;
  for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
  out.occ = W.excavation.occupancy().toFixed(2); out.stim = W.colony.stimuli.dig.toFixed(2);
  const tg = P.digTarget(); out.tg = tg ? tg.h.toArray().map(v => v.toFixed(1)).join(',') : null;
  // excavar 5 veces con la API
  const v0 = W.excavation.volume;
  const fakeIn = (codes) => ({ mdx: 0, mdy: 0, wheel: 0, down: (k) => codes.includes(k), hit: (k) => codes.includes(k) });
  let picks = 0;
  for (let n = 0; n < 5; n++) {
    for (let i = 0; i < 90; i++) { P.update(1/30, fakeIn(['KeyB']), W.rig); W.excavation.update(); }
    if (P.carrying && P.carrying.type === 'pellet') { picks++; P.dropCarried(); }
  }
  out.picks = picks; out.dug = W.excavation.dug; out.dv = Math.round(W.excavation.volume - v0); out.ops = W.excavation.ops.length;
  const t1 = performance.now(); while (W.excavation.dirty.length) W.excavation.update(); out.rebuildMs = Math.round(performance.now() - t1);
  // construir con una bolita
  const pel = W.items.find(i => i.type === 'pellet' && !i.removed); P.pick(pel);
  const fakeB = fakeIn(['KeyB']); P.context = P.scanContext(); P.handleBuild(1/30, fakeB);
  out.built = W.excavation.built; out.xp = JSON.stringify(P.xp); out.cap = P.capacity.toFixed(1); out.stage = P.stage.name;
  return out;
});
console.log(JSON.stringify(r));
await p.evaluate(() => __uc.step(1, 1/30, true)); await p.screenshot({ path: '/tmp/v6a.png' });
console.log(errs.slice(0, 20).join('\n'));
await b.close();

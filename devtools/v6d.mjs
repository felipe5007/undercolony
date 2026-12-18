import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
// túnel: la jugadora excava hacia delante en la pared de la cámara de reposo y avanza
const r = await p.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop();
  const W = __uc.world, P = W.player, L = W.layout.byId.rest;
  // colocar en el suelo de la cámara de reposo, mirando a la pared +x
  P.walker.pos.set(L.center.x, L.center.y, L.center.z); P.walker.attached = false;
  for (let i = 0; i < 60; i++) __uc.step(1, 1/30);
  const fake = (codes) => ({ mdx: 0, mdy: 0, wheel: 0, down: (k) => codes.includes(k), hit: (k) => false });
  const log = [];
  const ray = W.grid.raycast(P.pos, P.walker.forward, 60, 0);
  log.push('wall at ' + ray.toFixed(1));
  // caminar hasta la pared
  for (let i = 0; i < 30 * 6; i++) { P.update(1/30, fake(['KeyW']), W.rig); }
  const startP = P.pos.clone();
  let dug = 0;
  for (let k = 0; k < 30; k++) {
    for (let i = 0; i < 80; i++) { P.update(1/30, fake(['KeyB']), W.rig); W.excavation.update(); }
    if (P.carrying) { P.dropCarried(); dug++; }
    for (let i = 0; i < 20; i++) P.update(1/30, fake(['KeyW']), W.rig);
    P.energy = 1; P.fatigue = 0;
  }
  while (W.excavation.dirty.length) W.excavation.update();
  for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
  return { log, dug, total: W.excavation.dug, adv: P.pos.distanceTo(startP).toFixed(1), vol: Math.round(W.excavation.volume - W.excavation.volume0), chunks: W.terrain.chunkCount() };
});
console.log(JSON.stringify(r));
await p.evaluate(() => { const W = __uc.world; W.rig.dist = 14; W.rig.pitch = 0.5; for (let i = 0; i < 10; i++) __uc.step(1, 1/30); __uc.step(1, 1/30, true); });
await p.screenshot({ path: '/tmp/v6d_tunnel.png' });
const perf = await p.evaluate(() => { const t = performance.now(); __uc.step(1, 1/30, true); const I = __uc.engine.renderer.info.render; return { ms: Math.round(performance.now() - t), calls: I.calls, tris: I.triangles }; });
console.log(JSON.stringify(perf));
console.log(errs.slice(0, 10).join('\n'));
await b.close();

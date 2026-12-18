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
const r = await p.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop();
  const W = __uc.world, P = W.player, L = W.layout.byId.rest, THREE = W.player.pos.constructor;
  // túnel recto desde la pared de la cámara de reposo
  const o = { x: L.center.x, y: L.center.y - L.ry * 0.3, z: L.center.z };
  const d = { x: 1, y: -0.1, z: 0.3 }; const n = Math.hypot(d.x, d.y, d.z); d.x /= n; d.y /= n; d.z /= n;
  const t = W.grid.raycast(o, d, 50, 0);
  const t0 = performance.now(); let k = 0;
  for (let s = 0; s < 14; s += 0.8) { const c = new THREE(o.x + d.x * (t + s), o.y + d.y * (t + s), o.z + d.z * (t + s)); if (!W.excavation.digBlock(c)) { W.excavation.apply([0, c.x, c.y, c.z, 1.6]); k++; } }
  const tApply = performance.now() - t0;
  const t1 = performance.now(); while (W.excavation.dirty.length) W.excavation.update(); const tMesh = performance.now() - t1;
  // la jugadora dentro del túnel
  P.walker.pos.set(o.x + d.x * (t + 6), o.y + d.y * (t + 6) - 0.6, o.z + d.z * (t + 6)); P.walker.attached = false;
  for (let i = 0; i < 60; i++) __uc.step(1, 1/30);
  W.rig.fwd.set(-d.x, 0, -d.z).normalize(); W.rig.dist = 7; W.rig.pitch = 0.25;
  for (let i = 0; i < 20; i++) __uc.step(1, 1/30);
  __uc.step(1, 1/30, true);
  return { k, t: t.toFixed(1), tApply: Math.round(tApply), tMesh: Math.round(tMesh), place: W.nav.locate(P.pos).name, att: P.walker.attached, dv: Math.round(W.excavation.volume - W.excavation.volume0) };
});
console.log(JSON.stringify(r));
await p.screenshot({ path: '/tmp/v6e_in.png' });
await p.evaluate(() => { const W = __uc.world, L = W.layout.byId.rest; W.player.walker.pos.set(L.center.x, L.center.y, L.center.z); W.player.walker.attached = false; for (let i = 0; i < 60; i++) __uc.step(1, 1/30); W.rig.fwd.set(1, 0, 0.3).normalize(); W.rig.dist = 12; W.rig.pitch = 0.2; for (let i = 0; i < 20; i++) __uc.step(1, 1/30); __uc.step(1, 1/30, true); });
await p.screenshot({ path: '/tmp/v6e_out.png' });
console.log(errs.slice(0, 10).join('\n'));
await b.close();

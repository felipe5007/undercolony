import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || m.text().includes('UNDERCOLONY')) errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto('http://localhost:8765/index.html');
try { await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }); } catch (e) { console.log('menu timeout'); console.log(await p.evaluate(() => document.getElementById('loading-text')?.textContent)); }
await p.evaluate(() => localStorage.clear());
const info = await p.evaluate(() => {
  const t0 = performance.now(); __uc.newGame(7, 20); const W = __uc.world; __uc.engine.stop();
  const t1 = performance.now();
  const S = W.surface, P = W.player;
  return { build: Math.round(t1 - t0), mouth: S.mouth, prims: S.prims.length, blades: S.blades.length, objs: S.objects.length, fieldN: W.field.n, puddles: S.puddles.map(p => [p.x|0, p.z|0, p.R|0]) };
});
console.log(JSON.stringify(info));
// put the player outdoors near the mouth, look around
const r2 = await p.evaluate(() => {
  const W = __uc.world, S = W.surface, P = W.player, V = P.pos.constructor;
  P.walker.pos.set(S.mouth.x + 14, S.height(S.mouth.x + 14, S.mouth.z) + 3, S.mouth.z); P.walker.attached = false;
  W.weather.tod = 10;
  for (let i = 0; i < 60; i++) __uc.step(1, 1/30);
  W.rig.dist = 14; W.rig.pitch = 0.4;
  const t = performance.now(); __uc.step(1, 1/30, true); const rt = performance.now() - t;
  return { pos: P.pos.toArray().map(v => +v.toFixed(2)), attached: P.walker.attached, out: W.weather.outdoorness.toFixed(2), rt: Math.round(rt), calls: __uc.engine.renderer.info.render.calls, tris: __uc.engine.renderer.info.render.triangles };
});
console.log(JSON.stringify(r2));
await p.screenshot({ path: '/tmp/v5_out1.png' });
console.log(errs.slice(0, 15).join('\n'));
await b.close();

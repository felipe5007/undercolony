import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const shots = JSON.parse(process.argv[2] || '[]');
await p.evaluate(() => { __uc.newGame(7, 20); __uc.engine.stop(); });
for (const [i, sh] of shots.entries()) {
  const r = await p.evaluate((sh) => {
    const W = __uc.world, S = W.surface, P = W.player;
    if (sh.tod != null) W.weather.tod = sh.tod;
    if (sh.rain != null) { W.weather.state = 'rain'; W.weather.rain = sh.rain; W.weather.rainPeak = sh.rain; W.weather.cloud = 1; }
    if (sh.x != null) { const x = S.mouth.x + sh.x, z = S.mouth.z + sh.z; P.walker.pos.set(x, S.height(x, z) + 2, z); P.walker.attached = false; }
    for (let k = 0; k < (sh.steps || 60); k++) __uc.step(1, 1/30);
    if (sh.yaw != null) { W.rig.fwd.set(Math.cos(sh.yaw), 0, Math.sin(sh.yaw)); }
    if (sh.dist) W.rig.dist = sh.dist; if (sh.pitch != null) W.rig.pitch = sh.pitch;
    for (let k = 0; k < 20; k++) __uc.step(1, 1/30);
    const t = performance.now(); __uc.step(1, 1/30, true);
    const I = __uc.engine.renderer.info.render;
    return { pos: P.pos.toArray().map(v => +v.toFixed(1)), att: P.walker.attached, mat: W.env.surfaceMaterial(P.pos), out: +W.weather.outdoorness.toFixed(2), ms: Math.round(performance.now() - t), calls: I.calls, tris: I.triangles, T: W.env.temperature(P.pos).toFixed(1), H: W.env.humidity(P.pos).toFixed(0) };
  }, sh);
  console.log(i, JSON.stringify(r));
  await p.screenshot({ path: `/tmp/v5_s${i}.png` });
}
console.log(errs.slice(0, 15).join('\n'));
await b.close();

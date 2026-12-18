import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,3).join(' | ')));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(() => { __uc.newGame(7, 20); __uc.engine.stop(); for (let i = 0; i < 300; i++) __uc.step(1, 1/30); });
const shots = JSON.parse(process.argv[2]);
for (const [i, sh] of shots.entries()) {
  const r = await p.evaluate((sh) => {
    const W = __uc.world, S = W.surface, P = W.player;
    if (sh.tod != null) W.weather.tod = sh.tod;
    if (sh.rain != null) { W.weather.state = sh.rain > 0 ? 'rain' : 'clear'; W.weather.stateT = 999; W.weather.rain = sh.rain; W.weather.rainPeak = sh.rain; W.weather.cloud = sh.rain > 0 ? 1 : 0.12; }
    let tgt = null;
    if (sh.kind === 'aphids') tgt = W.eco.aphids[0].pos;
    else if (sh.kind === 'mite') tgt = W.eco.mites[0].pos;
    else if (sh.kind) { const c = W.eco.critters.find(c => c.kind === sh.kind); tgt = c && c.pos; }
    else if (sh.at) tgt = new P.pos.constructor(S.mouth.x + sh.at[0], 0, S.mouth.z + sh.at[1]);
    if (tgt) { const x = tgt.x + (sh.off || 6), z = tgt.z; P.walker.pos.set(x, S.height(x, z) + 1.5, z); P.walker.attached = false; }
    if (sh.under) { const c = W.layout.byId[sh.under].center; P.walker.pos.set(c.x, c.y, c.z); P.walker.attached = false; }
    if (sh.freeze) for (const c of W.eco.critters) c.update = () => {};
    for (let k = 0; k < 40; k++) __uc.step(1, 1/30);
    if (tgt) { W.rig.fwd.set(tgt.x - P.pos.x, 0, tgt.z - P.pos.z).normalize(); }
    if (sh.yaw != null) W.rig.fwd.set(Math.cos(sh.yaw), 0, Math.sin(sh.yaw));
    if (sh.dist) W.rig.dist = sh.dist; if (sh.pitch != null) W.rig.pitch = sh.pitch;
    for (let k = 0; k < 25; k++) __uc.step(1, 1/30);
    if (sh.cam && tgt) {
      const E = __uc.engine, cam = E.camera; const [dx, dy, dz] = sh.cam;
      __uc.step(1, 1/30, false);
      cam.position.set(tgt.x + dx, tgt.y + dy, tgt.z + dz); cam.up.set(0, 1, 0); cam.lookAt(tgt.x, tgt.y + (sh.ly || 1), tgt.z); cam.updateMatrixWorld();
      W.weather.updateVisuals(0, cam.position, tgt);
      E.renderer.render(E.scene, cam);
    } else __uc.step(1, 1/30, true);
    return { pos: P.pos.toArray().map(v => +v.toFixed(1)), tgt: tgt && [tgt.x|0, tgt.y|0, tgt.z|0], out: +W.weather.outdoorness.toFixed(2), sky: W.weather.skyName, tod: W.weather.hourText, loc: W.nav.locate(P.pos).name };
  }, sh);
  console.log(i, JSON.stringify(r));
  await p.screenshot({ path: `/tmp/v5_e${i}.png` });
}
console.log(errs.slice(0, 10).join('\n'));
await b.close();

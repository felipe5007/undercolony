import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
for (const pop of [20, 120]) {
  const r = await p.evaluate((pop) => {
    const t0 = performance.now(); __uc.newGame(7, pop); const build = performance.now() - t0; __uc.engine.stop(); const W = __uc.world;
    for (let i = 0; i < 30 * 60; i++) __uc.step(1, 1/30); // 1 min de calentamiento
    W.perf.ai = 0; W.perf.n = 0; W.field.cost = { ms: 0, n: 0 };
    const eco0 = W.eco.update.bind(W.eco); let ecoMs = 0; W.eco.update = (dt) => { const t = performance.now(); eco0(dt); ecoMs += performance.now() - t; };
    const wx0 = W.weather.update.bind(W.weather); let wxMs = 0; W.weather.update = (...a) => { const t = performance.now(); wx0(...a); wxMs += performance.now() - t; };
    const N = 30 * 60, t1 = performance.now();
    for (let i = 0; i < N; i++) __uc.step(1, 1/30);
    const tot = performance.now() - t1;
    return { pop, build: Math.round(build), stepMs: (tot / N).toFixed(2), aiMs: (W.perf.ai / W.perf.n).toFixed(2), ecoMs: (ecoMs / N).toFixed(2), weatherMs: (wxMs / N).toFixed(3), chemMs: (W.field.cost.ms / W.field.cost.n).toFixed(3), ants: W.ants.length, outside: W.ants.filter(a => W.nav.isOutdoor(a.pos)).length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
  }, pop);
  console.log(JSON.stringify(r));
}
// render cost (swiftshader: sólo orientativo) y llamadas de dibujo
const rr = await p.evaluate(() => { const W = __uc.world, S = W.surface, P = W.player; P.walker.pos.set(S.mouth.x + 20, S.height(S.mouth.x + 20, S.mouth.z) + 2, S.mouth.z); for (let i = 0; i < 30; i++) __uc.step(1, 1/30); const t = performance.now(); __uc.step(1, 1/30, true); const I = __uc.engine.renderer.info; return { renderMs: Math.round(performance.now() - t), calls: I.render.calls, tris: I.render.triangles, geos: I.memory.geometries, tex: I.memory.textures }; });
console.log(JSON.stringify(rr));
console.log(errs.join('\n'));
await b.close();

import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => { const U = __uc; const out = {};
  for (const pop of [5, 40, 120]) { U.newGame(3, pop); U.engine.stop(); for (let i = 0; i < 600; i++) U.step(1, 1/30); const W = window.__uc.world; W.perf.ai = 0; W.perf.n = 0;
    let t = performance.now(); for (let i = 0; i < 300; i++) U.step(1, 1/30); const step = (performance.now() - t) / 300;
    t = performance.now(); for (let i = 0; i < 5; i++) U.step(1, 1/30, true); const rend = (performance.now() - t) / 5;
    out[pop] = { ants: W.ants.length, msStep: +step.toFixed(2), msAI: +(W.perf.ai / W.perf.n).toFixed(2), msFrameSwiftShader: +rend.toFixed(1), calls: U.engine.renderer.info.render.calls, tris: U.engine.renderer.info.render.triangles }; }
  return out; });
console.log(JSON.stringify(r)); console.log(errs.join('\n')); await b.close();

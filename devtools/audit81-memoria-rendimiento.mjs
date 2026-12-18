// auditoría 1: carga, errores, render, rendimiento, memoria, nuevas partidas repetidas
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--enable-precise-memory-info','--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [], warns = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type()==='warning') warns.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
const t0 = Date.now();
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
console.log('boot ms', Date.now() - t0);
await p.evaluate(() => localStorage.clear());
await p.click('#btn-new'); await p.waitForTimeout(500);
const r = await p.evaluate(async () => {
  const out = {}; const U = __uc; U.engine.stop?.();
  const ri = () => { const i = U.engine.renderer.info; return { geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs?.length, calls: i.render.calls, tris: i.render.triangles }; };
  const heap = () => { window.gc && gc(); return performance.memory ? Math.round(performance.memory.usedJSHeapSize/1e6) : null; };
  out.v = U.VERSION;
  U.step(1, 1/60, true);
  out.render0 = ri(); out.heap0 = heap();
  // tiempo de un fotograma con render
  let t = performance.now(); for (let i=0;i<5;i++) U.step(1,1/60,true); out.msFrameRender = ((performance.now()-t)/5).toFixed(1);
  t = performance.now(); for (let i=0;i<300;i++) U.step(1,1/60,false); out.msStepNoRender = ((performance.now()-t)/300).toFixed(2);
  out.ants = U.world.ants.length; out.items = U.world.items.length;
  // nuevas partidas repetidas: fugas
  const hist = [];
  for (let k=0;k<4;k++) { U.newGame(100+k, 40); U.step(1,1/60,true); hist.push({ ...ri(), heap: heap(), sceneChildren: U.engine.scene.children.length }); }
  out.newGames = hist;
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log('errors', errs.slice(0,20)); console.log('warnings', [...new Set(warns)].slice(0,10));
await b.close();

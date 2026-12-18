// 0.7: suelo, construcción autónoma, derrumbe forzado + reparación
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new').catch(e => errs.push('click ' + e.message)); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  const out = {};
  const t0 = performance.now(); __uc.newGame(11, 60); out.build = Math.round(performance.now() - t0);
  __uc.engine.stop();
  const W = __uc.world, V = W.player.pos.constructor;
  out.ver = __uc.VERSION;
  out.soil = [2, 8, 20, 35, 60].map(d => { const q = new V(10, W.surface.height(10, 10) - d, 10); const s = W.soil.at(q); return `${d}mm:${s.name} h${s.hardness.toFixed(2)} m${s.moisture.toFixed(2)} s${s.stability.toFixed(2)} p${s.permeability.toFixed(2)} f${W.soil.digFactor(q).toFixed(2)}`; });
  out.edges = W.nav.base.size;
  const log = [];
  for (let m = 1; m <= 10; m++) {
    for (let i = 0; i < 60 * 30; i++) __uc.step(1, 1/30);
    log.push(`${m}min proj=${W.arch.projects.length} [${W.arch.activeSummary().join('; ')}] built=${W.arch.built.length} dug=${W.colony.counters.dugByAnts} out=${W.colony.counters.pelletsOut} ants=${W.ants.length} nodes=${W.nav.nodes.length} ms=${(W.perf.ai / Math.max(1, W.perf.n)).toFixed(2)}`);
  }
  out.log = log;
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.slice(0, 20).join('\n'));
await b.close();

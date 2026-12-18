import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--enable-precise-memory-info','--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(async () => {
  const U = __uc; U.engine.stop();
  // mutaciones del HUD por fotograma
  const counts = {}; const mo = new MutationObserver(ms => { for (const m of ms) { const t = m.target.nodeType === 1 ? m.target : m.target.parentElement; const id = (t.closest('[id]') || t).id || t.className; counts[id] = (counts[id] || 0) + 1; } });
  mo.observe(document.getElementById('hud'), { childList: true, subtree: true, characterData: true });
  for (let i = 0; i < 60; i++) U.step(1, 1/30, false);
  await new Promise(r => setTimeout(r, 50));
  mo.disconnect();
  const heaps = [];
  for (let k = 0; k < 8; k++) { U.newGame(200 + k, 40); U.step(1, 1/60, true); await new Promise(r => setTimeout(r, 50)); window.gc && gc(); heaps.push(Math.round(performance.memory.usedJSHeapSize / 1e6)); }
  return { mutations60frames: counts, heaps, gc: !!window.gc };
});
console.log(JSON.stringify(r)); console.log(errs.join('\n')); await b.close();

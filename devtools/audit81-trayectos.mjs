// trayectos de la IA entre cámaras: tasa de llegada y tiempo (10 obreras por par, 120 s)
import { chromium } from 'playwright-core';
const SEEDS = (process.env.SEEDS || '11,7').split(',').map(Number);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
let tot = 0, ok = 0, tsum = 0;
for (const seed of SEEDS) {
  const r = await p.evaluate((seed) => { __uc.newGame(seed, 60); __uc.engine.stop(); const W = __uc.world, V = W.player.pos.constructor;
    let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pairs = [['brood1', 'storage'], ['storage', 'brood1'], ['brood2', 'storage'], ['ante', 'queen'], ['queen', 'ante'], ['rest', 'brood2'], ['midden', 'brood1']];
    const ws = W.ants.filter(a => a.caste === 'worker').slice(0, 56);
    const res = {};
    ws.forEach((a, i) => { const [from, to] = pairs[Math.floor(i / 8) % pairs.length]; a.walker.pos.copy(W.nav.randomPointIn(from, rnd)).add(new V(0, 0.5, 0)); a.walker.attached = false; a.hunger = 0; a.energy = 1;
      const gen = ((function* (ag) { const t0 = W.time; const okk = yield* ag.goTo(to); ag._res = { ok: okk, t: W.time - t0 }; while (true) { ag.taskType = 'test'; yield; } })(a)); if (a.interruptWith) a.interruptWith(gen); else { a.task = gen; a.alarmed = false; a.chemMode = null; } a._pair = from + '>' + to; a._res = null; });
    for (let i = 0; i < 120 * 30; i++) __uc.step(1, 1/30);
    for (const a of ws) { const k = a._pair; res[k] = res[k] || { n: 0, ok: 0, t: [] }; res[k].n++; if (a._res && a._res.ok) { res[k].ok++; res[k].t.push(Math.round(a._res.t)); } }
    return res; }, seed);
  for (const [k, v] of Object.entries(r)) { tot += v.n; ok += v.ok; tsum += v.t.reduce((s, x) => s + x, 0); console.log(seed, k, `${v.ok}/${v.n}`, JSON.stringify(v.t.sort((a, b) => a - b))); }
}
console.log(`TOTAL llegan ${ok}/${tot} tiempo medio ${(tsum / Math.max(1, ok)).toFixed(1)} s`);
console.log(errs.slice(0, 5).join('\n')); await b.close();

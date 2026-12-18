import { chromium } from 'playwright-core';
const [SECS = 600, SEED = 7, POP = 20] = process.argv.slice(2).map(Number);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(([sd, pop]) => { __uc.newGame(sd, pop); __uc.engine.stop(); const P = __uc.world.player; P.update = function () {}; }, [SEED, POP]); // jugadora inactiva e inmortal
const t0 = Date.now();
for (let s = 60; s <= SECS; s += 60) {
  const r = await p.evaluate(() => {
    for (let i = 0; i < 30 * 60; i++) __uc.step(1, 1/30);
    const W = __uc.world, C = W.colony, st = C.stats, X = W.excavation;
    const tasks = {}; for (const a of W.ants) tasks[a.taskType] = (tasks[a.taskType] || 0) + 1;
    return { t: Math.round(W.chronicle.age), day: W.weather.day + ' ' + W.weather.hourText, w: st.workers, egg: st.eggs, lar: st.larvae, pup: st.pupae, stored: st.stored.toFixed(1), occ: (st.occupancy || 0).toFixed(2), lay: C.layInfo.rate.toFixed(2) + ' ' + C.layInfo.why, deaths: JSON.stringify(W.chronicle.totals.deaths), born: W.chronicle.totals.born, eggs: W.chronicle.totals.eggs, dugAnts: C.counters.dugByAnts, out: C.counters.pelletsOut, mound: X.mound, vol: Math.round(X.volume), cann: C.counters.cannibal, dig: tasks.dig || 0, carrySoil: tasks.carrySoil || 0, ages: W.ants.filter(a => a.caste === 'worker').map(a => Math.round(a.age / a.lifespan * 10)).sort().join('') };
  });
  console.log(JSON.stringify(r));
}
console.log('real s', (Date.now() - t0) / 1000);
console.log(errs.slice(0, 10).join('\n'));
await b.close();

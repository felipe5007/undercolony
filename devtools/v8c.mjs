import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(() => { __uc.newGame(11, 40); __uc.engine.stop(); });
for (let k = 0; k < 8; k++) {
  console.log(await p.evaluate(() => {
    const W = __uc.world, c = W.colony.counters;
    let eaten = 0; const tasks = {};
    for (let i = 0; i < 120 * 30; i++) __uc.step(1, 1/30);
    for (const a of W.ants) tasks[a.taskType] = (tasks[a.taskType] || 0) + 1;
    const outFood = W.items.filter(i => !i.removed && i.category === 'food' && !i.carriedBy && W.nav.isOutdoor(i.pos));
    const st = W.colony.stats;
    return `${W.weather.hourText} obr ${st.workers} hambre ${(st.meanHunger||0).toFixed(2)} fuera ${W.ants.filter(a => W.nav.isOutdoor(a.pos)).length} comidaFuera ${outFood.length} (${outFood.reduce((s,i)=>s+i.food,0).toFixed(1)}) despensa ${st.stored.toFixed(1)} hallazgosFuera ${c.foundOutside||0} melaza ${c.honeydew||0} robado ${c.stolen||0} T ${W.weather.airTemp().toFixed(0)} ${JSON.stringify(tasks)}`;
  }));
}
console.log(errs.join('\n'));
await b.close();

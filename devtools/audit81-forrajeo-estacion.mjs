// diagnóstico: forrajeo y hambre por estación (saltando al día DAY)
import { chromium } from 'playwright-core';
const DAY = Number(process.env.DAY || 5), N = Number(process.env.N || 6), SEG = Number(process.env.SEG || 120);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate((DAY) => { __uc.newGame(11, 40); __uc.engine.stop(); __uc.world.weather.day = DAY; __uc.world.weather.tod = 8; }, DAY);
for (let k = 0; k < N; k++) {
  console.log(await p.evaluate((SEG) => {
    const W = __uc.world, c = W.colony.counters, E = W.ecology;
    for (let i = 0; i < SEG * 30; i++) __uc.step(1, 1/30);
    const tasks = {}; for (const a of W.ants) tasks[a.taskType] = (tasks[a.taskType] || 0) + 1;
    const outFood = W.items.filter(i => !i.removed && i.category === 'food' && !i.carriedBy && W.nav.isOutdoor(i.pos));
    const st = W.colony.stats; const w0 = W.ants.find(a => a.caste === 'worker');
    const hung = W.ants.filter(a => a.hunger > 0.9).length;
    return `d${W.weather.day} ${W.weather.hourText} ${E.season.name} obr ${st.workers} hambre ${(st.meanHunger||0).toFixed(2)} >0.9:${hung} fuera ${W.ants.filter(a => W.nav.isOutdoor(a.pos)).length} comidaFuera ${outFood.length} (${outFood.reduce((s,i)=>s+i.food,0).toFixed(1)}) despensa ${st.stored.toFixed(1)} hallFuera ${c.foundOutside||0} T ${W.weather.airTemp().toFixed(0)} sale ${w0?.wantsOutside()} famine ${W.colony.famine} ${JSON.stringify(tasks)}`;
  }, SEG));
}
console.log(errs.join('\n')); await b.close();

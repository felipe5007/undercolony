// 0.8: simulación libre (sin forzar nada) durante ~1,5 días de juego: acontecimientos emergentes, población, errores
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto(process.env.URL || 'http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(() => { __uc.newGame(11, 40); __uc.engine.stop(); window.__log = []; });
const SEG = 300, N = Number(process.env.SEGS || 6);
for (let k = 0; k < N; k++) {
  const line = await p.evaluate((SEG) => {
    const W = __uc.world, E = W.ecology || { season: { name: '-' }, rival: { pop: 0 }, availability: 1, dryness: 0, summary: () => [] };
    for (let i = 0; i < SEG * 30; i++) __uc.step(1, 1/30);
    const st = W.colony.stats || {};
    return `día ${W.weather.day} ${W.weather.hourText} ${E.season.name} obreras ${st.workers} cría ${(st.eggs||0)+(st.larvae||0)+(st.pupae||0)} despensa ${(st.stored||0).toFixed(1)} rival ${Math.round(E.rival.pop)} disp ${Math.round(E.availability*100)}% seco ${Math.round(E.dryness*100)}% [${E.summary().join('; ')}] ia ${(W.perf.ai/Math.max(1,W.perf.n)).toFixed(2)}ms muertes ${JSON.stringify(W.chronicle.totals.deaths)}`;
  }, SEG);
  console.log(line);
}
const chron = process.env.URL ? [] : await p.evaluate(() => __uc.world.chronicle.events.filter(e => ['eco', 'season', 'human', 'flood', 'collapse', 'build'].includes(e.kind || e.k)).map(e => e.text));
console.log(chron.join('\n'));
console.log(errs.slice(0, 20).join('\n'));
await b.close();

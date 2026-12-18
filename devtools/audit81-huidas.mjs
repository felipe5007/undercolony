import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(() => { __uc.newGame(11, 40); __uc.engine.stop(); window.__fl = {}; });
for (let k = 0; k < 6; k++) {
  console.log(await p.evaluate(() => {
    const W = __uc.world, M = W.surface.mouth;
    for (let i = 0; i < 60 * 30; i++) { __uc.step(1, 1/30); if (i % 30 === 0) for (const a of W.ants) { if (a.taskType === 'flee') __fl[a.id] = (__fl[a.id] || 0) + 1; else delete __fl[a.id]; } }
    const fl = W.ants.filter(a => a.taskType === 'flee').map(a => `#${a.id} ${__fl[a.id]||0}s hp${a.hp.toFixed(2)} ${W.nav.isOutdoor(a.pos)?'F':'D'} spd${a.walker.speed.toFixed(1)} mv${a.moving?1:0} ${a.pos.toArray().map(v=>v.toFixed(0)).join(',')}`);
    const of = W.items.filter(i => !i.removed && i.category === 'food' && !i.carriedBy && W.nav.isOutdoor(i.pos));
    const byType = {}; for (const i of of) { const d = Math.hypot(i.pos.x - M.x, i.pos.z - M.z); const key = i.type + (i.info.heavy ? '(H)' : '') + (i.claimedBy ? '*' : ''); (byType[key] = byType[key] || []).push(Math.round(d)); }
    return `${W.weather.hourText} huidas ${fl.length}: ${fl.slice(0,8).join(' | ')}\n  comida fuera por tipo (dist a boca mm): ${JSON.stringify(byType)}\n  criaturas: ${W.eco.critters.filter(c=>!c.removed).map(c=>c.kind).join(',')}`;
  }));
}
console.log(errs.join('\n')); await b.close();

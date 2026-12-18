import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => { __uc.newGame(11, 20); __uc.engine.stop(); const W = __uc.world; const fl = new Map(); const out = [];
  for (let s = 0; s < 400; s++) { for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
    for (const a of W.ants) { if (a.taskType === 'flee') { const e = fl.get(a) || { t: 0, p0: a.pos.clone() }; e.t++; fl.set(a, e); } else fl.delete(a); }
    if (s % 50 === 49) for (const [a, e] of fl) if (e.t > 20) out.push({ s, t: e.t, pos: a.pos.toArray().map(v => v.toFixed(1)).join(','), moved: a.pos.distanceTo(e.p0).toFixed(1), out: W.nav.isOutdoor(a.pos), place: W.nav.locate(a.pos), hp: a.hp.toFixed(2), path: a.path ? a.path.length : null, stuck: a.stuckT });
  } return out; });
console.log(r.map(x => JSON.stringify(x)).join('\n')); await b.close();

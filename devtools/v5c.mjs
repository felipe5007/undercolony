import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,3).join(' | ')));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const SECS = +(process.argv[2] || 120);
const r = await p.evaluate(([SECS, SEED]) => {
  __uc.newGame(+(SEED||7), 20); __uc.engine.stop(); const W = __uc.world; const logs = []; const ol = W.log; W.log = (m) => { logs.push(Math.round(W.time) + ' ' + m); ol(m); };
  const out = []; const t0 = performance.now();
  for (let s = 0; s < SECS; s++) {
    for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
    if (s % 30 === 29) {
      const outside = W.ants.filter(a => !a.dead && W.nav.isOutdoor(a.pos));
      const tasks = {}; for (const a of W.ants) tasks[a.taskType] = (tasks[a.taskType] || 0) + 1;
      out.push({ s: s + 1, tod: W.weather.hourText, sky: W.weather.skyName, ants: W.ants.length, outside: outside.length, tasks, c: { ...W.colony.counters }, critters: W.eco.critters.map(c => c.kind + ':' + (c.state || '')).join(','), stored: W.colony.stats?.stored?.toFixed?.(1), items: W.items.length });
    }
  }
  return { out, ms: Math.round(performance.now() - t0), logs };
}, [SECS, process.argv[3]]);
for (const o of r.out) console.log(JSON.stringify(o));
console.log('ms', r.ms); console.log(r.logs.join('\n'));
console.log(errs.slice(0, 10).join('\n'));
await b.close();

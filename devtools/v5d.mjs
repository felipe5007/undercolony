import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,3).join(' | ')));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(([SECS, SEED]) => {
  __uc.newGame(SEED, 20); __uc.engine.stop(); const W = __uc.world;
  const proto = W.ants[1].constructor.prototype;
  const hurts = {}; const oh = proto.hurt; proto.hurt = function (a, c, f) { hurts[c] = (hurts[c] || 0) + 1; return oh.call(this, a, c, f); };
  const stuck = {}; let samples = 0, outTime = 0;
  const last = new Map();
  for (let s = 0; s < SECS; s++) {
    for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
    for (const a of W.ants) {
      if (a.dead || a.caste !== 'worker') continue;
      const o = W.nav.isOutdoor(a.pos); if (o) outTime++;
      const l = last.get(a);
      if (l && l.pos.distanceTo(a.pos) < 0.5 && a.moving) { l.n++; if (l.n === 8) stuck[a.taskType + (o ? '@out' : '@in')] = (stuck[a.taskType + (o ? '@out' : '@in')] || 0) + 1; } else last.set(a, { pos: a.pos.clone(), n: 0 });
    }
  }
  const outAnts = W.ants.filter(a => !a.dead && W.nav.isOutdoor(a.pos)).map(a => ({ t: a.taskType, p: a.pos.toArray().map(v => v | 0), att: a.walker.attached, up: +a.walker.up.y.toFixed(2), h: +(a.pos.y - W.surface.height(a.pos.x, a.pos.z)).toFixed(1) }));
  return { hurts, stuck, outTime, outAnts, c: W.colony.counters, ants: W.ants.length };
}, [+(process.argv[2] || 300), +(process.argv[3] || 7)]);
console.log(JSON.stringify(r, null, 0));
console.log(errs.join('\n'));
await b.close();

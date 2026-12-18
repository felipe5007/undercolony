// auditoría 2: invariantes durante simulación (NaN, dentro de sólido, atascos), guardado/carga, rendimiento con 120
import { chromium } from 'playwright-core';
const SEED = Number(process.env.SEED || 11), POP = Number(process.env.POP || 40), MIN = Number(process.env.MIN || 10);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto(process.env.URL || 'http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear());
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(([s, n]) => { __uc.newGame(s, n); __uc.engine.stop(); window.__st = { stuck: {}, last: {} }; }, [SEED, POP]);
for (let k = 0; k < MIN * 6; k++) {
  const line = await p.evaluate(() => {
    const W = __uc.world, G = W.grid, S = window.__st;
    for (let i = 0; i < 10 * 30; i++) __uc.step(1, 1/30);
    const bad = [];
    const nan = (v) => !Number.isFinite(v.x + v.y + v.z);
    let inSolid = 0, nanAnts = 0, stuckN = 0; const stuckTasks = {};
    for (const a of W.ants) {
      if (nan(a.pos)) { nanAnts++; continue; }
      const f = G.sample(a.pos.x, a.pos.y, a.pos.z);
      if (f > 0.6) { inSolid++; bad.push(`ant${a.id} f=${f.toFixed(2)} ${a.taskType}`); }
      const l = S.last[a.id];
      if (a.caste !== 'queen' && l && a.pos.distanceTo(l.p) < 0.4 && l.task === a.taskType && !/rest|idle|tend|groom|nurse|care|queen|wait|guard|feed|stay|eat/i.test(a.taskType || '')) { S.stuck[a.id] = (S.stuck[a.id] || 0) + 1; } else S.stuck[a.id] = 0;
      if (S.stuck[a.id] >= 3) { stuckN++; stuckTasks[a.taskType] = (stuckTasks[a.taskType] || 0) + 1; }
      S.last[a.id] = { p: a.pos.clone(), task: a.taskType };
    }
    let itemsSolid = 0, itemsNaN = 0;
    for (const it of W.items) { if (it.removed || it.carriedBy) continue; if (nan(it.pos)) { itemsNaN++; continue; } if (G.sample(it.pos.x, it.pos.y, it.pos.z) > 0.8) itemsSolid++; }
    const P = W.player; const pf = G.sample(P.pos.x, P.pos.y, P.pos.z);
    const st = W.colony.stats || {};
    return `${W.weather.day}d ${W.weather.hourText} obr ${st.workers} items ${W.items.length} nanA ${nanAnts} solidA ${inSolid} atascadas(30s) ${stuckN} ${JSON.stringify(stuckTasks)} itemsSolid ${itemsSolid} itemsNaN ${itemsNaN} jugF ${pf.toFixed(2)} ia ${(W.perf.ai/Math.max(1,W.perf.n)).toFixed(2)}ms ${bad.slice(0,3).join(' | ')}`;
  });
  if (k % 3 === 2 || /solidA [1-9]|nanA [1-9]/.test(line)) console.log(line);
}
const sv = await p.evaluate(() => {
  const W = __uc.world; const before = { ants: W.ants.length, items: W.items.length, ops: W.excavation.ops.length, day: W.weather.day, tod: W.weather.tod.toFixed(2), pop: W.colony.pop };
  const ok = __uc.save(); const size = (localStorage.getItem('undercolony.save.v1') || '').length;
  const W2 = __uc.load(); __uc.engine.stop();
  const after = { ants: W2.ants.length, items: W2.items.length, ops: W2.excavation.ops.length, day: W2.weather.day, tod: W2.weather.tod.toFixed(2), pop: W2.colony.pop };
  for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30);
  return { ok, sizeKB: Math.round(size / 1024), before, after, antsAfter30s: W2.ants.length };
});
console.log('save/load', JSON.stringify(sv));
console.log('errors', errs.slice(0, 15).join('\n'));
await b.close();

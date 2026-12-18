import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => { __uc.newGame(11, 40); __uc.engine.stop(); const W = __uc.world, V = W.player.pos.constructor;
  // varias obreras desde la cámara de cría hacia la despensa: ¿cuánto tardan?
  const res = [];
  const ws = W.ants.filter(a => a.caste === 'worker').slice(0, 10);
  const starts = []; for (let i = 0; i < 10; i++) starts.push(W.nav.randomPointIn('brood1', Math.random).add(new V(0, 0.5, 0)));
  ws.forEach((a, i) => { a.walker.pos.copy(starts[i]); a.walker.attached = false; a.hunger = 0; a.interruptWith((function* (ag) { const t0 = W.time; const ok = yield* ag.goTo('storage'); ag._res = { ok, t: +(W.time - t0).toFixed(1) }; yield* ag.wait(999); })(a)); a.taskType = 'test'; a._trace = []; });
  for (let i = 0; i < 120 * 30; i++) { __uc.step(1, 1/30); if (i % 15 === 0) for (const a of ws) if (!a._res && a._trace.length < 400) a._trace.push(a.pos.toArray().map(v => v.toFixed(1)).join(',') + ' up' + a.walker.up.y.toFixed(2) + ' i' + a.pathIdx); }
  return ws.map((a, i) => `#${a.id} start ${starts[i].toArray().map(v=>v.toFixed(1))} -> ${JSON.stringify(a._res || 'sin llegar')} ${a._res ? '' : a._trace.slice(-12).join(' | ')}`);
});
console.log(r.join('\n')); await b.close();

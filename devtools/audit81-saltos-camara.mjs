import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => { __uc.newGame(5, 40); __uc.engine.stop(); const c = __uc.engine.camera, W = __uc.world; const jumps = [];
  let prev = c.position.clone(); for (let i = 0; i < 400; i++) { if (i > 30 && i < 300) W.player.walker.speed; __uc.step(1, 1/30); const d = prev.distanceTo(c.position); if (d > 1.5) jumps.push([i, +d.toFixed(2), W.player.pos.toArray().map(v=>+v.toFixed(1))]); prev = c.position.clone(); } return jumps; });
console.log(JSON.stringify(r)); await b.close();

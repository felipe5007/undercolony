import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
for (const url of ['http://localhost:8767/index.html', 'http://localhost:8765/index.html']) {
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (/webgl/.test(t)) return null; return o.call(this, t, ...a); }; });
  await p.goto(url); await p.waitForTimeout(4000);
  console.log(url, '→', await p.evaluate(() => document.getElementById('loading-text').textContent), '| errores:', errs.join(' ; ').slice(0, 150));
  await p.close();
}
await b.close();

// 0.8: una partida guardada con la 0.7 se carga en la 0.8 (servir la 0.7 en el puerto 8767)
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const errs = [];
const page = async (url) => { const p = await b.newPage(); p.on('pageerror', e => errs.push(url + ' ' + e.message)); await p.goto(url); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {}); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{}); await p.click('#btn-new'); await p.waitForTimeout(300); return p; };
const p7 = await page('http://localhost:8767/index.html');
const raw = await p7.evaluate(() => { __uc.newGame(7, 30); __uc.engine.stop(); for (let i = 0; i < 40 * 30; i++) __uc.step(1, 1/30); const W = __uc.world; W.events.collapse(W.nav.nodes.find(n => n.tunnel && n.pos.y < -15).pos.clone(), true); __uc.save(); return { v: __uc.VERSION, raw: localStorage.getItem('undercolony.save.v1') }; });
await p7.close();
const p = await page('http://localhost:8765/index.html');
const r = await p.evaluate((raw) => { localStorage.setItem('undercolony.save.v1', raw); const W = __uc.load(); __uc.engine.stop(); const o = { v: __uc.VERSION, season: W.ecology.season.name, rival: W.ecology.rival.pop, ops: W.excavation.ops.length, collapses: W.events.collapses, blocked: W.nav.blocked.size }; for (let i = 0; i < 60 * 30; i++) __uc.step(1, 1/30); o.ants = W.ants.length; o.repaired = W.arch.repaired; return o; }, raw.raw);
console.log(raw.v, JSON.stringify(r)); console.log(errs.join('\n'));
await b.close();

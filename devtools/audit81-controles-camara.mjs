// auditoría 3: controles reales con teclado/ratón, cámara (dentro de terreno, NaN, ortogonalidad), modos y paneles
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear());
await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate(() => { __uc.newGame(5, 40); __uc.engine.stop(); window.__cam = { inside: 0, nan: 0, frames: 0, maxJump: 0, worst: -9 };
  window.__tick = (n, dt = 1/30) => { const W = __uc.world, c = __uc.engine.camera, R = W.rig; for (let i = 0; i < n; i++) { const prev = c.position.clone(); __uc.step(1, dt); const f = R.camSample(c.position); __cam.frames++; if (!Number.isFinite(c.position.x + c.position.y + c.position.z) || !Number.isFinite(R.fwd.x)) __cam.nan++; if (f > -0.05) __cam.inside++; __cam.worst = Math.max(__cam.worst, f); __cam.maxJump = Math.max(__cam.maxJump, prev.distanceTo(c.position)); } }; });
const tick = (n) => p.evaluate((n) => __tick(n), n);
const st = () => p.evaluate(() => { const W = __uc.world, P = W.player; return { pos: P.pos.toArray().map(v => +v.toFixed(1)), energy: +P.energy.toFixed(2), fatigue: +P.fatigue.toFixed(2), carrying: P.carrying?.type || null, sensing: P.sensing, resting: P.resting, fp: W.rig.firstPerson, followed: W.followed?.id ?? null, ctx: { e: P.context?.e?.label, f: P.context?.f?.label, b: P.context?.b?.label, r: P.context?.r?.label }, cam: { ...__cam } }; });
const key = async (k, frames = 2) => { await p.keyboard.down(k); await tick(frames); await p.keyboard.up(k); await tick(1); };
const out = [];
out.push(['inicio', await st()]);
// andar adelante 4 s, girar con ratón, correr
await p.keyboard.down('KeyW'); await tick(120); out.push(['W 4s', await st()]);
await p.mouse.move(640, 360); await p.mouse.down(); for (let i = 0; i < 30; i++) { await p.mouse.move(640 + i * 10, 360 + (i % 5)); await tick(1); } await p.mouse.up();
await p.keyboard.down('ShiftLeft'); await tick(150); await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
out.push(['ratón+correr', await st()]);
for (const k of ['KeyA', 'KeyD', 'KeyS']) { await p.keyboard.down(k); await tick(60); await p.keyboard.up(k); }
out.push(['ADS', await st()]);
// recorrido largo aleatorio para la cámara (paredes, techos)
for (let r = 0; r < 25; r++) { await p.keyboard.down('KeyW'); const dx = (r * 37 % 11) - 5; for (let i = 0; i < 20; i++) { await p.mouse.move(640 + dx * i, 360); } await tick(90); await p.keyboard.up('KeyW'); }
out.push(['recorrido 75s', await st()]);
await key('KeyV'); await p.keyboard.down('KeyW'); await tick(150); await p.keyboard.up('KeyW'); out.push(['1ª persona', await st()]); await key('KeyV');
await key('KeyQ', 20); out.push(['Q larga', await st()]);
await key('KeyZ'); await tick(60); out.push(['Z reposo', await st()]); await key('KeyZ');
await key('KeyT'); await tick(200); out.push(['T seguir', await st()]); await key('KeyN'); await tick(100); out.push(['N siguiente', await st()]); await key('KeyT');
await key('Tab'); const tabVis = await p.evaluate(() => { const e = document.querySelector('#colony-panel, .colony-panel, #colony'); return e ? getComputedStyle(e).display + '/' + !e.hidden : 'no-el'; }); await key('Tab');
await key('KeyJ'); const jVis = await p.evaluate(() => { const e = document.querySelector('#chronicle, #chronicle-panel'); return e ? getComputedStyle(e).display + '/' + !e.hidden : 'no-el'; }); await key('KeyJ');
out.push(['paneles', { tabVis, jVis }]);
// E sobre lo que haya cerca: buscar un objeto y teletransportar al lado
const pick = await p.evaluate(() => { const W = __uc.world, P = W.player; const it = W.items.find(i => !i.removed && !i.carriedBy && i.type === 'seed') || W.items.find(i => !i.removed && !i.carriedBy && i.mass < P.capacity); if (!it) return 'sin objeto'; P.walker.pos.copy(it.pos).addScaledVector(P.walker.forward, -1.4); for (let i=0;i<10;i++) __uc.step(1,1/30); return it.type + ' ctx:' + P.context?.e?.label; });
out.push(['antes E', pick]); await key('KeyE'); out.push(['E', await st()]); await key('KeyE'); out.push(['E soltar', await st()]);
// excavar con B 4 s
await p.keyboard.down('KeyB'); await tick(140); await p.keyboard.up('KeyB'); await tick(2); out.push(['B excavar', await st(), await p.evaluate(() => __uc.world.excavation.ops.length)]);
await key('KeyB'); out.push(['B colocar', await st(), await p.evaluate(() => __uc.world.excavation.ops.length)]);
await key('KeyH'); await key('KeyC'); await key('KeyM');
await p.keyboard.down('KeyG'); await tick(30); await p.keyboard.up('KeyG');
await p.keyboard.down('Space'); await tick(5); await p.keyboard.up('Space'); await tick(60); out.push(['H C M G Space', await st()]);
// pausa con P
await key('KeyP'); const menu = await p.evaluate(() => !document.getElementById('menu').hidden); out.push(['pausa', menu]);
await p.click('#btn-resume'); await tick(3); out.push(['reanudar', await p.evaluate(() => document.getElementById('menu').hidden)]);
for (const [k, v] of out) console.log(k, JSON.stringify(v));
console.log('errors', errs.slice(0, 15).join('\n'));
await b.close();

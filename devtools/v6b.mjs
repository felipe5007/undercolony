import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const shot = async (n) => { await p.evaluate(() => __uc.step(1, 1/30, true)); await p.screenshot({ path: `/tmp/v6b_${n}.png` }); };
const r1 = await p.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop();
  const W = __uc.world, P = W.player;
  for (let i = 0; i < 30 * 20; i++) __uc.step(1, 1/30);
  // excavar unas bolitas
  const fake = (codes) => ({ mdx: 0, mdy: 0, wheel: 0, down: (k) => codes.includes(k), hit: (k) => false });
  for (let n = 0; n < 4; n++) { for (let i = 0; i < 80; i++) { P.update(1/30, fake(['KeyB']), W.rig); W.excavation.update(); } P.dropCarried(); }
  for (let i = 0; i < 10; i++) __uc.step(1, 1/30);
  return { dug: W.excavation.dug, life: JSON.stringify(P.life), xp: JSON.stringify(P.xp), energy: P.energy.toFixed(2), fatigue: P.fatigue.toFixed(3) };
});
console.log('dig', JSON.stringify(r1));
await shot('dig');
// muerte y continuación
const r2 = await p.evaluate(() => {
  const W = __uc.world, P = W.player;
  P.crop = 0; P.health = 0.001; P.hunger = 1;
  for (let i = 0; i < 30 * 3; i++) __uc.step(1, 1/30);
  return { dead: P.dead, cands: P.candidates.map(c => c.ant.id + ':' + c.why), html: document.querySelector('#dead .cands').innerText.slice(0, 400) };
});
console.log('death', JSON.stringify(r2));
await shot('dead');
await p.keyboard.press('Digit2'); await p.waitForTimeout(100);
const r3 = await p.evaluate(() => { for (let i = 0; i < 5; i++) __uc.step(1, 1/30); const W = __uc.world, P = W.player; return { dead: P.dead, gen: P.generation, age: Math.round(P.age), stage: P.stage.name, role: P.roleName, xp: JSON.stringify(P.xp), lives: W.chronicle.lives.length, ants: W.ants.length }; });
console.log('takeover', JSON.stringify(r3));
// crónica
await p.keyboard.press('KeyJ'); await p.waitForTimeout(100);
await p.evaluate(() => { for (let i = 0; i < 30 * 70; i++) __uc.step(1, 1/30); });
await shot('chron');
await p.keyboard.press('KeyJ');
// reposo
const r4 = await p.evaluate(() => { const W = __uc.world, P = W.player; P.fatigue = 0.8; P.resting = true; const f0 = P.fatigue; for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30); return { f0, f1: P.fatigue.toFixed(2), e: P.energy.toFixed(2), resting: P.resting, place: W.nav.locate(P.pos).name }; });
console.log('rest', JSON.stringify(r4));
// guardar y cargar
const before = await p.evaluate(() => { const W = __uc.world; return { ops: W.excavation.ops.length, vol: Math.round(W.excavation.volume), ev: W.chronicle.events.length, lives: W.chronicle.lives.length, gen: W.player.generation, xp: JSON.stringify(W.player.xp), fat: W.player.fatigue.toFixed(2), ls: W.player.lifespan, als: W.ants.slice(0, 3).map(a => a.lifespan).join(',') }; });
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-continue'); await p.waitForTimeout(400);
const after = await p.evaluate(() => { const W = __uc.world; return { ops: W.excavation.ops.length, vol: Math.round(W.excavation.volume), ev: W.chronicle.events.length, lives: W.chronicle.lives.length, gen: W.player.generation, xp: JSON.stringify(W.player.xp), fat: W.player.fatigue.toFixed(2), ls: W.player.lifespan, als: W.ants.slice(0, 3).map(a => a.lifespan).join(',') }; });
console.log('save', JSON.stringify(before)); console.log('load', JSON.stringify(after));
await p.evaluate(() => { __uc.engine.stop(); for (let i = 0; i < 30 * 10; i++) __uc.step(1, 1/30); });
await shot('loaded');
console.log(errs.slice(0, 10).join('\n'));
await b.close();

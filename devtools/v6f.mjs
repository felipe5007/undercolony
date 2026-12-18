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
// vejez de la jugadora + esperar a una pupa
const r1 = await p.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop();
  const W = __uc.world, P = W.player;
  P.age = P.lifespan - 2; const st = P.stage.name;
  for (let i = 0; i < 30 * 3; i++) __uc.step(1, 1/30);
  const cause = W.chronicle.lives[0]?.cause;
  return { st, dead: P.dead, cause };
});
console.log('vejez', JSON.stringify(r1));
await p.keyboard.press('Digit4'); await p.waitForTimeout(50);
const r2 = await p.evaluate(() => {
  const W = __uc.world, P = W.player;
  for (let i = 0; i < 3; i++) __uc.step(1, 1/30);
  const w = P.waitPupa;
  // acelerar una pupa
  const pu = W.items.find(i => i.type === 'pupa' && !i.removed); if (pu) pu.age = 99.9;
  for (let i = 0; i < 30 * 2; i++) __uc.step(1, 1/30);
  return { waited: w, dead: P.dead, age: Math.round(P.age), gen: P.generation, stage: P.stage.name };
});
console.log('pupa', JSON.stringify(r2));
// carga: capacidad y pesos
const r3 = await p.evaluate(() => {
  const W = __uc.world, P = W.player;
  const seed = W.items.find(i => i.type === 'seed' && !i.removed && !i.carriedBy);
  const capYoung = P.capacity.toFixed(1);
  const ok1 = P.pick(seed); P.dropCarried();
  P.age = 1500; P.energy = 1; P.fatigue = 0; const capMature = P.capacity.toFixed(1);
  const carc = W.addItem('carcass', P.pos.clone()); const ok2 = P.pick(carc);
  return { capYoung, capMature, seedMass: seed.mass, ok1, ok2 };
});
console.log('carga', JSON.stringify(r3));
// extinción
const r4 = await p.evaluate(() => {
  const W = __uc.world, P = W.player;
  for (const it of W.items) if (it.type === 'pupa') it.remove();
  for (const a of [...W.ants]) if (a.caste === 'worker') W.removeAnt(a);
  P.die('prueba');
  for (let i = 0; i < 30 * 3; i++) __uc.step(1, 1/30);
  return { extinct: W.extinct, txt: document.querySelector('#dead').innerText.slice(0, 300) };
});
console.log('extinción', JSON.stringify(r4));
await p.evaluate(() => __uc.step(1, 1/30, true)); await p.screenshot({ path: '/tmp/v6f_ext.png' });
console.log(errs.slice(0, 10).join('\n'));
await b.close();

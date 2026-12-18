// 0.7: la jugadora excava en una obra; aviso del suelo; captura de una cámara anegada
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {});
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{});
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  const out = {};
  __uc.newGame(11, 60); __uc.engine.stop();
  const W = __uc.world, P = W.player, V = P.pos.constructor;
  for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30);
  const pr = W.arch.projects.find(p => p.kind === 'chamber');
  // colocar a la jugadora en la boca del túnel mirando hacia la obra
  const s0 = pr.attach.clone().addScaledVector(pr.dir, -1.6);
  const t = W.grid.raycast(s0, new V(0, -1, 0), 8, 0);
  P.walker.pos.copy(s0.clone().add(new V(0, -t + 0.5, 0))); P.walker.attached = false;
  P.walker.forward.copy(new V(pr.dir.x, 0, pr.dir.z).normalize());
  for (let i = 0; i < 20; i++) __uc.step(1, 1/30);
  P.walker.forward.copy(new V(pr.dir.x, 0, pr.dir.z).normalize());
  W.rig.snapTo(P.walker);
  const fakeIn = (codes) => ({ mdx: 0, mdy: 0, wheel: 0, down: (k) => codes.includes(k), hit: (k) => codes.includes(k) });
  P.context = P.scanContext ? P.scanContext() : P.context;
  out.prompt = P.context && P.context.b ? P.context.b.label : null;
  const pd0 = P.life.projectDigs || 0, xp0 = P.xp.build;
  for (let n = 0; n < 4; n++) {
    for (let i = 0; i < 120; i++) { P.update(1/30, fakeIn(['KeyB']), W.rig); W.excavation.update(); }
    if (P.carrying && P.carrying.type === 'pellet') P.dropCarried();
  }
  out.projectDigs = (P.life.projectDigs || 0) - pd0; out.xpGain = +(P.xp.build - xp0).toFixed(2);
  W.arch.update(2.1); out.progress = Math.round(pr.progress * 100);
  out.chron = W.chronicle.events.slice(-2).map(e => e.text || e.t);
  return out;
});
console.log(JSON.stringify(r, null, 1));
await p.evaluate(() => { __uc.step(1, 1/30, true); }); await p.screenshot({ path: '/tmp/v7e1.png' });
const f = await p.evaluate(() => {
  const W = __uc.world, P = W.player, V = P.pos.constructor;
  const c = W.layout.byId.storage;
  W.events.water[c.id] = W.events.capacity(c) * 0.35;
  for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
  const o = new V(c.center.x + c.rx * 0.5, c.center.y, c.center.z);
  const t = W.grid.raycast(o, new V(0, -1, 0), 10, 0);
  P.walker.pos.copy(o.clone().add(new V(0, -t + 0.6, 0))); P.walker.attached = false;
  for (let i = 0; i < 30; i++) __uc.step(1, 1/30);
  W.rig.snapTo(P.walker); __uc.step(1, 1/30, true);
  return { flooded: c.flooded, level: W.events.levelOf(c).toFixed(1), floor: (c.center.y - c.ry).toFixed(1), meshes: W.events.group.children.length, visible: W.events.group.children.filter(m => m.visible).length, storageFor: W.colony.storageFor(P.pos) };
});
console.log(JSON.stringify(f));
await p.screenshot({ path: '/tmp/v7e2.png' });
console.log(errs.slice(0, 10).join('\n'));
await b.close();

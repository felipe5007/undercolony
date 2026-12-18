// 0.7: cámara completada a la fuerza → ruta desde la entrada antes y después de guardar/cargar; partida 0.6 → 0.7
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const errs = [];
const page = async (url) => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(url + ' pageerror: ' + e.message + ' ' + e.stack)); p.on('console', m => { if (m.type() === 'error') errs.push(url + ' ' + m.text()); }); await p.goto(url); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 }).catch(() => {}); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 }).catch(()=>{}); await p.click('#btn-new'); await p.waitForTimeout(300); return p; };
// 1) partida 0.6 con excavación y relleno
const p6 = await page('http://localhost:8766/index.html');
const save6 = await p6.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop();
  const W = __uc.world, V = W.player.pos.constructor;
  for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30);
  const n = W.nav.nodes.find(n => n.tunnel && n.pos.y < -15);
  W.excavation.dig(n.pos.clone().add(new V(2.5, 0, 0)), n.pos.clone(), W.player);
  W.excavation.fill(n.pos.clone());
  for (let i = 0; i < 5 * 30; i++) __uc.step(1, 1/30);
  return { v: __uc.VERSION, raw: (document.querySelector('#btn-new'), localStorage.getItem('undercolony.save.v1')) };
});
// forzar un guardado 0.6: el autoguardado es cada 30 s de juego (ya pasaron 35 s)
await p6.close();
const out = { v6: save6.v, v6saveLen: save6.raw ? save6.raw.length : 0 };
const p = await page('http://localhost:8765/index.html');
if (save6.raw) {
  out.load6 = await p.evaluate((raw) => {
    localStorage.setItem('undercolony.save.v1', raw);
    const W = __uc.load(); __uc.engine.stop();
    const r = { ops: W.excavation.ops.length, blocked: W.nav.blocked.size, repairs: W.arch.projects.filter(p => p.kind === 'repair').length, ants: W.ants.length };
    for (let i = 0; i < 60 * 30; i++) __uc.step(1, 1/30);
    r.after60 = { ants: W.ants.length, blocked: W.nav.blocked.size, repaired: W.arch.repaired };
    return r;
  }, save6.raw);
}
out.forced = await p.evaluate(() => {
  __uc.newGame(11, 60); __uc.engine.stop();
  let W = __uc.world;
  for (let i = 0; i < 30 * 30; i++) __uc.step(1, 1/30);
  const P = W.arch.projects.find(p => p.kind === 'chamber');
  if (!P) return 'sin obra';
  for (const s of P.samples) if (!s.done) W.excavation.dig(s.p, s.p, null, 1.7);
  W.arch.update(2.1);
  const id = P.id, c = W.layout.byId[id];
  if (!c) return 'no completada ' + P.progress;
  const path = () => W.nav.path(W.nav.chamberNode.entrance.pos, W.nav.chamberNode[id]).length;
  const r = { id, before: path(), links: W.nav.chamberNode[id].nb.length };
  __uc.save(); W = __uc.load(); __uc.engine.stop();
  r.after = W.nav.path(W.nav.chamberNode.entrance.pos, W.nav.chamberNode[id]).length; r.linksAfter = W.nav.chamberNode[id].nb.length;
  r.blockedAfter = W.nav.blocked.size;
  return r;
});
console.log(JSON.stringify(out, null, 1)); console.log(errs.slice(0, 10).join('\n'));
await b.close();

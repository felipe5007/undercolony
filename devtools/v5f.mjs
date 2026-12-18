import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,3).join(' | ')));
await p.goto('http://localhost:8765/index.html');
await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
await p.click('#btn-new'); await p.waitForTimeout(300);
const r = await p.evaluate(() => {
  __uc.newGame(7, 20); __uc.engine.stop(); const W = __uc.world, S = W.surface, P = W.player, V = P.pos.constructor;
  const res = {};
  const place = (x, y, z) => { P.walker.pos.set(x, y, z); P.walker.attached = false; for (let i = 0; i < 40; i++) __uc.step(1, 1/30); };
  const ctx = () => { P.context = P.scanContext(); return { e: P.context.e?.label, f: P.context.f?.label }; };
  // 1) rocío
  W.weather.tod = 6.5; W.weather.dewLevel = 1;
  const d = W.outdoor.dewSites.find(s => s.p.y < 12 && s.p.y > 0);
  place(d.p.x, d.p.y + 1, d.p.z);
  // forzar cabeza cerca: mover al pie y comprobar varias orientaciones
  let got = null;
  for (let k = 0; k < 16 && !got; k++) { P.walker.forward.set(Math.cos(k / 16 * 6.28), 0, Math.sin(k / 16 * 6.28)); P.walker.updateQuat(); const c = ctx(); if (c.f && c.f.includes('rocío')) got = c.f; }
  res.dew = { site: d.p.toArray().map(v => +v.toFixed(1)), player: P.pos.toArray().map(v => +v.toFixed(1)), f: got };
  if (got) { P.water = 0.3; P.context.f.act(); res.dew.waterAfter = P.water.toFixed(2); }
  // 2) pulgones
  const ap = W.eco.aphids[0]; const a0 = ap.aphids[0].p;
  place(a0.x + 0.5, a0.y + 0.5, a0.z);
  res.aphid = { ...ctx(), hd: ap.honeydew.toFixed(2), crop0: P.crop.toFixed(2), attached: P.walker.attached, pos: P.pos.toArray().map(v => +v.toFixed(1)) };
  if (P.context.f && P.context.f.label.includes('pulgones')) { P.context.f.act(); res.aphid.crop1 = P.crop.toFixed(2); }
  // 3) ácaro
  const m = W.eco.mites[0]; m.update = () => {};
  place(m.pos.x + 1.2, m.pos.y + 0.6, m.pos.z);
  P.walker.forward.set(-1, 0, 0); P.walker.updateQuat();
  res.mite = ctx();
  if (P.context.e && P.context.e.label.includes('ácaro')) { P.context.e.act(); res.mite.carrying = P.carrying?.type; P.dropCarried(); }
  // 4) araña: morder
  const sp = W.eco.critters.find(c => c.kind === 'spider'); sp.update = () => {};
  place(sp.pos.x + 2.5, sp.pos.y + 1, sp.pos.z); P.walker.forward.set(-1, 0, 0); P.walker.updateQuat();
  res.spider = ctx(); const hp0 = sp.hp;
  if (P.context.e && P.context.e.label.includes('araña')) { for (let i = 0; i < 5; i++) { P.biteCd = 0; P.context.e.act(); } res.spider.hp = [hp0.toFixed(1), sp.hp.toFixed(1)]; }
  // 5) charco: agua
  const pd = S.puddles[0]; pd.fill = 0.8;
  place(pd.x, S.puddleLevel(pd) + 0.5, pd.z);
  const h0 = P.health; for (let i = 0; i < 90; i++) __uc.step(1, 1/30);
  res.water = { inWater: !!P.walker.inWater, health: [h0.toFixed(2), P.health.toFixed(2)], notice: document.getElementById('notice').textContent };
  // 6) lluvia: impacto
  W.weather.state = 'rain'; W.weather.rain = 1; W.weather.rainPeak = 1; W.weather.stateT = 999;
  place(S.mouth.x + 30, S.height(S.mouth.x + 30, S.mouth.z) + 1, S.mouth.z);
  let hits = 0; const ow = W.weather.hazards.bind(W.weather); W.weather.hazards = (w, dt) => { const r = ow(w, dt); if (r && w === P.walker) hits++; return r; };
  for (let i = 0; i < 30 * 60; i++) __uc.step(1, 1/30);
  res.rain = { hits, outsideAnts: W.ants.filter(a => !a.dead && W.nav.isOutdoor(a.pos)).length, shelter: W.ants.filter(a => a.taskType === 'shelter').length, outMul: W.field.outMul.toFixed(2), puddle: pd.fill.toFixed(2), water: P.water.toFixed(2) };
  // 7) deshidratación al sol del mediodía
  W.weather.state = 'clear'; W.weather.rain = 0; W.weather.cloud = 0.1; W.weather.tod = 13;
  P.water = 1; for (let i = 0; i < 30 * 60; i++) __uc.step(1, 1/30);
  res.dry = { water1min: P.water.toFixed(2), T: W.env.temperature(P.pos).toFixed(1), H: W.env.humidity(P.pos).toFixed(0) };
  // 8) dentro del nido: temperatura a varias profundidades a las 13 h y a las 4 h
  const T = (tod) => { W.weather.tod = tod; return ['ante', 'storage', 'queen'].map(id => { const c = W.layout.byId[id].center; return id + ':' + W.env.temperature(new V(c.x, c.y, c.z)).toFixed(1); }).join(' ') + ' sup:' + W.weather.surfaceTemp().toFixed(1); };
  res.soilT = { noon: T(13.5), night: T(4) };
  return res;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.join('\n'));
await b.close();

// diagnóstico: quién muere de hambre y dónde (saltando al día DAY)
import { chromium } from 'playwright-core';
const DAY = Number(process.env.DAY || 3), N = Number(process.env.N || 8), SEG = Number(process.env.SEG || 150);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + e.stack));
await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#menu:not([hidden])', { timeout: 120000 });
await p.evaluate(() => localStorage.clear()); await p.click('#btn-new'); await p.waitForTimeout(300);
await p.evaluate((DAY) => { __uc.newGame(11, 40); __uc.engine.stop(); const W = __uc.world; W.weather.day = DAY; W.weather.tod = 8;
  window.__deaths = []; const proto = W.ants.find(a => a.caste === 'worker').constructor.prototype; const od = proto.die;
  proto.die = function (cause) { if (cause === 'inanición') { const W = __uc.world; window.__deaths.push(`${W.weather.hourText} #${this.id} ${this.taskType} ${W.nav.isOutdoor(this.pos) ? 'FUERA' : W.nav.locate(this.pos).name} crop${this.crop.toFixed(2)} T${this.stim.temp?.toFixed(0)} hist:${(this.taskLog||[]).join('>')}`); } return od.call(this, cause); };
  // registro de tareas recientes
  const ou = proto.update; proto.update = function (dt, ants) { if (this._lt !== this.taskType) { this.taskLog = (this.taskLog || []).slice(-7); this.taskLog.push(this.taskType); this._lt = this.taskType; } return ou.call(this, dt, ants); };
}, DAY);
for (let k = 0; k < N; k++) {
  console.log(await p.evaluate((SEG) => {
    const W = __uc.world, E = W.ecology;
    window.__eatLog = window.__eatLog || [];
    for (let i = 0; i < SEG * 30; i++) { __uc.step(1, 1/30); if (i % 60 === 0) for (const a of W.ants) { if (a.taskType === 'eat' || a.taskType === 'fillCrop') { a._eatT = (a._eatT || 0) + 2; if (a._eatT >= 60 && a._eatT % 20 === 0 && window.__eatLog.length < 40) { const tg = a.pathIdx < a.path.length ? a.path[a.pathIdx].pos : a.finalPoint; window.__eatLog.push(`#${a.id} ${a._eatT}s ${W.nav.locate(a.pos).name} pos ${a.pos.toArray().map(v=>v.toFixed(1))} path ${a.pathIdx}/${a.path.length} tgt ${tg ? tg.toArray().map(v=>v.toFixed(1)) : '-'} d ${tg ? a.pos.distanceTo(tg).toFixed(1) : '-'} arr ${a.arrived} fail ${a.failed} stuck ${a.stuckCount} prog ${a.prog ? a.prog.fails + '/' + a.prog.t.toFixed(1) : '-'} mv ${a.moving} spd ${a.walker.speed.toFixed(2)} att ${a.walker.attached} chem ${a.chemMode} alarmed ${a.alarmed} enc ${a.encT > 0}`); } } else a._eatT = 0; } }
    const el = window.__eatLog.splice(0);
    const st = W.colony.stats; const tasks = {}; for (const a of W.ants) tasks[a.taskType] = (tasks[a.taskType] || 0) + 1;
    const h = W.ants.filter(a => a.caste === 'worker' && a.hunger >= 1);
    const hs = h.slice(0, 6).map(a => `#${a.id}:${a.taskType}:${W.nav.isOutdoor(a.pos)?'F':W.nav.locate(a.pos).name}:${Math.round(a.starve)}s`).join(' ');
    const d = window.__deaths.splice(0);
    return `d${W.weather.day} ${W.weather.hourText} ${E.season.name} seco ${Math.round(E.dryness*100)}% obr ${st.workers} hambre ${(st.meanHunger||0).toFixed(2)} despensa ${st.stored.toFixed(1)} T ${W.weather.airTemp().toFixed(0)} Ts ${W.weather.surfaceTemp().toFixed(0)} famine ${W.colony.famine.toFixed(2)}\n  tareas ${JSON.stringify(tasks)}\n  hambre=1: ${h.length} ${hs}\n  muertes: ${d.join('\n    ')}\n  eatLog:\n    ${el.join('\n    ')}`;
  }, SEG));
}
console.log(errs.join('\n')); await b.close();

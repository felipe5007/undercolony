// Interfaz mínima y diegética en lo posible: lugar actual, estado corporal,
// acción contextual, registro de sucesos, información por antenación y panel de colonia.

import { stageOf, daysText, skill, SKILLS, SKILL_NAMES } from '../colony/lifecycle.js';

const $ = (id) => document.getElementById(id);
function critterSummary(W) {
  const n = {}; for (const c of W.eco.critters || []) if (!c.dead && !c.removed) n[c.kind] = (n[c.kind] || 0) + 1;
  const L = { spider: 'arañas', beetle: 'escarabajos', caterpillar: 'orugas', rival: 'hormigas ajenas' };
  return Object.entries(n).map(([k, v]) => `${v} ${L[k] || k}`).join(' · ') + ` · ${(W.eco.mites || []).length} ácaros`;
}
const pct = (v) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;

// 0.8: ecosistema
function ecoRows(world) {
  const E = world.ecology;
  if (!E) return '';
  const rv = E.rival, c = E.counters;
  const crit = (k) => world.eco.critters.filter(x => x.kind === k && !x.dead && !x.removed).length;
  const act = E.summary();
  return `<h4>Ecosistema</h4>
        <div><span>Estación · temperatura media respecto a primavera</span><b>${esc(E.season.name)} · ${E.tempOffset >= 0 ? '+' : ''}${E.tempOffset.toFixed(1).replace('.', ',')} °C</b></div>
        <div><span>Sequedad · vigor de las plantas · alimento disponible fuera</span><b>${Math.round(E.dryness * 100)} % · ${Math.round(E.plantVigor * 100)} % · ${Math.round(E.availability * 100)} %</b></div>
        <div><span>Acontecimientos activos</span><b>${act.length ? esc(act.join(' · ')) : 'ninguno'}</b></div>
        <div><span>Colonia rival</span><b>${rv.alive ? `${esc(rv.name)}: unas ${Math.round(rv.pop)} obreras, reservas ${rv.food > rv.pop * 0.3 ? 'buenas' : rv.food > 1 ? 'escasas' : 'agotadas'}` : 'extinguida (nido vacío)'}</b></div>
        <div><span>Incursiones · piezas robadas de la despensa</span><b>${c.raids} · ${c.raidStolen}</b></div>
        <div><span>Arañas · escarabajos · orugas fuera</span><b>${crit('spider')} · ${crit('beetle')} · ${crit('caterpillar')}</b></div>
        <div><span>Pisadas · animales aplastados · riegos · migas</span><b>${c.steps} · ${c.crushed} · ${c.waterings} · ${c.crumbs}</b></div>
        <div><span>Sequías · plagas · barro en la boca · reservas podridas por el agua</span><b>${c.droughts} · ${c.blights} · ${c.mud} · ${c.spoiledStore}</b></div>`;
}

// 0.7: obras de la colonia, suelo y acontecimientos estructurales
function archRows(world) {
  const A = world.arch, E = world.events, S = world.soil, c = world.colony.counters;
  if (!A) return '';
  const list = A.activeSummary();
  const flooded = E ? Object.keys(E.water).filter(id => world.layout.byId[id]?.flooded).map(id => world.layout.byId[id].name.toLowerCase()) : [];
  return `<div><span>Cámaras construidas por la colonia</span><b>${A.built.length}${A.built.length ? ' (' + esc(A.built.map(b => b.name).join(', ')) + ')' : ''}</b></div>
        <div><span>Obras en curso</span><b>${list.length ? esc(list.join(' · ')) : 'ninguna'}</b></div>
        <div><span>Derrumbes · pasos reabiertos · inundaciones</span><b>${E ? E.collapses : 0} · ${A.repaired || 0} · ${E ? E.floods : 0}</b></div>
        <div><span>Cámaras anegadas ahora</span><b>${flooded.length ? esc(flooded.join(', ')) : 'ninguna'}</b></div>
        <div><span>Cría rescatada del agua · cría trasladada</span><b>${c.rescued || 0} · ${c.broodMoved || 0}</b></div>
        <div><span>Suelo: empapamiento por lluvia</span><b>${S ? Math.round(S.soak * 100) + ' %' : '—'}</b></div>`;
}

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'), loc: $('loc'), hunger: $('b-hunger'), crop: $('b-crop'), health: $('b-health'),
      prompt: $('prompt'), log: $('log'), inspect: $('inspect'), colony: $('colony'), dead: $('dead'),
      notice: $('notice'), sense: $('sense'), gen: $('gen'),
      env: $('envpanel'), ring: $('ring'), antL: $('ant-l'), antR: $('ant-r'), follow: $('follow'),
      water: $('b-water'), energy: $('b-energy'), fatigue: $('b-fatigue'), life: $('lifeinfo'), chron: $('chronicle'), out: $('outinfo'), home: $('homevec'), homeArrow: $('homearrow'), homeTxt: $('hometxt'),
    };
    this.logItems = [];
    this.colonyOpen = false;
    this.noticeT = 0;
    this.antT = [0, 0];
    this.ringCtx = this.el.ring.getContext('2d');
  }

  show(v) { this.el.hud.hidden = !v; }

  log(msg) {
    const div = document.createElement('div');
    div.textContent = msg;
    this.el.log.prepend(div);
    this.logItems.push({ div, t: 7 });
    while (this.el.log.children.length > 5) this.el.log.lastChild.remove();
  }

  notice(msg, t = 3) { this.el.notice.textContent = msg; this.el.notice.hidden = false; this.noticeT = t; }

  toggleColony() { this.colonyOpen = !this.colonyOpen; this.el.colony.hidden = !this.colonyOpen; }
  toggleChronicle() { this.chronOpen = !this.chronOpen; this.el.chron.hidden = !this.chronOpen; this.chronT = 0; }

  update(dt, world) {
    const P = world.player;
    for (const li of this.logItems) { li.t -= dt; if (li.t < 1.5) li.div.style.opacity = Math.max(0, li.t / 1.5); }
    this.logItems = this.logItems.filter(li => { if (li.t <= 0) { li.div.remove(); return false; } return true; });
    if (this.noticeT > 0) { this.noticeT -= dt; if (this.noticeT <= 0) this.el.notice.hidden = true; }

    this.el.dead.hidden = !P.dead;
    if (P.dead) {
      // 0.6: elegir con qué obrera continuar
      const hasPupa = world.items.some(i => !i.removed && i.type === 'pupa');
      const p = this.el.dead.querySelector('p'), box = this.el.dead.querySelector('.cands'), h = this.el.dead.querySelector('h2');
      let html = '';
      if (world.extinct) {
        h.textContent = 'La colonia se ha extinguido';
        p.textContent = `No quedan obreras ni pupas. La colonia ${world.chronicle?.name || ''} vivió ${daysText(world.chronicle?.age || 0)}. Pulsa Esc y empieza una colonia nueva; la crónica (J) sigue disponible hasta entonces.`;
      } else {
        h.textContent = 'Tu obrera ha muerto';
        p.textContent = P.waitPupa ? 'Esperas a la próxima obrera que emerja de un capullo… (1–3: continuar ya con otra)' : 'La colonia sigue. Elige con qué obrera continuar la historia (si no eliges, en 90 s se continúa con la primera):';
        html = P.candidates.map((c, k) => { const i = c.ant.info(); return `<div><kbd>${k + 1}</kbd><b>${esc(i.label)}</b> · ${esc(c.why)} · ${esc(i.stage)} (${daysText(i.age)}) · ${esc(i.role)} · ${esc(world.nav.locate(c.ant.pos).name)} · salud ${pct(i.hp)}</div>`; }).join('');
        if (hasPupa && !P.waitPupa) html += `<div><kbd>4</kbd>Esperar a la próxima obrera que emerja de una pupa (empiezas recién nacida, sin experiencia)</div>`;
      }
      if (box.innerHTML !== html) box.innerHTML = html;
    }
    const focus = world.followed || P;
    // 0.8.1: sólo se escribe si cambia (antes se reescribían en cada fotograma y forzaban trabajo de maquetación)
    const loc = world.nav.locate(focus.pos).name + (world.followed ? ' · observando' : '');
    if (this.el.loc.textContent !== loc) this.el.loc.textContent = loc;
    const gen = `${world.chronicle ? 'Colonia ' + world.chronicle.name + ' · ' : ''}vida nº ${P.generation}`;
    if (this.el.gen.textContent !== gen) this.el.gen.textContent = gen;
    this.el.hunger.style.width = pct(P.hunger);
    this.el.hunger.parentElement.classList.toggle('warn', P.hunger > 0.8);
    this.el.crop.style.width = pct(P.crop);
    this.el.health.style.width = pct(P.health);
    this.el.health.parentElement.classList.toggle('warn', P.health < 0.35);
    // 0.5: agua corporal, reloj y clima, vector de regreso
    // 0.6: energía, fatiga, edad, función y carga
    if (this.el.energy) {
      this.el.energy.style.width = pct(P.energy ?? 1); this.el.energy.parentElement.classList.toggle('warn', (P.energy ?? 1) < 0.12);
      this.el.fatigue.style.width = pct(P.fatigue ?? 0); this.el.fatigue.parentElement.classList.toggle('warn', (P.fatigue ?? 0) > 0.85);
      this.lifeT = (this.lifeT || 0) - dt;
      if (this.lifeT <= 0 && !P.dead) {
        this.lifeT = 0.4;
        const st = P.stage;
        const html = `<b>${esc(st.name)}</b> · ${daysText(P.age)} de vida${st.id === 'old' ? ' (el final se acerca)' : ''} · <b>${esc(P.roleName)}</b><br>Carga ${fmt(P.load)} / ${fmt(P.capacity)} mg${P.resting ? ' · <b>reposando</b>' : ''}`;
        if (this.el.life.innerHTML !== html) this.el.life.innerHTML = html;
      }
    }
    if (this.el.water) { this.el.water.style.width = pct(P.water ?? 1); this.el.water.parentElement.classList.toggle('warn', (P.water ?? 1) < 0.25); }
    const Wx = world.weather;
    if (Wx && this.el.out) {
      this.outT = (this.outT || 0) - dt;
      if (this.outT <= 0) {
        this.outT = 0.5;
        const fp = focus.pos, out = world.nav.isOutdoor(fp) || Wx.outdoornessAt(fp) > 0.5;
        const T = world.env.temperature(fp), H = world.env.humidity(fp);
        const E = world.ecology;
        const rows = [`<div>Día ${Wx.day} · ${Wx.hourText} · ${Wx.phaseName}</div>`];
        if (E) rows.push(`<div>${E.season.name} (día ${E.seasonDay} de 2)${E.drought ? ' · sequía' : ''}${E.scarcity ? ' · escasez' : ''}</div>`);
        if (out) rows.push(`<div>${Wx.skyName} · ${Wx.windText()}</div>`, `<div><span>Aire</span> ${T.toFixed(1)} °C · ${Math.round(H)} % humedad</div>`);
        else rows.push(`<div><span>En el nido</span> ${T.toFixed(1)} °C · ${Math.round(H)} %</div>`, `<div><span>Fuera</span> ${Wx.skyName}</div>`);
        const html = rows.join('');
        if (this.el.out.innerHTML !== html) this.el.out.innerHTML = html;
      }
      // integración de trayectoria (simplificación: la hormiga «sabe» hacia dónde queda la boca, con error)
      const show = !!P.outside && !P.dead && !world.followed;
      this.el.home.hidden = !show;
      if (show) {
        const v = P.homeVec, d = Math.hypot(v.x, v.z);
        const cf = world.rig.fwd;
        const ang = Math.atan2(v.x, v.z) - Math.atan2(cf.x, cf.z);
        this.el.homeArrow.setAttribute('transform', `rotate(${(-ang * 180 / Math.PI).toFixed(1)})`);
        const lm = world.surface.nearestLandmark(P.pos, 30);
        this.el.homeTxt.textContent = `Nido: a unos ${(d / 10).toFixed(1).replace('.', ',')} cm${lm ? ` · referencia cercana: ${lm.o.article}` : ''}`;
      }
    }
    this.el.sense.hidden = !P.sensing || !!world.followed;
    this.el.ring.hidden = !P.sensing || P.dead || !!world.followed;
    const per = P.perception;
    // contacto antenal (táctil): siempre visible pero discreto
    for (const e of per.events) {
      const el = e.side === 1 ? this.el.antL : this.el.antR;
      el.textContent = `${e.side === 1 ? 'antena izq.' : 'antena der.'}: ${e.label}`;
      this.antT[e.side] = 1.6;
    }
    for (let i = 0; i < 2; i++) {
      this.antT[i] = Math.max(0, this.antT[i] - dt);
      (i === 1 ? this.el.antL : this.el.antR).style.opacity = Math.min(1, this.antT[i]);
    }
    if (P.sensing && !P.dead) {
      const e = per.env, bias = per.trailBias();
      const vib = per.vibration;
      const vibTxt = vib < 0.05 ? 'quietud' : vib < 0.4 ? 'débil' : vib < 1.2 ? 'clara' : 'intensa';
      const near = per.nearby.length;
      const html = `<div><span>Temperatura</span> ${e.t.toFixed(1)} °C${e.tDir ? ` · más cálido ${e.tDir}` : ''}</div>
        <div><span>Humedad</span> ${Math.round(e.h)} %${e.hDir ? ` · más húmedo ${e.hDir}` : ''}${e.h < 62 ? ' · aire seco: pierdes agua' : ''}</div>
        <div><span>Vibración del suelo</span> ${vibTxt}${P.walker.attached ? '' : ' (patas sin apoyo: no se percibe)'}</div>
        <div><span>Rastro</span> ${Math.abs(bias) < 0.12 ? ((per.chem[0].trail + per.chem[1].trail) > 0.08 ? 'centrado' : 'no detectado') : (bias > 0 ? 'más fuerte en la antena izquierda' : 'más fuerte en la antena derecha')}</div>
        <div><span>Olor de colonia</span> ${per.colonyOdor < 0.2 ? 'tenue' : per.colonyOdor < 1.5 ? 'presente' : 'denso'} · ${near} ser${near === 1 ? '' : 'es'} vibrando cerca</div>
        <div><span>Olor de nido</span> ${(per.nestLevel ?? 0) < 0.3 ? 'casi nulo: lejos del nido habitado' : per.nestDir ? 'más intenso ' + per.nestDir : 'uniforme'}</div>
        <div><span>Reclutamiento</span> ${chemTxt(per.chem[0].recruit + per.chem[1].recruit)} · <span>Alimento (olor)</span> ${chemTxt(per.chem[0].food + per.chem[1].food)}</div>`;
      if (this.el.env.innerHTML !== html) this.el.env.innerHTML = html;
      this.drawRing(per);
    }
    document.body.classList.toggle('sensing', P.sensing);

    // acción contextual
    const c = P.context;
    const parts = [];
    if (c) {
      if (c.e) parts.push(`<kbd>E</kbd> ${esc(c.e.label)}`);
      if (c.f) parts.push(`<kbd>F</kbd> ${esc(c.f.label)}`);
      if (c.r) parts.push(`<kbd>R</kbd> ${esc(c.r.label)}`);
      if (c.b) parts.push(`<kbd>B</kbd> ${esc(c.b.label)}`);
    }
    const html = parts.join('<span class="sep"></span>');
    if (this.el.prompt.innerHTML !== html) this.el.prompt.innerHTML = html;
    this.el.prompt.hidden = !html || P.dead;

    // antenación
    if (P.inspect) {
      let rows = [];
      if (P.inspect.ant) {
        const i = P.inspect.ant.info();
        rows = [['', i.label], ['Función', i.role], ['Edad', `${i.stage} · ${daysText(i.age)}`], ['Actividad', i.task], ['Hambre', pct(i.hunger)], ['Buche', pct(i.crop)]];
        if (P.inspect.ant.caste === 'worker') rows.push(['Energía', pct(i.energy)], ['Alerta', alertTxt(i.alert)]);
        if (i.carrying) rows.push(['Lleva', i.carrying]);
        rows.push(['Olor', 'Compañera de nido']);
      } else if (P.inspect.item) {
        const it = P.inspect.item;
        rows = [['', it.info.name]];
        if (it.category === 'food') rows.push(['Alimento restante', pct(it.food / (it.info.food || 1))]);
        if (it.type === 'larva') rows.push(['Hambre', pct(it.hunger)]);
        if (it.category === 'brood') rows.push(['Desarrollo', pct(it.age / ({ egg: 70, larva: 150, pupa: 100 }[it.type]))]);
        if (it.category === 'refuse') rows.push(['Olor', 'Desecho: va al basurero']);
        if (it.type === 'pellet') rows.push(['', 'Tierra excavada: va fuera, al montículo']);
        rows.push(['Masa', `${fmt(it.mass)} mg`]);
      }
      this.el.inspect.innerHTML = rows.map(([k, v]) => k ? `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>` : `<h3>${esc(v)}</h3>`).join('');
      this.el.inspect.hidden = false;
    } else this.el.inspect.hidden = true;

    if (this.colonyOpen) {
      const s = world.colony.stats;
      const counts = {};
      for (const a of world.ants) if (!a.dead && a.caste === 'worker') counts[a.taskName] = (counts[a.taskName] || 0) + 1;
      const roleNames = { nurse: 'Nodriza', forager: 'Forrajeadora', explorer: 'Exploradora', distributor: 'Repartidora de alimento', cleaner: 'Limpiadora', builder: 'Constructora', guard: 'Guardiana', reserve: 'Reserva', none: 'Sin especializar' };
      const roles = Object.entries(s.roles || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${esc(roleNames[k] || k)}</span><b>${v}</b></div>`).join('');
      const tasks = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${esc(k)}</span><b>${v}</b></div>`).join('');
      this.el.colony.innerHTML = `<h3>Estado de la colonia (vista general)</h3>
        <div><span>Obreras</span><b>${s.workers ?? 0}</b></div>
        <div><span>Huevos · larvas · pupas</span><b>${s.eggs ?? 0} · ${s.larvae ?? 0} · ${s.pupae ?? 0}</b></div>
        <div><span>Alimento en la despensa</span><b>${(s.stored ?? 0).toFixed(1)}</b></div>
        <div><span>Alimento suelto</span><b>${s.loose ?? 0}</b></div>
        <div><span>Hambre de la reina</span><b>${pct(s.queenHunger ?? 0)}</b></div>
        <div><span>Hambre media de larvas</span><b>${pct(s.larvaeHunger ?? 0)}</b></div>
        <div><span>Hambre · energía · alerta (media)</span><b>${pct(s.meanHunger ?? 0)} · ${pct(s.meanEnergy ?? 0)} · ${pct(s.meanAlert ?? 0)}</b></div>
        <div><span>Encuentros antenales · trofalaxis</span><b>${world.colony.counters.encounters} · ${world.colony.counters.trophallaxis}</b></div>
        <div><span>Reclutamientos · hallazgos por rastro u olor</span><b>${world.colony.counters.recruit || 0} · ${world.colony.counters.foundByChem || 0}</b></div>
        <div><span>Química (coste medio por fotograma)</span><b>${(world.field.cost.ms / Math.max(1, world.field.cost.n)).toFixed(2)} ms</b></div>
        <div><span>Intruso</span><b>${world.eco.intruder ? (world.eco.intruder.state === 'flee' ? 'huyendo' : 'dentro del nido') : 'ninguno'}</b></div>
        <div><span>Obreras fuera del nido</span><b>${world.ants.filter(a => !a.dead && world.nav.isOutdoor(a.pos)).length}</b></div>
        <div><span>Hallazgos fuera · melaza de pulgones</span><b>${world.colony.counters.foundOutside || 0} · ${world.colony.counters.honeydew || 0}</b></div>
        <div><span>Robado por otra colonia · ajenas abatidas</span><b>${world.colony.counters.stolen || 0} · ${world.colony.counters.rivalsKilled || 0}</b></div>
        <div><span>Criaturas fuera</span><b>${critterSummary(world)}</b></div>
        <div><span>Espacio del nido · ocupación</span><b>${Math.round((world.excavation?.volume || 0) / 1000)} cm³ · ${pct(s.occupancy ?? 0)}</b></div>
        <div><span>Bolitas excavadas (obreras · total) · sacadas</span><b>${world.colony.counters.dugByAnts || 0} · ${world.excavation?.dug || 0} · ${world.colony.counters.pelletsOut || 0}</b></div>
        ${archRows(world)}
        ${ecoRows(world)}
        <div><span>Puesta de la reina</span><b>${pct(Math.min(1, world.colony.layInfo?.rate ?? 1))}${world.colony.layInfo?.why ? ' · ' + esc(world.colony.layInfo.why) : ''}</b></div>
        <h4>Actividades ahora</h4>${tasks}
        <h4>Funciones (por historia de cada obrera)</h4>${roles}`;
    }

    if (this.chronOpen) { this.chronT -= dt; if (this.chronT <= 0) { this.chronT = 1; this.renderChronicle(world); } }

    // panel de observación (T: seguir a una hormiga)
    const F = world.followed;
    this.el.follow.hidden = !F;
    if (F) {
      const i = F.info();
      const rows = [
        ['Función', i.role], ['Actividad', i.encounter ? 'Antenando a una compañera' : i.task],
        ['Energía', pct(i.energy ?? 0)], ['Hambre', pct(i.hunger)], ['Buche', pct(i.crop)],
      ];
      if (F.caste === 'worker') {
        rows.push(['Integridad', pct(i.hp)], ['Alerta', alertTxt(i.alert)], ['Edad', `${i.stage} · ${daysText(i.age)} de unos ${daysText(i.lifespan)}`]);
        rows.push(['Entorno', `${i.temp.toFixed(1)} °C · ${Math.round(i.hum)} % HR`]);
        rows.push(['Estímulos', [i.alarm > 0.05 ? 'alarma' : '', i.vib > 0.06 ? 'vibración extraña' : ''].filter(Boolean).join(' · ') || 'ninguno']);
        if (i.chem) rows.push(['Química', `rastro ${chemTxt(i.chem.trail)} · reclut. ${chemTxt(i.chem.recruit)} · nido ${i.chem.nest.toFixed(1)}${i.chem.recruited > 0.1 ? ' · reclutada' : ''}`]);
        rows.push(['Memoria', `${i.places} zona${i.places === 1 ? '' : 's'} · ${i.foodMem} lugar${i.foodMem === 1 ? '' : 'es'} con alimento${i.threatAge != null ? ` · amenaza hace ${Math.round(i.threatAge)} s` : ''}`]);
      }
      if (i.carrying) rows.push(['Lleva', i.carrying]);
      let html = `<h3>${esc(i.label)}</h3>` + rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
      if (i.utils && i.utils.length) html += `<h4>Por qué eligió su tarea (utilidad)</h4>` + i.utils.map(([k, v]) => `<div><span>${esc(k)}</span><b>${v.toFixed(2)}</b></div>`).join('');
      html += `<span class="hint">T: volver a tu obrera · N: siguiente · Mayús+N: anterior</span>`;
      if (this._followHtml !== html) { this.el.follow.innerHTML = html; this._followHtml = html; }
    }
  }
}

// 0.6: crónica de la colonia (J)
HUD.prototype.renderChronicle = function (W) {
  const C = W.chronicle, P = W.player, s = W.colony.stats || {};
  if (!C) return;
  const deaths = Object.entries(C.totals.deaths).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${v}`).join(' · ') || 'ninguna';
  const skills = SKILLS.map(k => `<div class="row"><span>${SKILL_NAMES[k]}</span><b>${Math.round(skill(P.xp?.[k] || 0) * 100)} %</b></div>`).join('');
  const lives = C.lives.slice(-6).reverse().map(l => `<div class="ev"><span>Vida ${l.gen}</span><div>${esc(l.role)}; murió (${esc(l.cause)}) a los ${daysText(l.age)}, día ${l.day}. ${l.fed} larvas alimentadas · ${l.dug} bolitas excavadas · ${l.built} colocadas · ${(+l.food || 0).toFixed(1).replace('.', ',')} de alimento · ${l.bites} mordiscos</div></div>`).join('') || '<div class="hint">Aún no ha terminado ninguna vida.</div>';
  const evs = C.events.slice(-14).reverse().map(e => `<div class="ev"><span>Día ${e.day} · ${esc(e.hour)}</span><div>${esc(e.text)}</div></div>`).join('');
  const html = `<h3>Crónica de la colonia ${esc(C.name)}</h3>
    <div class="row"><span>Edad de la colonia</span><b>${daysText(C.age)}</b></div>
    <div class="row"><span>Obreras ahora · máximo</span><b>${s.workers ?? 0} · ${Math.max(C.totals.peak, s.workers ?? 0)}</b></div>
    <div class="row"><span>Huevos puestos · obreras nacidas</span><b>${C.totals.eggs} · ${C.totals.born}</b></div>
    <div class="row"><span>Muertes por causa</span><b>${deaths}</b></div>
    <div class="row"><span>Reina</span><b>${W.colony.queen && !W.colony.queen.dead ? 'viva' : 'muerta'}</b></div>
    <h4>Población (obreras en ámbar, cría en blanco, despensa en verde; una muestra por minuto)</h4>
    <canvas width="560" height="90"></canvas>
    <h4>Tu vida actual (nº ${P.generation})</h4>
    <div class="row"><span>Edad · etapa</span><b>${P.dead ? '—' : `${daysText(P.age)} · ${esc(P.stage.name)}`}</b></div>
    <div class="row"><span>Función (por experiencia)</span><b>${esc(P.roleName)}</b></div>
    ${skills}
    <h4>Vidas anteriores</h4>${lives}
    <h4>Acontecimientos recientes</h4>${evs}
    <div class="hint">J: cerrar. La crónica se guarda con la partida.</div>`;
  const el = this.el.chron;
  const scroll = el.scrollTop;
  el.innerHTML = html;
  el.scrollTop = scroll;
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), H = C.history;
  g.clearRect(0, 0, cv.width, cv.height);
  if (H.length > 1) {
    const maxV = Math.max(5, ...H.map(h => Math.max(h[1], h[2], h[3])));
    const line = (k, col) => { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); H.forEach((h, i) => { const x = i / (H.length - 1) * (cv.width - 4) + 2, y = cv.height - 4 - h[k] / maxV * (cv.height - 10); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    line(3, 'rgba(140,200,120,.8)'); line(2, 'rgba(240,235,220,.8)'); line(1, '#e3a64b');
    g.fillStyle = 'rgba(239,230,216,.6)'; g.font = '11px sans-serif'; g.fillText(String(Math.round(maxV)), 4, 12);
  } else { g.fillStyle = 'rgba(239,230,216,.5)'; g.font = '12px sans-serif'; g.fillText('La primera muestra llega al minuto de juego.', 8, 48); }
};

HUD.prototype.drawRing = function (per) {
  // Anillo egocéntrico: arriba = delante de la hormiga. Marcas naranjas = vibraciones
  // (longitud = intensidad); punto = fuente a menos de 10 mm. Antenas: arcos superiores.
  const g = this.ringCtx, W = 180, c = W / 2, R = 62;
  g.clearRect(0, 0, W, W);
  g.strokeStyle = 'rgba(239,230,216,0.18)'; g.lineWidth = 1;
  g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(239,230,216,0.5)'; g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c - 5, c + 5); g.lineTo(c + 5, c + 5); g.closePath(); g.fill();
  const colors = { worker: '255,154,74', queen: '200,150,255', springtail: '159,176,255', item: '240,224,192', intruder: '255,58,42', creature: '159,224,122' };
  for (const s of per.sources) {
    const a = s.angle - Math.PI / 2; // 0 = arriba
    const L = Math.min(26, 6 + s.amp * 30);
    const col = colors[s.kind] || '255,154,74';
    g.strokeStyle = `rgba(${col},${Math.min(1, 0.35 + s.amp)})`; g.lineWidth = 3;
    g.beginPath(); g.moveTo(c + Math.cos(a) * R, c + Math.sin(a) * R); g.lineTo(c + Math.cos(a) * (R + L), c + Math.sin(a) * (R + L)); g.stroke();
    if (s.dist < 10) { g.fillStyle = `rgba(${col},0.9)`; g.beginPath(); g.arc(c + Math.cos(a) * (R - 8), c + Math.sin(a) * (R - 8), 3, 0, Math.PI * 2); g.fill(); }
  }
  // antenas: concentración química en cada una (arcos)
  for (let i = 0; i < 2; i++) {
    const v = Math.min(1, per.chem[i].recruit / 1.5);
    if (v < 0.03) continue;
    const mid = -Math.PI / 2 + (i === 0 ? 0.45 : -0.45);
    g.strokeStyle = `rgba(216,107,255,${0.3 + v * 0.7})`; g.lineWidth = 2 + v * 4;
    g.beginPath(); g.arc(c, c, R - 28, mid - 0.2, mid + 0.2); g.stroke();
  }
  const tr = [per.chem[0].trail + per.chem[0].food, per.chem[1].trail + per.chem[1].food];
  for (let i = 0; i < 2; i++) {
    const v = Math.min(1, tr[i] / 1.5);
    if (v < 0.03) continue;
    const mid = -Math.PI / 2 + (i === 0 ? 0.45 : -0.45);
    g.strokeStyle = `rgba(88,224,192,${0.3 + v * 0.7})`; g.lineWidth = 2 + v * 5;
    g.beginPath(); g.arc(c, c, R - 18, mid - 0.25, mid + 0.25); g.stroke();
  }
};

function chemTxt(v) { return v < 0.05 ? 'nada' : v < 0.4 ? 'débil' : v < 1.5 ? 'claro' : 'intenso'; }
function alertTxt(a) { return a < 0.15 ? 'calma' : a < 0.45 ? 'atenta' : a < 0.75 ? 'agitada' : 'máxima'; }

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmt(v) { return v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)); }

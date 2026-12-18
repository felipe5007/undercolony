// Modelo procedural de hormiga y animación de marcha.
//
// Anatomía (real): cabeza, mesosoma (tórax + propodeo), pecíolo, gáster;
// seis patas con coxa, trocánter/fémur, tibia y tarso; antenas acodadas
// (escapo largo + funículo). Proporciones aproximadas a una obrera de Formica/Lasius
// de ~5 mm (simplificación: sin pilosidad, sin trocánter separado).
//
// Marcha (real): las hormigas suelen usar una marcha en "trípode alterno"
// (pata delantera y trasera de un lado + media del otro).
// Desde 0.2: cada pata tiene su propia pisada sobre la superficie real (cinemática inversa
// de dos segmentos + tarso), da el paso cuando se estira demasiado y sólo cuando el otro
// trípode está apoyado. Lejos de la cámara se usa la animación por fase (más barata).

import * as THREE from 'three';

const geoCache = new Map();
function capsule(r, len, radial = 7) {
  const key = `${r.toFixed(3)}_${len.toFixed(3)}_${radial}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 3, radial);
  g.rotateZ(-Math.PI / 2);
  g.translate(len / 2, 0, 0);
  geoCache.set(key, g);
  return g;
}
const sphereGeo = new THREE.SphereGeometry(1, 20, 14);
const sphereLo = new THREE.SphereGeometry(1, 10, 8);

const matCache = new Map();
function chitin(hex, rough = 0.38) {
  const key = hex + '_' + rough;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: rough, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.45 });
  matCache.set(key, m);
  return m;
}
const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });

function ellipsoid(mat, sx, sy, sz, lo = false) {
  const m = new THREE.Mesh(lo ? sphereLo : sphereGeo, mat);
  m.scale.set(sx, sy, sz);
  return m;
}

const PALETTES = {
  worker: { head: 0x2a140b, body: 0x5c2a12, gaster: 0x1c0f09, legs: 0x6a3418 },
  player: { head: 0x2c150b, body: 0x6e3314, gaster: 0x1d0f08, legs: 0x7a3c1a },
  queen: { head: 0x24110a, body: 0x4e2410, gaster: 0x170c07, legs: 0x5e2e15 },
  // 0.5: obreras de otra colonia (otra especie, más oscura y algo mayor)
  rival: { head: 0x3a0f08, body: 0x1a0907, gaster: 0x0b0605, legs: 0x2a120a },
};

export function createAntModel(kind = 'worker', opts = {}) {
  const pal = PALETTES[kind] || PALETTES.worker;
  const variation = opts.variation ?? 0;
  const tint = (hex) => new THREE.Color(hex).offsetHSL(0, 0, variation * 0.04).getHex();
  const mHead = chitin(tint(pal.head)), mBody = chitin(tint(pal.body), 0.42), mGaster = chitin(tint(pal.gaster), 0.45), mLegs = chitin(tint(pal.legs), 0.5);
  const lowDetail = !!opts.lowDetail;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const S = kind === 'queen' ? 1.65 : (opts.scale ?? 1);
  body.scale.setScalar(S);

  // Mesosoma
  const meso = ellipsoid(mBody, 0.3, 0.3, 0.72, lowDetail);
  meso.position.set(0, 0.12, 0.05); meso.rotation.x = -0.12;
  body.add(meso);
  const propodeum = ellipsoid(mBody, 0.26, 0.26, 0.3, lowDetail);
  propodeum.position.set(0, 0.1, -0.5);
  body.add(propodeum);
  // Pecíolo (escama)
  const pet = ellipsoid(mBody, 0.14, 0.26, 0.1, true);
  pet.position.set(0, 0.16, -0.82);
  body.add(pet);
  // Gáster (con pivote para bajarlo al marcar rastro)
  const gasterPivot = new THREE.Group();
  gasterPivot.position.set(0, 0.12, -0.9);
  body.add(gasterPivot);
  const gs = kind === 'queen' ? 1.45 : 1;
  const gaster = ellipsoid(mGaster, 0.52 * gs, 0.44 * gs, 0.78 * gs, lowDetail);
  gaster.position.set(0, 0.05, -0.8 * gs);
  gasterPivot.add(gaster);
  if (!lowDetail) {
    // bandas de los segmentos del gáster
    for (let i = 0; i < 3; i++) {
      const band = ellipsoid(chitin(0x120906, 0.5), 0.53 * gs, 0.45 * gs, 0.08, true);
      band.position.set(0, 0.05, (-0.45 - i * 0.38) * gs);
      band.scale.multiplyScalar(1 - i * 0.1);
      gasterPivot.add(band);
    }
  }
  // Cabeza
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.28, 0.72);
  headPivot.rotation.order = 'YXZ';
  body.add(headPivot);
  const head = ellipsoid(mHead, 0.48, 0.4, 0.5, lowDetail);
  head.position.set(0, 0.02, 0.42);
  headPivot.add(head);
  const headMeshes = [head];
  for (const s of [-1, 1]) {
    const eye = ellipsoid(eyeMat, 0.1, 0.13, 0.15, true);
    eye.position.set(s * 0.42, 0.12, 0.5);
    headPivot.add(eye);
    headMeshes.push(eye);
  }
  // Mandíbulas
  const mandibles = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(s * 0.2, -0.12, 0.85);
    const m = new THREE.Mesh(capsule(0.07, 0.45, 5), mHead);
    m.rotation.y = -Math.PI / 2 + s * 0.6; // apunta hacia delante e interior
    piv.add(m);
    headPivot.add(piv);
    mandibles.push({ piv, side: s });
  }
  // Antenas acodadas
  const antennae = [];
  for (const s of [-1, 1]) {
    const base = new THREE.Group();
    base.position.set(s * 0.17, 0.2, 0.78);
    headPivot.add(base);
    const scapePiv = new THREE.Group();
    base.add(scapePiv);
    const scape = new THREE.Mesh(capsule(0.03, 0.95, 5), mLegs);
    scapePiv.add(scape);
    const funPiv = new THREE.Group();
    funPiv.position.x = 0.95;
    scapePiv.add(funPiv);
    const fun = new THREE.Mesh(capsule(0.026, 1.15, 5), mLegs);
    funPiv.add(fun);
    const club = ellipsoid(mLegs, 0.2, 0.045, 0.045, true);
    club.position.x = 1.08;
    funPiv.add(club);
    // Orientación base: escapo hacia arriba/fuera/adelante; funículo hacia delante/abajo
    scapePiv.rotation.order = 'YZX';
    antennae.push({ base, scapePiv, funPiv, side: s, phase: Math.random() * 10 });
  }
  // Patas
  const legs = [];
  const legDefs = [
    { z: 0.42, fwd: 0.8, lens: [0.28, 0.8, 0.8, 0.6], tri: 0 },
    { z: 0.05, fwd: 0.05, lens: [0.26, 0.86, 0.86, 0.65], tri: 1 },
    { z: -0.32, fwd: -0.75, lens: [0.28, 1.0, 1.0, 0.75], tri: 0 },
  ];
  for (const s of [1, -1]) {
    legDefs.forEach((def, li) => {
      const sideG = new THREE.Group();
      sideG.position.set(s * 0.2, -0.04, def.z);
      sideG.rotation.y = s > 0 ? 0 : Math.PI;
      body.add(sideG);
      const hip = new THREE.Group();
      sideG.add(hip);
      const coxaP = new THREE.Group(); coxaP.rotation.z = -0.55; hip.add(coxaP);
      coxaP.add(new THREE.Mesh(capsule(0.075, def.lens[0], 6), mLegs));
      const femP = new THREE.Group(); femP.position.x = def.lens[0]; coxaP.add(femP);
      femP.add(new THREE.Mesh(capsule(0.048, def.lens[1], 6), mLegs));
      const tibP = new THREE.Group(); tibP.position.x = def.lens[1]; femP.add(tibP);
      tibP.add(new THREE.Mesh(capsule(0.032, def.lens[2], 5), mLegs));
      const tarP = new THREE.Group(); tarP.position.x = def.lens[2]; tibP.add(tarP);
      tarP.add(new THREE.Mesh(capsule(0.02, def.lens[3], 4), mLegs));
      // trípode: delantera y trasera de un lado + media del lado opuesto
      const tripod = (def.tri + (s > 0 ? 0 : 1)) % 2;
      legs.push({ side: s, def, hip, coxaP, femP, tibP, tarP, sideG, tripod, index: li, foot: new THREE.Vector3(), planted: false, swing: null, rest: new THREE.Vector3() });
    });
  }

  root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

  // Posiciones de reposo de cada pie (FK de la pose neutra), en coordenadas de root
  root.updateMatrixWorld(true);
  for (const L of legs) {
    L.hip.rotation.y = (L.side > 0 ? -1 : 1) * L.def.fwd;
    L.femP.rotation.z = 1.15; L.tibP.rotation.z = -1.75; L.tarP.rotation.z = 0.62;
  }
  root.updateMatrixWorld(true);
  const _tip = new THREE.Vector3();
  for (const L of legs) {
    L.tarP.localToWorld(_tip.set(L.def.lens[3], 0, 0));
    L.rest.copy(root.worldToLocal(_tip.clone()));
    L.rest.x *= 1.06; // algo más abierta para estabilidad
  }

  const anim = {
    phase: Math.random() * 6.28,
    t: Math.random() * 100,
    gasterDown: 0,
    mandOpen: 0,
    antennateT: 0,
    snapT: 0,
    headYaw: 0, headPitch: 0,
    nextTripod: 0,
    contact: [0, 0],
  };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3();

  // ---- Cinemática inversa de una pata hacia un punto del mundo ----
  function solveLeg(L, footWorld) {
    const loc = L.sideG.worldToLocal(_a.copy(footWorld));
    const [Lc, Lf, Lti, Lt] = L.def.lens;
    L.hip.rotation.y = Math.atan2(-loc.z, loc.x);
    const px = Math.hypot(loc.x, loc.z), py = loc.y;
    const ca = -0.55, cx = Lc * Math.cos(ca), cy = Lc * Math.sin(ca);
    const ft = -0.55; // ángulo absoluto del tarso (apoyado hacia fuera y abajo)
    const ax = px - Lt * Math.cos(ft), ay = py - Lt * Math.sin(ft);
    let dx = ax - cx, dy = ay - cy;
    let d = Math.hypot(dx, dy);
    const dmax = Lf + Lti - 0.01, dmin = Math.abs(Lf - Lti) + 0.05;
    const dc = Math.max(dmin, Math.min(dmax, d));
    const base = Math.atan2(dy, dx);
    const k = Math.acos(Math.max(-1, Math.min(1, (Lf * Lf + dc * dc - Lti * Lti) / (2 * Lf * dc))));
    const alpha = base + k; // rodilla hacia arriba
    const kx = cx + Lf * Math.cos(alpha), ky = cy + Lf * Math.sin(alpha);
    const beta = Math.atan2(ay - ky, ax - kx);
    L.coxaP.rotation.z = ca;
    L.femP.rotation.z = alpha - ca;
    L.tibP.rotation.z = beta - alpha;
    L.tarP.rotation.z = ft - beta;
    return d <= dmax + 0.35; // ¿alcanzable?
  }

  // Pisadas: ctx = { grid, up (Vector3), vel (Vector3, mm/s), attached }
  function updateFeet(dt, ctx) {
    root.updateMatrixWorld(true);
    _up.copy(ctx.up);
    const speed = ctx.vel.length();
    const thr = 0.42 * S;
    const dur = Math.max(0.085, Math.min(0.2, 0.2 - speed * 0.008));
    const swinging = [false, false];
    for (const L of legs) if (L.swing) swinging[L.tripod] = true;
    const need = [0, 0];
    for (const L of legs) {
      // objetivo: reposo proyectado sobre la superficie, adelantado según la velocidad
      root.localToWorld(_b.copy(L.rest));
      _b.addScaledVector(ctx.vel, dur * 0.9);
      _c.copy(_b).addScaledVector(_up, 0.9 * S);
      const hit = ctx.grid.raycast(_c, _a.copy(_up).negate(), 2.4 * S, 0);
      L.target = (L.target || new THREE.Vector3()).copy(_c).addScaledVector(_up, -Math.min(hit, 2.4 * S));
      L.hasGround = hit < 2.4 * S;
      if (!L.planted && !L.swing) { L.foot.copy(L.target); L.planted = true; }
      if (L.planted && !L.swing) {
        const far = L.foot.distanceTo(L.target);
        if (far > thr || far > 1.6 * S) need[L.tripod] = Math.max(need[L.tripod], far);
      }
    }
    // alternancia de trípodes: sólo da el paso un grupo si el otro está apoyado
    for (const g of [anim.nextTripod, 1 - anim.nextTripod]) {
      if (need[g] > 0 && !swinging[1 - g] && !swinging[g]) {
        for (const L of legs) if (L.tripod === g && L.foot.distanceTo(L.target) > thr * 0.25) {
          L.swing = { t: 0, from: L.foot.clone() };
          L.planted = false;
        }
        anim.nextTripod = 1 - g;
        break;
      }
    }
    let lifted = 0;
    for (const L of legs) {
      if (L.swing) {
        L.swing.t += dt / dur;
        const t = Math.min(1, L.swing.t);
        const e = t * t * (3 - 2 * t);
        L.foot.lerpVectors(L.swing.from, L.target, e).addScaledVector(_up, Math.sin(Math.PI * t) * 0.35 * S);
        lifted++;
        if (L.swing.t >= 1) { L.swing = null; L.planted = true; L.foot.copy(L.target); ctx.onStep && ctx.onStep(L); }
      }
      if (!solveLeg(L, L.foot)) { L.foot.copy(L.target); L.swing = null; L.planted = true; solveLeg(L, L.foot); }
    }
    return lifted;
  }

  // state: { speed, carrying, laying, sensing, antennate, alarm }
  function update(dt, state = {}) {
    const speed = state.speed || 0;
    anim.t += dt;
    const stride = 1.5 * S;
    anim.phase += (speed / stride) * Math.PI * 2 * dt;
    const moving = Math.min(1, speed / 2);
    const swingA = 0.32 * moving, liftA = 0.5 * moving;

    const ik = state.ik && state.ik.attached;
    if (ik) {
      const lifted = updateFeet(dt, state.ik);
      anim.phase += lifted ? dt * 6 : 0;
    } else for (const L of legs) {
      L.planted = false; L.swing = null;
      const ph = anim.phase + (L.tripod ? Math.PI : 0);
      const sw = -Math.cos(ph) * swingA; // >0 hacia delante
      const lift = Math.max(0, Math.sin(ph)) * liftA;
      // fase de reposo: ligera respiración para que no se vean rígidas
      const idle = (1 - moving) * Math.sin(anim.t * 1.3 + L.index + L.side) * 0.03 + (state.ik && !state.ik.attached ? Math.sin(anim.t * 14 + L.index * 2) * 0.35 : 0);
      L.coxaP.rotation.z = -0.55;
      // Lado derecho (s=1): adelante = -θ ; izquierdo (s=-1, grupo rotado π): adelante = +θ
      L.hip.rotation.y = (L.side > 0 ? -1 : 1) * (L.def.fwd + sw);
      L.femP.rotation.z = 1.15 + lift + idle;
      L.tibP.rotation.z = -1.75 - lift * 0.4;
      L.tarP.rotation.z = 0.62 + lift * 0.3;
    }

    // antenas: barrido exploratorio; más rápido al "oler" o antenar
    const sens = state.sensing ? 1 : 0;
    if (state.antennate) anim.antennateT = 0.8;
    anim.antennateT = Math.max(0, anim.antennateT - dt);
    for (const A of antennae) {
      const t = anim.t * (1.6 + sens * 3.5) + A.phase;
      const tap = anim.antennateT > 0 ? Math.sin(anim.t * 22 + A.side) * 0.25 : 0;
      const sweep = Math.sin(t) * 0.25 + Math.sin(t * 2.3) * 0.1;
      // escapo: hacia arriba (Z), afuera (Y)
      const yaw = (Math.PI / 2) - A.side * (0.55 + sweep * 0.6); // ~hacia delante/fuera
      const pitch = 0.75 + sweep * 0.2 + (state.alarm ? 0.3 : 0);
      A.scapePiv.rotation.order = 'YZX';
      A.scapePiv.rotation.y = -yaw;
      A.scapePiv.rotation.z = pitch;
      const ci = A.side > 0 ? 1 : 0;
      anim.contact[ci] += (((state.contacts && state.contacts[ci]) || 0) - anim.contact[ci]) * Math.min(1, dt * 12);
      // al tocar algo, el funículo se flexiona y el escapo se eleva (palpación)
      A.scapePiv.rotation.z += anim.contact[ci] * 0.35;
      A.funPiv.rotation.z = -1.45 - tap - Math.sin(t * 1.7) * 0.15 - anim.contact[ci] * 0.4;
      A.funPiv.rotation.y = A.side * 0.15;
    }

    // gáster: bajarlo para marcar rastro
    anim.gasterDown += ((state.laying ? 1 : 0) - anim.gasterDown) * Math.min(1, dt * 8);
    gasterPivot.rotation.x = anim.gasterDown * 0.45 + Math.sin(anim.t * 2) * 0.02 + (state.alarm ? -0.25 : 0);
    // mandíbulas
    if (state.mandible === 'snap') anim.snapT = 0.28;
    anim.snapT = Math.max(0, anim.snapT - dt);
    let mo = state.carrying ? 0.45 : (state.alarm ? 0.9 + Math.sin(anim.t * 18) * 0.2 : (state.mandible === 'open' ? 0.85 : 0.08 + Math.max(0, Math.sin(anim.t * 0.7)) * 0.06));
    if (anim.snapT > 0) mo = anim.snapT > 0.18 ? 1.0 : -0.12; // abrir y cerrar de golpe
    anim.mandOpen += (mo - anim.mandOpen) * Math.min(1, dt * (anim.snapT > 0 ? 30 : 10));
    for (const M of mandibles) M.piv.rotation.y = M.side * anim.mandOpen * 0.5;
    // balanceo del cuerpo
    body.position.y = Math.sin(anim.phase * 2) * 0.03 * moving;
    // cabeza: gira hacia lo que interesa (mirada / objetivo), con límites anatómicos
    let yawT = 0, pitchT = state.carrying ? -0.15 : Math.sin(anim.t * 0.9) * 0.05;
    if (state.look) {
      body.updateMatrixWorld(true);
      const l = body.worldToLocal(_a.copy(state.look)).sub(headPivot.position);
      if (l.lengthSq() > 0.01) {
        yawT = Math.max(-0.6, Math.min(0.6, Math.atan2(l.x, l.z)));
        pitchT += Math.max(-0.4, Math.min(0.35, -Math.atan2(l.y, Math.hypot(l.x, l.z))));
      }
    }
    anim.headYaw += (yawT - anim.headYaw) * Math.min(1, dt * 6);
    anim.headPitch += (pitchT - anim.headPitch) * Math.min(1, dt * 6);
    headPivot.rotation.y = anim.headYaw;
    headPivot.rotation.x = anim.headPitch;
  }

  // punto de agarre de las mandíbulas en coordenadas locales de root
  const gripLocal = new THREE.Vector3(0, 0.05 * S, 1.75 * S);
  // puntas de las antenas en el mundo (para el contacto antenal)
  function antennaTips(out = [new THREE.Vector3(), new THREE.Vector3()]) {
    for (const A of antennae) A.funPiv.localToWorld(out[A.side > 0 ? 1 : 0].set(1.2, 0, 0));
    return out;
  }
  function resetFeet() { for (const L of legs) { L.planted = false; L.swing = null; } }
  return { root, update, gripLocal, scale: S, kind, headMeshes, antennaTips, resetFeet, legs };
}

// ---- Cría: huevo, larva, pupa (capullo) ----
const broodMat = {
  egg: new THREE.MeshPhysicalMaterial({ color: 0xf3eedf, roughness: 0.25, clearcoat: 0.8, transmission: 0, sheen: 0.3 }),
  larva: new THREE.MeshPhysicalMaterial({ color: 0xe9dfc8, roughness: 0.45, clearcoat: 0.4 }),
  pupa: new THREE.MeshStandardMaterial({ color: 0xc9ad7f, roughness: 0.85 }),
};

export function createBroodMesh(stage) {
  const g = new THREE.Group();
  if (stage === 'egg') {
    const e = ellipsoid(broodMat.egg, 0.16, 0.16, 0.24, true);
    e.position.y = 0.16; g.add(e);
  } else if (stage === 'larva') {
    // larva en forma de "C" segmentada
    for (let i = 0; i < 6; i++) {
      const a = -1.2 + i * 0.48;
      const r = 0.28 + Math.sin((i / 5) * Math.PI) * 0.12;
      const s = ellipsoid(broodMat.larva, r, r, r * 1.1, true);
      s.position.set(0, 0.4 + Math.sin(a) * 0.45, Math.cos(a) * 0.55);
      g.add(s);
    }
  } else {
    const c = ellipsoid(broodMat.pupa, 0.5, 0.48, 1.0);
    c.position.y = 0.45; g.add(c);
  }
  return g;
}

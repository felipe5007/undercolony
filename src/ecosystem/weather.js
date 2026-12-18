// Sistema ambiental del exterior (0.5): reloj de día y noche, sol y luna, cielo, nubes,
// lluvia, viento, temperatura, humedad, rocío y charcos; y la transición de iluminación
// entre el nido y la superficie según dónde esté la cámara.
//
// Base real (general, [Unverified] sin bibliografía consultada en esta versión):
// - La oscilación diaria de temperatura del suelo se amortigua con la profundidad (a pocos
//   centímetros ya es mucho menor que en la superficie).
// - El rocío se forma de madrugada, cuando el aire se enfría y la humedad relativa se
//   acerca a la saturación; se evapora con el sol de la mañana.
// - Para un insecto de pocos milímetros, una gota de lluvia (2–4 mm) es un impacto enorme;
//   el viento arrastra con facilidad lo que no está agarrado.
// Simplificaciones jugables: un día dura 20 minutos reales por defecto; la lluvia y el viento
// son uniformes en toda el área; las gotas visibles caen más despacio que las reales.

import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _v = new THREE.Vector3();

export const DAY_SECONDS = 1200;

export class Weather {
  constructor(world, engine) {
    this.W = world;
    this.engine = engine;
    this.dayLength = DAY_SECONDS;
    this.tod = 7.2;      // hora del día (0–24)
    this.day = 1;
    this.cloud = 0.12; this.cloudTarget = 0.12;
    this.rain = 0; this.rainTarget = 0;
    this.state = 'clear'; this.stateT = 200 + Math.random() * 200;
    this.windAng = Math.random() * Math.PI * 2; this.windBase = 0.3; this.windTarget = 0.3; this.windT = 40;
    this.windVec = new THREE.Vector3(); this.gust = 0; this.wind = 0;
    this.dewLevel = 0.9; this.wet = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.daylight = 1;
    this.t = 0;
    this.outdoorness = 0;
    this.buildLights();
    this.buildSky();
    this.buildRain();
  }

  // ---------------- construcción ----------------
  buildLights() {
    const sun = this.sun = new THREE.DirectionalLight(0xfff1dc, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 1; sc.far = 420;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25;
    this.group = new THREE.Group();
    this.group.add(sun, sun.target);
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uGlow: { value: 1 }, uFade: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uGlow; uniform float uFade; varying vec3 vD;
        void main(){ float h = clamp(vD.y, -0.2, 1.0); vec3 c = mix(uHor, uTop, pow(max(h,0.0), 0.55));
          float s = max(dot(normalize(vD), normalize(uSun)), 0.0);
          c += uSunCol * (pow(s, 600.0)*3.0 + pow(s, 12.0)*0.25) * uGlow;
          if (vD.y < 0.0) c = mix(uHor, uHor*0.6, clamp(-vD.y*4.0,0.0,1.0));
          gl_FragColor = vec4(c*uFade, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.skyMat = mat;
    this.group.add(this.sky);
  }

  buildRain() {
    // gotas: segmentos alrededor de la cámara
    this.rainN = 1500;
    this.rainPos = new Float32Array(this.rainN * 6);
    this.rainSeed = new Float32Array(this.rainN * 3);
    for (let i = 0; i < this.rainN; i++) { this.rainSeed[i * 3] = Math.random(); this.rainSeed[i * 3 + 1] = Math.random(); this.rainSeed[i * 3 + 2] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfd2e6, transparent: true, opacity: 0.45, depthWrite: false }));
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);
    // salpicaduras: anillos que se expanden
    this.splashN = 90;
    this.splashes = [];
    const sg = new THREE.RingGeometry(0.7, 1, 20).rotateX(-Math.PI / 2);
    this.splashMesh = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xd8e6f2, transparent: true, opacity: 0.55, depthWrite: false }), this.splashN);
    this.splashMesh.count = 0; this.splashMesh.frustumCulled = false;
    this.group.add(this.splashMesh);
    // motas de polvo/polen que flotan con el viento (sólo visibles fuera)
    this.moteN = 260;
    this.motePos = new Float32Array(this.moteN * 3);
    for (let i = 0; i < this.moteN * 3; i++) this.motePos[i] = (Math.random() - 0.5) * 80;
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xfff2d0, size: 0.22, transparent: true, opacity: 0.6, depthWrite: false }));
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  // ---------------- magnitudes ambientales ----------------
  get hourText() { const h = Math.floor(this.tod), m = Math.floor((this.tod - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  get phaseName() {
    const t = this.tod;
    return t < 5 ? 'noche' : t < 7.5 ? 'amanecer' : t < 12 ? 'mañana' : t < 17 ? 'tarde' : t < 19.5 ? 'atardecer' : 'noche';
  }
  get skyName() { return this.watering && this.rain > 0.15 ? 'riego (agua de una manguera)' : this.rain > 0.15 ? (this.rain > 0.6 ? 'lluvia intensa' : 'lluvia') : this.cloud > 0.55 ? 'nublado' : this.cloud > 0.3 ? 'algo nublado' : 'despejado'; }
  // calor del día (0 de madrugada … 1 a media tarde)
  get dayHeat() { return Math.max(0, Math.sin((this.tod - 8) / 14 * Math.PI)); }
  airTemp() { return 13 + 11 * this.dayHeat - 3 * this.cloud - 4 * this.rain + (this.W.ecology ? this.W.ecology.tempOffset : 0); }
  // suelo expuesto: el sol lo calienta por encima del aire
  surfaceTemp() { return this.airTemp() + 9 * this.daylight * (1 - this.cloud) * (1 - this.rain); }
  airHumidity() { return Math.max(20, Math.min(100, 92 - 45 * this.dayHeat * (1 - this.cloud * 0.5) + 10 * this.cloud + 30 * this.rain - (this.W.ecology ? this.W.ecology.dryness * 18 : 0))); }
  windText() { const w = this.wind; return w < 0.15 ? 'calma' : w < 0.4 ? 'brisa suave' : w < 0.75 ? 'viento' : 'ráfagas fuertes'; }

  // cuánto «exterior» hay en un punto (0 dentro del nido, 1 al aire libre)
  outdoornessAt(p) {
    const S = this.W.surface;
    return smooth(-7, 1.5, p.y - S.height(p.x, p.z));
  }

  // ---------------- simulación ----------------
  update(dt, camPos, focusPos) {
    const W = this.W;
    this.t += dt;
    this.tod += dt * 24 / this.dayLength;
    if (this.tod >= 24) { this.tod -= 24; this.day++; }
    // estado del cielo (cadena simple: despejado → nublado → lluvia o despejado)
    this.stateT -= dt;
    if (this.stateT <= 0) {
      if (this.state === 'clear') { this.state = 'cloudy'; this.stateT = 60 + Math.random() * 90; }
      else if (this.state === 'cloudy') { if (Math.random() < (W.ecology ? W.ecology.rainChance : 0.45)) { this.state = 'rain'; this.stateT = 50 + Math.random() * 90; this.rainPeak = 0.4 + Math.random() * 0.6; W.log?.('Empieza a llover.'); } else { this.state = 'clear'; this.stateT = 180 + Math.random() * 240; } }
      else { this.state = 'clear'; this.stateT = 200 + Math.random() * 240; W.log?.(this.watering ? 'Dejan de regar.' : 'Deja de llover.'); this.watering = false; }
    }
    this.cloudTarget = this.state === 'clear' ? 0.12 : this.state === 'cloudy' ? 0.7 : 1;
    this.rainTarget = this.state === 'rain' ? this.rainPeak : 0;
    this.cloud += (this.cloudTarget - this.cloud) * Math.min(1, dt * 0.05);
    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * 0.12);
    if (this.rain < 0.01 && this.rainTarget === 0) this.rain = 0;
    // viento
    this.windT -= dt;
    if (this.windT <= 0) { this.windT = 30 + Math.random() * 60; this.windTarget = 0.1 + Math.random() * 0.6; }
    this.windBase += (this.windTarget + this.rain * 0.3 - this.windBase) * Math.min(1, dt * 0.1);
    this.windAng += (Math.random() - 0.5) * dt * 0.15;
    const gn = Math.sin(this.t * 0.37) * Math.sin(this.t * 0.91 + 1.3) * Math.sin(this.t * 0.13 + 2.1);
    this.gust = Math.max(0, gn * 2.2 - 0.25) * (0.5 + this.windBase);
    this.wind = Math.min(1.5, this.windBase + this.gust);
    this.windVec.set(Math.cos(this.windAng), 0, Math.sin(this.windAng)).multiplyScalar(this.wind);
    W.grid.windVec = this.windVec;
    // sol
    const sinEl = Math.sin((this.tod - 6) / 12 * Math.PI) * 0.9;
    const az = (this.tod - 6) / 12 * Math.PI;
    this.sunDir.set(-Math.cos(az), sinEl, 0.38).normalize();
    this.daylight = smooth(-0.12, 0.22, sinEl);
    // rocío, charcos y suelo mojado
    const RH = this.airHumidity();
    if (this.rain > 0.2) this.dewLevel = Math.min(1, this.dewLevel + dt * 0.05);
    else if ((this.tod > 2 && this.tod < 8) && RH > 85) this.dewLevel = Math.min(1, this.dewLevel + dt * 24 / this.dayLength / 1.5);
    else if (this.daylight > 0.4 && RH < 82) this.dewLevel = Math.max(0, this.dewLevel - dt * 24 / this.dayLength / 1.8 * (1 + this.dayHeat));
    if (this.dewLevel > 0.7) for (const s of W.outdoor.dewSites) if (s.amount < 1) s.amount = Math.min(1, s.amount + dt * 0.01);
    for (const p of W.surface.puddles) {
      p.fill = Math.max(0, Math.min(1, p.fill + this.rain * dt * 0.006 - dt * 0.00035 * (1 + this.dayHeat * 2) * (1 - this.rain) * (1 + (W.ecology ? W.ecology.dryness * 2.5 : 0))));
    }
    this.wet = Math.max(0, Math.min(1, this.wet + this.rain * dt * 0.08 - dt * 0.004 * (0.3 + this.dayHeat)));
    // química exterior: la lluvia lava, el viento y el calor evaporan más deprisa
    W.field.outMul = 1 + this.rain * 6 + this.wind * 0.8 + Math.max(0, this.surfaceTemp() - 25) * 0.05;
    this.updateVisuals(dt, camPos, focusPos);
  }

  // ---------------- luz, cielo y transición nido ↔ exterior ----------------
  updateVisuals(dt, camPos, focusPos) {
    const W = this.W, E = this.engine, scene = E.scene;
    const o = this.outdoorness = this.outdoornessAt(camPos);
    const dl = this.daylight, cl = this.cloud, rn = this.rain;
    const low = 1 - smooth(0.05, 0.45, this.sunDir.y); // sol bajo: tonos cálidos
    // colores del cielo
    const top = _c1.setHex(0x6fa6e6).lerp(_c2.setHex(0x37466e), low * 0.5).lerp(_c2.setHex(0x8b96a3), cl * 0.75).lerp(_c2.setHex(0x55606b), rn * 0.6);
    top.lerp(_c2.setHex(0x060a16), 1 - dl);
    const hor = new THREE.Color(0xd6e4ee).lerp(_c2.setHex(0xf0a466), low * 0.7 * (1 - cl)).lerp(_c2.setHex(0xa4acb4), cl * 0.7).lerp(_c2.setHex(0x0e1624), 1 - dl);
    const U = this.skyMat.uniforms;
    U.uTop.value.copy(top); U.uHor.value.copy(hor); U.uSun.value.copy(this.sunDir);
    U.uSunCol.value.setHex(0xfff0d0).lerp(_c2.setHex(0xffa860), low);
    U.uGlow.value = dl * (1 - cl * 0.85);
    U.uFade.value = o;
    this.sky.position.copy(camPos);
    this.sky.visible = o > 0.01;
    // niebla y fondo
    const nestFog = _c2.setHex(0x0b0705);
    const outFog = hor.clone().multiplyScalar(0.92);
    scene.fog.color.copy(nestFog).lerp(outFog, o);
    scene.fog.density = lerp(0.028, 0.0046 + rn * 0.009 + cl * 0.003 + this.dewLevel * 0.003 * (1 - this.dayHeat), o);
    scene.background.copy(nestFog).lerp(hor, o);
    // luz ambiental
    const hemi = E.hemi;
    hemi.color.setHex(0x6b5a48).lerp(_c2.copy(top).lerp(hor, 0.5).multiplyScalar(1.1), o);
    hemi.groundColor.setHex(0x1a0f08).lerp(_c2.setHex(0x3a2a18).multiplyScalar(0.4 + dl * 0.6), o);
    hemi.intensity = lerp(0.55, 0.25 + 1.05 * dl * (1 - cl * 0.3), o);
    // sol (o luna) con sombras alrededor del foco
    const s = this.sun;
    const moon = dl < 0.5;
    const dir = moon ? _v.set(-this.sunDir.x * 0.6, Math.max(0.5, -this.sunDir.y), 0.5).normalize() : this.sunDir;
    s.color.setHex(moon ? 0x9fb4e0 : 0xfff1dc).lerp(_c2.setHex(0xffb070), moon ? 0 : low * 0.8);
    s.intensity = o * (moon ? 0.35 * (1 - dl * 2) * (1 - cl * 0.7) : 3.4 * dl * (1 - cl * 0.72) * (1 - rn * 0.3));
    s.visible = s.intensity > 0.01;
    // encuadre de sombras alineado a texels para evitar parpadeo
    const f = focusPos || camPos;
    const texel = 92 / 2048;
    const fx = Math.round(f.x / texel) * texel, fy = Math.round(f.y / texel) * texel, fz = Math.round(f.z / texel) * texel;
    s.target.position.set(fx, fy, fz);
    s.position.set(fx + dir.x * 200, fy + dir.y * 200, fz + dir.z * 200);
    // luz que entra por la boca
    if (W.seep) W.seep.intensity = 3 + 22 * dl * (1 - cl * 0.5);
    // exposición
    this.exposure = lerp(1.15, lerp(1.45, 1.0, dl), o);
    // humedad del suelo visible
    if (W.terrain?.mesh?.material?.userData?.uWet) W.terrain.mesh.material.userData.uWet.value = this.wet;
    if (W.terrain?.mesh?.material?.userData?.uSurfT) W.terrain.mesh.material.userData.uSurfT.value = this.surfaceTemp();
    // hierba
    const sw = W.outdoor.swayU;
    sw.uTime.value = this.t; sw.uWind.value.copy(this.windVec).multiplyScalar(0.6); sw.uGust.value = this.gust * 0.6;
    // rocío y charcos (no hace falta cada fotograma)
    this.visT = (this.visT || 0) - dt;
    if (this.visT <= 0) { this.visT = 0.5; W.outdoor.updateDew(this.dewLevel); W.outdoor.updateWater(); }
    // lluvia visible
    const raining = rn > 0.02 && o > 0.05;
    this.rainLines.visible = raining;
    if (raining) {
      const P = this.rainPos, S = this.rainSeed, n = Math.floor(this.rainN * Math.min(1, rn * 1.2));
      const fall = 900, len = 10 + rn * 10, wx = this.windVec.x * 60, wz = this.windVec.z * 60;
      for (let i = 0; i < this.rainN; i++) {
        const o6 = i * 6;
        if (i >= n) { P[o6] = P[o6 + 3] = 0; P[o6 + 1] = P[o6 + 4] = -999; P[o6 + 2] = P[o6 + 5] = 0; continue; }
        const ph = (S[i * 3 + 2] + this.t * fall / 110) % 1;
        const x = camPos.x + (S[i * 3] - 0.5) * 110, z = camPos.z + (S[i * 3 + 1] - 0.5) * 110;
        const y = camPos.y + 70 - ph * 110;
        P[o6] = x; P[o6 + 1] = y; P[o6 + 2] = z;
        P[o6 + 3] = x - wx * len / fall; P[o6 + 4] = y + len; P[o6 + 5] = z - wz * len / fall;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
      this.rainLines.material.opacity = 0.25 + rn * 0.3;
      // salpicaduras en el suelo cerca de la cámara
      this.splashAcc = (this.splashAcc || 0) + dt * rn * 40;
      while (this.splashAcc > 1) { this.splashAcc--; const x = camPos.x + (Math.random() - 0.5) * 70, z = camPos.z + (Math.random() - 0.5) * 70; this.addSplash(x, W.surface.height(x, z) + 0.1, z, 1 + Math.random() * 2); }
    }
    this.updateSplashes(dt);
    // motas
    this.motes.visible = o > 0.3 && rn < 0.3;
    if (this.motes.visible) {
      const M = this.motePos;
      for (let i = 0; i < this.moteN; i++) {
        let x = M[i * 3] + (this.windVec.x * 4 + Math.sin(this.t + i) * 0.3) * dt, y = M[i * 3 + 1] + Math.sin(this.t * 0.7 + i * 1.3) * 0.4 * dt, z = M[i * 3 + 2] + (this.windVec.z * 4 + Math.cos(this.t + i) * 0.3) * dt;
        const ax = x - camPos.x, ay = y - camPos.y, az = z - camPos.z;
        if (Math.abs(ax) > 40) x = camPos.x - Math.sign(ax) * 39;
        if (Math.abs(az) > 40) z = camPos.z - Math.sign(az) * 39;
        if (Math.abs(ay) > 30) y = camPos.y - Math.sign(ay) * 29;
        M[i * 3] = x; M[i * 3 + 1] = y; M[i * 3 + 2] = z;
      }
      this.motes.geometry.attributes.position.needsUpdate = true;
      this.motes.material.opacity = 0.55 * dl * o;
    }
  }

  addSplash(x, y, z, size) {
    if (this.splashes.length >= this.splashN) this.splashes.shift();
    this.splashes.push({ x, y, z, size, t: 0 });
  }
  updateSplashes(dt) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (const s of this.splashes) {
      s.t += dt;
      if (s.t > 0.5) continue;
      const r = s.size * (0.3 + s.t * 3);
      this.splashMesh.setMatrixAt(n++, m4.compose(p.set(s.x, s.y, s.z), q, sc.set(r, 1, r)));
    }
    this.splashes = this.splashes.filter(s => s.t <= 0.5);
    this.splashMesh.count = n;
    this.splashMesh.instanceMatrix.needsUpdate = true;
  }

  // Impactos de lluvia y ráfagas sobre los cuerpos que están fuera (jugadora, obreras, criaturas)
  // Devuelve 'drop' | 'gust' | null
  hazards(walker, dt) {
    const S = this.W.surface;
    if (!S.isOutside(walker.pos)) return null;
    if (this.rain > 0.05 && Math.random() < this.rain * dt * 0.03) {
      walker.detach(0);
      walker.vel.set((Math.random() - 0.5) * 8, -6, (Math.random() - 0.5) * 8);
      this.addSplash(walker.pos.x, walker.pos.y, walker.pos.z, 2.5);
      return 'drop';
    }
    const above = walker.pos.y - S.height(walker.pos.x, walker.pos.z);
    if (above > 12 && this.gust > 0.5 && walker.attached && Math.random() < dt * 0.12 * this.gust * Math.min(1, above / 40)) {
      walker.detach(1);
      walker.vel.addScaledVector(this.windVec, 14);
      return 'gust';
    }
    return null;
  }

  serialize() { return { tod: +this.tod.toFixed(3), day: this.day, state: this.state, stateT: Math.round(this.stateT), cloud: +this.cloud.toFixed(2), rain: +this.rain.toFixed(2), rainPeak: this.rainPeak || 0.6, windAng: +this.windAng.toFixed(2), dew: +this.dewLevel.toFixed(2), wet: +this.wet.toFixed(2), puddles: this.W.surface.puddles.map(p => +p.fill.toFixed(3)) }; }
  load(d) {
    if (!d) return;
    for (const k of ['tod', 'day', 'state', 'stateT', 'cloud', 'rain', 'rainPeak', 'windAng']) if (d[k] !== undefined) this[k] = d[k];
    if (typeof d.dew === 'number') this.dewLevel = d.dew;
    if (typeof d.wet === 'number') this.wet = d.wet;
    (d.puddles || []).forEach((f, i) => { if (this.W.surface.puddles[i]) this.W.surface.puddles[i].fill = f; });
  }
}

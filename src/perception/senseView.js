// Vista sensorial (tecla Q). Representaciones gráficas discretas y abstractas,
// no una "visión" humana del mundo:
//  - el mundo visual se apaga y desatura (las hormigas ven poco en el subsuelo);
//  - nubes químicas: rastro, alarma y alimento (campo de feromonas);
//  - pulsos de vibración: anillos que nacen sobre la superficie donde algo se mueve;
//  - firmas de olor de seres cercanos: halos de color por tipo (compañera, reina, cría, colémbolo, intruso);
//  - isotermas cada 1 °C dibujadas sobre las paredes.

import * as THREE from 'three';

const ringGeo = new THREE.RingGeometry(0.85, 1, 40);
const KIND_COLORS = { worker: 0x4fd6c0, queen: 0xb98cff, brood: 0xf0e0c0, food: 0xf2d36b, springtail: 0x9fb0ff, refuse: 0x8a7a60, intruder: 0xff3a2a, creature: 0x9fe07a };

export class SenseView {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'senseView';
    world.scene.add(this.group);
    this.rings = [];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; m.userData = { t: 1, amp: 1 };
      this.group.add(m); this.rings.push(m);
    }
    this.halos = [];
    const tex = dotTexture();
    for (let i = 0; i < 48; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.visible = false; this.group.add(s); this.halos.push(s);
    }
    this.level = 0;
    this.ri = 0;
  }

  update(dt, sensing, perception, player) {
    const W = this.world;
    this.level += ((sensing ? 1 : 0) - this.level) * Math.min(1, dt * 5);
    const L = this.level;
    W.terrain.mesh.material.userData.uSense.value = L;
    this.group.visible = L > 0.02;
    // pulsos de vibración
    if (L > 0.02) {
      for (const r of perception.ripples) {
        if (r.pos.distanceTo(player.pos) > 45) continue;
        const m = this.rings[this.ri++ % this.rings.length];
        const n = new THREE.Vector3(); W.grid.normal(r.pos.x, r.pos.y, r.pos.z, n);
        const fd = -W.grid.sample(r.pos.x, r.pos.y, r.pos.z);
        m.position.copy(r.pos).addScaledVector(n, -fd + 0.08);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        m.userData.t = 0; m.userData.amp = r.amp; m.visible = true;
      }
    }
    for (const m of this.rings) {
      if (!m.visible) continue;
      m.userData.t += dt / 1.1;
      const t = m.userData.t;
      if (t >= 1) { m.visible = false; continue; }
      m.scale.setScalar(0.4 + t * 5 * (0.6 + m.userData.amp * 0.4));
      m.material.opacity = (1 - t) * 0.7 * L;
    }
    // firmas de olor cercanas (sólo dentro del alcance químico, ~14 mm)
    let k = 0;
    const put = (pos, kind, strength) => {
      if (k >= this.halos.length) return;
      const s = this.halos[k++];
      s.visible = true; s.position.copy(pos);
      s.material.color.setHex(KIND_COLORS[kind] || 0xffffff);
      const d = pos.distanceTo(player.pos);
      const a = Math.max(0, 1 - d / 14) * strength;
      s.material.opacity = a * 0.75 * L;
      s.scale.setScalar(1.6 + strength * 1.6);
    };
    if (L > 0.02) {
      for (const a of W.ants) if (!a.dead && a.pos.distanceTo(player.pos) < 14) put(a.pos, a.caste === 'queen' ? 'queen' : 'worker', a.caste === 'queen' ? 1.4 : 1);
      for (const it of W.items) if (!it.removed && it.carriedBy !== player && it.pos.distanceTo(player.pos) < 14) put(it.pos, it.category === 'food' ? 'food' : it.category, it.category === 'brood' ? 0.8 : 0.6);
      const intr = W.eco.intruder;
      if (intr && !intr.dead) for (let i = 0; i < intr.segPos.length; i += 3) if (intr.segPos[i].distanceTo(player.pos) < 18) put(intr.segPos[i], 'intruder', 1.3);
      for (const sp of W.eco.springtails) if (sp.pos.distanceTo(player.pos) < 14) put(sp.pos, 'springtail', 0.7);
      // 0.5: criaturas del exterior (rojo: amenaza; verde: no hostil)
      for (const cr of W.eco.critters || []) if (!cr.dead && !cr.removed && cr.pos.distanceTo(player.pos) < 18) put(cr.pos, cr.isThreat ? 'intruder' : 'creature', cr.radius > 2 ? 1.6 : 1);
      for (const ap of W.eco.aphids || []) if (ap.pos.distanceTo(player.pos) < 14) put(ap.pos, 'creature', 0.8);
    }
    for (let i = k; i < this.halos.length; i++) this.halos[i].visible = false;
  }
}

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

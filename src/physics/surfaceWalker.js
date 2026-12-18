// Física y colisiones basadas en el SDF del nido.
// - SurfaceWalker: locomoción adherida a cualquier superficie (suelo, paredes, techo).
//   Biología: las hormigas caminan por paredes y techos gracias a uñas tarsales y
//   almohadillas adhesivas (arolios). Aquí se simplifica a "adherencia perfecta"
//   mientras haya superficie cerca; soltarse (Espacio) aplica gravedad.
//   Desde 0.2: el agarre depende de la superficie (gripTest): p. ej. la piedra lisa
//   no sostiene a la hormiga boca abajo. La orientación del cuerpo usa la normal media
//   bajo toda la huella del cuerpo (cabeza, gáster y costados) para adaptarse a pendientes.
// - ItemBody: objetos sueltos que caen hasta reposar sobre la superficie.

import * as THREE from 'three';

const GRAVITY = 60; // mm/s² (gravedad "suavizada"; a esta escala la resistencia del aire domina)
const _n = { x: 0, y: 1, z: 0 };
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _mv = new THREE.Vector3();

export class SurfaceWalker {
  constructor(grid, pos, height = 0.9) {
    this.grid = grid;
    this.pos = pos.clone();
    this.up = new THREE.Vector3(0, 1, 0);
    this.forward = new THREE.Vector3(0, 0, 1);
    this.vel = new THREE.Vector3();
    this.height = height;
    this.attached = false;
    this.detachTimer = 0;
    this.speed = 0; // velocidad tangencial real (mm/s)
    this.quat = new THREE.Quaternion();
    this.ceilingBarrierY = -1.5; // sólo si el mundo no define límites (versiones < 0.5)
    this.inWater = null;     // charco en el que está (0.5)
    this.bodyLength = 1.3; // semilongitud de la huella para promediar la normal
    this.gripTest = null; // (pos, up) => null | 'motivo'
    this.slipped = null;
    this.slipCd = 0;
  }

  // Normal media bajo la huella del cuerpo: transiciones suaves entre suelo, pared y techo
  footprintNormal(out = new THREE.Vector3()) {
    const g = this.grid, p = this.pos, f = this.forward, L = this.bodyLength;
    _x.crossVectors(this.up, f).normalize();
    out.set(0, 0, 0);
    const probes = [[0, 0, 2], [L, 0, 1], [-L, 0, 1], [0, 0.6, 1], [0, -0.6, 1]];
    for (const [a, b, w] of probes) {
      g.normal(p.x + f.x * a + _x.x * b, p.y + f.y * a + _x.y * b, p.z + f.z * a + _x.z * b, _n);
      out.x += _n.x * w; out.y += _n.y * w; out.z += _n.z * w;
    }
    return out.normalize();
  }

  surfaceNormal(out = new THREE.Vector3()) {
    this.grid.normal(this.pos.x, this.pos.y, this.pos.z, _n);
    return out.set(_n.x, _n.y, _n.z);
  }

  distance() { return -this.grid.sample(this.pos.x, this.pos.y, this.pos.z); }

  detach(impulse = 0) {
    this.attached = false;
    this.detachTimer = 0.35;
    this.vel.copy(this.up).multiplyScalar(impulse);
  }

  // Soltarse y saltar/caer hacia un punto que queda "en el aire" frente a la superficie
  // (p. ej. desde el techo hacia el suelo). Real: las hormigas se dejan caer a veces;
  // aquí lo usan la IA y la navegación para salir de mínimos locales.
  leap(dir, speed = 10) {
    if (!this.attached || this.detachTimer > 0) return false;
    this.detach(0);
    this.vel.copy(dir).multiplyScalar(speed);
    return true;
  }

  // move: velocidad deseada (mundo, mm/s). turnRate: rad/s para girar hacia move.
  step(dt, move, turnRate = 8) {
    const g = this.grid;
    const n = this.surfaceNormal(new THREE.Vector3());
    let d = this.distance();
    if (this.detachTimer > 0) this.detachTimer -= dt;

    if (!this.attached && this.detachTimer <= 0 && d < this.height + 0.25) this.attached = true;
    if (this.attached && d > this.height + 1.6) this.attached = false;

    const before = this.pos.clone();
    // 0.5: en el agua la hormiga apenas avanza (tensión superficial)
    const S = g.surface;
    this.inWater = S ? S.waterAt(this.pos.x, this.pos.y, this.pos.z) : null;
    if (this.inWater) move = _mv.copy(move).multiplyScalar(0.3);
    if (this.attached) {
      // velocidad tangencial
      _v.copy(move).addScaledVector(n, -move.dot(n));
      this.pos.addScaledVector(_v, dt);
      // corregir altura sobre la superficie
      for (let k = 0; k < 2; k++) {
        const nn = this.surfaceNormal(_x);
        d = this.distance();
        this.pos.addScaledVector(nn, (this.height - d) * 0.8);
      }
      this.vel.set(0, 0, 0);
      const nn = this.footprintNormal(new THREE.Vector3());
      // cuerpo rígido de ~3 mm: si la cabeza o el gáster rozan una pared (rincón cóncavo),
      // girar antes hacia ella y apartar el cuerpo para no atravesarla
      let urgent = 0;
      for (const k of [this.bodyLength * 1.2, -this.bodyLength * 1.25]) {
        const qx = this.pos.x + this.forward.x * k, qy = this.pos.y + this.forward.y * k, qz = this.pos.z + this.forward.z * k;
        const fq = g.sample(qx, qy, qz);
        if (fq > -0.3) {
          g.normal(qx, qy, qz, _n);
          nn.x += _n.x * 2; nn.y += _n.y * 2; nn.z += _n.z * 2;
          this.pos.x += _n.x * (fq + 0.3) * 0.5; this.pos.y += _n.y * (fq + 0.3) * 0.5; this.pos.z += _n.z * (fq + 0.3) * 0.5;
          urgent = 1;
        }
      }
      nn.normalize();
      this.up.lerp(nn, Math.min(1, dt * (urgent ? 22 : 11))).normalize();
      // agarre: superficies incompatibles hacen resbalar
      this.slipCd -= dt;
      if (this.gripTest && this.slipCd <= 0) {
        const why = this.gripTest(this.pos, this.up);
        this.slipT = why ? (this.slipT || 0) + dt : 0; // hay que estar un instante sin agarre para caer
        if (why && this.slipT > 0.3) { this.slipped = why; this.slipCd = 1.2; this.slipT = 0; this.detach(0.5); }
      }
      if (_v.lengthSq() > 1e-4) {
        const desired = _v.clone().normalize();
        const a = Math.min(1, dt * turnRate);
        this.forward.lerp(desired, a);
      }
    } else {
      this.vel.y -= GRAVITY * dt;
      this.vel.multiplyScalar(1 - Math.min(1, dt * 1.5)); // arrastre
      // 0.5: el viento empuja a lo que cae o salta (a esta escala el aire domina)
      if (g.windVec && S && S.isOutside(this.pos)) this.vel.addScaledVector(g.windVec, dt * 9);
      this.vel.addScaledVector(move, dt * 0.5);
      this.pos.addScaledVector(this.vel, dt);
      // evitar penetrar el suelo
      d = this.distance();
      if (d < this.height * 0.6) {
        const nn = this.surfaceNormal(_x);
        this.pos.addScaledVector(nn, this.height * 0.6 - d);
        this.vel.addScaledVector(nn, -this.vel.dot(nn));
      }
      // al caer, orientarse poco a poco hacia "arriba"
      this.up.lerp(_x.set(0, 1, 0), Math.min(1, dt * 3)).normalize();
    }
    // Límites del mundo: área explorable del exterior (0.5) o, sin exterior, techo del nido
    this.blockedByCeiling = false;
    const B = g.walk;
    if (B) {
      if (Math.abs(this.pos.x) > B.r) { this.pos.x = Math.sign(this.pos.x) * B.r; this.blockedByCeiling = true; this.vel.x = 0; }
      if (Math.abs(this.pos.z) > B.r) { this.pos.z = Math.sign(this.pos.z) * B.r; this.blockedByCeiling = true; this.vel.z = 0; }
      if (this.pos.y > B.top) { this.pos.y = B.top; this.blockedByCeiling = true; if (this.vel.y > 0) this.vel.y = 0; }
    } else if (this.pos.y > this.ceilingBarrierY) { this.pos.y = this.ceilingBarrierY; this.blockedByCeiling = true; if (this.vel.y > 0) this.vel.y = 0; }
    // Salvaguarda: si quedó dentro del sólido, volver a la posición anterior
    // (primero intenta salir empujando por la normal; si no basta, revierte)
    let fIn = g.sample(this.pos.x, this.pos.y, this.pos.z);
    if (fIn > -0.2) {
      const nn = this.surfaceNormal(_x);
      this.pos.addScaledVector(nn, fIn + this.height * 0.7);
      fIn = g.sample(this.pos.x, this.pos.y, this.pos.z);
      if (fIn > 0.05) { this.pos.copy(before); this.reverts = (this.reverts || 0) + 1; }
    }

    this.speed = this.pos.distanceTo(before) / Math.max(dt, 1e-4);
    this.updateQuat();
  }

  updateQuat() {
    // ortonormalizar base: up, forward
    this.forward.addScaledVector(this.up, -this.forward.dot(this.up));
    if (this.forward.lengthSq() < 1e-6) {
      this.forward.set(1, 0, 0).addScaledVector(this.up, -this.up.x);
    }
    this.forward.normalize();
    _x.crossVectors(this.up, this.forward).normalize();
    _m.makeBasis(_x, this.up, this.forward);
    this.quat.setFromRotationMatrix(_m);
  }
}

export class ItemBody {
  constructor(grid, pos, radius = 0.5) {
    this.grid = grid;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.radius = radius;
    this.resting = false;
    this.normal = new THREE.Vector3(0, 1, 0);
  }

  step(dt) {
    if (this.resting) return;
    this.vel.y -= GRAVITY * dt;
    this.vel.multiplyScalar(1 - Math.min(1, dt * 2));
    this.pos.addScaledVector(this.vel, dt);
    const d = -this.grid.sample(this.pos.x, this.pos.y, this.pos.z);
    if (d < this.radius) {
      this.grid.normal(this.pos.x, this.pos.y, this.pos.z, _n);
      this.normal.set(_n.x, _n.y, _n.z);
      this.pos.addScaledVector(this.normal, this.radius - d);
      // reposa si la superficie es lo bastante horizontal; si no, resbala
      if (this.normal.y > 0.45) { this.resting = true; this.vel.set(0, 0, 0); }
      else this.vel.addScaledVector(this.normal, -this.vel.dot(this.normal));
    }
  }

  wake() { this.resting = false; }
}

export { GRAVITY };

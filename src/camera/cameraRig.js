// Cámara en tercera persona muy cercana (escala macro) que sigue a la hormiga
// sobre suelo, paredes y techo. Usa un "arriba" suavizado y transporte paralelo
// del vector de referencia para evitar giros bruscos; colisiona con el SDF.

import * as THREE from 'three';

const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion();

export class CameraRig {
  constructor(camera, grid) {
    this.camera = camera;
    this.grid = grid;
    this.up = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.pitch = 0.35;
    this.dist = 8.5;
    this.curDist = 8.5;
    this.target = new THREE.Vector3();
    this.sensitivity = 0.0032;
    this.shake = 0;
    this.firstPerson = false;
    this.fpPitch = 0.1;
  }

  camSample(p) { return this.grid.sampleCam ? this.grid.sampleCam(p.x, p.y, p.z) : this.grid.sample(p.x, p.y, p.z); }

  lookDir(out = new THREE.Vector3()) { return this.camera.getWorldDirection(out); }

  toggleMode() {
    this.firstPerson = !this.firstPerson;
    this.camera.fov = this.firstPerson ? 74 : 58; // campo más amplio en primera persona
    this.camera.updateProjectionMatrix();
    return this.firstPerson;
  }

  snapTo(walker) {
    this.up.copy(walker.up);
    this.fwd.copy(walker.forward);
    this.target.copy(walker.pos);
  }

  update(dt, walker, input) {
    // suavizar "arriba" hacia la normal de la hormiga
    // suavizado con velocidad angular máxima (evita giros bruscos al pasar de suelo a pared o techo)
    const k = Math.min(1, dt * 3);
    const newUp = _t.copy(this.up).lerp(walker.up, k).normalize();
    const ang = this.up.angleTo(newUp), maxAng = dt * 1.75; // ~100 °/s
    if (ang > maxAng) newUp.copy(this.up).lerp(walker.up, Math.min(1, k * maxAng / ang)).normalize();
    // transporte paralelo del vector de referencia
    _q.setFromUnitVectors(this.up, newUp);
    this.fwd.applyQuaternion(_q);
    this.up.copy(newUp);
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up));
    // 0.8.1: si la referencia queda casi paralela a «arriba» (giro brusco de superficie), normalizar daría
    // un vector nulo y la cámara se orientaría hacia sí misma; se recupera desde el avance de la hormiga.
    if (this.fwd.lengthSq() < 1e-6) {
      this.fwd.copy(walker.forward).addScaledVector(this.up, -walker.forward.dot(this.up));
      if (this.fwd.lengthSq() < 1e-6) this.fwd.set(1, 0, 0).addScaledVector(this.up, -this.up.x);
    }
    this.fwd.normalize();

    // entrada de ratón / flechas
    let yaw = -input.mdx * this.sensitivity, dp = input.mdy * this.sensitivity;
    if (input.down('ArrowLeft')) yaw += dt * 2.2;
    if (input.down('ArrowRight')) yaw -= dt * 2.2;
    if (input.down('ArrowUp')) dp -= dt * 1.5;
    if (input.down('ArrowDown')) dp += dt * 1.5;
    this.fwd.applyAxisAngle(this.up, yaw);
    if (this.firstPerson) {
      this.fpPitch = Math.max(-1.1, Math.min(1.1, this.fpPitch + dp));
      // Primera persona: ojos de la hormiga, delante de la cabeza (las antenas quedan a la vista)
      const eyeBase = _t.copy(walker.pos).addScaledVector(walker.up, 0.85);
      // no meter los ojos dentro de la pared que se tiene delante
      const reach = Math.min(1.2, this.grid.raycast(eyeBase, walker.forward, 1.2, 0.25) - 0.1);
      const head = eyeBase.addScaledVector(walker.forward, Math.max(0, reach));
      this.target.copy(walker.pos);
      this.camera.position.copy(head);
      _r.crossVectors(this.fwd, this.up).normalize();
      _d.copy(this.fwd).applyAxisAngle(_r, -this.fpPitch);
      this.camera.up.copy(this.up);
      this.camera.lookAt(head.add(_d));
      this.curDist = 1;
      return;
    }
    this.pitch = Math.max(-0.5, Math.min(1.25, this.pitch + dp));
    this.dist = Math.max(2.8, Math.min(30, this.dist + input.wheel * 0.8));

    // objetivo: un poco por encima del cuerpo (siempre en el aire)
    _t.copy(walker.pos).addScaledVector(walker.up, 0.9);
    if (this.grid.sample(_t.x, _t.y, _t.z) > -0.35) _t.copy(walker.pos);
    this.target.lerp(_t, Math.min(1, dt * 12));
    if (this.grid.sample(this.target.x, this.target.y, this.target.z) > -0.3) this.target.copy(walker.pos);

    // dirección cámara → objetivo
    _r.crossVectors(this.fwd, this.up).normalize(); // derecha
    _d.copy(this.fwd).applyAxisAngle(_r, -this.pitch); // pitch>0: cámara elevada mirando hacia abajo
    // posición deseada detrás del objetivo
    const back = _d.clone().negate();
    const hit = this.grid.raycast(this.target, back, this.dist, 0.45, true); // 0.5: la hierba fina no empuja la cámara
    const want = Math.max(0.8, hit - 0.25);
    this.curDist += (want - this.curDist) * Math.min(1, dt * (want < this.curDist ? 18 : 4));
    this.camera.position.copy(this.target).addScaledVector(back, this.curDist);
    // red de seguridad: si aun así queda dentro del terreno, acercarla hasta el aire
    for (let i = 0; i < 12 && this.camSample(this.camera.position) > -0.12; i++) {
      this.curDist *= 0.75;
      this.camera.position.copy(this.target).addScaledVector(back, this.curDist);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.3;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.3;
    }
    this.camera.up.copy(this.up);
    this.camera.lookAt(this.target);
  }

  // dirección de avance de los controles (tangente a la superficie de la hormiga)
  moveBasis(walker, outFwd, outRight) {
    const walkerUp = walker.up;
    outFwd.copy(this.fwd).addScaledVector(walkerUp, -this.fwd.dot(walkerUp));
    if (outFwd.lengthSq() < 1e-3) outFwd.copy(walker.forward);
    outFwd.normalize();
    outRight.crossVectors(outFwd, walkerUp).normalize();
  }
}

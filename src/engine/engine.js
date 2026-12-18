// Motor y renderizado: renderer, escena, iluminación base, niebla y bucle principal.

import * as THREE from 'three';

export class Engine {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    // 0.5: sombras del sol en el exterior (se pueden desactivar en el menú)
    this.renderer.shadowMap.enabled = true;
    // 0.8.1: PCFSoftShadowMap está obsoleto en r187 (Chrome avisaba y ya usaba PCFShadowMap); mismo resultado visual
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070504);
    // Niebla densa: profundidad atmosférica y límite perceptivo en la oscuridad
    this.scene.fog = new THREE.FogExp2(0x0b0705, 0.028);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.05, 520);

    // Luz ambiental muy tenue (el subsuelo es casi oscuro)
    this.hemi = new THREE.HemisphereLight(0x6b5a48, 0x1a0f08, 0.55);
    this.scene.add(this.hemi);

    this.updaters = [];
    this.last = performance.now();
    this.running = false;
    this.time = 0;
    this.frameMs = 16;
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  add(fn) { this.updaters.push(fn); }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min((now - this.last) / 1000, 0.05);
      this.last = now;
      this.step(dt);
    };
    requestAnimationFrame(loop);
  }

  // Un paso de simulación + render; también se usa en pruebas automatizadas.
  step(dt, render = true) {
    const t0 = performance.now();
    this.time += dt;
    for (const fn of this.updaters) fn(dt, this.time);
    if (render) this.renderer.render(this.scene, this.camera);
    this.frameMs = this.frameMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  stop() { this.running = false; }
}

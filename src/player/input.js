// Entrada: teclado, ratón (con bloqueo de puntero si está disponible, o arrastre)
// y rueda. Mantiene estado de teclas y acumula deltas del ratón por fotograma.

export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.pressed = new Set(); // flancos de bajada en este fotograma
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.dragging = false;
    this.enabled = false;
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.dragging = true;
      if (document.pointerLockElement !== el && el.requestPointerLock) {
        try { const r = el.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* marco sin permiso: arrastre */ }
      }
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (document.pointerLockElement === el || this.dragging) { this.mdx += e.movementX || 0; this.mdy += e.movementY || 0; }
    });
    el.addEventListener('wheel', (e) => { if (this.enabled) { this.wheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
  }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }

  endFrame() { this.pressed.clear(); this.mdx = 0; this.mdy = 0; this.wheel = 0; }
}

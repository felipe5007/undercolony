// Persistencia local (localStorage del navegador). El nido se regenera desde la semilla;
// se guardan el estado dinámico: jugadora, obreras, objetos, rastros y ecosistema.
// Si el almacenamiento no está disponible, el juego funciona sin guardar.

const KEY = 'undercolony.save.v1';
export const SAVE_VERSION = 1;

export function storageAvailable() {
  try { const k = '__uc_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (_) { return false; }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.version !== SAVE_VERSION || typeof d.seed !== 'number') return null;
    return d;
  } catch (_) { return null; }
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...data, version: SAVE_VERSION, savedAt: Date.now() })); return true; } catch (_) { return false; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch (_) { /* nada */ } }

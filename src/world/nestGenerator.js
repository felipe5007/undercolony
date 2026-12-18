// Generador procedural del trazado del hormiguero.
// Unidades: 1 unidad = 1 mm.
//
// Biología (referencia general): muchos nidos subterráneos documentados mediante
// moldes (p. ej. trabajos de W. Tschinkel) muestran cámaras horizontales y
// aplanadas unidas por pozos más o menos verticales. Aquí se usa esa idea de forma
// muy simplificada y a escala reducida (un nido real puede medir decenas de cm o metros).

import { mulberry32 } from './noise.js';

export const CHAMBER_TYPES = {
  entrance: 'Boca del nido',
  ante: 'Antecámara',
  midden: 'Basurero',
  storage: 'Despensa',
  rest: 'Cámara de reposo',
  brood: 'Cámara de cría',
  queen: 'Cámara real',
};

function v(x, y, z) { return { x, y, z }; }

const TUNNEL_CLASS = {
  'entrance-ante': 'normal', 'ante-midden': 'narrow', 'ante-storage': 'wide', 'storage-rest': 'normal',
  'storage-brood1': 'wide', 'brood1-brood2': 'normal', 'brood1-queen': 'normal', 'rest-brood2': 'narrow',
};
function sub(a, b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
function len(a) { return Math.hypot(a.x, a.y, a.z); }

export function generateNestLayout(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const r = (a, b) => a + (b - a) * rnd();

  const chambers = [];
  const addChamber = (id, type, center, rx, ry, rz) => {
    const c = { id, type, name: CHAMBER_TYPES[type], center, rx, ry, rz, yaw: r(0, Math.PI), lobes: [] };
    // Cámaras lobuladas: 2-3 elipsoides solapados para evitar formas perfectas.
    const nl = 1 + Math.floor(rnd() * 2.5);
    for (let i = 0; i < nl; i++) {
      const a = r(0, Math.PI * 2);
      const d = r(0.35, 0.6);
      c.lobes.push({
        center: v(center.x + Math.cos(a) * rx * d, center.y + r(-0.3, 0.3) * ry, center.z + Math.sin(a) * rz * d),
        rx: rx * r(0.5, 0.75), ry: ry * r(0.75, 1.0), rz: rz * r(0.5, 0.75), yaw: r(0, Math.PI),
      });
    }
    chambers.push(c);
    return c;
  };

  const place = (parent, dist, dy) => {
    const a = r(0, Math.PI * 2);
    let p = v(parent.center.x + Math.cos(a) * dist, parent.center.y + dy, parent.center.z + Math.sin(a) * dist);
    // Mantener dentro de los límites del volumen
    p.x = Math.max(-42, Math.min(42, p.x));
    p.z = Math.max(-42, Math.min(42, p.z));
    return p;
  };

  const entrance = addChamber('entrance', 'entrance', v(r(-6, 6), 2, r(-6, 6)), 3.2, 3, 3.2);
  entrance.lobes = [];
  const ante = addChamber('ante', 'ante', v(r(-8, 8), -15, r(-8, 8)), 13, 4.2, 10);
  const midden = addChamber('midden', 'midden', place(ante, r(26, 32), r(-6, -3)), 8, 3.6, 7);
  const storage = addChamber('storage', 'storage', place(ante, r(24, 30), r(-16, -12)), 12, 4.2, 10);
  const rest = addChamber('rest', 'rest', place(storage, r(24, 30), r(-9, -6)), 10, 3.8, 9);
  const brood1 = addChamber('brood1', 'brood', place(storage, r(22, 28), r(-17, -13)), 12, 4, 10);
  const brood2 = addChamber('brood2', 'brood', place(brood1, r(22, 28), r(-8, -5)), 10, 3.8, 9);
  const queen = addChamber('queen', 'queen', place(brood1, r(20, 26), r(-17, -14)), 11, 4.4, 9);

  // Separar cámaras que se solapan demasiado (relajación simple)
  for (let it = 0; it < 30; it++) {
    for (let i = 0; i < chambers.length; i++) for (let j = i + 1; j < chambers.length; j++) {
      const a = chambers[i], b = chambers[j];
      if (a.type === 'entrance' || b.type === 'entrance') continue;
      const d = sub(b.center, a.center);
      d.y *= 2.2;
      const dist = len(d) || 1;
      const min = Math.max(a.rx, a.rz) + Math.max(b.rx, b.rz) + 6;
      if (dist < min) {
        const push = (min - dist) * 0.5 / dist;
        a.center.x -= d.x * push; a.center.z -= d.z * push;
        b.center.x += d.x * push; b.center.z += d.z * push;
        for (const c of [a, b]) {
          c.center.x = Math.max(-42, Math.min(42, c.center.x));
          c.center.z = Math.max(-42, Math.min(42, c.center.z));
        }
      }
    }
  }
  // recolocar lóbulos tras mover centros
  for (const c of chambers) {
    for (const l of c.lobes) {
      const a = r(0, Math.PI * 2), d = r(0.35, 0.6);
      l.center = v(c.center.x + Math.cos(a) * c.rx * d, c.center.y + r(-0.25, 0.25) * c.ry, c.center.z + Math.sin(a) * c.rz * d);
    }
  }

  const links = [
    ['entrance', 'ante'], ['ante', 'midden'], ['ante', 'storage'], ['storage', 'rest'],
    ['storage', 'brood1'], ['brood1', 'brood2'], ['brood1', 'queen'], ['rest', 'brood2'],
  ];
  const byId = Object.fromEntries(chambers.map(c => [c.id, c]));

  const tunnels = links.map(([ia, ib]) => {
    const a = byId[ia], b = byId[ib];
    // Entrar cerca del suelo de cada cámara (salvo la boca)
    const pa = v(a.center.x, a.center.y - (a.type === 'entrance' ? 0 : a.ry * 0.45), a.center.z);
    const pb = v(b.center.x, b.center.y - (b.type === 'entrance' ? 0 : b.ry * 0.45), b.center.z);
    const d = sub(pb, pa);
    const L = len(d);
    const n = Math.max(3, Math.ceil(L / 5));
    // vector perpendicular aproximado
    let px = -d.z, pz = d.x; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;
    const ph1 = r(0, 6.28), ph2 = r(0, 6.28), amp = r(2, 4.5);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const s = Math.sin(t * Math.PI); // sin desviación en extremos
      const w = Math.sin(t * 5.1 + ph1) * amp * s;
      const wy = Math.sin(t * 3.7 + ph2) * 1.5 * s;
      pts.push(v(pa.x + d.x * t + px * w, pa.y + d.y * t + wy, pa.z + d.z * t + pz * w));
    }
    // Pasadizos de anchura variada: estrechos (apenas una obrera), normales y amplios
    const cls = TUNNEL_CLASS[`${ia}-${ib}`] || 'normal';
    const [rmin, rmax] = cls === 'narrow' ? [1.6, 2.0] : cls === 'wide' ? [3.6, 4.3] : [2.5, 3.2];
    const radii = pts.map(() => r(rmin, rmax));
    // estrechamiento puntual en mitad de algunos túneles normales
    if (cls === 'normal' && rnd() < 0.5) radii[Math.floor(pts.length / 2)] = r(1.7, 2.0);
    if (a.type === 'entrance') { pts[0].y = 9; radii[0] = 2.8; }
    return { from: ia, to: ib, points: pts, radii, cls };
  });

  // Raíces finas que atraviesan el suelo (sólidas: se pueden escalar)
  const roots = [];
  const rootTargets = [ante, storage, midden, rest];
  for (const t of rootTargets) {
    const a = v(t.center.x + r(-25, 25), 6, t.center.z + r(-25, 25));
    const b = v(t.center.x + r(-6, 6), t.center.y - t.ry - 2, t.center.z + r(-6, 6));
    const dir = sub(b, a); const L = len(dir);
    const ext = 1 + 12 / L;
    const bb = v(a.x + dir.x * ext, a.y + dir.y * ext, a.z + dir.z * ext);
    roots.push({ a, b: bb, r: r(0.55, 1.1) });
  }

  // Piedras incrustadas: sobresalen de paredes y suelos (sólidas, se pueden escalar)
  const stones = [];
  for (const t of tunnels) {
    for (let i = 1; i < t.points.length - 1; i++) {
      if (rnd() > 0.45) continue;
      const p = t.points[i], rad = t.radii[i];
      // no poner piedras en tramos empinados: su piedra lisa haría resbalar al trepar el pozo
      const q0 = t.points[i - 1], q1 = t.points[i + 1];
      const sl = Math.abs(q1.y - q0.y) / Math.hypot(q1.x - q0.x, q1.y - q0.y, q1.z - q0.z);
      if (sl > 0.55) continue;
      const a = r(0, Math.PI * 2), el = r(-1.2, 0.6);
      const sr = r(0.9, 2.4);
      const d = rad + sr * r(0.2, 0.75);
      stones.push({ c: v(p.x + Math.cos(a) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z + Math.sin(a) * Math.cos(el) * d), r: sr });
    }
  }
  for (const c of chambers) {
    if (c.type === 'entrance') continue;
    const n = 2 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2), sr = r(1.0, 3.2);
      const k = r(0.75, 1.0);
      stones.push({ c: v(c.center.x + Math.cos(a) * c.rx * k, c.center.y - c.ry * r(0.3, 0.75), c.center.z + Math.sin(a) * c.rz * k), r: sr });
    }
  }

  // 0.5: la boca ya no está taponada; el túnel de entrada desemboca en la superficie,
  // dentro de un cráter de tierra excavada (ver world/surface.js).
  const plug = null;

  return { seed, chambers, tunnels, roots, stones, plug, byId };
}

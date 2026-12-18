// Propiedades simplificadas del suelo (0.7): dureza, humedad, estabilidad, permeabilidad,
// raíces y piedras. Se consultan al excavar (tiempo de excavación), para los derrumbes
// (estabilidad) y para las inundaciones (permeabilidad: cuánto drena una cámara).
//
// Base real [Unverified: conocimiento general de edafología, sin bibliografía consultada]:
// - Los suelos se estratifican: mantillo orgánico arriba, horizontes minerales debajo;
//   la arcilla es dura en seco, cohesiva y poco permeable; la arena es blanda, drena bien
//   y se desmorona en seco o saturada.
// - Una humedad moderada da cohesión a los granos (puentes de agua); saturado, el suelo
//   pierde resistencia. Las raíces sujetan el suelo.
// - Las hormigas excavan mejor en suelo húmedo que en seco, y compactan y cementan las
//   paredes de sus galerías con el tiempo.
// Simplificación: tres capas por profundidad bajo el suelo local, mezcladas con ruido; la
// lluvia empapa el suelo desde arriba según la permeabilidad y luego se seca.

const TYPES = {
  humus: { name: 'Mantillo', hard: 0.25, perm: 0.85, stab: 0.45, water: 0.55 },
  sand: { name: 'Arena limosa', hard: 0.35, perm: 0.75, stab: 0.3, water: 0.35 },
  clay: { name: 'Arcilla', hard: 0.75, perm: 0.15, stab: 0.8, water: 0.6 },
};
export const SOIL_TYPES = TYPES;

function segDist(p, a, b) {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const qx = p.x - a.x, qy = p.y - a.y, qz = p.z - a.z;
  const bb = bx * bx + by * by + bz * bz;
  const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / bb));
  return Math.hypot(qx - bx * t, qy - by * t, qz - bz * t);
}

export class Soil {
  constructor(W) {
    this.W = W;
    this.N = W.grid.noise;
    this.layout = W.layout;
    this.soak = 0;       // agua de lluvia acumulada en el suelo (0..1)
    this.front = 4;      // profundidad del frente de humedad (mm)
  }

  depthAt(p) { const S = this.W.surface; return Math.max(0, (S ? S.height(p.x, p.z) : 3) - p.y); }

  // capa de suelo y mezcla (0 = arena, 1 = arcilla) en p
  layer(p) {
    const d = this.depthAt(p);
    const n = this.N.fbm(p.x * 0.045 + 13, p.y * 0.07, p.z * 0.045, 3);
    if (d < 5 + n * 3) return { type: 'humus', clay: 0 };
    // la arcilla domina en profundidad, con lentejones de arena y de arcilla a media altura
    const clay = Math.max(0, Math.min(1, (d - 22) / 30 + n * 0.9));
    return { type: clay > 0.5 ? 'clay' : 'sand', clay };
  }

  rootNear(p) {
    let best = Infinity;
    for (const r of this.layout.roots) best = Math.min(best, segDist(p, r.a, r.b) - r.r);
    return best;
  }
  stoneNear(p) {
    let best = Infinity;
    for (const s of this.layout.stones || []) best = Math.min(best, Math.hypot(p.x - s.c.x, (p.y - s.c.y) * 1.25, p.z - s.c.z) - s.r * 1.3);
    return best;
  }

  // humedad del suelo (0 seco … 1 saturado)
  moisture(p, lay = this.layer(p)) {
    const d = this.depthAt(p);
    const T = TYPES[lay.type];
    const base = 0.3 + Math.min(1, d / 70) * 0.25 + T.water * 0.2 + (this.rootNear(p) < 5 ? 0.08 : 0);
    const wet = this.soak * Math.exp(-Math.max(0, d) / Math.max(2, this.front)) * (0.5 + T.perm * 0.6);
    const dry = this.W.ecology ? this.W.ecology.dryness * 0.28 * Math.exp(-Math.max(0, d) / 45) : 0; // 0.8: sequía
    return Math.max(0, Math.min(1, base + wet - dry));
  }

  // propiedades completas en p
  at(p) {
    const lay = this.layer(p), T = TYPES[lay.type];
    const mix = (k) => lay.type === 'humus' ? T[k] : TYPES.sand[k] * (1 - lay.clay) + TYPES.clay[k] * lay.clay;
    const m = this.moisture(p, lay);
    const rn = this.rootNear(p), sn = this.stoneNear(p);
    let hard = mix('hard'), perm = mix('perm'), stab = mix('stab');
    // cohesión por humedad moderada; pérdida de resistencia saturado
    stab += 0.25 * Math.max(0, 1 - Math.abs(m - 0.55) / 0.3) - (m > 0.82 ? (m - 0.82) * 2.2 : 0);
    hard *= m < 0.3 ? 1.35 : m > 0.85 ? 0.9 : 1 - (m - 0.3) * 0.35;
    if (rn < 4) stab += 0.25 * (1 - rn / 4);
    return {
      type: lay.type, name: T.name, hardness: Math.max(0, Math.min(1, hard)), moisture: m,
      stability: Math.max(0, Math.min(1, stab)), permeability: Math.max(0, Math.min(1, perm)),
      root: rn < 0.6, stone: sn < 0.4, rootNear: rn < 4, stoneNear: sn < 3,
    };
  }

  // multiplicador del tiempo de excavación
  digFactor(p) {
    const s = this.at(p);
    let f = 0.55 + s.hardness * 1.2;
    if (s.moisture > 0.88) f *= 1.15; // barro pegajoso
    return f;
  }

  // la lluvia empapa el suelo; después se seca poco a poco
  update(dt) {
    const Wx = this.W.weather;
    const r = Wx ? Wx.rain : 0;
    if (r > 0.05) { this.soak = Math.min(1, this.soak + dt * r * 0.004); this.front = Math.min(60, this.front + dt * r * 0.08); }
    else { this.soak = Math.max(0, this.soak - dt * 0.0006); if (this.soak < 0.05) this.front = Math.max(4, this.front - dt * 0.02); }
  }

  describe(p) {
    const s = this.at(p);
    const lvl = (v, a, b, c) => v < 0.33 ? a : v < 0.66 ? b : c;
    return `${s.name} · ${lvl(s.hardness, 'blanda', 'media', 'dura')} · ${s.moisture > 0.85 ? 'empapada' : lvl(s.moisture, 'seca', 'húmeda', 'muy húmeda')} · ${lvl(s.stability, 'inestable', 'estable a medias', 'estable')}${s.rootNear ? ' · raíces cerca' : ''}${s.stoneNear ? ' · piedras cerca' : ''}`;
  }

  serialize() { return { soak: +this.soak.toFixed(3), front: +this.front.toFixed(1) }; }
  load(d) { if (d) { this.soak = d.soak || 0; this.front = d.front || 4; } }
}

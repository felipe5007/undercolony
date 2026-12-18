// Ciclo de vida individual (0.6): edad, etapas, longevidad, experiencia y capacidad de carga.
//
// Biología real usada como base [Unverified: conocimiento general resumido sin fuentes]:
// - Las obreras recién emergidas («callow») tienen la cutícula clara y blanda durante días:
//   se mueven poco, no salen del nido y casi no defienden.
// - Polietismo por edad: las jóvenes trabajan dentro (cría), las mayores fuera (forrajeo,
//   defensa), y la mortalidad fuera es más alta.
// - Las obreras viven meses o algunos años según la especie; las reinas, muchos años.
// - Una obrera no puede convertirse en reina ni en soldado: la casta se decide en la fase
//   de larva (alimentación, hormonas, genética). En especies monomórficas no hay soldados.
// - Hay mejora con la experiencia en algunas tareas (p. ej. orientación de forrajeadoras).
// Simplificación jugable: la vida está comprimida a horas reales, y la experiencia es un
// número por tipo de tarea con efectos pequeños y explícitos.

export const LIFESPAN = 4800;     // s de juego (4 días de 20 min) de vida media de una obrera
export const CALLOW_TIME = 180;   // s hasta que la cutícula se endurece
export const BODY_MASS = 2;       // mg (obrera de ~5 mm)
export const BASE_CAPACITY = 20;  // mg que puede llevar una obrera madura y descansada (≈10× su masa)

export function randomLifespan(rnd = Math.random) { return Math.round(LIFESPAN * (0.8 + rnd() * 0.4)); }

// Etapas por edad relativa a la longevidad propia
export const STAGES = [
  { id: 'callow', name: 'Recién emergida', speed: 0.8, carry: 0.5, bite: 0.4, maxHealth: 0.8, maxEnergy: 0.8 },
  { id: 'young', name: 'Joven', speed: 1, carry: 0.85, bite: 0.8, maxHealth: 1, maxEnergy: 1 },
  { id: 'mature', name: 'Madura', speed: 1, carry: 1, bite: 1, maxHealth: 1, maxEnergy: 1 },
  { id: 'veteran', name: 'Veterana', speed: 0.95, carry: 0.95, bite: 1, maxHealth: 0.9, maxEnergy: 0.9 },
  { id: 'old', name: 'Anciana', speed: 0.8, carry: 0.7, bite: 0.75, maxHealth: 0.7, maxEnergy: 0.7 },
];
export function stageOf(age, lifespan = LIFESPAN) {
  if (age < CALLOW_TIME) return STAGES[0];
  const r = age / lifespan;
  if (r < 0.3) return STAGES[1];
  if (r < 0.7) return STAGES[2];
  if (r < 0.88) return STAGES[3];
  return STAGES[4];
}

// Experiencia por tipo de tarea → habilidad 0..1 con rendimientos decrecientes
export const SKILLS = ['care', 'build', 'defense', 'explore', 'forage'];
export const SKILL_NAMES = { care: 'Cuidado de la cría', build: 'Construcción', defense: 'Defensa', explore: 'Exploración', forage: 'Recolección' };
export const SKILL_ROLE = { care: 'Nodriza', build: 'Constructora', defense: 'Guardiana', explore: 'Exploradora', forage: 'Forrajeadora' };
export function skill(xp) { return 1 - Math.exp(-(xp || 0) / 25); }
// experiencia heredada de una obrera de la IA (segundos dedicados a cada función)
export function xpFromHist(hist = {}) {
  const map = { nurse: 'care', builder: 'build', cleaner: 'build', guard: 'defense', explorer: 'explore', forager: 'forage', distributor: 'care' };
  const xp = { care: 0, build: 0, defense: 0, explore: 0, forage: 0 };
  for (const k in hist) if (map[k]) xp[map[k]] += hist[k] / 30;
  for (const k in xp) xp[k] = Math.round(xp[k] * 10) / 10;
  return xp;
}
export function dominantSkill(xp) {
  let best = null, bv = 5;
  for (const k of SKILLS) if ((xp[k] || 0) > bv) { bv = xp[k]; best = k; }
  return best;
}

export function daysText(sec, daySec = 1200) {
  const d = sec / daySec;
  return d < 1 ? `${Math.max(0, Math.round(d * 24))} h` : `${d.toFixed(1).replace('.', ',')} días`;
}

// Crónica de la colonia (0.6): la colonia como protagonista a largo plazo.
// Guarda los acontecimientos importantes con su fecha de juego, la historia de la población,
// los totales de nacimientos y muertes por causa y las vidas sucesivas de la jugadora.
// Todo se guarda con la partida.

const FIRST = ['Raíz', 'Piedra', 'Musgo', 'Arcilla', 'Hoja', 'Semilla', 'Rocío', 'Ámbar', 'Grieta', 'Helecho'];
const SECOND = ['Honda', 'Clara', 'Antigua', 'Oscura', 'Tibia', 'Húmeda', 'Quieta', 'Alta', 'Roja', 'Lenta'];
export function colonyName(seed) {
  const s = Math.abs(seed | 0);
  return `${FIRST[s % FIRST.length]} ${SECOND[Math.floor(s / 7) % SECOND.length]}`;
}

const MAX_EVENTS = 400, MAX_HISTORY = 720;

export class Chronicle {
  constructor(W) {
    this.W = W;
    this.name = colonyName(W.seed);
    this.age = 0;               // s de juego desde la fundación (partida)
    this.events = [];           // { t, day, hour, text, kind }
    this.history = [];          // [t, obreras, cría, despensa]
    this.lives = [];            // vidas terminadas de la jugadora
    this.totals = { born: 0, eggs: 0, deaths: {}, peak: 0 };
    this.sampleT = 0;
  }

  stamp() {
    const Wx = this.W.weather;
    return { t: Math.round(this.age), day: Wx ? Wx.day : 1, hour: Wx ? Wx.hourText : '' };
  }

  add(text, kind = 'info') {
    this.events.push({ ...this.stamp(), text, kind });
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
  }

  death(cause, who = 'worker') {
    this.totals.deaths[cause] = (this.totals.deaths[cause] || 0) + 1;
  }

  update(dt) {
    this.age += dt;
    this.sampleT -= dt;
    if (this.sampleT <= 0) {
      this.sampleT = 60;
      const s = this.W.colony.stats || {};
      const w = s.workers || 0;
      this.history.push([Math.round(this.age), w, (s.eggs || 0) + (s.larvae || 0) + (s.pupae || 0), +(s.stored || 0).toFixed(1)]);
      if (this.history.length > MAX_HISTORY) this.history.splice(0, this.history.length - MAX_HISTORY);
      if (w > this.totals.peak) {
        const prev = this.totals.peak;
        this.totals.peak = w;
        if (prev > 0 && Math.floor(w / 10) > Math.floor(prev / 10)) this.add(`La colonia alcanza ${Math.floor(w / 10) * 10} obreras por primera vez.`, 'milestone');
      }
    }
  }

  serialize() { return { name: this.name, age: Math.round(this.age), events: this.events, history: this.history, lives: this.lives, totals: this.totals }; }
  load(d) {
    if (!d) return;
    for (const k of ['name', 'age', 'events', 'history', 'lives', 'totals']) if (d[k] != null) this[k] = d[k];
    this.totals.deaths = this.totals.deaths || {};
  }
}

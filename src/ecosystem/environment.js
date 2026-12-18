// Ambiente del suelo: temperatura, humedad y tipo de superficie.
//
// Base real (general, [Unverified] sin bibliografía consultada): en el suelo la
// temperatura oscila menos con la profundidad y la humedad tiende a aumentar;
// las raíces y la materia en descomposición mantienen zonas más húmedas; el
// desarrollo de la cría de los insectos se acelera con la temperatura dentro de un rango.
// Simplificación: campos analíticos + ruido.
// Desde 0.5: el exterior toma temperatura y humedad del sistema ambiental (weather.js) y la
// oscilación diaria llega al nido amortiguada con la profundidad (≈ e^(−profundidad/30 mm)).

export class Environment {
  constructor(world) {
    this.world = world;
    this.N = world.grid.noise;
    this.layout = world.layout;
  }

  // °C
  temperature(p) {
    const S = this.world.surface, Wx = this.world.weather;
    if (S && Wx) {
      const dd = S.height(p.x, p.z) - p.y; // profundidad bajo el suelo local
      if (dd < 0.5) {
        // al aire libre: cerca del suelo soleado hace más calor que en lo alto de una brizna
        const above = Math.max(0, -dd);
        return Wx.airTemp() + (Wx.surfaceTemp() - Wx.airTemp()) * Math.exp(-above / 8) + this.N.noise(p.x * 0.03, 3, p.z * 0.03) * 0.6;
      }
    }
    const depth = Math.max(0, -p.y);
    let t = 25.5 - Math.min(1, depth / 75) * 8.5; // de ~25,5 °C cerca de la superficie a ~17 °C abajo
    t += this.N.noise(p.x * 0.04 + 11, p.y * 0.04, p.z * 0.04) * 0.8;
    // la masa de cría y obreras calienta un poco sus cámaras (simplificación)
    for (const c of this.layout.chambers) {
      if (c.type !== 'brood' && c.type !== 'queen') continue;
      const d = Math.hypot(p.x - c.center.x, (p.y - c.center.y) * 1.5, p.z - c.center.z);
      t += 1.2 * Math.max(0, 1 - d / (c.rx + 8));
    }
    if (S && Wx) {
      const e = Math.exp(-Math.max(0, S.height(p.x, p.z) - p.y) / 30);
      t += (Wx.surfaceTemp() - 25.5) * e;
      // 0.8: la onda estacional penetra mucho más que la diaria: a estas profundidades llega casi entera
      const E = this.world.ecology; if (E) t += E.tempOffset * (1 - e);
    }
    return t;
  }

  // % de humedad relativa del aire en el poro
  humidity(p) {
    const S = this.world.surface, Wx = this.world.weather;
    if (S && Wx && S.isOutside(p)) {
      let h = Wx.airHumidity();
      for (const q of S.puddles) { const d = Math.hypot(p.x - q.x, p.z - q.z); h += 10 * Math.max(0, 1 - d / (q.R * 2)) * Math.min(1, q.fill * 2); }
      const m = S.groundMaterial(p.x, p.z);
      if (m === 'moss' || m === 'humus') h += 8;
      h += Wx.wet * 6 - Math.max(0, p.y - S.height(p.x, p.z)) * 0.08;
      return Math.max(20, Math.min(100, h));
    }
    const depth = Math.max(0, -p.y);
    let h = 58 + Math.min(1, depth / 70) * 36;
    if (this.world.ecology) h -= this.world.ecology.dryness * 14 * Math.exp(-depth / 40); // 0.8: sequía
    h += this.N.noise(p.x * 0.05, p.y * 0.05 + 7, p.z * 0.05) * 5;
    for (const r of this.layout.roots) {
      const d = segDist(p, r.a, r.b);
      h += 8 * Math.max(0, 1 - d / 6);
    }
    const md = this.layout.byId.midden;
    h += 9 * Math.max(0, 1 - Math.hypot(p.x - md.center.x, p.y - md.center.y, p.z - md.center.z) / (md.rx + 8));
    if (S && Wx) h += (Wx.airHumidity() - 58) * 0.5 * Math.exp(-Math.max(0, S.height(p.x, p.z) - p.y) / 15);
    return Math.max(25, Math.min(100, h));
  }

  // Tipo de superficie más cercana a p (para agarre, contacto antenal y sonido)
  surfaceMaterial(p) {
    const L = this.layout;
    const S = this.world.surface;
    if (S && S.isOutside(p)) return S.materialAt(p);
    for (const st of L.stones) {
      const d = Math.hypot(p.x - st.c.x, (p.y - st.c.y) * 1.25, p.z - st.c.z);
      if (d < st.r * 1.3 + 1.0) return 'stone';
    }
    for (const r of L.roots) if (segDist(p, r.a, r.b) < r.r + 1.1) return 'root';
    if (L.plug) {
      const pl = L.plug;
      if (Math.hypot(p.x - pl.c.x, (p.y - pl.c.y) * 1.3, p.z - pl.c.z) < pl.r + 1.2) return 'plug';
    }
    return this.humidity(p) > 85 ? 'damp' : 'soil';
  }

  // Agarre: la piedra lisa no sostiene a la hormiga boca abajo (real: la adhesión de
  // uñas y arolios depende de la rugosidad; aquí, regla binaria simplificada).
  gripFailure(p, up) {
    if (up.y > -0.5) return null;
    const m = this.surfaceMaterial(p);
    if (m === 'stone') return 'La piedra es demasiado lisa para sostenerte boca abajo';
    // 0.5: la cara inferior de un pétalo o de una hoja mojada no da agarre boca abajo (simplificación)
    if (m === 'petal' || (m === 'leaf' && this.world.weather && this.world.weather.wet > 0.5)) return m === 'petal' ? 'El pétalo es demasiado liso para sostenerte boca abajo' : 'La hoja mojada resbala';
    return null;
  }

  // Multiplicador de velocidad de desarrollo de la cría según la temperatura
  broodRate(p) {
    const t = this.temperature(p);
    return Math.max(0.35, Math.min(1.35, (t - 12) / 10));
  }
}

export const MATERIAL_NAMES = { stone: 'piedra lisa', root: 'raíz', plug: 'tapón de tierra', damp: 'tierra húmeda', soil: 'tierra',
  sand: 'tierra excavada', humus: 'mantillo en descomposición', mud: 'barro', bark: 'corteza de rama', leaf: 'hoja caída', grass: 'brizna de hierba',
  moss: 'musgo húmedo', fungus: 'hongo', petal: 'pétalo', stem: 'tallo', fruit: 'fruto podrido' };

function segDist(p, a, b) {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const qx = p.x - a.x, qy = p.y - a.y, qz = p.z - a.z;
  const bb = bx * bx + by * by + bz * bz;
  const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / bb));
  return Math.hypot(qx - bx * t, qy - by * t, qz - bz * t);
}

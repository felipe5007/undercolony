# Auditoría técnica de UNDERCOLONY 0.8.0 → 0.8.1

Fecha: 2026-12-16. Entorno de pruebas: Chrome sin interfaz (playwright-core) con renderizado por software (SwiftShader), sin GPU real, sin pantalla, sin sonido audible y sin mando. Las cifras de tiempo de fotograma con renderizado **no** representan una tarjeta gráfica real.

El juego **no** se declara completamente funcional: hay aspectos que no se pudieron comprobar (lista al final) y problemas de equilibrio abiertos.

## 1. Cambios realizados
Ver `CHANGELOG.md`, entrada 0.8.1. Resumen: limpieza del estado de tarea al interrumpirla (IA), nueva medida de hambruna, robustez de la navegación en bocas de túnel con plazo por trayecto, liberación de memoria de la GPU, comprobación de WebGL 2 y de fallos de carga, sombras sin API obsoleta, protección de la cámara, B sin excavar tras colocar, HUD sin reescrituras por fotograma y aviso de guardado fallido.

## 2. Errores corregidos (con la evidencia que los mostró)
| Error | Cómo se detectó | Resultado tras corregir |
|---|---|---|
| Obreras heridas durante una alarma corrían en línea recta hasta el borde del prado y quedaban «huyendo» >200 s | `audit81-huidas.mjs`: 4 obreras en huida de 104–215 s, dos en la esquina (127, 0, 127) | Misma prueba: 0–1 huidas, la más larga 8 s |
| Hambruna = 1 con la despensa llena (bloqueaba cámaras nuevas) | `audit81-forrajeo-estacion.mjs`: `famine 1` con 15–24 de reservas | `famine 0` con reservas; sube sólo con despensa vacía o hambre media alta |
| Atasco indefinido en la boca de un túnel (cámara de cría 1 → despensa, semilla 11) | `audit81-boca-tunel.mjs`: 1 de 10 obreras sin llegar en 120 s; `audit81-hambre-diagnostico.mjs`: obreras «comiendo» 240–260 s sin avanzar | `audit81-trayectos.mjs` (4 semillas, 224 trayectos): llegan 224/224 (0.8.0: 222/224); tiempo medio igual (≈19–22 s) |
| Fuga de memoria GPU al crear colonias | `audit81-memoria-rendimiento.mjs`: geometrías 54→69→88→113 y texturas 5→7→9→11 en 4 colonias | Texturas fijas en 3; geometrías 38–52 sin tendencia; montón JS estable 180–260 MB en 8 colonias |
| Pantalla «Cargando…» sin explicación sin WebGL 2 | `audit81-sin-webgl2.mjs` (WebGL anulado) | Mensaje explicativo |
| Aviso de `PCFSoftShadowMap` obsoleto | Consola de Chrome | Ya no aparece |
| B colocaba la bolita y empezaba a excavar con la misma pulsación | `audit81-controles-camara.mjs` («Excavando… 1 %» tras colocar) | Ya no ocurre |
| `loc`/`gen` del HUD reescritos en cada fotograma | MutationObserver: 60 mutaciones en 60 fotogramas | Sólo al cambiar |

## 3. Pruebas efectivamente ejecutadas
- Sintaxis de todos los módulos (`node --check`) y ESLint con reglas de errores: 0 errores (24 avisos de variables sin usar, sin efecto).
- Carga de la página y arranque en ≈3,5–4 s, sin errores de JavaScript.
- Controles con teclado y ratón reales simulados (W A S D, Mayús, ratón, V, Q, Z, T, N, Tab, J, E, B, H, C, M, G, Espacio, P y reanudar): todas responden; 3.549 fotogramas sin cámara dentro del terreno ni valores no numéricos; el único salto de cámara es el encuadre inicial.
- Invariantes durante 12 h de juego (semilla 11, 40→73 obreras): ninguna hormiga ni objeto con posición no numérica o dentro de la roca; sin obreras inmóviles 30 s salvo huidas (antes de la corrección).
- Guardar y cargar a mitad de partida: obreras, objetos, excavaciones, día y hora idénticos; partida de 97–103 KB; sigue corriendo tras cargar.
- Rendimiento de la simulación sin renderizar (CPU del contenedor): 1,2 ms/paso con 6 hormigas, 2,4 ms con 41 y 4,5 ms con 121 (IA 0,2 / 1,4 / 3,4 ms).
- Regresiones de versiones anteriores: `v5h`, `v6b`, `v7b`, `v7e` y `v8a` pasan sin errores con 0.8.1.
- Simulación libre de 3 días de juego (`v8b`, semilla 11, 40 obreras), una ejecución por versión. Muertes por inanición al llegar al día 4 a las 07:12: 0.8.0 = 55; 0.8.1 = 16. Población final: 0.8.0 = 22 (día 4, 01:12); 0.8.1 = 33. Son ejecuciones únicas con azar no reproducible: indican tendencia, no una medida estadística.

## 4. Limitaciones de validación
- Sin GPU real: no se midió la tasa de fotogramas real ni el comportamiento de sombras, niebla o transparencias en tarjetas concretas. Con 120 hormigas hay ≈1.130 llamadas de dibujo y ≈1,2 millones de triángulos por fotograma; en equipos modestos podría ir lento [Inference].
- Sin juego humano: no se valoraron sensación de control, mareo en techos, legibilidad del HUD ni dificultad.
- Sin audio audible ni bloqueo de puntero real (el navegador sin interfaz no lo concede); el ratón se probó por arrastre.
- Sólo Chrome (Chromium) en Linux. Firefox, Safari, móviles y pantallas táctiles no se probaron.
- La migración de partidas 0.7 → 0.8 (`v8d`) no se repitió (no había servidor de la 0.7); el formato de guardado no cambió en 0.8.1.
- Las simulaciones usan `Math.random`, así que cada ejecución es distinta.

## 5. Estado de las funcionalidades
**Implementadas y comprobadas en esta auditoría:** generación del nido y del prado, locomoción adherida a superficies, cámara en 1.ª y 3.ª persona, acciones de la jugadora (tomar, soltar, comer, antenar, excavar, construir, reposar, vista química, rastro, reclutamiento, alarma), seguir a otras hormigas, paneles de colonia y crónica, IA de obreras con tareas, ciclo de cría y población, ecosistema exterior y director ecológico (estaciones, sequía, recursos, rival, invasión, barro, pisada, riego), obras de la colonia, guardado y carga.

**Parcialmente implementadas:** navegación de la IA (llega, pero algunos trayectos superan 60–100 s); equilibrio de la economía (ver pendientes); agua (lámina plana, sin corrientes); colonia rival (sin interior); impostores de hormigas lejanas sin patas animadas; cuerpo rígido que roza paredes en rincones.

**Pendientes (no implementadas):** las de `PENDIENTES.md` (tándem, hongos, machos y reinas aladas, opciones de control, varias ranuras de guardado, etc.).

**Defectuosas que siguen abiertas:**
- **Hambre en verano:** en la simulación libre la despensa se vacía en verano y la colonia baja de ≈73 a ≈33 obreras en un día, con alimento disponible fuera. La corrección de la IA redujo mucho las muertes, pero no lo resuelve. Causa no aislada: posibles factores son el ritmo de forrajeo, la distancia de los recursos (muchas semillas a más de 100 mm de la boca no se recogen) y que, ahora que la hambruna se mide bien, la colonia dedica muchas obreras a obras (hasta 29 de 71 sacando tierra en una prueba) [Inference].
- Con la jugadora colocando una bolita en un paso, la colonia lo trata como derrumbe y crea una obra de reparación (comportamiento ya documentado).

## 6. Recomendaciones para la siguiente versión
1. Equilibrio de verano: medir por separado forrajeo, consumo y obras con varias semillas y repeticiones; limitar la fracción de obreras en obras según las reservas.
2. Rendimiento gráfico: instanciar las piezas del modelo de hormiga o bajar la distancia de impostor; reducir los triángulos del terreno lejano; medir en una GPU real.
3. Navegación: puntos de paso en paredes de pozos y bocas de túnel (pendiente 1), y reutilizar `audit81-trayectos.mjs` como prueba de regresión.
4. Semillas aleatorias reproducibles en la simulación (sustituir `Math.random` por el generador con semilla) para poder comparar versiones con fiabilidad.
5. Prueba humana en navegadores distintos y en un equipo modesto antes de añadir sistemas nuevos.

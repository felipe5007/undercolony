# Errores conocidos y limitaciones (0.8.1)

## Auditoría 0.8.1
Detalle de pruebas, correcciones y límites en `AUDITORIA_0.8.1.md`. Abiertos tras la auditoría:
- **Hambre en verano:** en una simulación libre de 3 días (semilla 11, 40 obreras) la despensa se vacía en verano y la colonia baja de ≈73 a ≈33 obreras, con alimento todavía en el prado. Las muertes por inanición bajaron de 55 a 16 respecto de la 0.8.0 (una ejecución de cada una), pero el equilibrio no está resuelto. Causa no aislada [Inference: ritmo de forrajeo, recursos lejanos de la boca y muchas obreras dedicadas a obras].
- Las semillas a más de unos 100 mm de la boca casi nunca se recogen y se acumulan hasta pudrirse.
- Con 120 hormigas cerca de la cámara se emiten ≈1.130 llamadas de dibujo y ≈1,2 millones de triángulos por fotograma (medido con SwiftShader); no se midió en una GPU real.
- Algunos trayectos de la IA entre cámaras aún tardan 60–100 s, aunque en las pruebas todas las obreras llegaron.
- Las simulaciones usan `Math.random`: dos ejecuciones con la misma semilla dan resultados distintos.


## Qué se probó realmente
Todas las pruebas son automáticas, en Chrome sin interfaz con renderizado por software (SwiftShader). Ninguna persona real ha jugado la 0.8 todavía.

### Pruebas añadidas en 0.8.0 (ecosistema vivo)
Scripts `devtools/v8a.mjs` a `v8d.mjs`. Ninguno mostró errores de JavaScript.
- **Estaciones** (día 1, 3, 5 y 7 a las 13:00, semilla 7):

  | Estación | Aire | Nido a −50 mm | Semillas | Insectos | Plantas | Prob. de lluvia | Arañas objetivo |
  |---|---|---|---|---|---|---|---|
  | Primavera | 22,6 °C | 20,7 °C | ×1,0 | ×1,0 | ×1,15 | 0,50 | 2 |
  | Verano | 27,6 °C | 25,7 °C | ×1,2 | ×1,4 | ×1,0 | 0,28 | 3 |
  | Otoño | 20,1 °C | 18,2 °C | ×1,5 | ×0,75 | ×0,65 | 0,60 | 2 |
  | Invierno | 14,6 °C | 12,7 °C | ×0,3 | ×0,25 | ×0,2 | 0,45 | 1 |

- **Sequía forzada:** la humedad del suelo a 6 mm bajó de 0,39 a 0,15 y la del aire del nido a −10 mm de 64 % a 49 %. La probabilidad de lluvia bajó a 0,03 y la producción de semillas a ×0,6.
- **Riego:** activa lluvia 0,84 («riego»), baja la sequedad y llena la cámara real con 367 mm³ de agua.
- **Recursos:** aparecen un enjambre (7 insectos) y migas (11). Tras simular 30 min de intemperie, el insecto desapareció, se pudrieron 23–24 piezas y los dos recursos se agotaron.
- **Incursión** (6 saqueadoras): bajan por la boca hacia la despensa y nuestras obreras las atacan. En la última ejecución mataron a 3 y las saqueadoras robaron 4 piezas; en otra, 4 muertas y 2 robos. Sin la entrada a la despensa (primera versión) robaban 6 y nadie las atacaba.
- **Invasión:** aparecen 2 arañas invasoras y el ciempiés llega antes. Al terminar, las invasoras se van.
- **Barro en la boca:** cortó 2 pasos; las obreras los reabrieron en 3 min.
- **Pisada:** la sombra se ve antes del golpe. Aplastó a 3–7 animales, hundió 2 tramos de túnel somero, destruyó alimento y dejó la huella.
- **Inundación de la despensa (70 %):**
  - se pudrieron 8–22 piezas y quedaron como restos;
  - 2 nodos quedaron con agua profunda;
  - al retirarse el agua se pidió una despensa nueva más arriba (y −17 frente a −28).
- **Guardar y cargar:** contadores, colonia rival, estación, huella y recursos idénticos. Una partida de la 0.7 con un derrumbe se cargó en la 0.8 y se reparó en 60 s.
- **Simulación libre de 3 días de juego** (semilla 11, 40 obreras, sin forzar nada):
  - pasaron una sequía, plaga de hongos, enjambres, migas, dos incursiones, una invasión de arañas, varias inundaciones, barro en la boca, una pisada, un riego y el paso a verano;
  - la población subió a 78, bajó a 32 al final del día 3 y la despensa volvía a tener reservas (6);
  - antes de los ajustes de equilibrio, la misma simulación se extinguía en 1,5 días. Con la 0.7 publicada también se extinguía (ahogos y hambre).
- **Regresiones:** v5h, v6b, v7b y v7e pasan. La IA tardó 0,8–1,9 ms por paso con 40–78 obreras.

### Pruebas añadidas en 0.7.0 (arquitectura subterránea)
Scripts `devtools/v7a.mjs` a `v7e.mjs`. Ninguna mostró errores de JavaScript.
- **Suelo (semilla 11):** a 2 mm de profundidad, mantillo (dureza 0,24, permeabilidad 0,85); a 8–35 mm, arena limosa (dureza 0,33–0,46); a 60 mm, arcilla (dureza 0,66, estabilidad 0,98, permeabilidad 0,15). El factor de tiempo de excavación pasa de 0,84 a 1,34.
- **Construcción autónoma (semilla 11, 60 obreras, jugadora quieta):** a los 25–60 s la colonia abre una obra de cámara de cría (la cría no cabía). En una ejecución la primera cámara nueva se terminó a los 5 min de obra y la segunda a los 12; en otra, a los 9 y 11 min. Después se abrieron obras de reposo y de despensa. La IA tardó 1,3–2,0 ms por paso con 60–100 obreras.
- **Derrumbe forzado en un tramo de la antecámara (semilla 7, 30 obreras):** el paso quedó bloqueado y la ruta entre esos dos nodos desapareció. Se crearon 3 obras de reparación. En las dos últimas ejecuciones el paso se reabrió en 1–2 min; con ajustes anteriores tardaba varios minutos.
- **Inundación forzada (60 % de una cámara de cría):** se anegaron 4–8 nodos de la ruta. La cámara dejó de ofrecerse para la cría y el agua contó como agua para beber. El rescate varía mucho: a los 60 s seguían sumergidas entre 0 y 7 crías según la ejecución (en la mejor se contaron 20 rescates; en la última, 1). A los 3 min no quedaba ninguna sumergida, pero no se distinguió cuántas se rescataron y cuántas se ahogaron. El agua bajó despacio en arcilla: quedaban 128 mm³ a los 2 min.
- **Guardar y cargar a mitad de obra y tras un derrumbe:** se conservaron las excavaciones, el volumen, los pasos bloqueados, las obras (con su progreso) y el número de derrumbes. Tras cargar, las cámaras construidas siguen en el nido y en la navegación. Una cámara completada a la fuerza tenía una ruta de 23 nodos desde la entrada, antes y después de cargar.
- **Partida 0.6:** una partida guardada con la 0.6.0 se cargó en la 0.7 y corrió 60 s sin errores. Esa partida no tenía excavaciones, así que la repetición de excavaciones antiguas no se probó con un guardado 0.6 real.
- **Jugadora en una obra:** el aviso de B mostró «Arcilla · dura · húmeda · estable — obra de la colonia: excavar nueva cámara de cría (1)». Excavó 5 veces en el frente y la obra contó esas excavaciones. La crónica lo registró.
- **Bajo el agua:** con la jugadora en una despensa anegada aparece el aviso de ahogo y la lámina de agua se ve (captura revisada).
- **Regresiones:** v5f, v5h, v6b y v6f pasan sin errores.

### Pruebas añadidas en 0.6.0 (vida en la colonia)
- **Excavación:** la malla del nido se divide en 61–64 bloques; el mundo se genera en ~0,85 s. Un túnel de 18 excavaciones se rehízo en ~30 ms y se ve continuo desde la cámara y desde dentro (capturas revisadas). La jugadora excavó con B y recibió la bolita; colocar una bolita la pegó a la pared. El volumen del nido sube con lo excavado.
- **Persistencia:** guardar, recargar y «Continuar» restauró las operaciones de excavación, el volumen, la crónica, la vida nº 2, la fatiga, la experiencia y la longevidad de las obreras. Una partida guardada con la 0.5 se cargó en la 0.6 y siguió 30 s sin errores.
- **Muerte y continuidad:** el panel muestra 3 candidatas y la opción de esperar a una pupa; con 2 se continuó en esa obrera (vida nº 2, edad heredada); con 4 se esperó y se emergió de una pupa. La jugadora murió de vejez al superar su longevidad. Sin obreras ni pupas aparece «La colonia se ha extinguido».
- **Reposo:** con fatiga 0,8, 30 s de reposo en la cámara de reposo la bajaron a 0 y la energía subió a 1.
- **Carga:** recién emergida 9 mg, madura y descansada 20 mg; una semilla pesa 4 mg y la presa grande no se puede levantar.
- **Colonia con la jugadora quieta** (sin errores de JavaScript):
  - Semilla 7, 20 obreras, 900 s: de 20 a 24–28 obreras; murieron 2 larvas, 4 por el ciempiés, 2 por la araña, 2 de hambre y 1 de vejez.
  - Semilla 11, 20 obreras, 1.200 s (tras ajustar el metabolismo): de 20 a 40 obreras; despensa a 0 desde el minuto 14 y la puesta bajó al 28 % («pocas reservas»); murieron 3 de hambre, 1 por la araña y 1 de vejez. Antes del ajuste, la misma semilla subió a 33 y cayó a 23 con 13 muertes de hambre.
  - Semilla 11, 60 obreras, 600 s: el nido se abarrotó (ocupación 1,6–2,2), la puesta bajó al 20 % y las obreras excavaron 42 bolitas y sacaron 78 (antes de aumentar el tamaño de sus bocados).
- **Rendimiento** (CPU de pruebas): paso de simulación 1,2 ms con 20 obreras y 5,0 ms con 120. Un fotograma exterior: 252 llamadas de dibujo y 1,29 millones de triángulos.
- **Regresiones 0.5:** beber rocío, ordeñar pulgones, atrapar ácaros, morder arañas, charcos, lluvia y guardado pasan. El mordisco de una recién emergida quita menos (9 → 6,6 en 5 mordiscos), como se espera de su etapa.
- **No probado:** una persona jugando, GPU real, otros navegadores, partidas de varios días reales, excavación prolongada (cientos de operaciones) y su tamaño de guardado, obreras de la IA ampliando cámaras durante mucho tiempo.

### Pruebas añadidas en 0.5.0 (exterior)
- **Mundo:** se genera en ~1 s (3.859 primitivas de colisión, 3.407 hojas de pasto). Un fotograma exterior dibuja ~1,34 millones de triángulos en 185 llamadas, con sombras. Con SwiftShader tarda ~0,6 s; no hay medida en una GPU real.
- **Salir y volver:** la jugadora sale de la boca, cruza el cráter y camina por el prado. Capturas revisadas a mano: pasto, hongos, rocas, flores, hojas, cielo, sombras, amanecer, atardecer, noche, lluvia y la antecámara vista desde dentro.
- **Interacciones de la jugadora:** beber rocío (agua 0,30 → 0,70), ordeñar pulgones trepando al tallo (buche 0,4 → 1,0), atrapar un ácaro, morder una araña (vida 9 → 3 tras 5 mordiscos) y entrar en un charco (frena, quita salud y avisa).
- **Lluvia:** con lluvia máxima durante 1 min, el charco se llena, la química exterior se evapora ×7,5 y ninguna obrera quedó fuera.
- **Temperatura a mediodía:** suelo exterior 31,0 °C; antecámara 26,9; despensa 24,6; cámara de la reina 20,5. De noche la antecámara baja a 20,6.
- **Colonia con la jugadora quieta**, 600 s con 20 obreras, sin errores de JavaScript:
  - Semilla 7: de 21 a 29 obreras; 18 hallazgos fuera, 10 por rastro u olor, 13 reclutamientos, 1 robo de las rivales. Murieron 6 obreras por el ciempiés y 1 de hambre. La jugadora quieta murió de hambre a los 586 s.
  - Semilla 11: de 21 a 31 obreras; 13 hallazgos fuera, 3 por rastro, 10 reclutamientos, 2 robos, 12 golpes de lluvia. Murieron 2 obreras por el ciempiés y 2 de hambre. La despensa pasó de 5,0 a 0 al final.
  - En 300 s (semilla 7) se contaron mordeduras: ciempiés 21, rivales 4, araña 1. Ninguna obrera atascada. Ninguna huida duró más de 20 s (semilla 11, 400 s).
- **Rendimiento** (CPU de pruebas, por paso de simulación tras 1 min): 1,7 ms con 20 obreras (IA 0,6; química 0,64; ecosistema 0,2; clima 0,02) y 6,5 ms con 120 (IA 5,0; química 0,8). Memoria JS 206 MB y 316 MB.
- **Guardado:** tras 90 s, pausar, recargar y «Continuar» restauró obreras (22), criaturas (8), colonias de pulgones (4), hora (09:00), agua (0,42) y nivel de los charcos; la partida siguió 30 s sin errores.
- **No probado:** otros navegadores, una GPU real, una persona jugando, más de dos semillas en corridas largas, partidas de varios días de juego.

### Pruebas añadidas en 0.4.0 (lenguaje químico)
- **Rutas emergentes:** en 3 nidos (semillas 7, 11 y 23) se puso una presa grande en el túnel más alejado de la despensa (38–48 mm en línea recta, unos 72–78 mm de recorrido), con 20 obreras y sin otro alimento. Se simularon 300 s.
  - Con química: se cortaron y llevaron 26, 42 y 27 fragmentos. Sin rastro ni reclutamiento (intensidad 0), 21, 25 y 16.
  - Hallazgos por rastro u olor: 16, 32 y 11 con química, frente a 4, 7 y 3 sin ella.
  - El rastro aparece sobre la ruta a los 40–60 s, cubre el 96–100 % del recorrido y se refuerza con los viajes: la concentración media pasa de 0,8 a 7–13.
- **Olvido:** al retirar la presa, la concentración media del rastro en la ruta bajó de 13,4 a 8,0 en 180 s (semilla 23) y de 8,4 a 4,4 (semilla 7). Algunas obreras siguieron recorriendo la ruta abandonada mientras quedó señal.
- **Reclutamiento:** al emitir la señal en la despensa con 7 obreras cerca, 5 quedaron reclutadas y las que buscaban comida pasaron de 2 a 6 en 10 s.
- **Olor de nido** tras 300 s (semilla 7), de más a menos: reina 17,8; cría 4,9 y 1,3; reposo 1,5; despensa 0,44; basurero 0,18; antecámara 0,05. Es un gradiente utilizable para orientarse.
- **Controles de la jugadora:** C sube el reclutamiento donde estás, X sube el olor de nido y G añade trazos de rastro. El panel de química del menú aplica y recuerda los cambios, y el botón de restablecer funciona. El rastro y el olor de nido se guardan y se recuperan al recargar.
- **Coste:**
  - Simulación química: 0,03–0,05 ms por fotograma de media con 20 y 120 obreras. Un pase de cada campo cuesta entre 0,1 y 0,5 ms.
  - Reconstruir la vista sensorial cuesta unos 5,5 ms, 4 veces por segundo. Solo ocurre con el modo sensorial activo. Además se sube una textura de 0,7 MB a la GPU cada vez, sin medir en una GPU real.
- **Colonia con tu obrera quieta** (5, 20 y 120 obreras): no hubo errores ni obreras atascadas al final.
  - Tras añadir la huida de las heridas, no murió ninguna obrera por el ciempiés en 600 s con 20 obreras ni en 300 s con 5.
  - En 600 s con 20 obreras murió de hambre 1 obrera, y también tu obrera, que estaba quieta sin comer.
- **Regresiones:** pasan escalada (21 de 21), cámara (0 fotogramas dentro del terreno), interacciones, guardado, seguimiento con T y N, población y techos.

### Pruebas añadidas en 0.3.0 (colonia viva)
- **Colonia con la jugadora quieta**, simulación acelerada a 30 pasos por segundo:
  - Corridas: 600 s con 20 obreras (semillas 7, 11 y 23), 300 s con 5 obreras (semilla 9) y 300 s con 120 obreras (semilla 3).
  - La jugadora no se movió (0 mm). No hubo errores de JavaScript y no quedó ninguna obrera atascada al final.
  - En la corrida final de 600 s con 20 obreras (semilla 7):
    - 435 encuentros antenales, 36 trofalaxis y 3 intrusos (2 abatidos, 1 escapado; 3 obreras muertas por mordedura).
    - La población pasó de 20 a 30 obreras (el límite) y la despensa de 8,2 a 16,9.
    - Al final, la función de cada obrera según su historia: 13 nodrizas, 6 forrajeadoras, 6 de reserva, 1 guardiana, 1 limpiadora y 3 sin especializar.
  - Con 120 obreras (300 s): 1.665 encuentros, ninguna larva muerta, despensa de 50 a 62.
  - Con 5 obreras (semilla 9) murieron 3 larvas de hambre en 300 s (ver limitaciones).
- **Rendimiento**, medido con este mismo Chrome por software. Son cifras relativas, no de una GPU real.
  - Coste de la IA por fotograma: 0,45 ms con 20 obreras, 1,1 ms con 60 y 2,1–2,6 ms con 120. Sin los niveles de simulación, con 120 obreras: 4,0 ms.
  - Llamadas de dibujo en un fotograma con 120 obreras: 600–900 con ocultación e impostores, frente a 3.000–3.300 sin ellos. Con 20 obreras: 225 frente a 325.
- **Seguir a otra hormiga:**
  - T elige una, el panel aparece con sus estados y N cambia a la siguiente.
  - Con W pulsada, la jugadora no se mueve (0,000 mm).
  - En 20 s de seguimiento, el centro de la cámara quedó a 0,9 mm de la hormiga de media (máximo 1,4) y la cámara no entró en el terreno ninguna vez.
  - V en seguimiento oculta la cabeza de la seguida y la restaura después. T devuelve a tu obrera.
- **Población:** el deslizador a 60 crea 60 obreras y se recuerda tras recargar.
- **Guardado:** la energía, la alerta, la integridad, la historia de funciones, la población y los contadores se guardan y se restauran al recargar.
- **Intruso:** cerca de la jugadora aparece la acción «Morder al ciempiés» y E le quita vida. Muerde a la jugadora (aviso y bajada de salud). Se probó la feromona de alarma con depósito directo: 2 de 3 obreras cercanas pasaron a alarma en 2 s.
- **Navegación** (duración de los desplazamientos entre cámaras en 240 s, 20 obreras):
  - Mediana de 8–11 s y percentil 90 de 22–47 s según el nido.
  - La 0.2, medida igual con 14 obreras, daba una mediana de 9–13 s, un percentil 90 de 18–83 s y un máximo de 224 s.
- **Regresiones de 0.1/0.2:**
  - Escalada: 21 de 21 recorridos completados en 5 nidos, con 0 fotogramas de cámara dentro del terreno.
  - Siguen funcionando las interacciones E/F/Q/Tab, la pausa con guardado y carga, V y Esc, los techos de piedra y tierra (4 de 6 resbalones en piedra, 6 de 6 sujeciones en tierra), Q con una pulsación y la ausencia de vibraciones en el aire.
  - En la prueba en tiempo real de la tecla H no se contó ninguna obrera en alarma, pero la prueba directa sí la mostró (ver arriba). Es probable que el motivo sea el tiempo de espera de la prueba [Inference].

Pruebas automatizadas en Chrome sin interfaz con renderizado por software (SwiftShader), resolución 1280×720:
- La página carga sin errores de consola; el mundo se genera (~0,5 s).
- Caminar con W mueve a la jugadora; E toma y suelta; F come (baja hambre, llena buche); H dispara la alarma y al menos dos obreras cercanas pasaron a estado de alarma; Q muestra la nube de feromonas; Tab abre el panel de colonia.
- Pausa (P) guarda; al recargar aparece «Continuar la colonia» y la posición se restaura.
- 120 s de simulación acelerada: obreras repartidas entre todas las tareas, ninguna atascada al final, pupas que eclosionan como obreras nuevas.

### Pruebas añadidas en 0.2.0 (escalada, cuerpo y cámara)
Se hicieron en 5 nidos con semillas fijas (1234, 777, 42, 9, 5), con 22 recorridos y 6.568 fotogramas a 30 fps. Las teclas las pulsó un programa que imita a una persona (dirige la cámara hacia donde quiere ir y mantiene W). Ninguna persona real ha jugado esta versión todavía.
- Suelo → pared → techo de una cámara: se completó en los 5 nidos.
- Túneles empinados de abajo arriba: se subieron los 17 de 17, entre ellos un pozo de 72°.
- Cámara dentro del terreno: 0 fotogramas.
- Giro de inclinación de la cámara: como máximo 3,3° por fotograma (percentil 99), que es el límite de 100 °/s.
- Sacudida de la cámara (cambio brusco de dirección): como máximo 9,5° (percentil 99). Una parte se debe a cómo gira la cámara el programa de prueba.
- Orientación del cuerpo frente a la superficie: entre 4 y 11° de media por recorrido. Hubo picos de más de 100° durante instantes, en caídas y en rincones muy cerrados.
- Pies apoyados: de media quedan a 0,06–0,19 mm de la superficie.
- Cabeza y punta del gáster: tocan el sólido en un 0,8 % de las muestras (156 de 19.704), sobre todo en rincones cóncavos.
- Agarre: en 6 puntos bajo techos de piedra lisa, la hormiga resbaló en 4. En 6 puntos bajo techo de tierra se sostuvo en los 6.
- Percepción: no se perciben vibraciones con las patas en el aire. La tecla Q activa el modo sensorial con una pulsación corta; con él activo se dibujan pulsos e isotermas.
- Sin cambios respecto a antes: el guardado y la carga funcionan, y 300 s de colonia simulada no dejaron obreras atascadas.

### Pruebas añadidas en 0.1.1
- Conectividad: en 10 semillas distintas, todas las cámaras quedan unidas por aire con holgura suficiente para la hormiga, y el tapón cierra el acceso al exterior.
- V alterna primera y tercera persona (la cabeza se oculta en primera persona). Esc abre la pausa.
- En 600 fotogramas de tercera persona, la cámara no quedó dentro del terreno ni una vez.
- 300 s de simulación con 14 a 20 obreras: ningún fallo de navegación y ninguna obrera atascada al final.
- Recorrido automático por los ejes de los túneles con una dirección «ingenua» hacia cada punto: en 8 semillas fallan entre 0 y 3 de 14 recorridos. Fallan en pozos casi verticales que nacen del suelo de una cámara, donde hay que llegar a la pared y trepar. Una persona que maneja la cámara sí puede trepar, pero eso no lo comprobé con una persona real.

## No probado
- GPU real, Firefox, Safari, móviles y pantallas táctiles (no hay controles táctiles).
- Bloqueo del puntero dentro del visor de claude.ai (si el marco lo rechaza, se usa arrastrar con el ratón).
- Que el audio suene (las pruebas se ejecutaron silenciadas).
- Sesiones largas (más de unos minutos reales) y equilibrio de la economía de alimento.
- Rendimiento real en una GPU y en equipos modestos con 60–120 obreras (sólo se midió la CPU de la IA y el número de llamadas de dibujo).
- Que se lean bien en pantalla el panel de seguimiento y el impostor lejano.
- Si a una persona le resulta legible la vista química, con partículas, trazos y manchas a la vez.

## Limitaciones conocidas
- **Ecosistema (0.8):**
  - El equilibrio de la economía no está ajustado: la población sube y baja mucho (40 → 78 → 32 en 3 días). No se probaron colonias de 5 ni de 120, ni partidas de varias estaciones seguidas.
  - Las saqueadoras rivales usan un **avance asistido**: si no avanzan en 4 s por un pozo vertical, se adelantan un poco hacia el siguiente punto de la ruta. Si no logran salir en 150 s, se dan por escapadas y desaparecen.
  - La colonia rival no tiene interior; su población y sus reservas son números. Las incursiones roban alimento, no cría.
  - La pisada es del tamaño real de un zapato (unos 24 × 10 cm), así que cubre buena parte del prado. Es poco frecuente, pero si cae encima mata a la jugadora pese al aviso.
  - El riego reutiliza la lluvia del cielo en todo el prado, no sólo donde cae el chorro.
  - El barro en la boca y la tierra de una pisada son relleno de suelo normal; no se ve barro distinto.
  - Las arañas de una invasión se guardan como arañas normales; al cargar, la invasión termina.
  - La duración de cada estación (2 días de juego) es fija; no hay nieve ni helada visibles.
  - Las temperaturas y productividades de cada estación son valores elegidos, no mediciones.
- **Arquitectura (0.7):**
  - En una ejecución larga, justo después de cargar, no se encontró ruta desde la entrada a una cámara construida (0 nodos). La causa no está comprobada [Inference: probablemente un tramo bloqueado por un derrumbe que aún no se había reparado].
  - El frente de un túnel lo excava una sola obrera a la vez, así que el túnel avanza despacio; la cámara admite hasta 4 obreras.
  - Las obreras excavan desde unos 3,4 mm del punto (cabeza y mandíbulas); a veces lo hacen atascadas a la entrada del túnel.
  - Las cámaras nuevas son elipsoides sencillos y el túnel es recto. No hay pozos verticales nuevos.
  - Los derrumbes de techo ancho se representan con un hueco arriba y un montón abajo; no hay grietas ni avisos previos (arena que cae).
  - El agua es una lámina plana por cámara; no corre por los túneles ni se ve correr. La cantidad depende de la lluvia exterior y no del terreno alrededor de la boca.
  - Las obreras se ahogan tras unos 90 s bajo el agua. Las hormigas reales aguantan mucho más sumergidas [Unverified para esta especie]; es una simplificación para que la inundación tenga consecuencias.
  - Las paredes que pone la jugadora con bolitas también se tratan como paso cortado y las obreras las retiran.
  - Las raíces y piedras son sólo zonas que no se pueden excavar; no se ven distintas en la malla del túnel.
- Las patas de las obreras lejanas (a más de 30 mm de la cámara) se animan por fase y pueden deslizar.
- La cabeza o el gáster pueden atravesar un poco la pared en rincones muy cerrados (cuerpo rígido de una pieza).
- Los dos casos de piedra lisa en los que no hubo resbalón eran superficies poco inclinadas: la regla sólo actúa si la superficie apunta claramente hacia abajo.
- Las hormigas pueden solaparse entre sí y los objetos transportados pueden atravesar paredes.
- En techos la cámara gira para seguir a la hormiga y puede desorientar.
- Las obreras pueden atascarse en rincones estrechos o en salidas por el techo de una cámara. Tienen recuperación (giro aleatorio, recálculo, saltar el punto de paso, buscar pared) y abandonan la tarea tras varios intentos. Algunos trayectos aún tardan más de 40 s.
- Con muy pocas obreras (5) pueden morir larvas de hambre: no hay suficientes nodrizas libres. Es un resultado de la simulación, pero el equilibrio no está ajustado (no se volvió a medir en 0.6).
- El intruso es un ciempiés de segmentos rígidos que siguen el rastro de la cabeza. No muerde a la reina, no tiene animación de ataque y aparece en un punto de túnel, no desde una grieta visible.
- Mientras se observa a otra hormiga, tu obrera sigue expuesta (puede tener hambre o ser mordida).
- La separación entre hormigas y los encuentros recorren todas las hormigas (coste cuadrático). Con 120 obreras la IA cuesta unos 2–3 ms por fotograma en la CPU de pruebas.
- Las obreras lejanas (impostores) no mueven las patas.
- La vuelta al nido con comida usa el grafo de navegación (en lugar de integración de trayectoria): el rastro sigue ese camino.
- Los trazos de la vista sensorial reproducen el vaivén de la marcha y se ven en zigzag; con mucho tráfico se acumulan.
- La persistencia en el sustrato hace que una ruta abandonada tarde varios minutos en desaparecer del todo (con los valores por defecto).
- El reclutamiento y la alarma de la jugadora no distinguen destinatarias: afectan a todas las que las huelen.
- Con las presas en túneles alejados, las obreras pasan más tiempo fuera y se cruzan más con el ciempiés.
- La memoria espacial de las obreras y el intruso activo no se guardan. Al cargar, la memoria empieza vacía y el intruso desaparece.
- Al cargar una partida, las obreras reinician su tarea; no se guardan la alarma ni el olor de alimento (sí el rastro).
- En primera persona, al trepar a techos la vista gira con la hormiga (limitado a 100 °/s) y aun así puede marear; no hay opción para suavizarlo todavía.
- Los valores de temperatura y humedad son modelos simples, no mediciones (desde 0.5 hay ciclo diario).
- La materia orgánica no tiene colisión: la hormiga la atraviesa.
- **Exterior (0.5):**
  - La colisión del pasto no sigue el balanceo visual: la hoja se mece, pero se camina sobre su posición en reposo.
  - Las hojas de pasto son más gruesas que las reales (0,35 mm) para que la colisión sea estable.
  - La lluvia y el viento son iguales en todo el prado (sin abrigo bajo hojas o rocas).
  - Las obreras de la IA no tienen barra de agua; sólo la jugadora.
  - Hay más muertes por el ciempiés que en 0.4, porque las obreras pasan más por la antecámara y los túneles de salida [Inference].
  - Las hormigas rivales desaparecen al llegar a su nido (no hay nido rival interior).
  - Los restos que quedan fuera no se recogen al basurero.
  - Con la población creciendo, la despensa puede vaciarse al final de un día (semilla 11).
  - Fuera de los límites (±127 mm) hay una barrera invisible y un aviso; el horizonte más lejano es sólo decorado.
  - Las arañas no tejen telas; las orugas no comen hojas visiblemente; los escarabajos no interactúan con las hormigas salvo por choque.
  - Con el sol bajo, las sombras sólo cubren unos 9 cm alrededor de la cámara.
- **Vida en la colonia (0.6):**
  - La IA de las obreras no conoce los túneles que excava la jugadora (no están en su grafo de navegación): puede entrar por casualidad, pero no los usa para ir a ningún sitio.
  - Las obreras amplían cámaras con bocados en la pared a la altura del suelo; con el tiempo las paredes quedan con huecos irregulares. No excavan túneles ni cámaras nuevas.
  - Los granos y restos decorativos que estaban en la zona excavada desaparecen; no aparecen granos nuevos en las paredes recién excavadas (sólo un tono más claro).
  - Las bolitas de tierra son mayores que las reales y una bolita colocada no conserva el volumen excavado.
  - Sólo se excava dentro de la rejilla del nido (±59 mm y bajo el suelo próximo); el prado exterior no se excava.
  - La economía de alimento puede dejar la despensa a cero cuando la colonia crece: la puesta baja y algunas obreras mueren de hambre. Es una consecuencia de la simulación, pero el equilibrio no está ajustado.
  - Las obreras de la IA no tienen fatiga ni barra de agua; la jugadora sí.
  - Con 60 o más obreras al empezar, la cría inicial hace que la población supere la capacidad del nido durante muchos minutos.
  - Tras una muerte, el panel espera tu elección; si no eliges en 90 s se continúa con la primera candidata.
  - La crónica guarda los últimos 400 acontecimientos y 720 muestras de población (12 h de juego real).
  - El nombre de la colonia se genera a partir de la semilla.


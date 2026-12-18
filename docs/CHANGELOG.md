# Registro de cambios

## 0.8.1 — 2026-12-16 — Auditoría técnica y correcciones
Versión de mantenimiento: no añade sistemas ni cambia la dirección creativa. Se conserva todo lo de 0.1–0.8. Informe completo en `docs/AUDITORIA_0.8.1.md`. Cambian `main.js`, `index.html`, `engine.js`, `cameraRig.js`, `antAgent.js`, `colony.js`, `items.js`, `creatures.js`, `ecosystem.js`, `player.js` y `hud.js`.
- **Obreras heridas que huían para siempre (IA):** si una obrera recibía una mordedura mientras respondía a una alarma, conservaba el estado de alarma de la tarea interrumpida y corría en línea recta, sin seguir su ruta, hasta el borde del prado. Allí se quedaba «huyendo» minutos (se midieron más de 200 s) y no volvía a responder a alarmas ni a encuentros. Lo mismo podía pasar con el modo de orientación por olor al interrumpir una búsqueda. Ahora, al sustituir una tarea a medias (herida, alarma, lluvia, agua), se limpia ese estado pasajero.
- **Hambruna mal medida:** el indicador de hambre colectiva salía del estímulo de forrajeo, que sube con el alimento suelto, también el del prado. Con comida tirada fuera la colonia figuraba hambrienta aunque la despensa estuviera llena, y no empezaba cámaras nuevas. Con la despensa vacía y nada suelto apenas contaba. Ahora se calcula con las reservas de la despensa y el hambre media de las obreras.
- **Atascos en la boca de un túnel:** una obrera podía dar por alcanzada la boca de un túnel desde la pared de debajo y quedarse rozándola. Cada recuperación recalculaba la ruta y reiniciaba el control de progreso, así que el atasco podía durar minutos (por ejemplo, yendo a comer). Ahora:
  - con una ruta de puntos de paso en curso no se recalcula al detectar el atasco;
  - la primera recuperación de un tramo vuelve al punto anterior y exige alcanzarlo de verdad;
  - los fallos se cuentan por destino;
  - cada trayecto entre cámaras tiene un plazo (30 s + 7 s por punto de paso); al agotarlo la obrera se reorienta por el olor del nido y reintenta, como ya hacía al perderse.
- **Fuga de memoria de la GPU:** cada colonia nueva dejaba sin liberar unas 15–25 geometrías y 2 texturas, y cada bolita de tierra, insecto, miga, fruto o colémbolo retirado dejaba sus geometrías o materiales propios. Ahora se liberan al retirar el objeto y al cambiar de mundo.
- **Compatibilidad:** sin WebGL 2 (Three.js r187 lo necesita) la pantalla se quedaba en «Cargando…» porque el error saltaba antes de la comprobación. Ahora una comprobación previa lo explica, y también se informa si falla la descarga de un módulo.
- **Sombras:** se usa `PCFShadowMap` en lugar de `PCFSoftShadowMap`, obsoleto en r187. Chrome ya avisaba de que lo sustituía por el primero.
- **Cámara:** si la referencia de la cámara quedaba paralela a «arriba» tras un giro brusco de superficie, se normalizaba un vector nulo. Ahora se recupera desde el avance de la hormiga. No se llegó a reproducir el fallo en las pruebas: es una protección.
- **Controles:** la misma pulsación de B que coloca una bolita ya no empieza a excavar si se mantiene.
- **Interfaz:** el lugar y la línea de colonia del HUD se reescribían en cada fotograma; ahora sólo cuando cambian. Si el guardado automático falla (almacenamiento lleno o bloqueado), el menú de pausa lo dice en lugar de mostrar la hora del último guardado.
- **Pruebas:** scripts nuevos `devtools/audit81-*.mjs` (memoria, invariantes, controles, cámara, rendimiento, navegación, diagnóstico de hambre, compatibilidad).

## 0.8.0 — 2026-12-16 — V0.8 «The Living Ecosystem»
Se conserva todo lo de 0.1–0.7. Módulo nuevo: `src/ecosystem/ecology.js` (director ecológico). Cambian `weather.js`, `environment.js`, `ecosystem.js`, `creatures.js`, `soil.js`, `structuralEvents.js`, `architecture.js`, `navGraph.js`, `antAgent.js`, `items.js`, `hud.js` y `main.js`.
No hay misiones. Cada acontecimiento sale del estado del mundo (estación, días sin lluvia, lluvia acumulada, hambre de la colonia rival, presas fuera) y actúa sobre los sistemas que ya existían, así que sus efectos se encadenan.
- **Estaciones:** primavera, verano, otoño e invierno, de 2 días de juego cada una (40 min reales), con transición suave. Cambian:
  - la temperatura del aire y la del nido (la onda estacional llega casi entera a las cámaras; la diaria, no);
  - la probabilidad de lluvia;
  - la producción de semillas, insectos y néctar, y la melaza de los pulgones;
  - el número de arañas, escarabajos y orugas;
  - el crecimiento de la colonia rival.
  Con frío (< 9 °C) las obreras no salen a forrajear, y la reina pone menos porque su cámara se enfría. Así el invierno se vive de las reservas.
- **Sequía:** más probable en verano y tras muchas horas sin lluvia. Seca el suelo y el aire del nido, vacía charcos, quita rocío, reduce el néctar, la melaza y las semillas, y hace el suelo más duro y menos cohesivo. Termina cuando por fin llueve o pasa su duración.
- **Escasez de alimento:** sale de la estación, la sequía y las plagas (un hongo pudre las semillas del prado con humedad alta en otoño o primavera). La crónica avisa cuando el alimento escasea y cuando vuelve.
- **Recursos que aparecen y desaparecen:** insectos muertos tras un enjambre, bayas caídas, semillas que suelta una planta madura y migas de pan. Todo el alimento que queda a la intemperie se pudre o se seca (más deprisa con calor y humedad) y acaba desapareciendo. Los escarabajos compiten por él.
- **Colonia rival con vida propia:** tiene población y reservas. Crece con lo que recolecta y lo que roba, y pierde las obreras que matáis. Puede extinguirse, y otra reina puede volver a fundar en su nido. Si es grande y está hambrienta, lanza **incursiones**: una columna baja por nuestra boca hasta la despensa, roba alimento y lo lleva a su nido. Dejan alarma a su paso y las obreras defienden.
- **Invasión de depredadores:** cuando hay muchas obreras fuera y la estación lo favorece, se instalan arañas cazadoras cerca de la boca y un ciempiés busca entrada al nido antes de lo normal. Se dispersan al cabo de un rato.
- **Obstáculos naturales:** la lluvia intensa acumulada arrastra barro y tapa el pozo de entrada. El paso queda bloqueado y las obreras lo reabren como cualquier reparación.
- **Alteraciones humanas:**
  - **Pisada:** una sombra enorme avisa unos segundos antes. La suela aplasta a lo que esté en la superficie (también a la jugadora), destroza alimento, hunde los túneles poco profundos que quedan debajo y deja una huella un día.
  - **Riego:** un chaparrón local que empapa el suelo, llena charcos y puede inundar el nido.
  - **Migas de pan:** un recurso grande y repentino.
- **Consecuencias encadenadas de las inundaciones:**
  - El agua profunda corta el paso en la navegación.
  - Lo almacenado que queda bajo el agua se pudre y se convierte en restos que hay que sacar.
  - Las nodrizas trasladan la cría.
  - Las cámaras anegadas dejan de contar como espacio, así que la colonia planea otras.
  - Cuando el agua se retira de una despensa o una cámara de cría inundada, las obreras empiezan a excavar una nueva **más arriba**.
- **Interfaz:**
  - El panel de clima muestra la estación y si hay sequía o escasez.
  - El panel de la colonia (Tab) tiene una sección «Ecosistema»: estación, sequedad, vigor de las plantas, alimento disponible, acontecimientos activos, colonia rival, incursiones y robos, criaturas, pisadas, riegos, sequías, plagas y reservas podridas.
  - Todos los acontecimientos quedan en la crónica (J).
- **Equilibrio y correcciones (afectan a lo anterior):** en una simulación libre de 2 días de juego, la 0.7 publicada (semilla 11, 40 obreras) acababa extinguida: 29 obreras ahogadas y 42 muertas de hambre. Cambios:
  - Las obreras sumergidas salen a una cámara seca, salvo las que rescatan cría.
  - El ahogo tarda unos 4 min (antes 90 s).
  - Las obreras adultas gastan menos alimento (hambre llena en 720 s, antes 420).
  - Con el hambre al límite aguantan unos 8 min con menos actividad (antes 1 min).
  - Con hambre en la colonia se aplazan las cámaras nuevas (las reparaciones no) y las obreras hambrientas tienden más a forrajear.
  - El reposo usa otra cámara si la de reposo está anegada.
- **Persistencia:** se guardan la sequía, la plaga, los recursos activos, la colonia rival, los contadores, las huellas y las esperas entre acontecimientos. La estación sale del día guardado. Las partidas de 0.7 se cargan.

## 0.7.0 — 2026-12-16 — V0.7 «Underground Architecture»
Se conserva todo lo de 0.1–0.6. Módulos nuevos: `src/world/soil.js` (propiedades del suelo), `src/world/structuralEvents.js` (derrumbes e inundaciones) y `src/colony/architecture.js` (obras de la colonia). Cambian `navGraph.js` (navegación dinámica), `excavation.js`, `antAgent.js`, `colony.js`, `player.js`, `hud.js` y `main.js`.
- **Suelo con propiedades (simplificadas):** tres capas según la profundidad y el ruido del terreno: mantillo (blando, muy permeable), arena limosa y arcilla (dura, poco permeable, muy estable). Cada punto tiene dureza, humedad, estabilidad, permeabilidad y presencia de raíces o piedras. La lluvia empapa el suelo desde arriba (más rápido en suelos permeables) y luego se seca despacio.
  - La dureza y la humedad cambian el tiempo de excavación (de la jugadora y de la IA). El suelo empapado se excava algo peor (barro).
  - La estabilidad sube con la arcilla, con humedad moderada (cohesión) y con raíces; baja con el suelo seco y suelto o empapado.
  - Al excavar con B, el aviso dice qué suelo tienes delante (p. ej. «Arcilla · dura · húmeda · estable · raíces cerca»).
- **Hormiguero dinámico:**
  - **Obras de la colonia según las necesidades colectivas:** cada 15 s la colonia valora si falta espacio para la cría, para el alimento almacenado o para las obreras (ocupación). Si falta, elige un sitio junto a una cámara existente, en tierra excavable y lo más estable posible (la cría prefiere zonas templadas), y abre una obra: un túnel desde la pared de la cámara madre y una cámara nueva (de cría, despensa o reposo). Como mucho 1 obra a la vez (2 con más de 60 obreras) y 8 cámaras nuevas en total.
  - **Las obreras construyen solas:** excavan el frente del túnel y luego la cámara desde lo ya abierto; dejan la tierra suelta junto a la obra si hay poca, y otras obreras la sacan al cráter (reparto del trabajo). Al terminar, la cámara nueva entra en el nido con su nombre, se usa para cría, despensa o reposo y queda en la crónica.
  - **Retirar obstáculos y reparar:** cuando un paso queda cortado (derrumbe o bolitas que coloca la jugadora), se crea una obra de reparación y las obreras cercanas acuden (estímulo local), sacan los escombros y reabren el paso. La tierra de un derrumbe siempre se puede retirar, aunque haya piedras cerca.
  - **Trasladar larvas y alimento:** las nodrizas reparten huevos y larvas a las cámaras de cría nuevas cuando una está mucho más llena; la comida va a la despensa no anegada más cercana; la cría y el alimento que quedan bajo el agua se rescatan.
- **Navegación y colisiones dinámicas:** la colisión ya era el propio campo de distancia, que cambia al excavar. Ahora además el grafo de navegación gana nodos en lo excavado, marca como bloqueados los tramos que se cierran (y los vuelve a abrir), hace más caros los tramos anegados y añade las cámaras nuevas. Las rutas de las obreras se recalculan con ese grafo.
- **Derrumbes:** el riesgo depende de lo reciente que es la excavación, de la anchura del techo y de la estabilidad del suelo; con el suelo empapado también fallan tramos antiguos. En un túnel estrecho la tierra corta el paso; en un hueco ancho cae parte del techo (la bóveda sube) y forma un montón. Hiere a quien pilla debajo (también a la jugadora), deja tierra suelta y queda en la crónica.
- **Inundaciones:** con lluvia fuerte entra agua por la boca y baja a la cámara más profunda alcanzable que no esté llena; se drena por el suelo según su permeabilidad. El agua se ve (lámina en la cámara), anega nodos de la ruta, estropea poco a poco el alimento, ahoga huevos y larvas que pasen 90 s sumergidos y daña a las obreras que se quedan dentro. Las cámaras anegadas no se usan como despensa ni cría mientras dure.
- **La jugadora participa:** lo que excava con B junto a una obra cuenta para ella (el aviso lo indica: «obra de la colonia: …») y da experiencia de construcción extra. Puede ver a las demás construir siguiendo a una constructora (T) o desde el panel de la colonia.
- **Interfaz:** panel de la colonia (Tab) con cámaras construidas, obras en curso y su progreso, derrumbes, pasos reabiertos, inundaciones, cámaras anegadas, cría rescatada o trasladada y empapamiento del suelo. Tareas nuevas de la IA: «Excavando una obra de la colonia» y «Reabriendo un paso derrumbado».
- **Persistencia:** se guardan el estado del suelo, el agua de cada cámara, los contadores de derrumbes e inundaciones, las cámaras construidas, las obras en curso y la antigüedad de cada excavación. Los pasos cortados se recalculan al cargar. Las partidas de 0.6 se cargan.

## 0.6.0 — 2026-12-15 — V0.6 «A Life Within the Colony»
Se conserva todo lo de 0.1–0.5. Módulos nuevos: `src/colony/lifecycle.js` (edad, etapas, longevidad, experiencia, capacidad de carga), `src/colony/chronicle.js` (crónica) y `src/world/excavation.js` (excavación y construcción). La malla del nido pasa a construirse por bloques (`terrain.js`, `mesher.js`) para poder rehacer sólo la zona que cambia.
- **Supervivencia individual de la jugadora:**
  - Energía (nueva): se gasta al moverse, correr, cargar, excavar y morder; se recupera parada (el doble reposando). Sin energía no puedes correr, morder ni excavar.
  - Fatiga (nueva): sube con el tiempo despierta y con la actividad; sólo baja reposando (Z), más rápido en la cámara de reposo. Reduce la energía máxima, la velocidad y la carga.
  - Hidratación, alimentación (hambre y buche) y salud se mantienen; la salud máxima depende de la edad.
  - Edad (con efectos): recién emergida (cutícula blanda: más lenta, carga la mitad, muerde flojo, se deshidrata antes fuera), joven, madura, veterana y anciana. Cada obrera tiene una longevidad propia (unos 4 días de juego) y muere de vejez.
  - Capacidad de transporte (nueva): cada objeto tiene masa (mg). La capacidad depende de la edad, la energía, la fatiga y la práctica; la carga frena en proporción. Lo que pesa más que tu capacidad no se puede levantar.
- **Experiencia y función:** cuidado de la cría, construcción, defensa, exploración y recolección suben al hacer cada tarea y dan mejoras pequeñas (alimentar gastando menos buche, excavar más rápido, morder más fuerte, menos error en el vector de regreso, más capacidad). La función mostrada sale de la experiencia. No hay cambio de casta: una obrera nunca se convierte en reina ni en soldado.
- **Tareas de la jugadora:**
  - Cuidado: alimentar larvas y reina, llevar cría a las cámaras de cría y, nuevo, ayudar a salir del capullo a una pupa madura (F).
  - Construcción (nuevo): B mantenida excava la pared o el suelo hacia donde miras y te deja una bolita de tierra; con una bolita, B la coloca en la pared. La piedra y las raíces no se excavan; el suelo húmedo se excava antes que el seco. Las bolitas que quedan fuera se integran en el montículo.
  - Defensa, exploración y recolección: como antes, ahora con experiencia.
- **Ciclo de vida y población:**
  - Huevo → larva → pupa → adulta (ya existía) → envejecimiento → muerte por vejez (nuevo). Las colonias nuevas empiezan con edades repartidas.
  - La puesta de la reina depende de su alimentación, de las reservas de la despensa, de la temperatura de su cámara y del espacio del nido.
  - Hambruna: sin reservas y con las obreras hambrientas, las nodrizas se comen huevos.
  - Las obreras gastan menos alimento en reposo y con frío.
  - El polietismo por edad se calcula sobre la longevidad de cada obrera.
  - El tope de obreras sube a 2× la población inicial (máximo 160 por rendimiento); por debajo, la población la regulan los recursos y el espacio.
- **Obreras constructoras (IA):** cuando el nido está abarrotado (obreras y cría por volumen), algunas amplían las cámaras excavando la pared y sacan la tierra al cráter. También sacan fuera las bolitas sueltas que dejas tú. Función emergente nueva: «Constructora».
- **Muerte y continuidad:** al morir eliges con qué obrera continuar (1–3: la más cercana, la más joven ya endurecida, la más experimentada) o esperas a la próxima pupa (4). La obrera elegida conserva su cuerpo, edad y experiencia. Si no quedan obreras ni pupas, la colonia se extingue.
- **Crónica de la colonia (J):** nombre de la colonia, edad, población actual y máxima, huevos y nacimientos, muertes por causa, gráfica de población, cría y despensa (una muestra por minuto), tus vidas anteriores con lo que hizo cada una, y los acontecimientos con día y hora.
- **Persistencia:** se guardan los túneles excavados y las paredes construidas (se repiten al cargar), la crónica, la longevidad de cada obrera y las variables nuevas de la jugadora. Las partidas de 0.5 se cargan.
- **Interfaz:** barras de energía y fatiga; línea con etapa, edad, función y carga; masa en los objetos; panel de colonia con espacio del nido, ocupación, bolitas excavadas y ritmo de puesta.

## 0.5.0 — 2026-12-14 — V0.5 «Beyond the Nest»
Se conserva todo lo de 0.1–0.4. El tapón de la entrada se retiró (era una limitación declarada, no un sistema de juego) y la boca del nido sale a un exterior continuo, sin pantallas de carga.
- **Mundo exterior** (`src/world/surface.js`, `worldSDF.js`, `outdoorMeshes.js`): un prado de unos 25 × 25 cm explorable (±127 mm) y un horizonte visual hasta 38 cm.
  - Suelo de alturas con cráter de tierra excavada alrededor de la boca, tres charcos y el cráter de otro hormiguero en un borde.
  - Objetos con volumen y colisión: pasto gigante (más de 3.000 hojas en matas, que se mecen con el viento), hojas caídas (verdes, amarillas, secas y en descomposición, apiladas), ramas con horquilla, raíces expuestas en arco, rocas grandes y guijarros, cojines de musgo con esporofitos, hongos, flores con néctar, semillas, gotas de rocío y zonas de materia orgánica en descomposición.
  - Las hormigas caminan sobre todo ello (tallos, hojas, rocas, ramas). La cámara ignora la vegetación fina para no quedar tapada.
  - Un único campo de distancia combina el nido, el suelo y los objetos, así que bajar del cráter al túnel es el mismo suelo continuo.
- **Clima** (`src/ecosystem/weather.js`):
  - Día de 20 min reales, empezando a las 07:12. Sol y luna con sombras; cielo, niebla y exposición cambian con la hora.
  - Temperatura del aire y del suelo (el suelo se calienta más al sol). Bajo tierra la oscilación diaria se amortigua con la profundidad.
  - Humedad, rocío al amanecer que se evapora con el calor, viento con ráfagas, nubes y lluvia (gotas que pueden golpear y tirar lo que llevas, charcos que se llenan, suelo mojado y más oscuro).
  - La luz cambia de forma continua al entrar o salir: la luz del sol no llega bajo tierra y hay un resplandor tenue en la boca.
- **Criaturas autónomas** (`src/ecosystem/creatures.js`):
  - **Arañas:** emboscan cerca de la vegetación, acechan y se lanzan sobre hormigas o sobre ti; ven mejor de noche; huyen heridas o si varias hormigas las atacan; muertas son una presa grande.
  - **Escarabajos:** acorazados (casi inmunes a mordiscos), comen semillas y pulpa, aceleran si se les molesta.
  - **Pulgones:** colonias en tallos de flores que producen melaza; tú (F) y las obreras los ordeñáis.
  - **Orugas:** cuerpo segmentado que se sacude cuando se le muerde y suelta a las atacantes; muerta, presa grande.
  - **Ácaros:** diminutos, huyen; se pueden atrapar.
  - **Hormigas de otra colonia:** salen de día, roban comida (cortan fragmentos de presas grandes) y pelean al cruzarse.
- **Alimento exterior:** semillas, insectos muertos, frutos caídos que se vacían a sorbos, presas grandes que caen al prado, néctar, melaza, rocío y agua de charco.
- **Obreras fuera:** las forrajeadoras salen a buscar, siguen y dejan rastro desde el exterior, ordeñan pulgones y vuelven con el buche lleno, huyen hacia la boca si se las hiere y se refugian dentro cuando llueve.
- **Jugadora:**
  - Nueva barra de agua: se pierde más rápido fuera y con calor; se recupera bebiendo rocío, néctar o agua de charco, o con la lluvia.
  - Entrar en un charco frena y hace daño (te ahogas si te quedas).
  - Vector de regreso (integración de trayectoria) con flecha y distancia aproximada al nido, con error que crece con lo recorrido, más la referencia visible más cercana (roca, hongo, flor, rama).
  - Panel exterior con día, hora, fase, cielo, viento, temperatura y humedad.
- **Química en el exterior:** el campo de feromonas cubre todo el prado hasta 36 mm de altura; fuera se evapora más rápido con sol, viento y lluvia.
- **Opciones:** casilla de sombras en el menú (se recuerda).
- **Guardado:** se guardan el clima, la hora, los charcos, las criaturas, los pulgones y el agua de la jugadora. Las partidas de 0.4 se cargan (el campo químico se reubica y el exterior se puebla al cargar).


## 0.4.0 — 2026-12-14 — V0.4 «Chemical Language»
Se conserva todo lo de 0.1–0.3. El campo de feromonas existente (`src/pheromones/pheromoneField.js`) se amplió; se mantienen su interfaz y los canales que ya había.
- **Cinco campos químicos:** rastro de alimento, reclutamiento (nuevo), alarma, reconocimiento y orientación (olor de nido, nuevo) y olor del alimento.
- **Propiedades configurables por campo:** intensidad, difusión (por el aire de los túneles, sin atravesar el sustrato), evaporación (vida media) y persistencia (parte fijada al sustrato que no se difunde y dura 5 veces más).
  - Hay un panel «Señales químicas: propiedades» en el menú; los cambios se aplican al momento y se recuerdan en el navegador.
- **Búsqueda de alimento química:**
  - La obrera que encuentra comida vuelve dejando rastro, más intenso si la comida es mejor.
  - Al descargar emite reclutamiento si la fuente sigue rica.
  - Las compañeras excitadas por esa señal, o por un encuentro con quien trae comida, van a la despensa y siguen el rastro. Lo siguen comparando la señal a 7 ángulos delante de las antenas y alejándose del olor de nido.
  - El olor del alimento las guía los últimos milímetros.
  - Las rutas que llevan a comida se refuerzan con cada vuelta; las abandonadas se evaporan.
  - Ya no se transmiten lugares en los encuentros antenales (las hormigas no comunican coordenadas): se contagian excitación y alerta.
  - La percepción directa del alimento bajó de 16 a 5 mm.
- **Olor de nido:** lo dejan todas las obreras y la jugadora, la cría y, sobre todo, la reina. Forma un gradiente desde la cámara de la reina hacia la periferia.
  - Una obrera que no logra llegar a su destino se orienta 5 s hacia más olor de nido y lo vuelve a intentar.
  - Reconocimiento: el intruso no huele a colonia; al tocarlo, la obrera se alarma y deja feromona de alarma.
- **Alimento repartido:** las piezas sueltas aparecen también en túneles alejados de la despensa. Además cae de vez en cuando una presa grande (una larva de escarabajo muerta), demasiado pesada para llevarla entera; las obreras cortan fragmentos y hacen muchos viajes, lo que forma rutas. La jugadora también puede cortar fragmentos (E).
- **Controles nuevos de la jugadora:** C emite reclutamiento, X (mantener) deja una marca de orientación (olor de nido) y G (mantener) deja rastro de alimento, que ahora dibuja un trazo. H (alarma) se mantiene.
- **Modo sensorial (Q):** partículas por campo que derivan suavemente, trazos por donde se depositó rastro u orientación (se apagan al evaporarse) y manchas sobre el terreno con curvas de nivel del olor de nido. Los colores son una convención, y así lo dice la leyenda. Se añadieron lecturas de reclutamiento, olor de alimento y dirección del olor de nido, y arcos violetas de reclutamiento en el anillo.
- **Defensa:** una obrera herida que no está defendiendo huye hacia el interior. El mordisco del ciempiés pasa de 0,4 a 0,3 y su ritmo de 1,3 a 1,6 s.
- **Rendimiento:**
  - Difusión y evaporación sólo dentro de la caja de celdas activas de cada campo, cada campo a su ritmo (de 0,2 a 1 s) y como mucho dos por fotograma.
  - La vista sensorial se reconstruye 4 veces por segundo solo dentro de esas cajas.
- **Guardado:** se guardan el rastro y el olor de nido (formato nuevo). Los guardados de 0.3 se siguen cargando.
- **Panel de colonia:** añade reclutamientos, hallazgos por rastro u olor y el coste de la química por fotograma. El panel de seguimiento añade lo que la obrera huele.

## 0.3.0 — 2026-12-14 — V0.3 «The Living Colony»
Se conservan todas las funciones de 0.1.x y 0.2.x. La IA de colonia que ya existía (`antAgent.js`, `colony.js`) se amplió; no se reescribió.
- **Estados internos por obrera:** energía (se gasta al moverse y se recupera reposando), alimentación (hambre y buche), edad, función, actividad actual, estímulos del entorno (alarma, vibraciones del intruso, temperatura, humedad), memoria espacial local (zonas visitadas, hasta 5 lugares con alimento que se olvidan a los 4 min, última amenaza) y nivel de alerta (sube con alarma, vibraciones y mordeduras; baja solo con el tiempo).
- **Elección de tareas por utilidad:** cada tarea candidata puntúa por umbral de respuesta × energía, alerta, memoria, edad y práctica previa; se elige con softmax. Los umbrales se refuerzan con la práctica (la tarea elegida baja su umbral y las demás suben un poco).
- **Función emergente:** nodriza, forrajeadora, exploradora, repartidora, limpiadora, guardiana o reserva. No se asigna: se deduce del tiempo que cada obrera dedicó a cada tipo de tarea, con olvido lento.
- **Comportamientos nuevos o ampliados:**
  - Explorar zonas poco visitadas.
  - Forrajear volviendo a donde se encontró alimento.
  - Alimentar a compañeras con hambre (trofalaxis).
  - Limpiar cámaras: restos dentro de cámaras habitadas.
  - Retirar residuos: cadáveres y desechos de los túneles, al basurero.
  - Investigar vibraciones extrañas.
  - Defender la colonia mordiendo al intruso.
  - Descansar según la energía.
  - Las nodrizas reparten el buche entre varias larvas por viaje.
- **Encuentros antenales:** dos obreras que se cruzan se detienen 0,7–1,2 s cara a cara. Intercambian alerta (atenuada), lugares con alimento y la amenaza conocida, y hay trofalaxis si una tiene hambre y la otra el buche lleno. La tarea queda suspendida, no cancelada.
- **Intruso (`src/ecosystem/intruder.js`):** un ciempiés del suelo aparece en un túnel cada 2,5–4 min y busca la cría.
  - Muerde a obreras y a la jugadora.
  - Huye herido o tras comer dos crías.
  - Al morir deja fragmentos de alimento.
  - La jugadora puede morderlo con E.
  - Se percibe por vibración, contacto antenal y halo rojo en el modo sensorial.
- **Ectotermia:** las obreras caminan más despacio en zonas frías y algo más rápido en las cálidas. El aire seco aumenta su hambre.
- **Observar y seguir:** T sigue a la hormiga que tienes al alcance o en el centro de la vista; N y Mayús+N pasan a la siguiente o la anterior.
  - Un panel muestra todos sus estados y por qué eligió su tarea (utilidades).
  - Tu obrera queda quieta mientras observas, y V también funciona.
  - El panel de antenación (R) añade función, energía y alerta.
  - El panel de colonia (Tab) añade medias de hambre, energía y alerta, los encuentros, las trofalaxis, el intruso y el reparto de funciones.
- **Población inicial ajustable:** un deslizador de 5 a 120 obreras en el menú, que se recuerda en el navegador. Los límites de obreras y cría, la cría y la despensa iniciales, el aporte de alimento y el ritmo de puesta escalan con ella.
- **Rendimiento:**
  - La IA funciona por niveles de simulación según la distancia a la cámara: cada fotograma hasta 25 mm, cada 2 fotogramas hasta 50 mm y cada 3 más allá. Las hormigas a menor frecuencia usan el tiempo acumulado.
  - Ocultación por el terreno (rayo contra el campo de distancia, repartido entre fotogramas).
  - Las obreras a más de 30 mm se dibujan con una malla instanciada de pocos polígonos (una llamada de dibujo para todas).
- **Navegación más robusta:**
  - Detecta la falta de progreso aunque la hormiga se mueva: se salta el punto de paso, retrocede y, al tercer intento, abandona.
  - Si la abertura queda encima (salida por el techo), busca la pared más cercana para trepar.
  - En pendientes ya no empuja hacia el suelo cuando el objetivo está más arriba.
- **Corregido:** una obrera podía bloquear la simulación si el objeto al que iba desaparecía en el mismo instante (ahora el intruso puede comerse la cría).
- **Guardado:** se guardan la energía, la alerta, la integridad, la historia de funciones, la población y los contadores. La memoria espacial y el intruso no se guardan.

## 0.2.0 — 2026-12-14 — V0.2 «Becoming an Ant»
Se conservan todas las funciones de 0.1.x.
- Patas independientes con pisadas reales: cada pata busca apoyo en la superficie (cinemática inversa de fémur y tibia, más tarso), da el paso cuando se estira demasiado y sólo cuando el otro trípode está apoyado (trípode alterno). Lejos de la cámara, las obreras siguen con la animación por fase (más barata).
- Cabeza que gira hacia donde miras o hacia el objeto que tienes al alcance, con límites anatómicos.
- Mandíbulas que se abren al acercarse a algo que se puede tomar y se cierran de golpe al tomar o comer.
- Orientación del cuerpo según la normal media bajo toda su huella. En los rincones, la cabeza y el gáster anticipan el giro y apartan el cuerpo de la pared.
- Superficies con agarre: la piedra lisa no sostiene boca abajo (se resbala tras 0,3 s); la tierra y las raíces sí. Ya no hay piedras en los tramos empinados de los túneles.
- Percepción nueva (módulo `src/perception/`): contacto de cada antena (tierra, tierra húmeda, raíz, piedra, compañera, reina, cría, alimento, colémbolo), química en cada antena (rastro, alarma, alimento, olor de colonia), vibraciones del suelo (sólo con las patas apoyadas), seres cercanos, temperatura y humedad (`src/ecosystem/environment.js`).
- Modo sensorial Q: una pulsación corta lo deja fijo y mantener la tecla lo activa solo mientras dura. El mundo visible se apaga y desatura, y aparecen isotermas cada 1 °C, pulsos de vibración, halos de olor por tipo de ser y nubes químicas. En pantalla se añaden un anillo egocéntrico (vibraciones por dirección y química de cada antena) y lecturas de temperatura y humedad con la dirección hacia donde aumentan.
- El contacto de las antenas se muestra siempre, de forma discreta, sobre la barra de acciones.
- Ambiente: la temperatura acelera o frena el desarrollo de la cría; el aire seco aumenta el hambre de la jugadora.
- Cámara: giro de inclinación limitado a unos 100 °/s al pasar de suelo a pared o techo; el punto de mira siempre queda en el aire; red de seguridad para no quedar dentro del terreno. En primera persona, ojos más altos y campo de visión más amplio (74°).

## 0.1.1 — 2026-12-14 — ajuste a la especificación V0.1 «The Underground World»
- Pasadizos de anchura variada: estrechos (radio 1,6–2 mm), normales y amplios (3,6–4,3 mm), con estrechamientos puntuales.
- Piedras incrustadas (≈50 por nido) que sobresalen de paredes y suelos; son sólidas y se pueden escalar.
- Materia orgánica: fragmentos de hoja y ramitas sobre los suelos, más abundantes en el basurero y la despensa (decorativos, sin colisión).
- Entrada a la superficie cerrada con un tapón de tierra y piedras; aviso al acercarse. Se quitó la luz solar directa; queda un leve resplandor filtrado.
- Tecla V: primera persona (vista desde la cabeza, sin que los ojos atraviesen la pared que hay delante) y tercera persona.
- Esc pausa siempre (también si el navegador entrega la tecla con el ratón capturado); P sigue funcionando.
- Corrección: el ruido, las raíces y las piedras podían bloquear túneles. Ahora se reabre un núcleo mínimo de 1,5 mm de radio a lo largo de cada túnel.
- Física: si la hormiga queda dentro del sólido, primero se la empuja hacia fuera por la normal antes de revertir el paso.
- IA: una obrera en el techo con el destino debajo se deja caer hacia él en vez de quedarse atascada.

## 0.1.0 — 2026-12-13 — primer prototipo jugable
- Nido procedural por semilla: cámaras lobuladas y aplanadas (boca, antecámara, despensa, basurero, reposo, 2 de cría, cámara real), túneles sinuosos de radio variable, raíces finas escalables. Campo SDF + Surface Nets, rugosidad por ruido, color por estratos, oclusión aproximada, microrrelieve en shader y granos de arena instanciados.
- Física: adherencia a suelo, paredes y techo; soltarse y caer (Espacio); objetos que caen y reposan; barrera superior porque el exterior no existe aún.
- Jugadora: caminar/correr, tomar/soltar objetos con las mandíbulas, comer y llenar el buche, trofalaxis (dar/pedir), alimentar larvas y reina, antenar, marcar rastro, liberar alarma, modo olfativo.
- Necesidades: hambre, buche social, salud; muerte y continuidad en una obrera nueva (pupa que emerge u otra obrera).
- Colonia autónoma: reina que pone huevos si está alimentada; huevo → larva → pupa → obrera; obreras con umbrales de respuesta y sesgo por edad (forrajear, cuidar cría, trasladar cría, alimentar reina, limpiar desechos, patrullar, reposar, comer, alarma).
- Feromonas: rastro (lo depositan las obreras que vuelven con alimento y la jugadora), alarma (volátil), olor de alimento; las obreras siguen rastros y gradientes de alarma.
- Ecosistema: aporte periódico de alimento a la antecámara; colémbolos que huyen saltando y pueden capturarse.
- Interfaz: lugar actual, barras, acciones contextuales, registro de sucesos, panel de antenación, panel de colonia (Tab), menú con controles, pausa.
- Guardado automático en el navegador (cada 30 s, al pausar y al cerrar) y continuar partida.
- Audio procedural (ambiente grave y pasos), silenciable con M.

# Biología real frente a simplificación jugable

Nota: lo marcado «real» es conocimiento general de mirmecología, resumido de memoria sin consultar fuentes (también en 0.5 y 0.6). [Unverified] hasta revisarlo con bibliografía.

| Sistema | Base biológica (real) | Simplificación en el juego |
|---|---|---|
| Escala | Obrera de unos 3–8 mm (p. ej. *Formica*, *Lasius*) | 1 unidad = 1 mm; obrera ~5 mm; nido de ~12 × 8 cm (los reales pueden ser mucho más grandes) |
| Arquitectura | Cámaras horizontales aplanadas unidas por pozos (moldes de nidos documentados) | Trazado procedural fijo de 8 cámaras |
| Locomoción | Uñas tarsales y arolios permiten caminar por paredes y techos; marcha en trípode alterno | Pisadas con IK y trípode alterno; agarre binario: la tierra y las raíces sostienen, la piedra lisa no boca abajo |
| Percepción | Visión pobre en la oscuridad; dominan olfato y tacto con antenas | Luz tenue alrededor de la jugadora; modo sensorial abstracto (Q) |
| Vibraciones | Detectadas sobre todo por órganos de las patas (órgano subgenual) | Suma de fuentes en movimiento con atenuación por distancia; sólo con patas apoyadas |
| Contacto antenal | Palpación constante con las antenas, que también llevan quimiorreceptores | Puntas de antena que detectan superficie (tipo), seres y objetos |
| Orientación química | Comparar la concentración entre las dos antenas (osmotropotaxis) | Concentración por antena y diferencia izquierda/derecha |
| Temperatura y humedad | Receptores en las antenas; la cría se desarrolla más rápido con calor dentro de un rango | Campos analíticos por profundidad, raíces y basurero; multiplicador del desarrollo de la cría |
| Feromonas (0.4) | Rastro depositado por las que vuelven con comida, reforzado por cada viaje y que se evapora si no se usa; alarma volátil; señales de reclutamiento; olor de colonia | Rejilla 3D de 2 mm, 5 campos con intensidad, difusión por el aire, evaporación (vida media) y persistencia en el sustrato configurables |
| Seguir un rastro | Las hormigas comparan la señal entre antenas y oscilan a lo largo del rastro | Sondeo a 7 ángulos a 2,4 mm por delante cada 0,25 s |
| Sentido del rastro | Pistas visuales, integración de trayectoria, polaridad del rastro (según la especie) | Alejarse del olor de nido en la ida; la vuelta usa el grafo de navegación |
| Reclutamiento | Excitación de compañeras en el nido por la forrajeadora que vuelve | Nube breve en la despensa si la fuente sigue rica, y contagio en encuentros con quien trae comida |
| Reconocimiento | Olor de colonia (hidrocarburos cuticulares); extraños → agresión | Campo de olor de nido; el intruso no lo lleva y alarma al contacto |
| Orientación | Marcas del nido y gradientes de olor | Gradiente desde la cámara de la reina; uso al perderse |
| Buche social y trofalaxis | Alimento líquido compartido boca a boca | Barra 0–1 y transferencias fijas |
| Antenación | Reconocimiento de compañeras por hidrocarburos cuticulares | Panel de información |
| División del trabajo | Umbrales de respuesta; los umbrales pueden cambiar con la experiencia (refuerzo); polietismo por edad (jóvenes cuidan cría, mayores forrajean y defienden) | Utilidad = s²/(s²+θ²) × estados internos, elección softmax; umbral −0,025 al elegir una tarea y +0,004 a las demás; sesgo de edad |
| Función de cada obrera | No hay castas de obreras fijas en muchas especies; la especialización surge de la experiencia y la edad | Etiqueta deducida de la historia de tareas (≥30 % y ≥25 s de dedicación) |
| Energía y descanso | Las hormigas alternan actividad e inactividad; muchas obreras están inactivas en un momento dado | Barra de energía lineal; reposo en la cámara de reposo |
| Ectotermia | La actividad y la velocidad dependen de la temperatura | Velocidad × (0,8 + 0,035·(T−17 °C)), limitada a 0,75–1,12 |
| Memoria espacial | Memoria de rutas y lugares, integración de trayectoria | Lista de hasta 5 lugares con alimento (olvido a 4 min), última visita por cámara y última amenaza |
| Comunicación por encuentros | La tasa de encuentros antenales modula decisiones; se comparte alimento por trofalaxis | Pausa de 0,7–1,2 s; se comparten alerta, excitación de forrajeo y alimento (desde 0.4, no lugares) |
| Alerta y alarma | Feromona de alarma volátil; agitación que se propaga | Nivel 0–1 que sube con alarma y vibraciones, se contagia atenuado (×0,7) y decae en ~35 s |
| Defensa | Mordiscos, a veces con veneno o ácido según la especie; acuden obreras mayores | Daño fijo por segundo; las menores de 150 s no acuden a defender por alarma |
| Ciempiés del suelo | Depredadores de pequeños artrópodos con forcípulas venenosas; un par de patas por segmento | 14 segmentos, 16 de vida, busca la cría por el grafo de navegación, huye herido |
| Ciclo de vida | Huevo → larva → pupa → adulta, en semanas | Minutos de juego; cría inmóvil en cámaras de cría |
| Pupas | En Formicinae suelen tejer capullo; en Myrmicinae no | Todas con capullo |
| Reina | Desalada tras el vuelo nupcial; alimentada por obreras; pone huevos | Pone un huevo cada ~45–65 s si tiene poca hambre |
| Gestión de desechos | Basureros separados; retirada de cadáveres (necroforesis) | Dos tareas: limpiar cámaras (restos de semilla en cámaras habitadas) y retirar residuos (cadáveres y desechos de túneles) |
| Colémbolos | Habitantes comunes del suelo; saltan con la fúrcula; presa de algunas hormigas | Huyen saltando al acercarse una hormiga; la jugadora puede capturarlos |
| Alimento | Semillas, presas, melaza recogidas fuera; presas grandes despiezadas por varias obreras | Desde 0.5, sobre todo fuera: semillas, insectos muertos, frutos, néctar, melaza y presas grandes que se cortan en fragmentos |
| Continuidad | — | Al morir, la jugadora elige otra obrera de la colonia (conserva su edad y experiencia) o espera a una pupa (mecánica de juego) |
| Ciclo diario (0.5) | Luz, temperatura y humedad cambian a lo largo del día; muchas hormigas ajustan su actividad a ello | Día de 20 min reales; las rivales sólo salen de día; las arañas ven mejor de noche |
| Temperatura del suelo | La oscilación diaria se amortigua y se retrasa con la profundidad | Amortiguación exp(−profundidad/30 mm), sin retraso |
| Rocío | Se condensa de madrugada en superficies frías y se evapora al calentarse; fuente de agua para insectos | Nivel global de rocío según hora y humedad; gotas en hojas y pasto; beberlas da agua |
| Lluvia | Las gotas pueden derribar insectos pequeños; las hormigas se refugian | Golpes con probabilidad según la intensidad; las obreras se refugian si llueve fuerte |
| Tensión superficial del agua | Para un insecto de mm, el agua es una trampa: puede quedar atrapado | Charcos: movimiento ×0,3 y pérdida de salud |
| Integración de trayectoria | Las hormigas suman los pasos y la dirección (compás solar o de luz polarizada) para volver al nido | Vector de regreso con error que crece con la distancia; se muestra como flecha aproximada |
| Referencias visuales | Muchas especies usan el panorama y marcas cercanas para orientarse | Nombre de la referencia grande más cercana junto a la flecha |
| Arañas | Muchas cazan hormigas; algunas emboscan en la vegetación; las hormigas pueden repelerlas en grupo | Emboscada y salto; huyen heridas o con 3 atacantes en 4 s; sin telas |
| Escarabajos | Cutícula dura; muchos son detritívoros o granívoros | Daño de mordisco ×0,05; comen semillas y pulpa |
| Pulgones y melaza | Mutualismo: las hormigas los «ordeñan» y los protegen | Colonias fijas en tallos; melaza 0–3 que se regenera; las obreras los ordeñan y vuelven con el buche lleno |
| Orugas | Algunas se defienden sacudiéndose; presas grandes para hormigas | Se sacuden al ser mordidas y sueltan a quien muerde; presa grande al morir |
| Ácaros | Muy abundantes en el suelo y la hojarasca | Diminutos, huyen; presa pequeña |
| Hormigas de otra colonia | Competencia y robo de alimento entre colonias; peleas en los límites | Rivales de día que roban fragmentos y pelean al cruzarse; desaparecen en su nido |
| Hidratación | Los insectos pierden agua más rápido con calor y aire seco | Barra de agua sólo para la jugadora; pérdida ×(1 + (T−22)/8) y según humedad |
| Longevidad (0.6) | Obreras: meses o algunos años según la especie; reinas: muchos años (en algunas especies, décadas) | Obreras unos 4 días de juego (±20 %); la reina no envejece en el juego |
| Obreras recién emergidas | Cutícula clara y blanda los primeros días; poco activas, dentro del nido | Etapa «recién emergida» 180 s: más lenta, menos carga y mordisco, más pérdida de agua fuera |
| Senescencia | La mortalidad sube con la edad, sobre todo por el trabajo fuera | Etapas veterana y anciana con menos velocidad, salud y energía máximas; muerte al superar la longevidad |
| Castas | La casta (reina u obrera; soldado en especies polimórficas) se decide en la fase de larva | Las obreras nunca cambian de casta; la especie del juego es monomórfica (sin soldados) |
| Experiencia | En algunas especies la eficacia mejora con la práctica (p. ej. orientación de forrajeadoras) | Experiencia por tarea con efectos pequeños y explícitos |
| Carga | Las obreras pueden levantar varias veces su peso (de 10 a 50 según especie y objeto) | Obrera 2 mg, capacidad 20 mg (10×) según edad, energía y fatiga |
| Sueño y reposo | Las obreras alternan actividad con muchos periodos breves de inactividad parecidos al sueño | Fatiga que sólo baja reposando (Z), más rápido en la cámara de reposo |
| Excavación | Bolitas de suelo arrancadas con las mandíbulas y sacadas fuera; el volumen excavado crece con la población | La jugadora excava y coloca bolitas; las obreras amplían cámaras si la densidad supera ~1 obrera por 340 mm³ |
| Puesta de la reina | Depende de su alimentación, de la temperatura y del estado de la colonia | Ritmo × reservas × temperatura de su cámara × espacio |
| Canibalismo de la cría | En escasez, las obreras pueden comerse huevos o larvas (reciclaje de nutrientes) | Cada 30 s de hambruna, las nodrizas se comen un huevo |
| Metabolismo | Ectotermos: gastan menos con frío y en reposo | Hambre × 0,5 en reposo y × (T−8)/14, limitado a 0,5–1,15 |


## 0.7 — Arquitectura subterránea
| Tema | Biología real | En el juego (simplificación) |
|---|---|---|
| Construcción del nido | En muchas especies el nido crece con la colonia sin plan central. Las obreras responden a estímulos locales (estigmergia), a la densidad de obreras y a la cantidad de cría [Inference a partir de estudios generales; no verificado para una especie concreta]. | Hay una «planificadora» que mira la ocupación, la cría por cámara y el alimento almacenado, y elige sitio. Es una abstracción de esos estímulos; las obreras sólo responden a un estímulo global y a la obra que tienen cerca. |
| Suelo | La dureza, la humedad, la cohesión y la permeabilidad cambian con la textura (arena, limo, arcilla) y con el agua. Las raíces sujetan el suelo. | Tres capas fijas con ruido; humedad de base más una «onda» de lluvia; la estabilidad es una fórmula sencilla. Los valores no vienen de mediciones. |
| Derrumbes | En suelo seco y suelto, o empapado, las galerías anchas tienden a hundirse; las obreras retiran el material [Inference]. | Probabilidad según la excavación reciente, la anchura y la estabilidad. Se repara con el mismo mecanismo que la excavación. |
| Inundaciones | La lluvia puede anegar nidos. Muchas hormigas sobreviven sumergidas bastante tiempo y algunas especies cierran la entrada o trasladan la cría [Unverified para esta especie]. | El agua baja a la cámara más profunda y se drena según la permeabilidad. Las nodrizas rescatan la cría. Ahogo a los ~90 s (simplificación para que tenga consecuencias). No se cierra la entrada todavía. |
| Transporte de tierra | Las obreras sacan bolitas de tierra y forman un montículo o cráter alrededor de la boca. | Igual que en 0.6, con reparto: quien excava deja la tierra si hay poca acumulada, y otras la sacan. |

## 0.8 — Ecosistema vivo
| Tema | Biología real | En el juego (simplificación) |
|---|---|---|
| Estaciones | En climas templados, las hormigas de suelo reducen mucho su actividad en invierno y viven de reservas; la puesta se detiene con frío [Inference, general]. | Una estación dura 2 días de juego. Las obreras no salen por debajo de 9 °C; la puesta baja porque depende de la temperatura de la cámara real (ya desde 0.6). No hay hibernación propiamente dicha. |
| Temperatura del suelo | La oscilación diaria se amortigua en pocos centímetros; la estacional llega mucho más hondo [Inference, física del suelo]. | La onda diaria decae con unos 30 mm de profundidad; la estacional se aplica casi entera a todo el nido. |
| Sequía | Seca el suelo, reduce néctar, melaza y semillas, y obliga a buscar agua [Inference]. | Factor de sequedad que baja humedad del suelo y del aire, charcos, rocío, néctar, melaza y producción de semillas. |
| Colonias rivales | Las colonias vecinas compiten por alimento y territorio; algunas especies asaltan nidos ajenos para robar alimento o cría [Unverified para estas especies concretas]. | Población y reservas abstractas; incursiones a la despensa (no roban cría). |
| Depredadores | Arañas, ciempiés y otros cazan hormigas, sobre todo cerca de los nidos y rutas [Inference]. | Arañas «invasoras» temporales cerca de la boca y ciempiés antes de lo normal. |
| Personas | Pisotear compacta el suelo y destruye galerías someras; el riego moja el suelo; los restos de comida humana son un recurso frecuente para hormigas [Inference]. | Pisada con aviso de sombra, hundimiento de túneles someros, riego como lluvia local, migas de pan. |
| Descomposición | El alimento expuesto se seca o se pudre por hongos y bacterias, más deprisa con calor y humedad [Inference]. | Ritmo fijo por tipo, multiplicado por calor y humedad. En el nido sólo se pudre lo sumergido. |

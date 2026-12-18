# Funcionalidades pendientes (propuesta de orden)

1. Navegación de la IA: aún hay trayectos lentos entre algunas cámaras (sobre todo de cría a despensa en ciertos nidos). En 0.3 se añadió buscar la pared y trepar y la detección de vaivenes; falta un grafo con puntos de paso en las paredes de los pozos.
2. ~~Excavación~~ (hecho en 0.6). ~~Túneles y cámaras nuevas de la IA con navegación dinámica~~ (hecho en 0.7). Falta: cerrar la entrada por la noche o con lluvia (lo que además frenaría las inundaciones), pozos verticales y varias bocas, varias obreras a la vez en el frente del túnel, agua que corre por los túneles y señales previas a un derrumbe.
3. ~~Exterior a escala microscópica~~ (hecho en 0.5). Falta: abrigo local de la lluvia, colisión que siga el balanceo del pasto, telas de araña.
4. Cuerpo articulado (cabeza/mesosoma/gáster flexibles) para no rozar paredes en rincones; pilosidad/setas y translucidez.
5. Contacto y reclutamiento: invitar a compañeras a seguirte (tándem), reclutamiento masivo.
6. Clima del suelo: temperatura y humedad que mueven la cría de cámara.
7. Basurero con hongos y riesgo sanitario (la necroforesis básica ya existe desde 0.3).
8. Otras especies: ácaros, escarabajos mirmecófilos, hormigas enemigas.
9. Ajustes: sensibilidad, invertir eje, calidad gráfica; mando y controles táctiles.
10. Optimización: rejilla espacial para la separación entre hormigas y los encuentros (hoy cuadrática); impostor animado. (Niveles de simulación, ocultación e instanciado ya existen desde 0.3.)
11. Varias ranuras de guardado y exportar/importar partida.
12. ~~Abrir la entrada~~ (hecho en 0.5: el tapón se retiró).
13. Percepción de las obreras: ya siguen rastros comparando ángulos (0.4); falta el contacto antenal con superficies.
14. Traslado de la cría por las nodrizas según el ambiente.
15. Opción de accesibilidad: cámara sin giro en techos (horizonte fijo).
16. Guardar la memoria espacial de las obreras y el intruso activo.
17. Más intrusos y presas (hormigas de otra colonia, ácaros) y defensa en grupo con roles (bloquear túneles, transportar cría a salvo).
18. Reclutamiento a la defensa por rastro, no sólo por alarma y vibración; huida de las jóvenes con la cría.
19. Que la jugadora pueda pedir ayuda o dar alarma dirigida a una compañera observada.
20. Equilibrio de la economía con colonias muy pequeñas (con 5 obreras mueren larvas de hambre en algunos nidos).
21. Química: rastros de exploración (marcas de territorio) y rastros distintos por colonia; difusión con corrientes de aire y efecto de la humedad sobre la evaporación.
22. Vuelta al nido por integración de trayectoria (hoy la vuelta con comida usa el grafo de navegación) y uso del olor de nido también en la ida.
23. Trazos de la vista sensorial más limpios (suavizar el vaivén de la marcha) y textura química actualizada sólo en la zona cambiada.
24. Reclutamiento en tándem o en grupo dirigido por la jugadora (llevar compañeras hasta un hallazgo).
25. Agua para las obreras de la IA (beber rocío y néctar) y transporte de agua en el buche.
26. Nido rival con interior y guerras entre colonias; reconocimiento de no compañeras por olor de colonia. (0.8: la colonia rival ya tiene población, reservas e incursiones a nuestra despensa; falta su interior y que nosotras podamos asaltarla.)
27. Más biología exterior: arañas que tejen telas, orugas que comen hojas, pulgones que se multiplican, semillas con elaiosoma.
28. Equilibrio de la economía con exterior: crecimiento de la colonia frente a alimento disponible.
29. Pistas visuales para orientarse (vista panorámica, sol) en la IA de las obreras, no sólo en la jugadora.
30. ~~Estaciones y clima de varios días~~ (hecho en 0.8). Falta: duración de la estación configurable, nieve o helada visibles, hibernación con agrupamiento de la colonia.
31. Fatiga, agua y sueño también para las obreras de la IA; ciclos de reposo colectivos.
32. Reproducción de la colonia: machos y reinas aladas cuando la colonia es madura, vuelo nupcial (la jugadora seguirá siendo obrera).
33. Reina de reemplazo o puesta de huevos de machos por obreras huérfanas (según la especie) cuando muere la reina.
34. Enfermedades y hongos en el nido; acicalamiento con efecto real.
35. Transporte cooperativo de presas grandes entre varias obreras (incluida la jugadora).
36. Mapa mental de la jugadora (zonas visitadas) basado en la exploración que ya se registra.

37. Arquitectura: cámaras con forma irregular según el suelo, rodear raíces y piedras con curvas, ampliar cámaras ya construidas, sellar cámaras inundadas, dar forma visible a raíces y piedras en las paredes.
38. Ecosistema (0.8): agua que corre por el suelo y por los túneles; objetos nuevos en el prado (ramas, hojas caídas) como obstáculos físicos; más alteraciones humanas (siega, macetas, insecticida) con cuidado de no hacerlas sólo decorativas; ajustar las frecuencias tras partidas reales.
39. (Auditoría 0.8.1) Equilibrio de verano: medir forrajeo, consumo y obras por separado con varias semillas; limitar las obreras en obras según las reservas.
40. (Auditoría 0.8.1) Rendimiento gráfico: instanciar las piezas del modelo de hormiga y aligerar el terreno lejano; medir en GPU real.
41. (Auditoría 0.8.1) Azar reproducible en la simulación (generador con semilla en lugar de `Math.random`) para comparar versiones.

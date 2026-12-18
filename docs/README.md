# UNDERCOLONY — versión 0.8.1

Simulador inmersivo de la vida de una hormiga obrera. Este prototipo cubre el hormiguero subterráneo y, desde 0.5, el prado que lo rodea, con clima y otras criaturas.

## Cómo ejecutarlo
Es una página web estática con módulos ES. Hace falta servirla por HTTP (no abrir con `file://`):

```
cd undercolony
python3 -m http.server 8000
# abrir http://localhost:8000/
```

Sin dependencias externas en tiempo de ejecución: Three.js r187 va empaquetado en `vendor/three.module.min.js` (licencia MIT).

## Estructura modular
| Carpeta | Módulo |
|---|---|
| `src/engine/` | Motor y renderizado (`engine.js`), audio procedural (`audio.js`) |
| `src/world/` | Ruido, trazado del nido, campo de distancia (SDF), mallado Surface Nets, terreno visible; exterior: superficie y objetos (`surface.js`), campo de distancia combinado (`worldSDF.js`) y mallas del prado (`outdoorMeshes.js`); excavación y construcción (`excavation.js`, malla del nido por bloques); propiedades del suelo (`soil.js`); derrumbes e inundaciones (`structuralEvents.js`) |
| `src/player/` | Jugadora (`player.js`) y entrada (`input.js`) |
| `src/camera/` | Cámara macro en tercera persona que sigue paredes y techos |
| `src/animation/` | Modelo procedural de hormiga, marcha en trípode, cría, impostores instanciados para obreras lejanas |
| `src/ai/` | Obreras autónomas: estados internos, utilidad, memoria local, encuentros antenales, tareas |
| `src/navigation/` | Grafo de puntos de paso y A* |
| `src/physics/` | Adherencia a superficies, caída, objetos sueltos |
| `src/pheromones/` | Lenguaje químico: 5 campos 3D (rastro, reclutamiento, alarma, olor de nido, olor de alimento) con propiedades configurables y su vista sensorial |
| `src/colony/` | Reina, ciclo de cría, objetos físicos, estímulos colectivos; edad, etapas y experiencia (`lifecycle.js`); crónica de la colonia (`chronicle.js`); obras de la colonia: cámaras nuevas y reparaciones (`architecture.js`) |
| `src/ecosystem/` | Aporte de alimento, colémbolos, intruso (ciempiés), ambiente (temperatura, humedad, tipo de superficie), clima y ciclo diario (`weather.js`), criaturas exteriores (`creatures.js`); director ecológico: estaciones, sequías, recursos, colonia rival, depredadores y personas (`ecology.js`) |
| `src/perception/` | Percepción de la jugadora y vista sensorial (Q) |
| `src/ui/` | Interfaz (HUD) |
| `src/persistence/` | Guardado local |

Documentos: `CHANGELOG.md`, `ERRORES_CONOCIDOS.md`, `PENDIENTES.md`, `BIOLOGIA.md`, `AUDITORIA_0.8.1.md` (auditoría técnica de la 0.8.1).

## Gancho de pruebas
`window.__uc` expone `world`, `engine`, `input`, `newGame(semilla, población)`, `setChem(config)`, `step(n, dt, render)`, `follow(hormiga)`, `stopFollow()`, `LOD`, `save()` y `load()` (desde 0.7: guardar y volver a cargar la partida). Obras, suelo y acontecimientos: `world.arch`, `world.soil`, `world.events`. Simular con `render=false`: el renderizado por software es muy lento.

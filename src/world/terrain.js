// Construye la malla visible del hormiguero a partir de la rejilla SDF:
// color de vértice (tierra, arcilla, raíces), oclusión ambiental aproximada
// y granos de arena instanciados para transmitir la escala microscópica.

import * as THREE from 'three';
import { surfaceNetsBox } from './mesher.js';
import { mulberry32 } from './noise.js';

function segDist(p, a, b) {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  const qx = p.x - a.x, qy = p.y - a.y, qz = p.z - a.z;
  const bb = bx * bx + by * by + bz * bz;
  const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / bb));
  return Math.hypot(qx - bx * t, qy - by * t, qz - bz * t);
}

const STONE_COLORS = [0x7c776f, 0x5f5a54, 0x8f826e, 0x4c4640, 0x9a9184];

// Color de la superficie exterior (0.5): mantillo, tierra excavada clara alrededor de la boca,
// barro junto a los charcos, materia en descomposición y musgo. Compartido por la malla del
// nido (donde toca el suelo) y por la malla del exterior, para que no haya costura visible.
const G_SOIL = new THREE.Color(0x4a3727), G_SAND = new THREE.Color(0x9b7c58), G_HUMUS = new THREE.Color(0x2a1d12),
  G_MUD = new THREE.Color(0x30251b), G_MOSS = new THREE.Color(0x3d5a22), G_LITTER = new THREE.Color(0x6e5636);
export function groundColor(surface, N, x, y, z, out) {
  const m = surface.groundMaterial(x, z);
  out.copy(G_SOIL);
  const patch = N.fbm(x * 0.05 + 40, 1.7, z * 0.05, 3);
  out.lerp(G_LITTER, Math.max(0, patch) * 0.8);
  if (m === 'sand') { const r = Math.hypot(x - surface.mouth.x, z - surface.mouth.z); out.lerp(G_SAND, Math.min(1, (11 - r) / 4)); }
  else if (m === 'humus') out.lerp(G_HUMUS, 0.75);
  else if (m === 'mud') out.lerp(G_MUD, 0.85);
  else if (m === 'moss') out.lerp(G_MOSS, 0.65);
  const rv = Math.hypot(x - surface.rivalNest.x, z - surface.rivalNest.z);
  if (rv < 9) out.lerp(G_SAND, 0.5 * (1 - rv / 9));
  const grain = N.noise(x * 2.3, y * 2.3, z * 2.3) * 0.5 + 0.5;
  out.multiplyScalar(0.78 + grain * 0.4);
  return out;
}

// Material del terreno (compartido por el nido y el exterior)
export function createTerrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, side: THREE.FrontSide });
  mat.userData.uSense = { value: 0 };
  mat.userData.uWet = { value: 0 };
  mat.userData.uSurfT = { value: 25.5 };
  installTerrainShader(mat);
  return mat;
}

// Atributos por vértice: normal, color (estratos, piedras, raíces, suelo exterior), cielo visible
// y oclusión ambiental aproximada. Compartido por la construcción inicial y por la excavación (0.6).
function vertexAttributes(grid, layout, surface, positions, dug = null) {
  const count = positions.length / 3;
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sky = new Float32Array(count);
  const N = grid.noise;
  const n = {};
  const sandy = new THREE.Color(0x8a6a4a), clay = new THREE.Color(0x5a3a26), dark = new THREE.Color(0x2e1f16);
  const root = new THREE.Color(0x9b7a55), fresh = new THREE.Color(0xa07a52), c = new THREE.Color(), tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    grid.normal(x, y, z, n);
    normals[i * 3] = n.x; normals[i * 3 + 1] = n.y; normals[i * 3 + 2] = n.z;
    // estratos por profundidad + manchas
    const depth = Math.min(1, Math.max(0, -y / 70));
    c.copy(sandy).lerp(clay, depth);
    const patch = N.fbm(x * 0.07, y * 0.11, z * 0.07, 3);
    c.lerp(dark, Math.max(0, patch) * 0.6);
    const grain = N.noise(x * 2.7, y * 2.7, z * 2.7) * 0.5 + 0.5;
    c.multiplyScalar(0.8 + grain * 0.35);
    // vetas horizontales (estratificación)
    const strata = Math.sin(y * 0.9 + N.noise(x * 0.05, 0, z * 0.05) * 4) * 0.5 + 0.5;
    c.multiplyScalar(0.92 + strata * 0.12);
    // piedras incrustadas: tonos minerales grises/ocres
    for (let si = 0; si < (layout.stones || []).length; si++) {
      const st = layout.stones[si];
      const dd = Math.hypot(x - st.c.x, (y - st.c.y) * 1.25, z - st.c.z);
      if (dd < st.r * 1.3 + 0.15) {
        tmp.setHex(STONE_COLORS[si % STONE_COLORS.length]).multiplyScalar(0.75 + grain * 0.45 + patch * 0.2);
        c.lerp(tmp, Math.min(1, (st.r * 1.3 + 0.15 - dd) / 0.5));
        break;
      }
    }
    // raíces
    for (const r of layout.roots) {
      if (segDist({ x, y, z }, r.a, r.b) < r.r + 0.35) { tmp.copy(root).multiplyScalar(0.8 + grain * 0.4); c.copy(tmp); break; }
    }
    // 0.5: cerca del nivel del suelo, el color de la superficie exterior
    if (surface) {
      const dd = surface.height(x, z) - y;
      if (dd < 3 && n.y > -0.2) { groundColor(surface, N, x, y, z, tmp); c.lerp(tmp, Math.max(0, Math.min(1, (3 - dd) / 2.2)) * Math.max(0, Math.min(1, (n.y + 0.2) * 2))); }
      sky[i] = Math.max(0, Math.min(1, 1 - dd / 7)) ** 1.5;
    } else sky[i] = 0;
    // 0.6: tierra recién excavada, algo más clara y granulosa
    if (dug && dug(x, y, z)) c.lerp(fresh, 0.35 * (0.6 + grain * 0.6));
    // oclusión ambiental aproximada: cuánto aire hay en la dirección de la normal
    const k = 2.4;
    const f = grid.sample(x + n.x * k, y + n.y * k, z + n.z * k);
    const ao = Math.min(1, Math.max(0.25, -f / k));
    c.multiplyScalar(0.35 + 0.65 * ao);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  return { normals, colors, sky };
}

function makeChunkGeometry(grid, layout, surface, mesh, dug) {
  const { positions, indices } = mesh;
  const { normals, colors, sky } = vertexAttributes(grid, layout, surface, positions, dug);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSky', new THREE.BufferAttribute(sky, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// 0.6: la malla del nido se divide en bloques de CHUNK celdas para poder rehacer sólo los
// bloques que cambian al excavar o construir. terrain.mesh es un grupo con un hijo por bloque.
export const CHUNK = 28;
export function buildTerrain(grid, layout, surface = null, mat = null, dug = null) {
  mat = mat || createTerrainMaterial();
  const group = new THREE.Group();
  group.name = 'terrain';
  group.material = mat; // acceso compartido (uniformes del sombreador)
  const cx = Math.ceil((grid.nx - 1) / CHUNK), cy = Math.ceil((grid.ny - 1) / CHUNK), cz = Math.ceil((grid.nz - 1) / CHUNK);
  const chunks = new Map();
  const allPos = [], allNrm = [];
  let count = 0;
  const key = (i, j, k) => i + cx * (j + cy * k);
  const build = (i, j, k) => {
    const old = chunks.get(key(i, j, k));
    if (old) { group.remove(old); old.geometry.dispose(); chunks.delete(key(i, j, k)); }
    const m = surfaceNetsBox(grid, i * CHUNK, j * CHUNK, k * CHUNK, (i + 1) * CHUNK, (j + 1) * CHUNK, (k + 1) * CHUNK);
    if (!m) return null;
    const geo = makeChunkGeometry(grid, layout, surface, m, dug);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain-chunk';
    group.add(mesh);
    chunks.set(key(i, j, k), mesh);
    return mesh;
  };
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const mesh = build(i, j, k);
    if (!mesh) continue;
    const p = mesh.geometry.attributes.position.array, nr = mesh.geometry.attributes.normal.array;
    allPos.push(p); allNrm.push(nr); count += p.length / 3;
  }
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  { let o = 0; for (let q = 0; q < allPos.length; q++) { positions.set(allPos[q], o); normals.set(allNrm[q], o); o += allPos[q].length; } }
  const out = finishTerrain(group, positions, normals, count, layout, grid, new THREE.Color(), new THREE.Color());
  // rehacer los bloques que tocan una caja (coordenadas de mundo)
  out.rebuildBox = (x0, y0, z0, x1, y1, z1) => {
    const r = grid.res, cl = (v, n) => Math.max(0, Math.min(n - 1, v));
    const i0 = cl(Math.floor((x0 - grid.min.x) / r / CHUNK), cx), i1 = cl(Math.floor((x1 - grid.min.x) / r / CHUNK), cx);
    const j0 = cl(Math.floor((y0 - grid.min.y) / r / CHUNK), cy), j1 = cl(Math.floor((y1 - grid.min.y) / r / CHUNK), cy);
    const k0 = cl(Math.floor((z0 - grid.min.z) / r / CHUNK), cz), k1 = cl(Math.floor((z1 - grid.min.z) / r / CHUNK), cz);
    const list = [];
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) list.push([i, j, k]);
    return list;
  };
  out.buildChunk = (c) => build(c[0], c[1], c[2]);
  out.chunkCount = () => chunks.size;
  return out;
}

// Microrrelieve procedural barato en el shader: perturba la normal con ruido por posición.
// 0.5: atributo aSky (cuánto cielo «ve» cada punto): atenúa la luz del sol dentro del pozo
// y del nido; humedad del suelo (lluvia) oscurece y abrillanta la superficie exterior.
function installTerrainShader(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSense = mat.userData.uSense;
    sh.uniforms.uWet = mat.userData.uWet;
    sh.uniforms.uSurfT = mat.userData.uSurfT;
    // manchas químicas (0.4): textura 3D del campo de señales (ver pheromoneField.js)
    const C = mat.userData.chem;
    sh.uniforms.uChem = C ? C.tex : { value: null };
    sh.uniforms.uChemOn = C ? C.on : { value: 0 };
    sh.uniforms.uChemMin = C ? C.min : { value: new THREE.Vector3() };
    sh.uniforms.uChemSize = C ? C.size : { value: new THREE.Vector3(1, 1, 1) };
    sh.uniforms.uChemHalf = C ? C.half : { value: new THREE.Vector3() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nattribute float aSky;\nvarying float vSky;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;\nvSky = aSky;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying float vSky;
uniform float uSense; uniform float uWet; uniform float uSurfT;
uniform highp sampler3D uChem; uniform float uChemOn; uniform vec3 uChemMin; uniform vec3 uChemSize; uniform vec3 uChemHalf;
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 q = vWPos*3.2; float e=0.15;
  float b0 = vn(q)+0.5*vn(q*2.7);
  vec3 g = vec3(vn(q+vec3(e,0,0))+0.5*vn((q+vec3(e,0,0))*2.7)-b0, vn(q+vec3(0,e,0))+0.5*vn((q+vec3(0,e,0))*2.7)-b0, vn(q+vec3(0,0,e))+0.5*vn((q+vec3(0,0,e))*2.7)-b0)/e;
  vec3 gv = (viewMatrix*vec4(g,0.0)).xyz;
  normal = normalize(normal - 0.22*(gv - dot(gv,normal)*normal)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 0.86 + 0.28*vn(vWPos*6.0);
diffuseColor.rgb *= 1.0 - 0.35*uWet*vSky;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.35, uWet*vSky);`)
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= vSky;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
if (uSense > 0.001) {
  // Vista sensorial: el mundo visual se apaga y aparecen isotermas (1 °C) como líneas discretas
  float lum = dot(gl_FragColor.rgb, vec3(0.299,0.587,0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(lum*0.45), uSense*0.8);
  float dep = max(0.0, -vWPos.y);
  float T = 25.5 - clamp(dep/75.0, 0.0, 1.0)*8.5 + (uSurfT - 25.5)*exp(-dep/30.0);
  float b = abs(fract(T) - 0.5);
  float line = smoothstep(0.455, 0.5, b);
  vec3 warm = vec3(1.0,0.45,0.2), cool = vec3(0.3,0.55,1.0);
  gl_FragColor.rgb += mix(cool, warm, clamp((T-17.0)/8.5,0.0,1.0)) * line * 0.35 * uSense;
}
if (uChemOn > 0.001) {
  // Señales químicas sobre el sustrato (colores convencionales, no lo que ve una hormiga):
  // rastro turquesa, reclutamiento violeta, alarma roja; olor de nido como curvas de nivel azules
  vec4 c = texture(uChem, (vWPos - uChemMin) / uChemSize + uChemHalf);
  vec3 add = vec3(0.35,0.88,0.75)*c.r + vec3(0.85,0.42,1.0)*c.g + vec3(1.0,0.29,0.15)*c.b;
  gl_FragColor.rgb += add * 0.6 * uChemOn;
  // escala logarítmica (ver pheromoneField.rebuild): una curva cada ~+40 % de concentración
  float lv = c.a * 12.0;
  float ln = smoothstep(0.40, 0.5, abs(fract(lv) - 0.5)) * step(0.02, c.a);
  gl_FragColor.rgb += vec3(0.56,0.7,1.0) * ln * 0.22 * uChemOn;
}`);
  };
}

function finishTerrain(mesh, positions, normals, count, layout, grid, c, tmp) {

  // Granos de arena / partículas minerales sobre las paredes
  const rnd = mulberry32(layout.seed + 99);
  const grainCount = Math.min(6000, Math.floor(count * 0.3));
  const gGeo = new THREE.IcosahedronGeometry(1, 1);
  // deformar un poco los granos para que no sean esferas perfectas
  { const pa = gGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const h = Math.abs(Math.sin(x * 12.99 + y * 78.23 + z * 37.71) * 43758.5453) % 1; const f = 0.85 + 0.3 * h; pa.setXYZ(i, x * f, y * f, z * f); } gGeo.deleteAttribute('normal'); const mg = mergeVerts(gGeo); gGeo.copy(mg); gGeo.computeVertexNormals(); }
  const gMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.0 });
  const grainPos = new Float32Array(grainCount * 4);
  const grains = new THREE.InstancedMesh(gGeo, gMat, grainCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const e = new THREE.Euler();
  const palette = [0xb8a588, 0xd8cdb8, 0x6d5a48, 0x3b3029, 0xa48a6a, 0xe6e0d0, 0x8c7458];
  for (let i = 0; i < grainCount; i++) {
    const vi = Math.floor(rnd() * count);
    const sc = 0.05 + Math.pow(rnd(), 3) * 0.42;
    p.set(positions[vi * 3] - normals[vi * 3] * sc * 0.3, positions[vi * 3 + 1] - normals[vi * 3 + 1] * sc * 0.3, positions[vi * 3 + 2] - normals[vi * 3 + 2] * sc * 0.3);
    e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3); q.setFromEuler(e);
    s.set(sc * (0.7 + rnd() * 0.6), sc * (0.6 + rnd() * 0.5), sc * (0.7 + rnd() * 0.6));
    m4.compose(p, q, s);
    grains.setMatrixAt(i, m4);
    grainPos[i * 4] = p.x; grainPos[i * 4 + 1] = p.y; grainPos[i * 4 + 2] = p.z; grainPos[i * 4 + 3] = sc;
    c.setHex(palette[Math.floor(rnd() * palette.length)]).multiplyScalar(0.55 + rnd() * 0.4);
    grains.setColorAt(i, c);
  }
  grains.name = 'grains';
  grains.userData.pos = grainPos;

  // Materia orgánica: fragmentos de hoja, ramitas y restos vegetales sobre los suelos,
  // más abundantes en el basurero y la despensa (decorativos, sin colisión).
  const orgGeo = new THREE.PlaneGeometry(1, 1, 3, 3);
  { const pa = orgGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i); pa.setZ(i, (x * x + y * y) * 0.35 + Math.sin(x * 9) * 0.04); } orgGeo.rotateX(-Math.PI / 2); orgGeo.computeVertexNormals(); }
  const orgMat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  const twigGeo = new THREE.CylinderGeometry(0.06, 0.08, 1, 5); twigGeo.rotateZ(Math.PI / 2);
  const orgN = 900, twigN = 220;
  const organic = new THREE.InstancedMesh(orgGeo, orgMat, orgN);
  const twigs = new THREE.InstancedMesh(twigGeo, new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9 }), twigN);
  const orgPal = [0x5a3d1e, 0x7a5528, 0x3f2c17, 0x8a6a35, 0x4d4220, 0x2e2412];
  const weightAt = (x, y, z) => {
    let w = 0.15;
    for (const ch of layout.chambers) {
      const dx = (x - ch.center.x) / (ch.rx + 2), dy = (y - ch.center.y) / (ch.ry + 2), dz = (z - ch.center.z) / (ch.rz + 2);
      if (dx * dx + dy * dy + dz * dz < 1.3) w = ch.type === 'midden' ? 0.7 : ch.type === 'storage' ? 0.45 : 0.25;
    }
    return w;
  };
  const up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), q2 = new THREE.Quaternion();
  const place = (im, n, isTwig) => {
    let k = 0, guard = 0;
    const ps = im.userData.pos = new Float32Array(n * 4);
    while (k < n && guard++ < n * 60) {
      const vi = Math.floor(rnd() * count);
      const nx = normals[vi * 3], ny = normals[vi * 3 + 1], nz = normals[vi * 3 + 2];
      if (ny < 0.55) continue; // sólo en suelos
      const x = positions[vi * 3], y = positions[vi * 3 + 1], z = positions[vi * 3 + 2];
      if (rnd() > weightAt(x, y, z)) continue;
      nv.set(nx, ny, nz);
      q.setFromUnitVectors(up, nv).multiply(q2.setFromAxisAngle(up, rnd() * 6.28));
      const sc = isTwig ? 0.5 + rnd() * 1.4 : 0.15 + Math.pow(rnd(), 2) * 0.5;
      if (isTwig) s.set(sc, 1, 1); else s.set(sc, 1, sc * (0.5 + rnd() * 0.7));
      p.set(x + nx * 0.06, y + ny * 0.06, z + nz * 0.06);
      m4.compose(p, q, s);
      im.setMatrixAt(k, m4);
      ps[k * 4] = p.x; ps[k * 4 + 1] = p.y; ps[k * 4 + 2] = p.z; ps[k * 4 + 3] = isTwig ? sc * 0.5 : sc;
      if (!isTwig) { c.setHex(orgPal[Math.floor(rnd() * orgPal.length)]).multiplyScalar(0.6 + rnd() * 0.5); im.setColorAt(k, c); }
      k++;
    }
    im.count = k;
  };
  place(organic, orgN, false);
  place(twigs, twigN, true);
  organic.name = 'organic'; twigs.name = 'twigs';

  return { mesh, grains, organic, twigs, vertexCount: count };
}

// fusiona vértices coincidentes (IcosahedronGeometry no está indexada) para normales suaves
function mergeVerts(g) {
  const pa = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < pa.count; i++) {
    const k = `${pa.getX(i).toFixed(4)},${pa.getY(i).toFixed(4)},${pa.getZ(i).toFixed(4)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(pa.getX(i), pa.getY(i), pa.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

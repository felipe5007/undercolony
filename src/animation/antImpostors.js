// Representación barata de obreras lejanas: una sola malla instanciada (InstancedMesh)
// con una hormiga de pocos polígonos en postura de marcha. Una llamada de dibujo para
// todas las hormigas lejanas en lugar de decenas de mallas por hormiga.
// Las proporciones copian las del modelo completo (antModel.js).

import * as THREE from 'three';

function part(geo, m) { const g = geo.clone(); g.applyMatrix4(m); return g.index ? g.toNonIndexed() : g; }

function ellip(sx, sy, sz, x, y, z) {
  return part(new THREE.SphereGeometry(1, 8, 6), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
}

// barra entre dos puntos
function bar(a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const g = new THREE.CylinderGeometry(r, r * 0.8, L, 4, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  return part(g, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
}

function merge(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.computeBoundingSphere();
  return out;
}

export function buildImpostorGeometry() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const parts = [
    ellip(0.3, 0.3, 0.72, 0, 0.12, 0.05),     // mesosoma
    ellip(0.26, 0.26, 0.3, 0, 0.1, -0.5),     // propodeo
    ellip(0.14, 0.26, 0.1, 0, 0.16, -0.82),   // pecíolo
    ellip(0.52, 0.44, 0.78, 0, 0.17, -1.7),   // gáster
    ellip(0.48, 0.4, 0.5, 0, 0.3, 1.14),      // cabeza
  ];
  for (const s of [1, -1]) {
    for (const [z, f] of [[0.42, 0.8], [0.05, 0.05], [-0.32, -0.75]]) {
      const hip = V(s * 0.2, -0.04, z), knee = V(s * 0.95, 0.3, z + f * 0.35), foot = V(s * 1.55, -0.5, z + f * 0.9);
      parts.push(bar(hip, knee, 0.05), bar(knee, foot, 0.035));
    }
    const ab = V(s * 0.17, 0.5, 1.5), ae = V(s * 0.45, 0.95, 2.1), at = V(s * 0.7, 0.55, 2.9);
    parts.push(bar(ab, ae, 0.03), bar(ae, at, 0.025));
  }
  return merge(parts);
}

export class AntImpostors {
  constructor(scene, max = 300) {
    this.geo = buildImpostorGeometry();
    this.mat = new THREE.MeshStandardMaterial({ color: 0x3e1c0c, roughness: 0.5 });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.name = 'antImpostors';
    this.max = max;
    this.one = new THREE.Vector3(1, 1, 1);
    this.m = new THREE.Matrix4();
    scene.add(this.mesh);
  }

  // dibuja como impostor a las obreras cuya malla completa está oculta por distancia
  update(ants, followed, far = 140) {
    let n = 0;
    for (const a of ants) {
      if (a.dead || a.caste === 'queen' || a === followed || a.model.root.visible || a.occluded) continue;
      if ((a.camD ?? 0) > far || n >= this.max) continue;
      const r = a.model.root;
      this.m.compose(r.position, r.quaternion, this.one);
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    return n;
  }
}

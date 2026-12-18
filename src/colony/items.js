// Objetos físicos del nido: alimento, cría (huevo/larva/pupa) y desechos.
// Todo es un objeto real en el mundo: la despensa no es un contador abstracto,
// sino las piezas de alimento que reposan dentro de la cámara de despensa.

import * as THREE from 'three';
import { ItemBody } from '../physics/surfaceWalker.js';
import { createBroodMesh } from '../animation/antModel.js';

export const ITEM_INFO = {
  seed: { name: 'Semilla', food: 1.0, radius: 0.45, category: 'food', mass: 4 },
  insect: { name: 'Fragmento de insecto', food: 1.4, radius: 0.55, category: 'food', mass: 3 },
  springtail: { name: 'Colémbolo muerto', food: 0.7, radius: 0.4, category: 'food', mass: 0.5 },
  carcass: { name: 'Presa grande (larva de escarabajo muerta)', food: 6, radius: 1.3, category: 'food', heavy: true, frag: 'insect', mass: 80 },
  // 0.5: alimento del exterior
  fruit: { name: 'Baya caída en descomposición', food: 5, radius: 1.8, category: 'food', heavy: true, frag: 'pulp', liquid: true, mass: 300 },
  pulp: { name: 'Pulpa de baya', food: 0.6, radius: 0.45, category: 'food', mass: 2 },
  crumb: { name: 'Miga de pan (de origen humano)', food: 1.6, radius: 0.6, category: 'food', mass: 5 },
  mite: { name: 'Ácaro muerto', food: 0.15, radius: 0.25, category: 'food', mass: 0.05 },
  rivalAnt: { name: 'Hormiga de otra colonia (muerta)', food: 0.6, radius: 0.6, category: 'food', mass: 2.5 },
  spider: { name: 'Araña muerta', food: 5, radius: 1.6, category: 'food', heavy: true, frag: 'insect', mass: 60 },
  caterpillar: { name: 'Oruga muerta', food: 8, radius: 1.5, category: 'food', heavy: true, frag: 'insect', mass: 120 },
  egg: { name: 'Huevo', radius: 0.2, category: 'brood', mass: 0.03 },
  larva: { name: 'Larva', radius: 0.5, category: 'brood', mass: 0.6 },
  pupa: { name: 'Pupa (capullo)', radius: 0.5, category: 'brood', mass: 1.5 },
  husk: { name: 'Restos de semilla', radius: 0.3, category: 'refuse', mass: 0.5 },
  // 0.6: tierra excavada
  pellet: { name: 'Bolita de tierra', radius: 0.45, category: 'soil', mass: 1.2 },
  corpse: { name: 'Obrera muerta', radius: 0.6, category: 'refuse', mass: 2 },
};

const sphere = new THREE.SphereGeometry(1, 14, 10);
const mats = {
  seed: new THREE.MeshPhysicalMaterial({ color: 0x8a6230, roughness: 0.35, clearcoat: 0.6 }),
  seed2: new THREE.MeshStandardMaterial({ color: 0x4a3218, roughness: 0.6 }),
  insect: new THREE.MeshPhysicalMaterial({ color: 0x1f2a14, roughness: 0.3, clearcoat: 0.8 }),
  insect2: new THREE.MeshPhysicalMaterial({ color: 0x6b4a1c, roughness: 0.4, clearcoat: 0.5 }),
  springtail: new THREE.MeshStandardMaterial({ color: 0x8c93a6, roughness: 0.6 }),
  husk: new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.9 }),
  corpse: new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.7 }),
};

function blob(mat, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(sphere, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m;
}

function buildMesh(type, rnd) {
  const g = new THREE.Group();
  switch (type) {
    case 'seed': g.add(blob(mats.seed, 0.42, 0.36, 0.68, 0, 0.36, 0)); g.add(blob(mats.seed2, 0.1, 0.1, 0.12, 0, 0.36, 0.64)); break;
    case 'insect':
      g.add(blob(mats.insect, 0.45, 0.32, 0.6, 0, 0.32, 0));
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 1.1, 5), mats.insect2);
        l.position.set((rnd() - 0.5) * 0.6, 0.3, (rnd() - 0.5) * 0.8); l.rotation.set(rnd() * 3, rnd() * 3, 1.2 + rnd());
        g.add(l);
      }
      break;
    case 'carcass': {
      // larva de escarabajo (forma de C) demasiado pesada para una sola obrera
      const cm = new THREE.MeshPhysicalMaterial({ color: 0xd9c9a3, roughness: 0.55, clearcoat: 0.25 });
      for (let i = 0; i < 7; i++) {
        const a = -1.1 + i * 0.37;
        g.add(blob(cm, 0.62 - Math.abs(i - 3) * 0.05, 0.6 - Math.abs(i - 3) * 0.05, 0.42, Math.sin(a) * 1.25, 0.6, Math.cos(a) * 1.25 - 0.6));
      }
      g.add(blob(new THREE.MeshPhysicalMaterial({ color: 0x8a4a1a, roughness: 0.4, clearcoat: 0.6 }), 0.45, 0.42, 0.42, Math.sin(-1.45) * 1.25, 0.6, Math.cos(-1.45) * 1.25 - 0.6));
      break;
    }
    case 'fruit': {
      const fm = new THREE.MeshPhysicalMaterial({ color: 0x5a1430, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
      g.add(blob(fm, 1.8, 1.55, 1.8, 0, 1.4, 0));
      const rot = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.9 });
      for (let i = 0; i < 4; i++) g.add(blob(rot, 0.6 + rnd() * 0.4, 0.25, 0.6 + rnd() * 0.4, (rnd() - 0.5) * 1.6, 2.4 + (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 1.6));
      break;
    }
    case 'crumb': { const m = new THREE.MeshStandardMaterial({ color: 0xd9b77a, roughness: 0.95 }); g.add(blob(m, 0.62, 0.42, 0.55, 0, 0.42, 0)); g.add(blob(new THREE.MeshStandardMaterial({ color: 0x9a6a32, roughness: 0.9 }), 0.3, 0.2, 0.4, 0.35, 0.55, 0.1)); break; }
    case 'pulp': g.add(blob(new THREE.MeshPhysicalMaterial({ color: 0x8a1f3c, roughness: 0.25, transparent: true, opacity: 0.85, clearcoat: 1 }), 0.42, 0.3, 0.45, 0, 0.3, 0)); break;
    case 'mite': g.add(blob(new THREE.MeshStandardMaterial({ color: 0x8a2a18, roughness: 0.5 }), 0.24, 0.18, 0.26, 0, 0.18, 0)); break;
    case 'rivalAnt': {
      const rm = new THREE.MeshStandardMaterial({ color: 0x1a0a08, roughness: 0.6 });
      g.add(blob(rm, 0.32, 0.27, 0.65, 0, 0.27, 0)); g.add(blob(rm, 0.5, 0.42, 0.75, 0, 0.38, -1.15)); g.add(blob(new THREE.MeshStandardMaterial({ color: 0x5a1a10, roughness: 0.6 }), 0.42, 0.36, 0.42, 0, 0.32, 0.95));
      break;
    }
    case 'spider': {
      const sm = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.75 });
      g.add(blob(sm, 1.0, 0.6, 1.2, 0, 0.6, 0.7)); g.add(blob(sm, 1.3, 1.0, 1.7, 0, 0.9, -1.6));
      for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 2.6, 5), sm); const a = (i / 8) * 6.28; l.position.set(Math.cos(a) * 1.2, 0.9, Math.sin(a) * 1.2 + 0.5); l.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(l); }
      break;
    }
    case 'caterpillar': {
      const cm = new THREE.MeshStandardMaterial({ color: 0x5a8a2a, roughness: 0.6 });
      for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.33; g.add(blob(cm, 0.9, 0.85, 0.75, Math.sin(a) * 2.6, 0.85, Math.cos(a) * 2.6 - 1.6)); }
      break;
    }
    case 'springtail':
      g.add(blob(mats.springtail, 0.22, 0.2, 0.6, 0, 0.22, 0)); g.add(blob(mats.springtail, 0.2, 0.18, 0.2, 0, 0.24, 0.6)); break;
    case 'husk':
      for (let i = 0; i < 3; i++) g.add(blob(mats.husk, 0.2 + rnd() * 0.15, 0.06, 0.25 + rnd() * 0.1, (rnd() - 0.5) * 0.4, 0.08, (rnd() - 0.5) * 0.4));
      break;
    case 'pellet': {
      const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7a5a3a).multiplyScalar(0.8 + rnd() * 0.4), roughness: 1 });
      g.add(blob(pm, 0.45, 0.38, 0.42, 0, 0.38, 0));
      for (let i = 0; i < 4; i++) g.add(blob(pm, 0.16, 0.14, 0.16, (rnd() - 0.5) * 0.6, 0.35 + (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.6));
      break;
    }
    case 'corpse':
      g.add(blob(mats.corpse, 0.3, 0.25, 0.6, 0, 0.25, 0)); g.add(blob(mats.corpse, 0.45, 0.38, 0.7, 0, 0.35, -1.1)); g.add(blob(mats.corpse, 0.4, 0.33, 0.4, 0, 0.3, 0.9));
      break;
    default: return createBroodMesh(type);
  }
  g.userData.ownRes = true; // 0.8.1: puede tener geometrías o materiales propios que hay que liberar al retirarlo
  return g;
}

// 0.8.1: libera las geometrías y materiales propios de la malla de un objeto (no los compartidos).
// Antes se acumulaban en la GPU con cada bolita de tierra, insecto, miga o fruto retirado.
const SHARED_MATS = new Set(Object.values(mats));
function disposeMesh(g) {
  if (!g || !g.userData.ownRes) return;
  g.traverse((o) => {
    if (o.geometry && o.geometry !== sphere) o.geometry.dispose();
    if (o.material && !SHARED_MATS.has(o.material)) o.material.dispose();
  });
}

let nextId = 1;
export function resetItemIds(n = 1) { nextId = n; }

export class Item {
  constructor(world, type, pos, extra = {}) {
    this.world = world;
    this.id = extra.id ?? nextId++;
    if (this.id >= nextId) nextId = this.id + 1;
    this.type = type;
    this.info = ITEM_INFO[type];
    this.food = extra.food ?? this.info.food ?? 0;
    this.body = new ItemBody(world.grid, pos, this.info.radius);
    this.mesh = buildMesh(type, world.rnd);
    this.mesh.rotation.y = world.rnd() * Math.PI * 2;
    this.spin = world.rnd() * Math.PI * 2;
    this.carriedBy = null;
    this.claimedBy = null;
    // cría
    this.age = extra.age ?? 0;
    this.hunger = extra.hunger ?? 0.3;
    this.starve = extra.starve ?? 0;
    this.removed = false;
    world.scene.add(this.mesh);
    this.syncMesh();
  }

  get category() { return this.info.category; }
  // 0.6: masa (mg); el alimento pesa menos cuando queda menos
  get mass() { const i = this.info; return (i.mass ?? 1) * (i.food ? Math.max(0.2, this.food / i.food) : 1); }
  get pos() { return this.body.pos; }

  setType(type) {
    this.world.scene.remove(this.mesh);
    disposeMesh(this.mesh);
    this.type = type; this.info = ITEM_INFO[type];
    this.body.radius = this.info.radius;
    this.mesh = buildMesh(type, this.world.rnd);
    this.world.scene.add(this.mesh);
    this.syncMesh();
  }

  update(dt) {
    if (this.carriedBy) return;
    this.body.step(dt);
    this.syncMesh();
  }

  syncMesh() {
    this.mesh.position.copy(this.body.pos).addScaledVector(this.body.normal, -this.body.radius);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.body.normal);
    this.mesh.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.spin));
  }

  attachTo(carrier) {
    this.carriedBy = carrier;
    this.claimedBy = null;
    this.body.resting = false;
  }

  // posición del objeto sujeto por las mandíbulas
  followGrip(gripWorld, quat) {
    this.body.pos.copy(gripWorld);
    this.mesh.position.copy(gripWorld);
    this.mesh.quaternion.copy(quat);
    this.mesh.position.y -= this.info.radius * 0.6;
  }

  drop(pos) {
    this.carriedBy = null;
    this.body.pos.copy(pos);
    this.body.vel.set(0, 0, 0);
    this.body.normal.set(0, 1, 0);
    this.body.wake();
  }

  remove() {
    this.removed = true;
    this.world.scene.remove(this.mesh);
    disposeMesh(this.mesh);
    if (this.carriedBy) this.carriedBy.carrying = null;
  }

  serialize() {
    const p = this.body.pos;
    return { id: this.id, type: this.type, p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], food: +this.food.toFixed(3), age: +this.age.toFixed(1), hunger: +this.hunger.toFixed(3), starve: +this.starve.toFixed(1) };
  }
}

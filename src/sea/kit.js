import * as THREE from 'three';
import { toon, sharedGeo, faceted } from '../core/palette.js';

// Small building blocks for the models, all with the shared toon materials.

export const box = (w, h, d) => sharedGeo(`sea-box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
export const cyl = (rt, rb, h, seg = 14) => sharedGeo(`sea-cyl${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
export const sph = (r, w = 14, h = 10) => sharedGeo(`sea-sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
export const cone = (r, h, seg = 12) => sharedGeo(`sea-cone${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
export const ico = (r, d = 0) => sharedGeo(`sea-ico${r}|${d}`, () => faceted(new THREE.IcosahedronGeometry(r, d)));

export function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, typeof mat === 'number' ? toon(mat) : mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export const WOOD = 0xc68a52;
export const WOOD_DARK = 0x8a5a32;

/** The dive boat: a flat wooden boat with a ladder, air tanks and a diver-down flag. Deck at y ≈ 0.6. */
export function makeDiveBoat() {
  const g = new THREE.Group();
  g.add(mesh(box(5.2, 0.9, 3.6), 0xff7a59, 0, 0, 0), mesh(box(5.4, 0.12, 3.8), 0xffffff, 0, 0.42, 0));
  g.add(mesh(box(5.0, 0.08, 3.4), WOOD, 0, 0.5, 0));
  // a pointed bow to the west
  const bow = mesh(cone(1.9, 1.6, 3), 0xff7a59, -3.3, 0, 0);
  bow.rotation.set(0, 0, Math.PI / 2);
  bow.scale.set(1, 1, 0.95);
  g.add(bow, mesh(box(1.0, 0.1, 2.2), WOOD, -2.9, 0.5, 0, false));
  // rail along the north side
  g.add(mesh(box(5.0, 0.08, 0.08), 0xffffff, 0, 1.05, -1.75, false));
  for (let i = 0; i < 6; i++) g.add(mesh(cyl(0.04, 0.04, 0.55, 5), 0xffffff, -2.2 + i * 0.88, 0.78, -1.75, false));
  // ladder on the south side, down into the water
  for (const x of [-1.35, -0.65]) g.add(mesh(box(0.08, 1.7, 0.08), 0xbdb8cf, x, 0.1, 1.9));
  for (let i = 0; i < 4; i++) g.add(mesh(box(0.7, 0.06, 0.08), 0xbdb8cf, -1.0, -0.5 + i * 0.35, 1.9, false));
  // wheelhouse, air tanks and a crate
  g.add(mesh(box(1.2, 1.1, 1.0), 0xffffff, 0.3, 1.05, -1.0), mesh(box(1.4, 0.12, 1.2), 0x4c8bd6, 0.3, 1.66, -1.0), mesh(box(0.9, 0.4, 0.06), 0x9fdcff, 0.3, 1.25, -0.48, false));
  for (let i = 0; i < 2; i++) g.add(mesh(cyl(0.18, 0.18, 0.8, 10), 0xffc93c, 1.7 + i * 0.45, 0.95, -1.3));
  // their rack: two straps round both tanks (you stop at the tanks, and see what stops you, also between them)
  for (const y of [0.75, 1.15]) g.add(mesh(box(0.86, 0.08, 0.4), WOOD_DARK, 1.925, y, -1.3, false));
  g.add(mesh(box(0.7, 0.5, 0.6), WOOD_DARK, -1.9, 0.8, -1.1));
  // flag: red with a white stripe (diver down)
  g.add(mesh(cyl(0.04, 0.04, 2.6, 6), 0xffffff, 2.2, 1.8, 1.3));
  const flag = mesh(box(0.9, 0.6, 0.03), 0xff3b3b, 2.67, 2.75, 1.3);
  g.add(flag, mesh(box(0.95, 0.1, 0.035), 0xffffff, 2.67, 2.75, 1.3, false).rotateZ(-0.55));
  g.userData.flag = flag;
  return g;
}

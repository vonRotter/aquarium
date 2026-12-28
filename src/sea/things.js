import * as THREE from 'three';
import { COLORS, toon, sharedGeo } from '../core/palette.js';
import { mesh, box, cyl, sph, cone, ico } from './kit.js';
import { makeShell } from './crabmodels.js';

// Who and what there is in the sea.

/**
 * The sixteen who can move into the tank. Each lives in one place, at some times of day, and has a way of its own that
 * the bubble net has to answer:
 *   calm    drifts about; a net from anywhere near gets it
 *   shy     darts off when you come close fast: glide, or shoot from a little way off
 *   school  five together who turn as one when you come: aim where they are going
 *   puff    blows itself up when you are near, and the net bounces off: shoot from far away
 *   hide    lies under the sand until you are right on top of it, then bursts out: be quick
 *   leap    swims under the surface and leaps out of the water: net it as it comes down
 *   big     too big for one net: three, one after the other, before it shakes them off
 *   jet     jets away from the first net behind a cloud of ink, and is tired after that
 *   sting   no hurry at all, but do not touch it
 *   quick   never stops: aim ahead of it
 * zone: 1 the shallows, 2 the reef, 3 the trench, 4 the glow cave; when: d day, e evening, n night.
 */
export const CREATURES = {
  shrimp: { zone: 1, n: 5, when: 'den', way: 'calm', worth: 4 },
  seahorse: { zone: 1, n: 3, when: 'de', way: 'calm', worth: 8 },
  mackerel: { zone: 1, n: 5, when: 'd', way: 'school', worth: 7, shape: 'fish', color: 0x3f7fa8, color2: 0xd8e8f0, size: 0.7, stripes: true },
  puffer: { zone: 1, n: 2, when: 'de', way: 'puff', worth: 12, shape: 'puffer', color: 0xffd23f, color2: 0xfff3c0, size: 0.75 },
  flounder: { zone: 1, n: 2, when: 'den', way: 'hide', worth: 12, shape: 'flat', color: 0xb89a7a, color2: 0xe0d0b8, size: 0.9 },
  flyingfish: { zone: 1, n: 2, when: 'e', way: 'leap', worth: 16, shape: 'fish', color: 0x4c8fd8, color2: 0xd8f0ff, size: 0.7, wings: true },
  glowShrimp: { zone: 1, n: 4, when: 'n', way: 'calm', worth: 8, glow: 0x8ff0ff },
  bream: { zone: 2, n: 4, when: 'den', way: 'shy', worth: 10, shape: 'fish', color: 0xff8a8a, color2: 0xffd0d0, size: 0.8 },
  parrotfish: { zone: 2, n: 3, when: 'de', way: 'shy', worth: 12, shape: 'fish', color: 0x3ddcb0, color2: 0xff7eb6, size: 0.9, spots: true },
  sunfish: { zone: 2, n: 1, when: 'd', way: 'big', worth: 35, shape: 'round', color: 0xb0b8c8, color2: 0xe0e8f0, size: 1.7 },
  moonJelly: { zone: 2, n: 3, when: 'n', way: 'sting', worth: 15, glow: 0xc9a8ff },
  squid: { zone: 3, n: 2, when: 'den', way: 'jet', worth: 18, shape: 'squid', color: 0xffb0c0, color2: 0xff8aa0, size: 0.8 },
  octopus: { zone: 3, n: 1, when: 'de', way: 'jet', worth: 25, floor: true, shape: 'octopus', color: 0xff7a5a, color2: 0xffb09a, size: 0.9 },
  lanternfish: { zone: 3, n: 2, when: 'n', way: 'shy', worth: 25, glow: 0x8ff0ff, shape: 'lantern', color: 0x2b2a5a, color2: 0x8ff0ff, size: 0.8 },
  moonfish: { zone: 3, n: 1, when: 'n', way: 'quick', worth: 40, glow: 0xffe14a, shape: 'round', color: 0xe9e2ff, color2: 0xffe14a, size: 1.1, moon: true },
  rainbowfish: { zone: 4, n: 2, when: 'den', way: 'quick', worth: 30, glow: 0xffb0c8, shape: 'fish', color: 0xff5d73, color2: 0xffd23f, size: 0.8, stripes: true },
};
export const CREATURE_IDS = Object.keys(CREATURES);

/** What lies about, and what the boat gives for it. The treasures stand in the tank once you have found them. */
export const THINGS = { seaweed: 2, clam: 4, seaShell: 4, spiralShell: 12, conchShell: 12, glowShard: 25, pearl: 20, oldcoin: 0, goldcup: 0, crystalShell: 0 };
export const RELICS = ['oldcoin', 'pearl', 'goldcup', 'crystalShell', 'glowShard'];
export const worth = (id) => CREATURES[id]?.worth ?? THINGS[id] ?? 0;

/** How many things there is room for (a new friend always finds a place). */
export const BAG = [8, 14];

export const GEAR = { flippers: 120, bag: 180, tank: 300, net: 400, seaLamp: 600, scooter: 800 };
export const GEAR_IDS = Object.keys(GEAR);

const INK = COLORS.ink;
const scaled = (m, x, y, z) => { m.scale.set(x, y, z); return m; };

export function makeFish(id) {
  const f = CREATURES[id];
  const g = new THREE.Group();
  const s = f.size;
  const body = toon(f.color), belly = toon(f.color2);
  const eye = (x, y, z, r = 0.07) => {
    g.add(mesh(sph(r, 8, 6), 0xffffff, x, y, z, false), mesh(sph(r * 0.55, 6, 5), INK, x + r * 0.3, y, z + (z > 0 ? r * 0.5 : -r * 0.5), false));
  };
  switch (f.shape) {
    case 'puffer': {
      g.add(mesh(sph(0.4, 12, 10), body, 0, 0, 0));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, b = (i % 3) * 0.6 - 0.6;
        const sp = mesh(cone(0.05, 0.16, 4), belly, Math.cos(a) * 0.38 * Math.cos(b), Math.sin(b) * 0.38, Math.sin(a) * 0.38 * Math.cos(b), false);
        sp.lookAt(sp.position.clone().multiplyScalar(3));
        sp.rotateX(Math.PI / 2);
        g.add(sp);
      }
      g.add(mesh(cone(0.14, 0.2, 6), body, -0.45, 0, 0).rotateZ(Math.PI / 2));
      eye(0.25, 0.12, 0.25, 0.09); eye(0.25, 0.12, -0.25, 0.09);
      break;
    }
    case 'squid': {
      const m = mesh(cone(0.22, 0.8, 10), body, 0.15, 0, 0);
      m.rotation.z = -Math.PI / 2;
      g.add(m, mesh(cone(0.3, 0.16, 4), body, 0.55, 0, 0).rotateZ(-Math.PI / 2));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const t = mesh(cyl(0.03, 0.02, 0.5, 5), belly, -0.45, Math.cos(a) * 0.1, Math.sin(a) * 0.1, false);
        t.rotation.z = Math.PI / 2 + Math.cos(a) * 0.2;
        g.add(t);
      }
      eye(-0.15, 0.06, 0.17, 0.07); eye(-0.15, 0.06, -0.17, 0.07);
      break;
    }
    case 'octopus': {
      const head = mesh(sph(0.36, 12, 10), body, 0, 0.25, 0);
      head.scale.set(1, 1.15, 1);
      g.add(head);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const t = mesh(cyl(0.06, 0.03, 0.5, 5), body, Math.cos(a) * 0.25, -0.12, Math.sin(a) * 0.25);
        t.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
        g.add(t);
      }
      eye(0.22, 0.3, 0.16, 0.08); eye(0.22, 0.3, -0.16, 0.08);
      break;
    }
    case 'flat': {
      const b = mesh(sph(0.45, 14, 8), body, 0, 0, 0);
      b.scale.set(1.2, 0.25, 0.9);
      g.add(b, scaled(mesh(sph(0.42, 14, 8), belly, 0, -0.04, 0), 1.1, 0.18, 0.8));
      const tail = mesh(cone(0.18, 0.3, 4), body, -0.6, 0, 0);
      tail.rotation.z = Math.PI / 2;
      tail.scale.set(1, 1, 0.3);
      g.add(tail);
      eye(0.25, 0.12, 0.08, 0.06); eye(0.3, 0.12, -0.1, 0.06);
      break;
    }
    case 'round': {
      const b = mesh(sph(0.5, 14, 10), body, 0, 0, 0);
      b.scale.set(0.9, 1.0, 0.35);
      g.add(b);
      for (const sy of [1, -1]) {
        const fin = mesh(cone(0.18, 0.6, 4), belly, -0.2, sy * 0.6, 0);
        fin.rotation.z = sy > 0 ? 0.3 : Math.PI - 0.3;
        fin.scale.set(1, 1, 0.3);
        g.add(fin);
      }
      g.add(mesh(box(0.12, 0.6, 0.12), belly, -0.45, 0, 0));
      if (f.moon) g.add(mesh(sph(0.2, 10, 8), toon(0xffe14a, { emissive: 0x665500 }), 0.05, 0, 0.17, false));
      eye(0.28, 0.12, 0.17, 0.08); eye(0.28, 0.12, -0.17, 0.08);
      break;
    }
    default: {
      const b = mesh(sph(0.4, 14, 10), body, 0, 0, 0);
      b.scale.set(1.25, 0.65, 0.58); // (rounder: the underwater round)
      g.add(b);
      const bl = mesh(sph(0.36, 12, 8), belly, 0.05, -0.08, 0);
      bl.scale.set(1.15, 0.45, 0.55);
      g.add(bl);
      // the tail on a pivot at the body (the dive swishes it: userData.tailMesh)
      const tp = new THREE.Group();
      tp.position.x = -0.42;
      const tail = mesh(cone(0.22, 0.32, 4), f.spots ? toon(f.color2) : body, -0.16, 0, 0);
      tail.rotation.z = Math.PI / 2;
      tail.scale.set(1, 1, 0.25);
      tp.add(tail);
      g.add(tp);
      g.userData.tailMesh = tp;
      const fin = mesh(cone(0.12, 0.25, 4), f.spots ? toon(f.color2) : body, 0, 0.27, 0);
      fin.scale.set(1.5, 1, 0.25);
      g.add(fin);
      if (f.stripes) for (let i = 0; i < 3; i++) g.add(mesh(box(0.05, 0.25, 0.4), INK, -0.15 + i * 0.15, 0.08, 0, false));
      if (f.spots) for (const [x, y] of [[0.1, 0.12], [-0.2, 0.05], [0.25, -0.02]]) g.add(scaled(mesh(sph(0.1, 8, 6), toon(f.color2), x, y, 0.13, false), 1, 1, 0.4));
      if (f.wings) for (const s2 of [-1, 1]) { const w = mesh(cone(0.18, 0.55, 4), belly, 0.05, 0.05, s2 * 0.22, false); w.rotation.set(s2 * 1.2, 0, Math.PI / 2 + 0.4); w.scale.set(1, 1, 0.25); g.add(w); }
      eye(0.3, 0.08, 0.17); eye(0.3, 0.08, -0.17);
      if (f.shape === 'lantern') {
        const st = mesh(cyl(0.015, 0.015, 0.45, 4), INK, 0.3, 0.42, 0, false);
        st.rotation.z = -0.6;
        g.add(st, mesh(sph(0.08, 8, 6), toon(0x8ff0ff, { emissive: 0x226677 }), 0.48, 0.58, 0, false));
      }
    }
  }
  g.scale.setScalar(s);
  return g;
}

/** Sea critters, finds, and treasure. */
export function makeSeaThing(id) {
  const g = new THREE.Group();
  switch (id) {
    case 'seaweed':
      for (let i = 0; i < 3; i++) { const k = mesh(box(0.12, 0.7, 0.04), 0x3fae6a, (i - 1) * 0.14, 0.35, 0); k.rotation.z = (i - 1) * 0.25; g.add(k); }
      break;
    case 'clam': {
      const top = mesh(sph(0.3, 12, 8), 0xe8d8c8, 0, 0.08, 0);
      top.scale.set(1, 0.4, 0.8);
      top.rotation.x = -0.3;
      const bot = mesh(sph(0.3, 12, 8), 0xd8c0a8, 0, 0, 0);
      bot.scale.set(1, 0.3, 0.8);
      g.add(top, bot, mesh(sph(0.08, 8, 6), 0xffffff, 0, 0.06, 0.12, false));
      break;
    }
    case 'shrimp': {
      for (let i = 0; i < 5; i++) g.add(mesh(sph(0.12 - i * 0.015, 8, 6), 0xff9a7a, -i * 0.13, Math.sin(i * 0.6) * 0.08, 0));
      g.add(mesh(cyl(0.01, 0.01, 0.4, 3), 0xff7a5a, 0.2, 0.1, 0.04, false).rotateZ(-0.8), mesh(sph(0.03, 6, 4), INK, 0.08, 0.06, 0.08, false));
      break;
    }
    case 'moonJelly': {
      // a round violet jelly with a glowing heart and wavy ribbons
      const bell = mesh(sph(0.36, 14, 10, 0), toon(0xc9a8ff, { transparent: true, opacity: 0.8, emissive: 0x3a2266 }), 0, 0.55, 0, false);
      bell.scale.set(1, 0.7, 1);
      g.add(bell, mesh(sph(0.12, 8, 6), toon(0xfff3b0, { emissive: 0x666633 }), 0, 0.55, 0, false));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const r = mesh(box(0.04, 0.5, 0.02), toon(0xe0d0ff, { emissive: 0x2a1a55 }), Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15, false); r.rotation.z = Math.sin(a * 2) * 0.3; g.add(r); }
      break;
    }
    case 'glowShrimp': {
      // a little shrimp that shines blue in the dark
      for (let i = 0; i < 5; i++) g.add(mesh(sph(0.12 - i * 0.015, 8, 6), toon(0x8ff0ff, { emissive: 0x1a5566 }), -i * 0.13, Math.sin(i * 0.6) * 0.08, 0));
      g.add(mesh(cyl(0.01, 0.01, 0.4, 3), 0xbff6ff, 0.2, 0.1, 0.04, false).rotateZ(-0.8), mesh(sph(0.03, 6, 4), INK, 0.08, 0.06, 0.08, false));
      for (const x of [-0.1, -0.3]) g.add(mesh(sph(0.04, 6, 4), toon(0xffffff, { emissive: 0x88aaaa }), x, 0.1, 0, false));
      break;
    }
    case 'seahorse': {
      const c = 0xffb03a;
      const b = mesh(sph(0.16, 10, 8), c, 0, 0.45, 0);
      b.scale.set(0.9, 1.5, 0.8);
      g.add(b, mesh(sph(0.13, 10, 8), c, 0.06, 0.78, 0), mesh(cyl(0.035, 0.05, 0.22, 6), c, 0.2, 0.76, 0).rotateZ(Math.PI / 2));
      for (let i = 0; i < 4; i++) g.add(mesh(sph(0.08 - i * 0.012, 8, 6), c, -0.04 - i * 0.03, 0.22 - i * 0.08, 0));
      g.add(mesh(cone(0.08, 0.14, 4), 0xffd27a, -0.12, 0.5, 0, false).rotateZ(1.2), mesh(sph(0.03, 6, 4), INK, 0.12, 0.82, 0.08, false), mesh(sph(0.03, 6, 4), INK, 0.12, 0.82, -0.08, false));
      break;
    }
    case 'seaShell': {
      for (let i = 0; i < 7; i++) { const a = -0.9 + (i / 6) * 1.8; const r = mesh(cyl(0.035, 0.06, 0.42, 5), i % 2 ? 0xffd8c8 : 0xffc0b0, Math.sin(a) * 0.18, 0.06, Math.cos(a) * 0.18 - 0.12); r.rotation.set(Math.PI / 2, 0, -a); g.add(r); }
      g.add(mesh(box(0.14, 0.06, 0.1), 0xffc0b0, 0, 0.04, -0.2));
      break;
    }
    case 'glowShard': {
      const m = toon(0x8ff0c8, { emissive: 0x226644 });
      const main = mesh(sharedGeo('sea-oct', () => new THREE.OctahedronGeometry(0.3, 0)), m, 0, 0.42, 0);
      main.scale.set(0.8, 1.4, 0.8);
      g.add(main);
      for (const [x, z, k] of [[0.22, 0.05, 0.6], [-0.2, 0.08, 0.5], [0.02, -0.2, 0.45]]) { const b = mesh(sharedGeo('sea-oct', () => new THREE.OctahedronGeometry(0.3, 0)), m, x, 0.2, z); b.scale.set(0.5 * k, 1.2 * k, 0.5 * k); b.rotation.z = x * 1.5; g.add(b); }
      g.add(mesh(cyl(0.3, 0.34, 0.1, 8), 0x7a7090, 0, 0.05, 0));
      break;
    }
    case 'oldcoin': {
      const c = mesh(cyl(0.3, 0.3, 0.06, 18), COLORS.gold, 0, 0.3, 0);
      c.rotation.x = Math.PI / 2;
      g.add(c, mesh(box(0.15, 0.15, 0.07), 0xe0a400, 0, 0.3, 0.02, false));
      break;
    }
    case 'pearl':
      g.add(mesh(sph(0.22, 14, 10), toon(0xfff8f0, { emissive: 0x222222 }), 0, 0.22, 0));
      break;
    case 'crystalShell': {
      const sh = mesh(sph(0.35, 12, 8), toon(0xbff6ff, { emissive: 0x2a5a70 }), 0, 0.2, 0);
      sh.scale.set(1, 0.5, 0.8);
      g.add(sh);
      for (let i = 0; i < 5; i++) g.add(mesh(box(0.03, 0.05, 0.5), 0x8ff0ff, -0.2 + i * 0.1, 0.36, 0, false));
      break;
    }
    case 'goldcup':
      g.add(mesh(cyl(0.25, 0.12, 0.35, 12), COLORS.gold, 0, 0.45, 0), mesh(cyl(0.05, 0.05, 0.2, 6), COLORS.gold, 0, 0.18, 0), mesh(cyl(0.18, 0.2, 0.06, 12), COLORS.gold, 0, 0.05, 0), mesh(sph(0.06, 8, 6), 0xff5d73, 0, 0.45, 0.24, false));
      break;
    default:
      g.add(mesh(ico(0.3, 0), 0xc9a8ff, 0, 0.3, 0));
  }
  return g;
}

/** The model of anything in the sea by its id. */
export function makeAny(id) {
  if (CREATURES[id]?.shape) return makeFish(id);
  if (id === 'spiralShell' || id === 'conchShell') return makeShell(id);
  return makeSeaThing(id);
}

// ---------- small pictures ----------

const INKC = '#2b2340';
const SVG = {
  coin: `<circle cx="12" cy="12" r="8" fill="#ffd23f" stroke="${INKC}" stroke-width="1.4"/><circle cx="12" cy="12" r="5" fill="none" stroke="#e0a400" stroke-width="1.2"/>`,
  flippers: `<path d="M6 4 L10 4 L12 20 Q8 22 4 20Z" fill="#3ddc97" stroke="${INKC}" stroke-width="1.2" stroke-linejoin="round"/><path d="M14 4 L18 4 L20 20 Q16 22 12.5 20Z" fill="#3ddc97" stroke="${INKC}" stroke-width="1.2" stroke-linejoin="round"/>`,
  tank: `<rect x="7" y="5" width="10" height="16" rx="5" fill="#ffc93c" stroke="${INKC}" stroke-width="1.3"/><rect x="10" y="2" width="4" height="4" fill="#9a94b2" stroke="${INKC}" stroke-width="1"/><path d="M7 11 H17" stroke="${INKC}" stroke-width="1"/>`,
  seaLamp: `<path d="M8 9 H16 V18 Q12 21 8 18Z" fill="#ffd84a" stroke="${INKC}" stroke-width="1.2"/><circle cx="12" cy="13" r="2.6" fill="#fff8c0"/><path d="M10 9 V6 H14 V9" fill="none" stroke="${INKC}" stroke-width="1.2"/>`,
  scooter: `<ellipse cx="11" cy="13" rx="8" ry="4.5" fill="#ffc93c" stroke="${INKC}" stroke-width="1.2"/><circle cx="19" cy="13" r="2.5" fill="#9a94b2" stroke="${INKC}" stroke-width="1"/><path d="M5 9 L9 9" stroke="${INKC}" stroke-width="1.6"/>`,
  bag: `<path d="M5 9 Q12 6 19 9 L21 20 Q12 24 3 20 Z" fill="#ff8c42" stroke="${INKC}" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 9 Q8 2.500 12 2.500 Q16 2.500 16 9" fill="none" stroke="${INKC}" stroke-width="1.6"/><path d="M6 14 H18" stroke="#fff" stroke-width="1.6"/>`,
  net: `<circle cx="13" cy="10" r="7.500" fill="#bff6ff" fill-opacity=".7" stroke="${INKC}" stroke-width="1.3"/><circle cx="6" cy="18" r="3" fill="#bff6ff" stroke="${INKC}" stroke-width="1.1"/><circle cx="19" cy="20" r="2" fill="#bff6ff" stroke="${INKC}" stroke-width="1"/><path d="M9 7 Q11 4.500 14 4.500" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
};
let pictureFn = null;
export function setPictures(fn) { pictureFn = fn; }

/** A picture for an id: gear and coins are drawn, creatures and finds are photographed (thumbs.js). */
export function icon(id) {
  if (SVG[id]) return `<svg viewBox="0 0 24 24" class="sea-ico">${SVG[id]}</svg>`;
  const url = pictureFn?.(id);
  return url ? `<img class="sea-ico" src="${url}" alt="">` : '';
}

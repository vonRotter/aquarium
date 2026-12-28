import * as THREE from 'three';
import { toon } from '../core/palette.js';

// The whales: the little one who got lost, and its mother. They look along +x; the tail beats up and down.

const TOP = new THREE.Color(0x5b7fb8), BELLY = new THREE.Color(0xe6eefc), TOP_BIG = new THREE.Color(0x3d5a94);

function bodyGeo(baby) {
  // [x, half height, half width, middle height]: from the nose to the root of the tail
  const R = baby
    ? [[1.32, 0.02, 0.02, 0.02], [1.22, 0.26, 0.3, 0.02], [0.95, 0.5, 0.52, 0.03], [0.5, 0.63, 0.62, 0.04], [0, 0.62, 0.6, 0.03], [-0.5, 0.47, 0.44, 0.03], [-0.95, 0.28, 0.25, 0.06], [-1.35, 0.15, 0.12, 0.12]]
    : [[1.75, 0.02, 0.02, -0.02], [1.6, 0.24, 0.3, -0.02], [1.2, 0.46, 0.5, 0], [0.6, 0.6, 0.6, 0.02], [0, 0.58, 0.56, 0.03], [-0.7, 0.42, 0.38, 0.05], [-1.3, 0.24, 0.2, 0.08], [-1.8, 0.12, 0.09, 0.13]];
  const N = 26, P = [], C = [], I = [], c = new THREE.Color(), top = baby ? TOP : TOP_BIG;
  // more rings between the ones above, so the belly's folds and the back are round
  const curve = [0, 1, 2, 3].map((k) => new THREE.CatmullRomCurve3(R.map((r, i) => new THREE.Vector3(i, r[k], 0))));
  const M = 30;
  for (let j = 0; j <= M; j++) {
    const [x, h, w, y] = curve.map((q) => q.getPoint(j / M).y);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, s = Math.sin(a);
      const fold = s < -0.25 && x > 0 ? 1 - 0.035 * (0.5 + 0.5 * Math.cos(a * 22)) : 1;
      P.push(x, y + s * h * fold, Math.cos(a) * w * fold);
      c.copy(top).lerp(BELLY, THREE.MathUtils.smoothstep(-s, 0.12 - (x > 0.4 ? 0.1 : 0), 0.3));
      C.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/** A flat, rounded fin from a list of points, in the x-z plane. */
function fin(points, thick, col) {
  const s = new THREE.Shape();
  s.moveTo(...points[0]);
  s.splineThru(points.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.6, bevelSize: thick * 0.6, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  return new THREE.Mesh(g, toon(col));
}

export function makeWhale(baby = true) {
  const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo(baby), toon(0xffffff).clone());
  body.material.vertexColors = true;
  body.material.userData = {};
  body.material.side = THREE.DoubleSide;
  g.add(body);
  const col = baby ? 0x5b7fb8 : 0x3d5a94, k = baby ? 1 : 1.15, back = baby ? -1.3 : -1.75;
  // the tail: a stem on a pivot, and two flukes
  const tail = new THREE.Group();
  tail.position.set(back, 0.12, 0);
  const fluke = fin([[0.12, 0], [-0.1, 0.35], [-0.55, 0.78], [-0.42, 0.3], [-0.34, 0], [-0.42, -0.3], [-0.55, -0.78], [-0.1, -0.35], [0.12, 0]], 0.07, col);
  fluke.position.x = -0.12;
  tail.add(fluke);
  tail.scale.setScalar(k);
  g.add(tail);
  const fins = [1, -1].map((s) => {
    const p = new THREE.Group(), f = fin([[0.22, 0], [0.05, 0.42], [-0.35, 0.78], [-0.3, 0.36], [-0.2, 0]], 0.07, col);
    f.scale.set(1, 1, s);
    p.add(f);
    p.position.set(baby ? 0.5 : 0.62, -0.22, s * 0.5);
    g.add(p);
    return p;
  });
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), toon(col));
  dorsal.scale.set(1.4, 1, 0.35);
  dorsal.position.set(baby ? -0.45 : -0.75, baby ? 0.56 : 0.5, 0);
  dorsal.rotation.z = 0.5;
  g.add(dorsal);
  // eyes: round and shiny on the calf, sleepy and kind on the mother
  const eyes = [];
  for (const s of [1, -1]) {
    const e = new THREE.Group(), r = baby ? 0.115 : 0.07;
    e.add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), toon(0x1c1830)));
    const shine = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 8, 6), toon(0xffffff, { emissive: 0x888888 }));
    shine.position.set(r * 0.35, r * 0.45, s * r * 0.75);
    e.add(shine);
    e.position.set(baby ? 0.93 : 1.13, baby ? 0.06 : -0.02, s * (baby ? 0.49 : 0.485));
    g.add(e);
    eyes.push(e);
    if (baby) {
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(0xffa8b8));
      blush.scale.set(1, 0.6, 0.3);
      blush.position.set(0.86, -0.14, s * 0.51);
      g.add(blush);
    }
  }
  g.userData = { body, tail, fins, eyes };
  return g;
}

/** swim: 0 still .. 1 as fast as it can. */
export function animateWhale(w, t, swim = 0.4) {
  const U = w.userData, sp = 1.6 + swim * 3.4, a = 0.14 + swim * 0.24;
  U.tail.rotation.z = Math.sin(t * sp) * a;
  U.body.rotation.z = Math.sin(t * sp + 1.2) * a * 0.12;
  U.fins.forEach((f, i) => { f.rotation.x = (i ? -1 : 1) * (0.35 + Math.sin(t * sp * 0.5 + 0.6) * 0.25); f.rotation.y = (i ? 1 : -1) * 0.15; });
  const blink = Math.sin(t * 0.9) > 0.985 ? 0.12 : 1;
  for (const e of U.eyes) e.scale.y = blink;
}

/** A few slow notes of whale song (the calf's are high, the mother's are low). */
export function whaleSong(audio, baby = false, vol = 0.09) {
  const base = baby ? 440 : 165;
  [[1, 0.9, 1.5, 0], [1.5, 0.7, 0.75, 0.75], [1.33, 1.4, 0.6, 1.4]].forEach(([f, d, sl, at]) => audio.tone(base * f, d, { type: 'sine', vol, slide: sl, delay: at, attack: 0.18 }));
}

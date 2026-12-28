import * as THREE from 'three';
import { basic } from '../core/palette.js';
import { timingScale } from '../core/assist.js';
import { t, tFor } from '../core/i18n.js';
import { esc } from '../core/ui.js';
import { makeWhale, animateWhale, whaleSong } from './whale.js';
import { makeJelly, animateJelly } from './creatures.js';
import { CREATURE_IDS, CREATURES, makeAny } from './things.js';

// The last dive: a little whale is tangled in an old net at the bottom of the trench, and its mother sings for it
// somewhere in the night. Untangle it, and lead it home:
//   - it follows close behind, as fast as it can; too far away, and it stops and calls
//   - it has to breathe: big bubbles rise from the vents, and it takes one when it swims through
//   - it does not dare go into a cloud of ink: blow the cloud away with a net
//   - jellies in rows go up and down: one touch, and it darts back and loses breath
//   - streams carry you both, one way or the other
// Out of breath: back to the last vent. The song leads east first, to the cave's mouth, and that is only the echo.

const clamp = THREE.MathUtils.clamp;
const BREATH = 22, STEP = 3; // seconds of air, and how far behind you it swims
const REST = [{ x: 1.6, y: -30.5 }, { x: 10, y: -19 }, { x: 24, y: -7 }, { x: 40, y: -7 }, { x: 24, y: -7, back: true }, { x: -10, y: -19 }, { x: -23, y: -7 }, { x: -31, y: -7 }];
const CLOUDS = [[0.2, -23.6, 2.6], [8.2, -21, 2], [16.8, -12.6, 2.3], [31, -6, 2.6], [-3, -8.5, 3], [-16.6, -13, 2.4], [-27, -5.5, 2.8]];
// rows of jellies: x, the middle, how far they swing, how fast; two in a row keep a gap between them
const JELLIES = [[12.4, -16.5, 1.9, 1.1, 0], [14.6, -14.5, 1.9, 1.1, 2.4], [28, -5, 2.3, 0.9, 1], [34.6, -5, 2.3, 1.15, 3], [36.4, -5, 2.3, 1.15, 0.4], [7, -6, 2.8, 0.8, 0], [3, -5, 2.8, 1, 2], [-8.4, -9, 2.8, 0.9, 1.2], [-12.6, -15.5, 1.9, 1.2, 3], [-19.6, -6.5, 2.1, 1.1, 0.6], [-29.2, -5, 2.3, 1.2, 2]];
// streams: from, to, their middle and half height, and the push (m/s)
const STREAMS = [[17, 23, -5, 3, 2.4], [-7, 20, -3.2, 2.4, 3], [-14, 14, -13, 2.2, -3.2]];
const MOTHER = { x: -38, y: -4.6 };

/** A big bubble of air: clear, with a rim and a glint. */
function airBubble() {
  const m = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), g = new THREE.Group();
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), m(0xffffff, 0.95));
  glint.position.set(-0.2, 0.22, 0.45);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), m(0xbff6ff, 0.3)), new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.04, 8, 32), m(0xeaffff, 0.95)), glint);
  g.traverse((o) => { o.renderOrder = 22; });
  return g;
}

export class Song {
  constructor(host, floorY) {
    this.host = host;
    this.floorY = floorY;
    const sc = host.scene, r = host.rand;
    this.root = new THREE.Group();
    sc.add(this.root);
    this.baby = makeWhale(true);
    this.baby.scale.setScalar(0.95);
    this.root.add(this.baby);
    host.night.addHalo(this.baby, 0x7fb4ff, 1.1).children[1].visible = false;
    this.w = { x: -1.2, y: floorY(-1.2) + 1.3, vx: 0, vy: 0, yaw: 0, breath: BREATH, shy: 0, far: false };
    this.stage = 'net'; // net, east, west, home
    this.at = 0; // the last vent they rested at
    this.sing = 3;
    this.rings = [];
    // three knots of the old net
    this.knots = [[-0.95, 0.75], [1.15, 0.5], [0.1, -0.95]].map(([x, y]) => {
      const g = new THREE.Mesh(new THREE.TorusKnotGeometry(0.2, 0.07, 48, 6), basic(0xffd27a));
      g.position.set(this.w.x + x, this.w.y + y, 0.7);
      this.root.add(g);
      return { g, x: this.w.x + x, y: this.w.y + y, off: false };
    });
    this.web = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 9), new THREE.MeshBasicMaterial({ color: 0xc9a878, wireframe: true, transparent: true, opacity: 0.55 }));
    this.web.scale.set(1.15, 0.72, 0.7);
    this.web.position.set(this.w.x, this.w.y, 0);
    this.root.add(this.web);
    this.clouds = CLOUDS.map(([x, y, s]) => this.cloud(x, y, s));
    this.jellies = JELLIES.map(([x, y, amp, sp, ph], i) => {
      const g = makeJelly([0xff9fd0, 0xc9a8ff, 0x8ff0ff][i % 3], { glow: true });
      this.root.add(g);
      host.night.addHalo(g, [0xff9fd0, 0xc9a8ff, 0x8ff0ff][i % 3], 0.9);
      return { g, x, y0: y, y, amp, sp, ph };
    });
    this.streams = STREAMS.map(([x0, x1, y, h, push]) => {
      const n = 60, pos = new Float32Array(n * 6), P = Array.from({ length: n }, () => ({ x: x0 + r() * (x1 - x0), y: y + (r() * 2 - 1) * h, z: -0.8 + r() * 1.4, s: 0.7 + r() * 0.6 }));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.75, depthWrite: false }));
      m.renderOrder = 22;
      m.frustumCulled = false;
      this.root.add(m);
      return { x0, x1, y, h, push, P, g };
    });
    this.vents = REST.filter((v) => !v.back).map((v, i) => {
      const halo = new THREE.Group();
      halo.position.set(v.x, floorY(v.x) + 0.3, 0.2);
      this.root.add(halo);
      const h = host.night.addHalo(halo, 0x8fd8ff, 0.8);
      h.children[1].visible = false; // (a soft light, no bright core)
      h.userData.halo.material.opacity = 0.22;
      return { x: v.x, y: floorY(v.x) + 0.3, t: 0.6 + (i % 3) * 0.8 };
    });
    this.airs = [];
    for (const o of [...host.chests, ...host.clams, ...host.cavePicks]) o.g.visible = false; // (tonight is not for treasure)
    host.diver.x = 3.4; host.diver.y = -26;
  }

  cloud(x, y, s) {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x150f28, transparent: true, opacity: 0.86, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = i ? s * 0.55 : 0, m = new THREE.Mesh(new THREE.SphereGeometry(s * (0.5 + (i % 3) * 0.08), 14, 10), mat);
      m.position.set(Math.cos(a) * d, Math.sin(a) * d, -0.4 + (i % 2) * 0.5);
      m.renderOrder = 21;
      g.add(m);
    }
    g.position.set(x, y, 0.4);
    this.root.add(g);
    this.host.night.addHalo(g, 0x9a7ad8, s * 0.8);
    return { g, mat, x, y, s, gone: 0, hp: 2 };
  }

  get P() { return this.host.players[0]; }
  /** Where the song comes from now. */
  get goal() { return this.stage === 'east' ? { x: 41, y: -5 } : MOTHER; }

  nearest() {
    if (this.stage !== 'net') return null;
    const D = this.host.diver, k = this.knots.filter((q) => !q.off).sort((a, b) => Math.hypot(D.x - a.x, D.y - a.y) - Math.hypot(D.x - b.x, D.y - b.y))[0];
    if (!k || Math.hypot(D.x - k.x, D.y - k.y) > 1.5) return null;
    return { text: tFor(this.P, 'aq.song.knot', { n: this.knots.filter((q) => !q.off).length }), fn: () => this.untie(k) };
  }

  untie(k) {
    k.off = true;
    k.g.removeFromParent();
    this.host.game.audio.play('pop');
    const left = this.knots.filter((q) => !q.off).length;
    this.web.material.opacity = 0.18 + left * 0.12;
    if (left) return;
    this.web.removeFromParent();
    this.stage = 'east';
    this.host.game.audio.play('rescue');
    whaleSong(this.host.game.audio, true);
    this.host.tell('aq.song.free', null, 4600);
  }

  /** A net from the diver: it blows ink away. */
  hit(b) {
    for (const c of this.clouds) {
      if (c.gone || Math.hypot(b.x - c.x, b.y - c.y) > c.s + 0.5) continue;
      c.hp--;
      this.host.puffs.burst(new THREE.Vector3(b.x, b.y, 0.6), 0x3a2f55, { count: 12, speed: 2.4, up: 0.5, size: 0.35, life: 1.1, gravity: 0 });
      this.host.game.audio.play('splat');
      if (c.hp <= 0) c.gone = 0.01;
      return true;
    }
    return false;
  }

  /** The push of the streams at a place. */
  push(x, y) {
    for (const s of this.streams) if (x > s.x0 && x < s.x1 && Math.abs(y - s.y) < s.h && (s.push > 0 ? this.stage !== 'net' : this.stage === 'west')) return s.push * Math.min(1, (s.h - Math.abs(y - s.y)) * 1.5);
    return 0;
  }

  update(dt) {
    const H = this.host, D = H.diver, W = this.w, tm = H.time;
    if (!this.over) { const p = this.push(D.x, D.y); D.x += p * dt; }
    this.moveBaby(dt);
    this.draw(dt, tm);
    if (this.over) { this.finale(dt); return; }
    // the song: from where the mother is
    this.sing -= dt;
    if (this.sing <= 0) {
      this.sing = 6.5;
      whaleSong(H.game.audio, false, 0.07);
      const g = this.goal, a = Math.atan2(g.y - D.y, g.x - D.x);
      for (let i = 0; i < 3; i++) this.rings.push({ t: -i * 0.35, x: D.x + Math.cos(a) * 6, y: D.y + Math.sin(a) * 4.4, a });
    }
    if (this.stage === 'net') return;
    // air from the vents, and a rest there
    for (const v of this.vents) {
      v.t -= dt;
      if (v.t > 0) continue;
      v.t = 3.4;
      const g = airBubble();
      this.root.add(g);
      this.airs.push({ g, x: v.x, y: v.y, v });
    }
    for (const a of [...this.airs]) {
      a.y += dt * 1.5;
      a.g.position.set(a.x + Math.sin(tm * 1.6 + a.y) * 0.3, a.y, 0.4);
      const got = Math.hypot(W.x - a.x, W.y - a.y) < 1.7;
      if (!got && a.y < -0.8) continue;
      if (got) this.breathe(a.v);
      H.puffs.burst(a.g.position, 0xffffff, { count: 8, speed: 2, up: 1, size: 0.16, life: 0.6, gravity: 2 });
      a.g.removeFromParent();
      a.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      this.airs.splice(this.airs.indexOf(a), 1);
    }
    W.breath -= dt / timingScale(this.P, H.game);
    if (W.y > -2.2) W.breath = Math.min(BREATH, W.breath + dt * 14); // (it can breathe at the surface, too)
    if (W.breath < 9 && !this.low) { this.low = true; H.tell('aq.song.low', null, 2600); H.game.audio.play('beep'); }
    if (W.breath <= 0) this.back();
    if (this.stage === 'east' && W.x > 37) {
      this.stage = 'west';
      this.sing = 4.5;
      whaleSong(H.game.audio, false, 0.05);
      H.tell('aq.song.echo', null, 5200);
    }
    if (this.stage === 'west' && Math.hypot(W.x - MOTHER.x, W.y - MOTHER.y) < 6.5) this.home();
  }

  breathe(v) {
    const W = this.w, i = REST.findIndex((q) => q.x === v.x && !!q.back === (this.stage === 'west' && REST.some((z) => z.back && z.x === v.x)));
    if (W.breath < BREATH * 0.7) { this.host.game.audio.play('bubble'); this.host.tell('aq.song.air', null, 1100); }
    W.breath = BREATH;
    this.low = false;
    if (i > this.at) this.at = i;
  }

  /** Out of breath: both back to the last vent, with everything they have cleared still clear. */
  back() {
    const R = REST[this.at], H = this.host, W = this.w;
    H.game.audio.play('leave');
    H.tell('aq.song.back', null, 3200);
    Object.assign(W, { x: R.x, y: this.floorY(R.x) + 2, vx: 0, vy: 0, breath: BREATH, shy: 0 });
    Object.assign(H.diver, { x: R.x + (this.stage === 'west' ? -2 : 2), y: W.y + 0.4, vx: 0, vy: 0 });
    H.camPos.set(H.diver.x, H.diver.y, 14);
    this.low = false;
    this.fails = (this.fails || 0) + 1;
  }

  moveBaby(dt) {
    const H = this.host, D = H.diver, W = this.w;
    if (this.stage === 'net') { W.yaw = D.x > W.x ? 0 : Math.PI; return; }
    if (this.over) return;
    const dx = D.x - W.x, dy = D.y - W.y, d = Math.hypot(dx, dy) || 1;
    W.shy = Math.max(0, W.shy - dt);
    let want = 0;
    if (d > 11) { if (!W.far) { W.far = true; whaleSong(H.game.audio, true, 0.07); H.tell('aq.song.wait', null, 2000); } } else if (d < 9.5) W.far = false;
    if (!W.shy && !W.far && d > STEP) want = Math.min(5.6, (d - STEP) * 2.6 + 0.6);
    let vx = (dx / d) * want, vy = (dy / d) * want;
    // it does not dare go into the ink: it waits at the edge
    this.dark = false;
    for (const c of this.clouds) {
      if (c.gone) continue;
      const cx = c.x - W.x, cy = c.y - W.y, cd = Math.hypot(cx, cy) || 1;
      if (cd < c.s + 1.3) {
        const into = (vx * cx + vy * cy) / cd;
        if (into > 0) { vx -= (cx / cd) * into; vy -= (cy / cd) * into; this.dark = true; }
        if (cd < c.s + 0.9) { vx -= (cx / cd) * 1.5; vy -= (cy / cd) * 1.5; }
      }
    }
    if (this.dark && !this.darkTold) { this.darkTold = true; H.tell('aq.song.dark', null, 3400); }
    if (!W.shy) { const k = Math.min(1, dt * 3.5); W.vx += (vx - W.vx) * k; W.vy += (vy - W.vy) * k; } else { W.vx *= 1 - dt; W.vy *= 1 - dt; }
    W.x += (W.vx + this.push(W.x, W.y)) * dt;
    W.y += W.vy * dt;
    W.y = clamp(W.y, this.floorY(W.x) + 0.9, -1.1);
    W.x = clamp(W.x, -44, 44.5);
    if (Math.abs(W.vx) > 0.5) W.yaw = W.vx > 0 ? 0 : Math.PI;
    // the jellies
    for (const j of this.jellies) {
      if (W.shy <= 0 && Math.hypot(W.x - j.x, W.y - j.y) < 1.35) {
        W.shy = 1.1;
        const s = Math.sign(W.x - j.x) || (this.stage === 'west' ? 1 : -1);
        W.vx = s * 7; W.vy = (W.y - j.y) * 1.5;
        W.breath = Math.max(2.5, W.breath - 5);
        H.game.audio.play('dizzy');
        if (!this.stungTold) { this.stungTold = true; H.tell('aq.song.jelly', null, 3000); }
      }
      if (Math.hypot(D.x - j.x, D.y - j.y) < 1.0 && !(this.cd > H.time)) { this.cd = H.time + 1; D.vx = (Math.sign(D.x - j.x) || 1) * 6; H.game.audio.play('beep'); }
    }
  }

  draw(dt, tm) {
    const W = this.w, B = this.baby, sp = Math.hypot(W.vx, W.vy);
    this.yaw = (this.yaw ?? 0) + Math.atan2(Math.sin(W.yaw - (this.yaw ?? 0)), Math.cos(W.yaw - (this.yaw ?? 0))) * Math.min(1, dt * 4);
    B.position.set(W.x + (this.dark ? Math.sin(tm * 30) * 0.03 : 0), W.y + Math.sin(tm * 1.3) * 0.12, -0.2);
    B.rotation.set(0, this.yaw + (Math.cos(this.yaw) > 0 ? -0.3 : 0.3), clamp(W.vy * 0.09, -0.5, 0.5));
    animateWhale(B, tm, clamp(sp / 5, 0.1, 1));
    for (const k of this.knots) if (!k.off) { k.g.rotation.z += dt; k.g.scale.setScalar(1 + Math.sin(tm * 5) * 0.12); }
    for (const c of this.clouds) {
      if (c.gone > 1.2) { if (c.g.visible) c.g.visible = false; continue; }
      c.g.rotation.z += dt * 0.12;
      if (c.gone) { c.gone += dt; c.g.scale.setScalar(1 + c.gone * 0.8); c.mat.opacity = 0.86 * Math.max(0, 1 - c.gone / 1.1); } else c.g.scale.setScalar((c.hp < 2 ? 0.8 : 1) * (1 + Math.sin(tm + c.x) * 0.04));
    }
    for (const j of this.jellies) {
      j.y = j.y0 + Math.sin(tm * j.sp + j.ph) * j.amp;
      j.g.position.set(j.x, j.y, 0);
      animateJelly(j.g, tm + j.ph);
    }
    for (const s of this.streams) {
      const on = s.push > 0 ? this.stage !== 'net' : this.stage === 'west', a = s.g.attributes.position, L = Math.sign(s.push);
      s.P.forEach((p, i) => {
        p.x += s.push * 1.6 * p.s * dt * (on ? 1 : 0);
        if (p.x > s.x1) p.x = s.x0; if (p.x < s.x0) p.x = s.x1;
        a.setXYZ(i * 2, p.x, p.y + Math.sin(p.x + p.s * 9) * 0.12, on ? p.z : 99);
        a.setXYZ(i * 2 + 1, p.x + L * 0.9, p.y + Math.sin(p.x + L * 0.9 + p.s * 9) * 0.12, on ? p.z : 99);
      });
      a.needsUpdate = true;
    }
    for (const q of [...this.rings]) {
      q.t += dt;
      if (q.t < 0) continue;
      if (!q.g) { q.g = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 6, 28, 1.7), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, depthWrite: false })); q.g.rotation.z = q.a - 0.85; q.g.renderOrder = 23; this.root.add(q.g); }
      q.g.position.set(q.x - Math.cos(q.a) * q.t * 2.6, q.y - Math.sin(q.a) * q.t * 2.6, 0.8);
      q.g.material.opacity = 0.9 * Math.sin(Math.PI * Math.min(1, q.t / 1.6));
      q.g.scale.setScalar(1 + q.t * 0.4);
      if (q.t > 1.6) { q.g.removeFromParent(); q.g.geometry.dispose(); q.g.material.dispose(); this.rings.splice(this.rings.indexOf(q), 1); }
    }
  }

  // ---------- home ----------

  home() {
    const H = this.host;
    this.over = { t: 0 };
    for (const c of this.clouds) c.gone ||= 0.01; // (nothing is dark any more)
    H.hud.keys.style.display = 'none';
    this.stage = 'home';
    H.save.home = true;
    H.game.roster.save();
    H.tellHome();
    H.game.audio.play('fanfare');
    whaleSong(H.game.audio, false, 0.12);
    const m = this.mother = makeWhale(false);
    m.scale.setScalar(4.2);
    m.position.set(MOTHER.x - 14, MOTHER.y - 2.4, -7);
    this.root.add(m);
    H.night.addHalo(m, 0xbfe4ff, 2.2);
    // everybody the child has met comes to see
    this.guests = CREATURE_IDS.map((id, i) => {
      const g = new THREE.Group(), a = makeAny(id);
      g.add(a);
      g.position.set(H.diver.x + (i % 2 ? 16 : -4) + i, -9 + (i % 5), 0.5);
      this.root.add(g);
      if (CREATURES[id].glow) H.night.addHalo(g, CREATURES[id].glow, 0.6);
      return { g, i };
    });
    H.tell('aq.song.home', null, 5600);
  }

  finale(dt) {
    const O = this.over, H = this.host, W = this.w, D = H.diver, tm = H.time;
    O.t += dt;
    H.night.radius = Math.min(30, (H.night.radius || 6) + dt * 7); // (the night lights up)
    if (H.night.uni) H.night.uni.uR.value = H.night.radius;
    const k = Math.min(1, dt * 0.9), M = this.mother;
    M.position.x += (MOTHER.x + 2 - M.position.x) * k;
    M.rotation.set(0, -0.25, Math.sin(tm * 0.6) * 0.04);
    animateWhale(M, tm, 0.25);
    const tx = MOTHER.x + 4.4 + Math.sin(tm * 0.8) * 0.8, ty = MOTHER.y + 0.6 + Math.cos(tm * 0.8) * 0.5;
    W.vx = (tx - W.x) * 1.3; W.vy = (ty - W.y) * 1.3;
    W.x += W.vx * dt; W.y += W.vy * dt;
    W.yaw = O.t > 2 ? Math.PI : W.yaw;
    D.vx = (MOTHER.x + 9.5 - D.x) * 1.4; D.vy = (-5.2 - D.y) * 1.4; D.dir = -1;
    for (const j of this.jellies) j.g.scale.setScalar(Math.max(0.001, 1 - O.t / 2)); // (the jellies let them be)
    for (const q of this.guests) {
      const a = (q.i / this.guests.length) * Math.PI * 2 + tm * 0.12, x = MOTHER.x + 4 + Math.cos(a) * 9.5, y = -5.4 + Math.sin(a) * 3.6;
      q.g.position.x += (x - q.g.position.x) * Math.min(1, dt * 1.2);
      q.g.position.y += (clamp(y, this.floorY(x) + 0.6, -1.4) - q.g.position.y) * Math.min(1, dt * 1.2);
      q.g.position.z = 0.6;
      q.g.rotation.y = Math.sin(a) > 0 ? Math.PI : 0;
    }
    if (O.t > 2 && !O.sung) { O.sung = true; whaleSong(H.game.audio, true, 0.1); H.confetti.burst(new THREE.Vector3(W.x, W.y + 1, 1), 0, { count: 90, speed: 6, up: 5, life: 2.2, gravity: -2, colors: [0xffd23f, 0xbfe4ff, 0xff9fd0, 0xffffff] }); }
    if (O.t > 7 && !O.card) { O.card = true; H.songCard(); }
  }

  hudHtml() {
    if (this.over) return '';
    const n = this.knots.filter((q) => !q.off).length;
    if (this.stage === 'net') return esc(t('aq.song.hudNet', { n }));
    const k = clamp(this.w.breath / BREATH, 0, 1);
    return `<div class="dv-calf ${k < 0.35 ? 'low' : ''}"><span>${esc(t('aq.song.hud'))}</span><div class="bar"><i style="width:${(k * 100).toFixed(0)}%"></i></div></div>`;
  }
}

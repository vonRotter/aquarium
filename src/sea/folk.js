import * as THREE from 'three';
import { toon } from '../core/palette.js';
import { timingScale } from '../core/assist.js';
import { mesh, sph } from './kit.js';
import { CREATURES, makeAny } from './things.js';
import { swishFish } from './creatures.js';

// Everybody who can be netted, each with a way of its own (things.js says who does what). The net itself is in dive.js:
// it asks hit() what it caught.

const clamp = THREE.MathUtils.clamp;
const TIRED = 3.6, PUFF_NEAR = 3.2, HIDE_NEAR = 1.9, BIG_SECS = 6;
export const BIG_NETS = 3;

/** The ones who glow are drawn over the dark (night.js hangs it in front of the sea), in light of their own. */
function shineThrough(model) {
  const own = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (!own.has(o.material)) {
      const m = o.material.clone();
      m.userData = {};
      m.transparent = true;
      if (m.emissive) m.emissive.lerp(m.color, 0.45);
      own.set(o.material, m);
    }
    o.material = own.get(o.material);
    o.renderOrder = 22;
  });
}

export class Folk {
  /** host: the dive; when: 'd', 'e' or 'n'; xIn(zone): a place to live; ceilings: how high each zone goes. */
  constructor(host, { floorY, when, xIn, ceilings, xMin, xMax }) {
    Object.assign(this, { host, floorY, ceilings, xMin, xMax });
    this.list = [];
    const r = host.rand;
    for (const [id, def] of Object.entries(CREATURES)) {
      if (!def.when.includes(when) || (def.zone === 4 && !host.save.seaLamp)) continue;
      const home = xIn(def.zone);
      const pack = def.way === 'school' ? { x: home, y: -4.5, dir: r() < 0.5 ? -1 : 1, vy: 0, turn: 0, hx: home } : null;
      for (let i = 0; i < def.n; i++) this.add(id, def, pack ? home : i ? xIn(def.zone) : home, pack, i);
    }
    // the cave is always dark: a lantern fish or two live there at any time of day
    if (host.save.seaLamp && when !== 'n') this.add('lanternfish', { ...CREATURES.lanternfish, zone: 4 }, 51, null, 0);
  }

  add(id, def, x, pack, i) {
    const r = this.host.rand, fy = this.floorY(x);
    const model = makeAny(id), g = new THREE.Group();
    if (id === 'shrimp') model.scale.multiplyScalar(1.3);
    g.add(model);
    const low = this.ceilings[def.zone];
    let y = def.floor || def.way === 'hide' ? fy + 0.12 : Math.min(low - 1, fy + 1.2 + r() * 3);
    if (def.way === 'leap') y = -1.7;
    g.position.set(x, y, 0);
    this.host.scene.add(g);
    if (def.glow) shineThrough(model);
    if (def.glow) this.host.night.addHalo(g, def.glow, id === 'moonJelly' ? 0.8 : 0.55);
    this.list.push({ id, def, g, model, x, y, hx: x, hy: y, tx: x, ty: y, wait: r() * 2, dir: i % 2 ? -1 : 1, ph: r() * 6, state: 'free', pack, i, base: model.scale.x, buried: def.way === 'hide' ? 1 : 0, t: 0 });
  }

  /** How near a net must come. */
  reach(c) { return (this.host.save.net ? 1.45 : 1.0) + (c.def.size || 0.6) * 0.3; }

  /** A net at b: caught somebody (the net is used up), or was bounced or dodged. */
  hit(b) {
    for (const c of this.list) {
      if (c.state !== 'free') continue;
      const d = Math.hypot(c.x - b.x, c.y - b.y), way = c.def.way;
      if (way === 'jet' && !(c.tired > 0) && !(c.dash > 0) && d < 2.3) { this.jet(c, b); continue; }
      if (d > this.reach(c) || c.buried > 0.5 || c.y > -0.6) continue;
      if (!this.host.room(c.id)) return true; // (the bag is full: it swims on)
      if (way === 'puff' && c.puff > 0.4) { this.tip('puff'); this.host.game.audio.play('boing'); c.dash = 0.3; return true; }
      if (way === 'big') {
        c.nets = (c.nets || 0) + 1;
        c.netT = BIG_SECS * timingScale(this.host.players[0], this.host.game);
        this.host.game.audio.play('pop');
        this.ring(c);
        if (c.nets < BIG_NETS) { this.tip('big', { n: BIG_NETS - c.nets }); return true; }
      }
      this.net(c, b);
      return true;
    }
    return false;
  }

  net(c, b) {
    c.state = 'caught';
    c.t = 0;
    c.bubble = b.m;
    b.kept = true; // (the bubble carries it home)
    this.host.game.audio.play('pop');
  }

  ring(c) {
    const m = mesh(sph(0.75, 14, 10), toon(0xbff6ff, { transparent: true, opacity: 0.35 }), (c.nets - 2) * 0.55, 0, 0.2, false);
    c.g.add(m);
    (c.rings ||= []).push(m);
  }

  jet(c, b) {
    const a = Math.atan2(c.y - b.y, c.x - b.x);
    c.dash = 0.5; c.dx = Math.cos(a) || 1; c.dy = c.def.floor ? 0.25 : Math.sin(a) * 0.6;
    c.after = TIRED;
    this.host.puffs.burst(new THREE.Vector3(c.x, c.y, 0.4), 0x3a2f55, { count: 16, speed: 1.6, up: 0.6, size: 0.4, life: 1.6, gravity: 0 });
    this.host.game.audio.play('dash');
    this.tip('jet');
  }

  /** One line about how to do it, the first time in a dive that it goes wrong. */
  tip(way, vars) {
    if (way !== 'big' && this.tipped?.has(way)) return;
    (this.tipped ||= new Set()).add(way);
    this.host.tell(`aq.tip.${way}`, vars, 2600);
  }

  update(dt) {
    const packs = new Set();
    for (const c of this.list) {
      if (c.state === 'gone') continue;
      if (c.state === 'caught') { this.carry(c, dt); continue; }
      c.ph += dt;
      if (c.pack && !packs.has(c.pack)) { packs.add(c.pack); this.steer(c.pack, dt); }
      const x = c.x;
      this[c.def.way === 'jet' ? 'jetSwim' : c.def.way](c, dt);
      c.x = clamp(c.x, c.def.zone === 4 ? 47.5 : this.xMin + 1, this.xMax - 1);
      const fl = this.floorY(c.x);
      if (c.def.way !== 'leap') c.y = c.def.floor && !(c.dash > 0) ? Math.max(fl + 0.05, c.y - dt * 2) : clamp(c.y, fl + (c.buried ? -0.02 : 0.5), -1.2);
      if (Math.abs(c.x - x) > dt * 0.3) c.dir = Math.sign(c.x - x);
      const still = c.def.floor || c.buried > 0.5;
      c.g.position.set(c.x, c.y + (still ? 0 : Math.sin(c.ph * 2) * 0.1), 0);
      const yaw = still ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? -0.35 : Math.PI + 0.35;
      c.yaw = (c.yaw ?? yaw) + Math.atan2(Math.sin(yaw - (c.yaw ?? yaw)), Math.cos(yaw - (c.yaw ?? yaw))) * Math.min(1, dt * 5);
      c.g.rotation.y = c.yaw;
      if (c.def.way !== 'leap') c.model.rotation.z = still ? 0 : Math.sin(c.ph * 6) * 0.08;
      swishFish(c.model, c.ph * (c.dash > 0 ? 2 : 1), c.x, true);
    }
  }

  carry(c, dt) {
    const D = this.host.diver;
    c.t += dt;
    c.x += (D.x - c.x) * Math.min(1, dt * 4);
    c.y += (D.y - c.y) * Math.min(1, dt * 4) + dt * 0.5;
    c.bubble.position.set(c.x, c.y, 0.3);
    c.bubble.scale.setScalar(1.3 + (c.def.size || 0.7) * 0.6);
    c.g.position.set(c.x, c.y, 0.3);
    if (c.t < 0.6) return;
    c.state = 'gone';
    c.g.removeFromParent();
    c.bubble.removeFromParent();
    this.host.caught(c.id);
  }

  // ---------- the ways ----------

  near(c) { const D = this.host.diver; return Math.hypot(D.x - c.x, D.y - c.y); }

  /** Swim towards (tx, ty) at a speed. */
  go(c, sp, dt) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
    if (d > 0.05) { c.x += (dx / d) * Math.min(d, sp * dt); c.y += (dy / d) * Math.min(d, sp * dt); }
    return d;
  }

  /** Potter about at home. */
  roam(c, dt, sp = 1) {
    c.wait -= dt;
    if (c.wait <= 0) {
      const wide = c.def.zone === 4 ? 4 : c.def.zone === 3 ? 5 : 8;
      c.wait = 1.5 + Math.random() * 2.5;
      c.tx = c.hx + (Math.random() - 0.5) * wide;
      c.ty = c.def.floor ? c.y : Math.min(this.ceilings[c.def.zone] - 0.8, c.hy + (Math.random() - 0.5) * 3);
    }
    this.go(c, sp, dt);
  }

  away(c, sp, dt) {
    const D = this.host.diver, d = this.near(c) || 1;
    c.tx = c.x + ((c.x - D.x) / d) * 3; c.ty = c.def.floor ? c.y : c.y + ((c.y - D.y) / d) * 2;
    c.wait = 0.8;
    this.go(c, sp, dt);
  }

  calm(c, dt) { if (this.near(c) < 2.2) this.away(c, 1.7, dt); else this.roam(c, dt); }

  shy(c, dt) {
    const D = this.host.diver, d = this.near(c), fast = Math.hypot(D.vx, D.vy) > this.host.speed * 0.55;
    c.rest = (c.rest || 0) - dt;
    if (!(c.dash > 0) && c.rest <= 0 && (d < 1.7 || (d < 3.6 && fast))) { c.dash = 1; this.host.game.audio.play('whoosh'); if (fast) this.tip('shy'); }
    if (c.dash > 0) { c.dash -= dt; this.away(c, 7.5, dt); if (c.dash <= 0) c.rest = 1.6; } else this.roam(c, dt);
  }

  /** The five together: which way, and how fast. */
  steer(P, dt) {
    const D = this.host.diver, d = Math.hypot(D.x - P.x, D.y - P.y);
    P.turn -= dt;
    P.fast = Math.max(0, (P.fast || 0) - dt);
    if (d < 4.2 && P.turn <= 0) { // as one, away and past
      P.dir = Math.sign(P.x - D.x) || 1; P.vy = (P.y > D.y ? 1 : -1) * 2.2; P.turn = 1.2; P.fast = 1.1;
      if (!this.packTold) { this.packTold = true; this.tip('school'); }
    }
    if (Math.abs(P.x - P.hx) > 9 && Math.sign(P.x - P.hx) === P.dir && !P.fast) P.dir *= -1;
    if (P.x < this.xMin + 4) P.dir = 1;
    if (P.x > 42) P.dir = -1; // (the cave's mouth is not for them)
    if (!P.fast) P.vy += ((-4.5 - P.y) * 0.5 - P.vy) * Math.min(1, dt * 2);
    P.x += P.dir * (P.fast ? 6 : 2.4) * dt;
    P.y = clamp(P.y + P.vy * dt, -7.4, -2.2);
  }

  school(c, dt) {
    const P = c.pack, a = c.i * 1.26;
    c.tx = P.x + Math.cos(a) * 1.5 - P.dir * 0.4; c.ty = P.y + Math.sin(a) * 0.95;
    this.go(c, P.fast ? 8 : 4, dt);
  }

  puff(c, dt) {
    const want = this.near(c) < PUFF_NEAR ? 1 : 0;
    c.hold = want ? 1.8 : Math.max(0, (c.hold || 0) - dt);
    const k = c.puff = (c.puff || 0) + ((c.hold > 0 ? 1 : 0) - (c.puff || 0)) * Math.min(1, dt * (c.hold > 0 ? 9 : 3));
    c.model.scale.setScalar(c.base * (1 + k * 0.85));
    c.dash = Math.max(0, (c.dash || 0) - dt);
    if (k > 0.4) c.y += Math.sin(c.ph * 2) * dt * 0.4; else this.roam(c, dt, 0.8);
  }

  hide(c, dt) {
    if (c.dash > 0) {
      c.dash -= dt; c.buried = 0;
      this.go(c, 6.2, dt);
      return;
    }
    const fl = this.floorY(c.x) + 0.06;
    if (c.y > fl + 0.08) { c.y -= dt * 2.4; c.buried = 0; return; } // sinking down to the sand again
    if (!c.buried) this.host.puffs.burst(new THREE.Vector3(c.x, fl, 0.3), 0xf0dca4, { count: 8, speed: 1.4, up: 0.8, size: 0.22, life: 0.7, gravity: -1 });
    c.buried = 1; c.y = fl;
    c.model.scale.y = c.base * 0.5;
    if (this.near(c) > HIDE_NEAR) return;
    const D = this.host.diver, side = c.x > D.x ? 1 : -1;
    c.dash = 1.3; c.buried = 0; c.model.scale.y = c.base;
    c.tx = c.x + side * 9; c.ty = c.y + 2.6;
    this.host.puffs.burst(new THREE.Vector3(c.x, fl, 0.3), 0xf0dca4, { count: 18, speed: 3, up: 2, size: 0.3, life: 0.9, gravity: -2 });
    this.host.game.audio.play('dash');
    this.tip('hide');
  }

  leap(c, dt) {
    if (!c.vx) { c.vx = c.dir * 3.4; c.next = 1.5 + c.ph; }
    if (Math.abs(c.x - c.hx) > 11) c.vx = -Math.sign(c.x - c.hx) * Math.abs(c.vx);
    c.x += c.vx * dt * (c.air ? 1.5 : 1);
    if (c.air) {
      c.vy -= 9 * dt; c.y += c.vy * dt;
      c.model.rotation.z = clamp(c.vy * 0.13, -0.8, 0.8);
      if (c.y < -1.7 && c.vy < 0) { c.air = false; c.next = 2.2 + Math.random() * 1.5; }
      if (!c.wet !== c.y > -0.2) { c.wet = c.y <= -0.2; this.host.puffs.burst(new THREE.Vector3(c.x, -0.3, 0.3), 0xffffff, { count: 10, speed: 2, up: 1, size: 0.16, life: 0.6, gravity: -2 }); }
      return;
    }
    c.y += (-1.8 - c.y) * Math.min(1, dt * 3);
    c.model.rotation.z = Math.sin(c.ph * 6) * 0.08;
    c.next -= dt;
    if (c.next <= 0) { c.air = true; c.wet = true; c.vy = 6; }
  }

  big(c, dt) {
    if (c.nets) {
      c.netT -= dt;
      c.model.rotation.x = Math.sin(c.ph * 14) * 0.12;
      if (c.netT <= 0) { c.nets = 0; c.rings.forEach((m) => { m.removeFromParent(); m.material.dispose(); }); c.rings = []; c.model.rotation.x = 0; this.host.game.audio.play('pop'); this.host.tell('aq.tip.bigOff', null, 1800); }
    }
    if (this.near(c) < 4) this.away(c, c.nets ? 1.8 : 2.8, dt); else this.roam(c, dt, 1.2);
  }

  jetSwim(c, dt) {
    if (c.dash > 0) { c.dash -= dt; c.x += c.dx * 9 * dt; c.y += c.dy * 9 * dt; if (c.dash <= 0) c.tired = c.after; return; }
    c.tired = Math.max(0, (c.tired || 0) - dt);
    c.model.scale.setScalar(c.base * (c.tired > 0 ? 1 + Math.sin(c.ph * 9) * 0.07 : 1)); // (out of breath: you can see it)
    this.roam(c, dt, c.tired > 0 ? 0.4 : 1.4);
  }

  sting(c, dt) {
    const D = this.host.diver;
    c.y = c.hy + Math.sin(c.ph * 0.7) * 1.5;
    c.x = c.hx + Math.sin(c.ph * 0.31 + c.i) * 1.6;
    c.cd = (c.cd || 0) - dt;
    if (this.near(c) < 1.15 && c.cd <= 0) {
      c.cd = 1.6;
      const s = Math.sign(D.x - c.x) || 1;
      D.vx = s * 6; D.vy = 2;
      this.host.air = Math.max(1, this.host.air - 5);
      this.host.game.audio.play('beep');
      this.host.tell('aq.tip.sting', null, 1800);
    }
  }

  quick(c, dt) {
    c.q = (c.q || c.ph) + dt * (c.def.zone === 4 ? 1.15 : 0.95);
    c.x = c.hx + Math.sin(c.q) * (c.def.zone === 4 ? 4.2 : 4.6);
    c.y = c.hy + Math.sin(c.q * 2) * 1.5;
  }
}

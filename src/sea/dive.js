import * as THREE from 'three';
import { BaseScene } from '../core/scene.js';
import { setPadLayout } from '../core/input.js';
import { Character } from '../core/character.js';
import { toon, basic } from '../core/palette.js';
import { seeded } from '../core/world.js';
import { t, tFor, cap } from '../core/i18n.js';
import { esc } from '../core/ui.js';
import './strings.js';
import { loadSea } from './save.js';
import { CREATURES, BAG, RELICS, worth, setPictures, icon, makeAny, makeSeaThing } from './things.js';
import { Folk } from './folk.js';
import { Song } from './song.js';
import { DiveNight, nightJellies } from './night.js';
import { RACE_MAX } from './race.js';
import { DiveCrabs } from './crabs.js';
import { DiveFun } from './fun.js';
import { DiveSea, REACH } from './reef.js';
import { Swimmer } from './swim.js';
import { DiveLook } from './look.js';
import { makeTurtle, animateTurtle, makeSchool, animateSchool, makeJelly, animateJelly } from './creatures.js';
import { thumb } from './thumbs.js';
import { injectHudStyle } from './hud.js';
import { mesh, box, cyl, sph, cone, ico } from './kit.js';
import { ToastQueue } from './toasts.js';

// A dive from the toy boat: a side view of the sea under it. Swim with the stick, blow a bubble net at somebody ([B] with
// nothing to pick up), pick things up and open chests ([B]), kick ([A]). Up to the boat before the air is gone, and
// everything you carry is yours; run out, and half of what the bag was worth floats away (new friends still come along).
// Each creature has a way of its own (folk.js). Deeper needs flippers (the current) and the big air tank; the cave needs
// the lamp. Day, evening, or night is the child's own choice (tank.js): others are out at other times.

const SURFACE = 0;
const X_MIN = -46, X_MAX = 62;
const CAVE_X = 46; // the glow cave behind the east reef (needs the sea lamp)
const CURRENT_Y = -10.5, DEEP_Y = -22.5;
const SCHOOL_AT = new THREE.Vector3(20, -4, -4);
const CAM_EDGE = 7.5; // the camera stays this far inside the two rock ends
function sharedCrystal() { return new THREE.OctahedronGeometry(0.4, 0); }
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** The sea floor height at x: sunny shelf, coral reef slope, deep trench in the middle. */
export function floorY(x) {
  const ax = Math.abs(x);
  let y = -8.5 + Math.sin(x * 0.21) * 0.7 + Math.sin(x * 0.07 + 1) * 1.1;
  y = y + (-20 + Math.sin(x * 0.5) * 0.8 - y) * sstep(18, 12, ax);
  y = y + (-32 + Math.sin(x * 0.9) * 0.4 - y) * sstep(7.5, 4, ax);
  return y;
}
const zoneOf = (y) => (y > -10 ? 1 : y > -22 ? 2 : 3);

// the water's colours by depth (m): [depth, the water, looking up, looking down, the sky light]
const WATER = [[0, 0x55d6e6, 0xe4feff, 0x1f7fb8, 0xd8fbff], [6, 0x38bfe0, 0xc8f6ff, 0x16609e, 0xcff4ff], [14, 0x2288cc, 0x7fd0f0, 0x0d3f7a, 0xa8d8ff],
  [24, 0x10498c, 0x3a8ac8, 0x062456, 0x7aa8e8], [34, 0x0a2a60, 0x1d5a9a, 0x03122e, 0x5a80c8]].map(([d, ...c]) => [d, ...c.map((h) => new THREE.Color(h))]);
const CAVE_WATER = new THREE.Color(0x0a1430);
function waterAt(depth) {
  let i = 0;
  while (i < WATER.length - 2 && WATER[i + 1][0] <= depth) i++;
  const a = WATER[i], b = WATER[i + 1], k = THREE.MathUtils.clamp((depth - a[0]) / (b[0] - a[0]), 0, 1);
  const L = (j) => a[j].clone().lerp(b[j], k);
  return { col: L(1), up: L(2), down: L(3), sky: L(4) };
}

// the four chests: what is in them, and the treasure for the tank the first time
const CHESTS = [{ x: -30, coins: 10, item: 'oldcoin' }, { x: 9.5, coins: 20, item: 'pearl' }, { x: -1.5, coins: 35, item: 'goldcup' }, { x: 57, coins: 50, item: 'crystalShell' }];
const NEW_FRIEND = 20; // coins for the first of a kind
export const HOURS = { day: 12, evening: 19, night: 22, song: 23 };

const CSS = `
.dv-air { left: 50%; top: 1.4vh; transform: translateX(-50%); width: min(420px, 50vw); display: flex; align-items: center; gap: 10px; font-weight: 700; color: #fff; paint-order: stroke fill; -webkit-text-stroke: .2em #2b2340; font-size: clamp(14px, 1.4vw, 22px); }
.dv-air .bar { flex: 1; height: 22px; border-radius: 999px; background: rgba(43,35,64,.6); border: 3px solid #fff; overflow: hidden; }
.dv-air .bar i { display: block; height: 100%; background: linear-gradient(#8ff0ff, #3fb8e8); }
.dv-air.low .bar i { background: linear-gradient(#ffb0b0, #ff5d73); animation: sea-blink .6s infinite; }
/* what is going on: the race's ring, the gulper's laughs (fun.js) */
.dv-fun { left: 50%; top: calc(1.4vh + 38px); transform: translateX(-50%); font-weight: 700; color: #fff; paint-order: stroke fill; -webkit-text-stroke: .2em #2b2340; font-size: clamp(16px, 1.7vw, 28px); }
.dv-calf { display: flex; align-items: center; gap: 10px; } .dv-calf .bar { width: min(300px, 34vw); height: 20px; border-radius: 999px; background: rgba(43,35,64,.6); border: 3px solid #fff; overflow: hidden; -webkit-text-stroke: 0; }
.dv-calf .bar i { display: block; height: 100%; background: linear-gradient(#d8ecff, #8fb8f0); } .dv-calf.low .bar i { background: linear-gradient(#ffb0b0, #ff5d73); animation: sea-blink .6s infinite; }
.dv-race { position: relative; width: min(460px, 56vw); height: 12px; margin-top: 12px; border-radius: 999px; background: rgba(43,35,64,.6); border: 3px solid #fff; -webkit-text-stroke: 0; }
.dv-race i { position: absolute; top: 50%; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%; background: rgba(255,255,255,.55); }
.dv-race i.on { background: #ffd23f; } .dv-race i.no { background: #ff5d73; }
.dv-race b { position: absolute; top: 50%; transform: translate(-50%, -50%); }
.dv-race .her { font-size: 26px; margin-top: -3px; transform: translate(-50%, -50%) scaleX(-1); }
.dv-race .me { width: 20px; height: 20px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 2px #2b2340; }
.dv-haul { right: 1.2vw; top: 1.2vh; display: flex; flex-wrap: wrap; gap: 6px; max-width: 34vw; justify-content: flex-end; }
.dv-haul div { display: flex; align-items: center; gap: 2px; background: rgba(255,255,255,.9); border-radius: 999px; padding: 2px 10px 2px 4px; font-weight: 700; font-size: clamp(13px, 1.2vw, 18px); }
.dv-haul img, .dv-haul svg { width: 1.9em; height: 1.9em; }
.dv-haul .bag.full { background: #ffb0a0; }
.dv-total { display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 700; font-size: clamp(22px, 2.6vw, 40px); margin-top: 10px; color: #8a5a32; }
.dv-total svg { width: 1.2em; height: 1.2em; }
.sea-panel.low { top: auto; bottom: 3vh; transform: translateX(-50%); }
.dv-none { text-align: center; font-size: clamp(15px, 1.5vw, 23px); margin-top: 8px; }
.sea-gifts.new div { background: #ffe47a; font-weight: 700; } .sea-gifts.new img { width: 2.4em; height: 2.4em; }
.sea-gifts img { width: 1.8em; height: 1.8em; }
`;

/** A picture of anything in the sea, for the bag, the cards, and the book. */
export const photo = (renderer, id) => thumb(renderer, id, () => makeAny(id), CREATURES[id]?.shape ? { ry: -0.35 } : { rx: 0.45 });

export function tellHome(game, S) {
  const n = Object.keys(S.met).length, all = n >= Object.keys(CREATURES).length, races = (S.fun.race || 0) >= RACE_MAX;
  if (all) game.tell('tank');
  if (races) game.tell('races');
  if (S.fun.gulp) game.tell('gulper');
  if (S.home) game.tell('beaten');
  if (S.home && all && races && S.fun.gulp) game.tell('all');
}

export class DiveScene extends BaseScene {
  /** when: 'day', 'evening' or 'night'; song: the last dive, bringing the little whale home (song.js). */
  constructor(game, { when = 'day', song = false } = {}) {
    super(game);
    this.toasts = new ToastQueue(game.ui);
    this.key = 'aquarium';
    this.speedable = true; // ("Help me play": game speed)
    this.when = song ? 'song' : when;
    this.padLayout = 'island'; // A kick, X pick up or net, B up to the boat (input.js)
    setPadLayout('island');
    const S = this.save = loadSea(game.roster);
    this.airMax = S.tank ? 100 : 60;
    this.air = this.airMax;
    this.speed = S.scooter ? 8.8 : S.flippers ? 6.4 : 4.6;
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();
    this.rand = seeded(1000 + S.dives * 7919);
    this.haul = new Map();
    this.fresh = []; // new friends on this dive
    this.coins = 0;
    this.ending = null;
    this.netCd = 0;
    this.bubbles = [];
    this.warnT = 0;
    this.step = S.dives || song ? null : { k: 'swim', d: 0 }; // the first dive: one thing at a time
    setPictures((id) => this.picture(id));
    this.hour = HOURS[this.when]; // evening and night dives are dark
    this.crabsHelped = 0;

    this.scene.background = new THREE.Color(0x4cb8e8);
    this.scene.fog = new THREE.Fog(0x4cb8e8, 14, 46);
    this.hemi = new THREE.HemisphereLight(0xcff4ff, 0x2a4a7a, 1.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.4);
    this.sun.position.set(-6, 30, 12);
    this.scene.add(this.hemi, this.sun);

    this.night = new DiveNight(this, this.hour);
    this.buildSea();
    this.buildCave();
    this.spawnThings();
    this.crabs = new DiveCrabs(this, floorY);
    this.buildDiver();
    if (song) this.song = new Song(this, floorY);
    this.fun = new DiveFun(this, floorY); // the turtle's race, the ink thief, the gulper, air bubbles (fun.js)
    if (song) { this.fun.thief = { state: 'no' }; this.fun.vents = []; if (this.fun.gulper) { this.fun.gulper.calm = true; this.fun.gulper.far = -4; } this.camera.position.set(3, -26, 14); }
    this.buildHud();
    this.look = new DiveLook(this); // the graphics looks (look.js, core/gfx.js)
    this.camPos = new THREE.Vector3(this.diver.x, this.diver.y, 14);
    game.audio.playMusic('space');
    const n = this.night;
    this.tell(song ? 'aq.song.start' : n.night ? (n.lamp ? 'dive.nightLamp' : 'dive.nightHead') : n.evening ? 'dive.evening' : 'dive.zone1', null, song ? 4200 : 2600);
  }

  picture(id) { return photo(this.game.renderer, id); }

  tell(key, vars, ms = 2200) { this.game.ui.toast(t(key, vars), ms); }

  // ---------- world ----------

  buildSea() {
    const sc = this.scene;
    // the sea's look (reef.js): water, surface, light, floor, rocks and corals, plants, the two rock ends. It
    // has its own fixed layout (the same reef every dive); what you pick and meet is placed with this.rand as before.
    this.sea = new DiveSea(this, { xMin: X_MIN, xMax: X_MAX, caveX: CAVE_X, floorY, rand: seeded(4242) });
    this.boat = this.sea.boat;
    // kelp forests (seaweed to pick)
    this.kelps = [];
    for (let i = 0; i < 16; i++) {
      const x = i < 10 ? (this.rand() < 0.5 ? -1 : 1) * (19 + this.rand() * 25) : (this.rand() < 0.5 ? -1 : 1) * (8 + this.rand() * 8);
      const y = floorY(x);
      const k = this.sea.makeKelp(x, y - 0.05, -0.4 - this.rand() * 0.8, i);
      sc.add(k.g);
      this.kelps.push({ g: k.g, x, y, top: k.top, picked: false, ph: this.rand() * 6 });
    }
    // bubble curtains where the deeper zones start (until you have the gear)
    this.curtains = [];
    for (const [y, need, half] of [[CURRENT_Y, 'flippers', 13], [DEEP_Y, 'tank', 6.5]]) {
      if (this.save[need]) continue;
      const n = 90, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = (this.rand() * 2 - 1) * half; pos[i * 3 + 1] = y + this.rand() * 1.5; pos[i * 3 + 2] = -1 + this.rand() * 2; }
      const gm = new THREE.BufferGeometry();
      gm.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(gm, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.8, depthWrite: false }));
      sc.add(pts);
      this.curtains.push({ pts, y, half });
    }
  }

  /** The glow cave: a rocky roof east of the shallows, dark unless you carry the sea lamp. */
  buildCave() {
    const sc = this.scene;
    // (the rock roof and the back wall are reef.js; the crystals glow in the dark)
    const g = new THREE.Group();
    // (their own materials: the glow look marks them, and other things share the palette's)
    const crystalMats = [0x8ff0ff, 0xc9a8ff, 0xff9fd0].map((c) => { const m = toon(c, { emissive: 0x334455 }).clone(); m.userData = {}; return m; });
    for (let i = 0; i < 10; i++) {
      const x = CAVE_X + 2 + this.rand() * 14;
      const c = mesh(sharedCrystal(), crystalMats[i % 3], x, floorY(x) + 0.3, -1.5 - this.rand() * 4, false);
      c.scale.set(0.6, 1.4 + this.rand(), 0.6);
      c.rotation.z = (this.rand() - 0.5) * 0.6;
      g.add(c);
    }
    sc.add(g);
    this.crystals = g;
    // the dark doorway (until you have the sea lamp), under the roof
    this.caveDark = mesh(box(20, 10, 9), new THREE.MeshBasicMaterial({ color: 0x050a18, transparent: true, opacity: 0.9, depthWrite: false }), CAVE_X + 9.6, -8, -1.5, false);
    this.caveDark.visible = !this.save.seaLamp;
    sc.add(this.caveDark);
    // (the sea lamp's light follows the diver: night.js)
  }

  spawnThings() {
    const sc = this.scene, r = this.rand;
    const xIn = (zone) => (zone === 1 ? (r() < 0.5 ? -1 : 1) * (19 + r() * 25) : zone === 2 ? (r() < 0.5 ? -1 : 1) * (8 + r() * 8) : (r() - 0.5) * 6);
    // clams on the floor
    this.clams = [];
    for (const [zone, n] of [[1, 5], [2, 3], [3, 2]]) {
      for (let i = 0; i < n; i++) {
        const x = xIn(zone), y = floorY(x);
        const g = makeSeaThing('clam');
        g.position.set(x, y + 0.05, 0);
        sc.add(g);
        this.clams.push({ g, x, y: y + 0.3, picked: false, pearl: r() < 0.25 });
      }
    }
    for (const x of [50, 54, 59]) {
      const y = floorY(x);
      const g = makeSeaThing('clam');
      g.position.set(x, y + 0.05, 0);
      sc.add(g);
      this.clams.push({ g, x, y: y + 0.3, picked: false, pearl: true });
    }
    // in the glow cave: a shard of its crystal
    this.cavePicks = [];
    if (this.save.seaLamp) {
      const shard = makeSeaThing('glowShard');
      shard.position.set(54.5, floorY(54.5) + 0.05, 0);
      sc.add(shard);
      this.cavePicks.push({ id: 'glowShard', g: shard, x: 54.5, y: floorY(54.5) + 0.4, picked: false });
    }
    // treasure chests
    this.chests = CHESTS.map((c) => {
      const y = floorY(c.x);
      const g = new THREE.Group();
      g.add(mesh(box(1.2, 0.7, 0.8), 0x9a6440, 0, 0.35, 0), mesh(box(1.25, 0.1, 0.85), 0xffd23f, 0, 0.5, 0, false));
      const lid = new THREE.Group();
      lid.add(mesh(cyl(0.42, 0.42, 1.2, 10, 1), 0x8a5a32, 0, 0, 0).rotateZ(Math.PI / 2));
      lid.position.set(0, 0.7, -0.05);
      g.add(lid, mesh(box(0.2, 0.25, 0.05), 0xffd23f, 0, 0.6, 0.42, false));
      g.position.set(c.x, y, 0.2);
      sc.add(g);
      return { ...c, g, lid, y: y + 0.5, open: false };
    });
    this.folk = this.when === 'song' ? { update() {}, list: [] } : new Folk(this, { floorY, when: this.when[0], xIn: (z) => (z === 4 ? 49 + r() * 9 : z === 2 ? (r() < 0.5 ? -1 : 1) * (8 + r() * 4.5) : xIn(z)), ceilings: { 1: -1.5, 2: CURRENT_Y, 3: DEEP_Y, 4: -4 }, xMin: X_MIN, xMax: X_MAX });
    // ambient life: a turtle, a school of little fish, jellyfish (creatures.js)
    this.turtle = makeTurtle();
    this.turtle.position.set(-30, -5, -3);
    this.turtleDir = 1;
    this.turtleYaw = -0.4;
    sc.add(this.turtle);
    this.school = makeSchool(r);
    this.school.position.set(20, -4, -4);
    sc.add(this.school);
    // pink jellies by day; at night glowing jellies light up the dark (night.js)
    this.jellies = [];
    if (this.night.night) this.jellies = nightJellies(this, this.night);
    else for (let i = 0; i < 5; i++) {
      const g = makeJelly(0xff9fd0);
      const deep = i >= 3;
      const x = deep ? (r() - 0.5) * 8 : (r() < 0.5 ? -1 : 1) * (6 + r() * 10);
      g.position.set(x, deep ? -26 - r() * 3 : -13 - r() * 5, -2.5);
      sc.add(g);
      this.jellies.push({ g, ph: r() * 6, y0: g.position.y });
    }
  }

  buildDiver() {
    const p = this.players[0];
    const ch = new Character(p?.color ?? 0x4cc9f0, { hat: 0 });
    // the diving gear and the swim stroke (swim.js): mask, mouthpiece, tank, arms, flippers, the scooter
    this.swim = new Swimmer(ch, this.save, this.scene);
    this.scene.add(ch.group);
    this.diver = { ch, x: 0, y: -1.6, vx: 0, vy: 0, dir: 1, tilt: 0 };
  }

  // ---------- hud ----------

  buildHud() {
    injectHudStyle();
    if (!document.getElementById('dv-style')) {
      const el = document.createElement('style');
      el.id = 'dv-style';
      el.textContent = CSS;
      document.head.appendChild(el);
    }
    const root = document.createElement('div');
    root.className = 'sea-layer';
    this.game.ui.labels.appendChild(root);
    const div = (cls) => { const e = document.createElement('div'); e.className = cls; root.appendChild(e); return e; };
    this.hud = { root, air: div('dv-air'), depth: div('sea-top'), haul: div('dv-haul'), fun: div('dv-fun'), keys: div('sea-keys'), prompt: div('sea-prompt'), panel: div('sea-panel') };
    this.hud.panel.style.display = 'none';
    this.cache = {};
  }

  set(name, html) {
    if (this.cache[name] === html) return;
    this.cache[name] = html;
    this.hud[name].innerHTML = html;
  }

  updateHud() {
    const P = this.players[0];
    const k = this.air / this.airMax;
    this.hud.air.classList.toggle('low', k < 0.25);
    if (this.song) this.hud.air.style.display = 'none';
    this.set('air', `<span>${esc(t('dive.air'))}</span><div class="bar"><i style="width:${(k * 100).toFixed(1)}%"></i></div>`);
    const depth = Math.max(0, Math.round(-this.diver.y));
    const when = this.night.night ? `🌙 ${t('dive.night')} · ` : this.night.evening ? `🌆 ${t('dive.eveningTag')} · ` : '';
    this.set('depth', `<div class="sea-pill">${esc(t('dive.depth', { n: depth }))}<small>${esc(when + t(this.diver.x > CAVE_X ? 'dive.zone4' : `dive.zone${zoneOf(this.diver.y)}`))}</small></div>${this.song ? '' : `<div class="sea-pill"><span class="i">${icon('coin')}</span>${this.coins}</div>`}`);
    this.set('haul', this.song ? '' : `<div class="bag ${this.bagged >= this.bagSize ? 'full' : ''}">${icon('bag')}${this.bagged}/${this.bagSize}</div>` + [...this.haul.entries()].map(([id, n]) => `<div>${icon(id)}${n}</div>`).join(''));
    this.set('keys', esc(tFor(P, this.song ? 'aq.song.keys' : 'dive.keys')));
    this.set('fun', this.song ? this.song.hudHtml() : this.fun.race ? this.fun.race.hudHtml() : esc(this.fun.hud()));
  }

  // ---------- frame ----------

  bag(id, n = 1) {
    this.haul.set(id, (this.haul.get(id) || 0) + n);
  }

  get bagSize() { return BAG[this.save.bag ? 1 : 0]; }
  get bagged() { let n = 0; for (const k of this.haul.values()) n += k; return n; }
  /** Is there room for one more? Somebody who is not in the tank yet always finds a place. */
  room(id) {
    if (this.bagged < this.bagSize || (CREATURES[id] && !this.save.met[id] && !this.fresh.includes(id))) return true;
    if (!(this.fullT > this.time)) { this.fullT = this.time + 3; this.tell('aq.full', null, 1800); this.game.audio.play('bump'); }
    return false;
  }

  update(dt) {
    // the underwater hum and bubbles (core/audio.js setAmbience)
    if ((this.ambT = (this.ambT || 0) - dt) <= 0) { this.ambT = 0.3; this.game.audio.setAmbience({ under: 1 }, { level: 1 }); }
    const P = this.players[0];
    const inp = P ? this.input(P) : null;
    this.toasts.update(dt, this.ending === 'summary');
    if (this.ending === 'summary') {
      this.updateSummary(inp, dt);
      this.animate(dt);
      return;
    }
    const D = this.diver;
    if (inp?.cPressed && !this.song) { if (!this.ending) this.ascend('early'); } // (Esc and Start pause: freezePause)
    // air
    if (!this.ending) {
      if (!this.fun.racing && !this.song) this.air = Math.max(0, this.air - dt); // (a race never costs you the dive)
      if (this.air < this.airMax * 0.25 && !this.lowWarned) { this.lowWarned = true; this.game.ui.toast(t('dive.lowAir'), 2000); this.game.audio.play('beep'); }
      if (this.air <= 0) this.ascend('air');
    }
    let prompt = '';
    if (this.ending === 'ascend') {
      // floating up to the boat (out of air, or [C])
      D.vy = 7; D.vx += (0 - D.x) * dt * 0.8;
      if (D.y > -0.9) this.endDive();
    } else if (inp && !this.song?.over) {
      let mx = inp.x, my = inp.y;
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      const acc = Math.min(1, dt * 5);
      const top = this.speed * this.fun.pace();
      D.vx += (mx * top - D.vx) * acc;
      D.vy += (my * top - D.vy) * acc + 0.25 * dt; // a little buoyancy
      if (Math.abs(mx) > 0.2) D.dir = Math.sign(mx);
      if (inp.aPressed && len > 0.1 && this.fun.canKick()) { const kick = this.fun.kickPower(); D.vx += mx * kick; D.vy += my * kick; this.game.audio.play('dash'); D.ch.squash(1.14); this.swim.phase += 1.2; }
      const near = this.nearest();
      if (near) prompt = near.text;
      const surface = D.y > -1.6 && Math.abs(D.x) < 6 && this.time > 1.5 && !this.fun.racing && !this.song;
      if (surface) prompt = tFor(P, 'dive.surface');
      if (inp.bPressed) {
        if (surface) this.endDive();
        else if (near) near.fn();
        else this.bubbleNet();
      }
    }
    const px = D.x;
    D.x += D.vx * dt;
    D.y += D.vy * dt;
    // the two ends of the dive are rock (reef.js stands their faces REACH beyond these): you bump against them
    const side = D.x < X_MIN ? -1 : D.x > X_MAX ? 1 : 0;
    if (side) { if (D.vx * side > 0.6) this.bumpRock(side, 0); D.vx = 0; }
    D.x = THREE.MathUtils.clamp(D.x, X_MIN, X_MAX);
    D.y = Math.min(D.y, -0.7);
    // the glow cave's rock roof: its underside is a ceiling, and at the mouth its face is a wall
    if (D.x > CAVE_X - REACH) {
      const ceil = this.sea.roofY(D.x) - 0.85;
      if (D.y > ceil) {
        if (px <= CAVE_X - REACH) { if (D.vx > 0.6) this.bumpRock(1, 0); D.x = CAVE_X - REACH; D.vx = Math.min(D.vx, 0); }
        else { if (D.vy > 0.6) this.bumpRock(0, 1); D.y = ceil; D.vy = Math.min(D.vy, 0); }
      }
    }
    const fy = floorY(D.x) + 0.6;
    if (D.y < fy) { D.y = fy; D.vy = Math.max(0, D.vy); }
    // gear gates: a strong current and the deep cold water push you back up
    for (const [y, need, half, key] of [[CURRENT_Y, 'flippers', 13, 'dive.current'], [DEEP_Y, 'tank', 6.5, 'dive.deep']]) {
      if (this.save[need] || Math.abs(D.x) > half + 1) continue;
      if (D.y < y) {
        D.y = y; D.vy = Math.max(D.vy, 2.5);
        if (this.warnT <= 0) { this.warnT = 4; this.game.ui.toast(t(key), 2400); this.game.audio.play('bump'); }
      }
    }
    if (!this.save.seaLamp && D.x > CAVE_X - 0.8) {
      D.x = CAVE_X - 0.8; D.vx = Math.min(D.vx, -1);
      if (this.warnT <= 0) { this.warnT = 4; this.game.ui.toast(t('dive.dark'), 2400); this.game.audio.play('bump'); }
    }
    this.warnT -= dt;
    this.netCd -= dt;
    this.updateDiverLook(dt);
    this.updateBubbles(dt);
    this.folk.update(dt);
    this.song?.update(dt);
    this.nextStep(dt);
    if (!this.save.heard && this.save.tank && D.y < -26) this.hear();
    this.crabs.update(dt);
    this.fun.update(dt);
    this.animate(dt);
    this.updateCamera(dt);
    this.night.update(dt, this.time, CAVE_X);
    this.look.update(dt);
    if (!prompt && this.step && this.step.k !== 'free') prompt = tFor(P, `aq.step.${this.step.k}`);
    this.set('prompt', esc(prompt));
    this.hud.prompt.style.display = prompt ? '' : 'none';
    this.updateHud();
  }

  updateDiverLook(dt) {
    const D = this.diver;
    // the swim stroke (swim.js); a breath of bubbles from the mouthpiece in rhythm with it
    if (this.swim.update(dt, { x: D.x, y: D.y, vx: D.vx, vy: D.vy, speed: this.speed, dir: D.dir })) {
      const m = this.swim.mouthWorld(new THREE.Vector3());
      this.puffs.burst(m.setZ(0.5), 0xffffff, { count: 3, speed: 0.5, up: 2.4, size: 0.13, life: 1.5, gravity: 2 });
    }
    D.tilt = this.swim.a; // (tests: the body's angle)
  }

  /** The bean bumps into rock (sx: -1 west, 1 east; sy: 1 up): a puff of bubbles and a soft thud, now and then. */
  bumpRock(sx, sy) {
    const D = this.diver;
    if (this.time - (this.bumpT ?? -9) < 0.7) return;
    this.bumpT = this.time;
    this.puffs.burst(new THREE.Vector3(D.x + sx * REACH, D.y + sy * 0.6, 0.4), 0xffffff, { count: 8, speed: 1.6, up: 1.5, size: 0.13, life: 0.9, gravity: 2 });
    D.ch.squash(0.86);
    this.game.audio.play('land');
  }

  /** The closest thing to pick up: { text, fn }. */
  nearest() {
    if (this.fun.racing) return null;
    if (this.song) return this.song.nearest();
    const D = this.diver, P = this.players[0];
    const d = (x, y) => Math.hypot(D.x - x, D.y - y);
    const crab = this.crabs.nearest(); // crabs who need a hand first: turn over, untangle, lead home
    if (crab) return crab;
    const fun = this.fun.nearest(); // the turtle's race, the thief's pots
    if (fun) return fun;
    for (const c of this.chests) if (!c.open && d(c.x, c.y) < 1.8) return { text: tFor(P, 'dive.open'), fn: () => this.openChest(c) };
    for (const c of this.cavePicks) if (!c.picked && d(c.x, c.y) < 1.6) return { text: tFor(P, 'dive.pick', { item: t(`aq.i.${c.id}`) }), fn: () => this.pickCave(c) };
    for (const c of this.clams) if (!c.picked && d(c.x, c.y) < 1.5) return { text: tFor(P, 'dive.pick', { item: t('aq.i.clam') }), fn: () => this.pickClam(c) };
    for (const k of this.kelps) if (!k.picked && Math.abs(D.x - k.x) < 1.2 && D.y < k.top + 0.5 && D.y > k.y - 0.5) return { text: tFor(P, 'dive.pick', { item: t('aq.i.seaweed') }), fn: () => this.pickKelp(k) };
    return this.crabs.nearest(true); // nothing else here: wave to a crab walking by
  }

  pickClam(c) {
    if (!this.room('clam')) return;
    c.picked = true;
    c.g.visible = false;
    this.bag('clam');
    if (c.pearl) this.bag('pearl');
    this.game.audio.play(c.pearl ? 'star' : 'pop');
    this.game.ui.toast(t('dive.caught', { item: t(c.pearl ? 'aq.i.pearl' : 'aq.i.clam') }), 900);
  }

  pickCave(c) {
    if (!this.room(c.id)) return;
    c.picked = true;
    c.g.visible = false;
    this.bag(c.id);
    this.confetti.burst(new THREE.Vector3(c.x, c.y + 0.6, 0.5), 0, { count: 30, speed: 4, up: 3, life: 1.2, gravity: -3, colors: [0x8ff0c8, 0xbff6ff, 0xffffff] });
    this.game.audio.play('star');
    const txt = t('dive.caught', { item: t(`aq.i.${c.id}`) });
    this.game.ui.toast(txt, 2600);
  }

  pickKelp(k) {
    if (!this.room('seaweed')) return;
    k.picked = true;
    k.g.scale.y = 0.35;
    this.bag('seaweed');
    this.puffs.burst(new THREE.Vector3(k.x, this.diver.y, 0.2), 0x58c47a, { count: 8, speed: 2, size: 0.25, life: 0.8, gravity: 0 });
    this.game.audio.play('pop');
    this.game.ui.toast(t('dive.caught', { item: t('aq.i.seaweed') }), 900);
  }

  openChest(c) {
    c.open = true;
    c.lid.rotation.x = -1.2;
    this.coins += c.coins;
    const first = !this.save.found[c.item];
    if (first) { this.save.found[c.item] = true; this.game.roster.save(); }
    this.confetti.burst(new THREE.Vector3(c.x, c.y + 0.8, 0.5), 0, { count: 40, speed: 5, up: 4, life: 1.4, gravity: -3, colors: [0xffd23f, 0xffe47a, 0xffffff] });
    this.game.audio.play('fanfare');
    const txt = t(first ? 'aq.chestFirst' : 'aq.chest', { n: c.coins, item: t(`aq.i.${c.item}`) });
    this.game.ui.toast(txt, 2200);
  }

  bubbleNet() {
    if (this.netCd > 0) return;
    this.netCd = 0.45;
    const D = this.diver;
    let dx = D.vx, dy = D.vy;
    const L = Math.hypot(dx, dy);
    if (L < 0.8) { dx = D.dir; dy = 0; } else { dx /= L; dy /= L; }
    const m = mesh(sph(0.35, 12, 8), toon(0xbff6ff, { transparent: true, opacity: 0.55 }), D.x, D.y, 0.3, false);
    this.scene.add(m);
    this.bubbles.push({ m, x: D.x + dx * 0.6, y: D.y + dy * 0.6, vx: dx * 11, vy: dy * 11, life: this.save.net ? 0.62 : 0.5 });
    this.game.audio.play('bubble');
  }

  updateBubbles(dt) {
    for (const b of [...this.bubbles]) {
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.m.position.set(b.x, b.y, 0.3);
      b.m.scale.setScalar((this.save.net ? 1.4 : 1) * (1 + (0.5 - b.life) * 1.6));
      if (this.song?.hit(b) || this.fun.hitBubble(b)) b.life = 0; // (a knot, the thief, or the gulper)
      else if (!this.song && this.folk.hit(b)) { if (b.kept) { this.bubbles.splice(this.bubbles.indexOf(b), 1); continue; } b.life = 0; }
      if (b.life <= 0) {
        b.m.removeFromParent();
        this.bubbles.splice(this.bubbles.indexOf(b), 1);
        this.puffs.burst(new THREE.Vector3(b.x, b.y, 0.3), 0xffffff, { count: 5, speed: 1.5, size: 0.15, life: 0.5, gravity: 2 });
      }
    }
  }

  /** Somebody is in the bag (folk.js): the first of a kind moves into the tank. */
  caught(id) {
    this.bag(id);
    if (this.save.met[id] || this.fresh.includes(id)) { this.game.audio.play('star'); this.tell('dive.caught', { item: t(`aq.i.${id}`) }, 900); return; }
    this.fresh.push(id);
    this.game.audio.play('fanfare');
    const D = this.diver;
    this.confetti.burst(new THREE.Vector3(D.x, D.y + 0.8, 0.5), 0, { count: 30, speed: 4, up: 3, life: 1.2, gravity: -3, colors: [0xffd23f, 0x8ff0ff, 0xffffff] });
    this.tell('aq.new', { item: t(`aq.i.${id}`) }, 2400);
  }

  /** The first dive, one thing at a time: swim, net somebody, pick something up, and home in time. */
  nextStep(dt) {
    const S = this.step, D = this.diver;
    if (!S || this.ending) return;
    S.d += Math.hypot(D.vx, D.vy) * dt;
    const things = [...this.haul.keys()].some((id) => !CREATURES[id]);
    if (S.k === 'swim' && S.d > 6) S.k = 'net';
    if (S.k === 'net' && this.fresh.length) S.k = 'pick';
    if (S.k === 'pick' && things) { S.k = 'more'; S.d = 0; }
    if (S.k === 'more' && S.d > 45) S.k = 'free';
    if (S.k !== 'up' && this.air < this.airMax * 0.4) S.k = 'up';
  }

  /** Down in the trench, the first time: somebody is singing, far away. */
  hear() {
    this.save.heard = true;
    this.game.roster.save();
    this.game.audio.play('fanfare');
    this.tell('aq.heard', null, 5200);
  }

  animate(dt) {
    const tm = this.time;
    // the turtle paddles along and turns round well before the rock at either end (and the cave's roof)
    const T = this.turtle;
    if (T.position.x > 38) this.turtleDir = -1;
    if (T.position.x < -40) this.turtleDir = 1;
    if (!this.fun.racing) {
      T.position.x += dt * 1.2 * this.turtleDir;
      T.position.y += (-5 + Math.sin(tm * 0.4) * 1.2 - T.position.y) * Math.min(1, dt * 2);
    }
    const want = this.turtleDir > 0 ? -0.4 : Math.PI + 0.4; // (turned a little toward the camera)
    this.turtleYaw += Math.atan2(Math.sin(want - this.turtleYaw), Math.cos(want - this.turtleYaw)) * Math.min(1, dt * 1.5);
    T.rotation.set(0, this.turtleYaw, Math.sin(tm * 0.4 + 1) * 0.08);
    animateTurtle(T, this.fun.racing ? tm * 2.6 : tm);
    animateSchool(this.school, tm, dt, SCHOOL_AT);
    for (const j of this.jellies) { const beat = animateJelly(j.g, tm + j.ph); j.g.position.y = j.y0 + Math.sin(tm * 0.8 + j.ph) * 0.6 + beat * 0.05; }
    for (const c of this.curtains) {
      const a = c.pts.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { let y = a.getY(i) + dt * 1.6; if (y > c.y + 1.8) y = c.y; a.setY(i, y); }
      a.needsUpdate = true;
    }
  }

  updateCamera(dt) {
    const D = this.diver;
    const cy = Math.min(-0.3, D.y + 0.8); // (always under the waves: the surface is the ceiling)
    // (it stops short of the two rock ends, so the rock is in view before the bean gets there)
    this.camPos.lerp(new THREE.Vector3(THREE.MathUtils.clamp(D.x, X_MIN + CAM_EDGE, X_MAX - CAM_EDGE), cy, 14), Math.min(1, dt * 3));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camPos.x, this.camPos.y - 0.6, 0);
    // the water's colour by depth: bright turquoise shallows, a blue reef, a dark deep (the glow cave is dark too)
    const depth = Math.max(0, -this.camPos.y), cave = THREE.MathUtils.smoothstep(D.x, CAVE_X - 3, CAVE_X + 3);
    const W = waterAt(depth), k = Math.max(THREE.MathUtils.clamp(depth / 34, 0, 1), cave * 0.85);
    W.col.lerp(CAVE_WATER, cave * 0.7); W.up.lerp(CAVE_WATER, cave * 0.8); W.down.lerp(CAVE_WATER, cave * 0.6);
    this.scene.background.copy(W.col);
    this.scene.fog.color.copy(W.col);
    this.scene.fog.near = 10;
    this.scene.fog.far = 64 - k * 22;
    this.hemi.color.copy(W.sky);
    this.hemi.intensity = 1.6 - k * 0.9;
    this.sun.intensity = 1.4 - k * 1.1;
    const dark = this.night.darkAt(D.x, CAVE_X);
    this.night.tint(dark); // evening and night: darker water
    if (dark > 0) { W.up.lerp(this.scene.background, dark * 0.9); W.down.lerp(this.scene.background, dark * 0.9); }
    this.sea.update(dt, this.camera, { col: this.scene.fog.color, up: W.up, down: W.down, upK: 1 - k * 0.6 }, dark, this.game.gfx.on);
  }

  // ---------- ending ----------

  ascend(why) {
    this.ending = 'ascend';
    this.why = why;
    if (why === 'air') this.game.ui.toast(t('dive.noAir'), 2600);
    this.game.audio.play('whoosh');
  }

  /** Home with it: friends into the tank, the rest sold, and a card that says what it came to. */
  endDive() {
    if (this.ending === 'summary') return;
    this.ending = 'summary';
    const S = this.save, items = [...this.haul.entries()];
    let sold = 0;
    for (const [id, n] of items) {
      sold += worth(id) * n;
      if (CREATURES[id]) S.met[id] = (S.met[id] || 0) + n;
      if (RELICS.includes(id)) S.found[id] = true;
    }
    const lost = this.why === 'air' ? Math.floor(sold / 2) : 0; // (out of air: the bag was open on the way up)
    this.total = this.coins + sold - lost + this.fresh.length * NEW_FRIEND;
    S.coins += this.total;
    S.dives++;
    this.game.roster.save();
    this.tellHome();
    const chip = (a, b) => `<div>${a}${esc(b)}</div>`;
    const fresh = this.fresh.map((id) => chip(icon(id), t('aq.sum.new', { item: cap(t(`aq.i.${id}`)) }))).join('');
    const rest = items.filter(([id]) => !this.fresh.includes(id) || this.haul.get(id) > 1).map(([id, n]) => chip(icon(id), `${cap(t(`aq.i.${id}`))}${n > 1 ? ` × ${n}` : ''}`)).join('');
    const lines = (this.crabsHelped ? chip('💛 ', t('crab.dive.helped', { n: this.crabsHelped })) : '') + this.fun.lines().map((s) => `<div>${esc(s)}</div>`).join('');
    this.hud.panel.style.display = '';
    this.hud.panel.innerHTML = `<h2>${esc(t('dive.haul'))}</h2>${fresh ? `<div class="sea-gifts new">${fresh}</div>` : ''}${rest || lines ? `<div class="sea-gifts">${rest}${lines}</div>` : ''}
      ${items.length || this.total ? '' : `<div class="dv-none">${esc(t('dive.haulNone'))}</div>`}
      ${lost ? `<div class="dv-none">${esc(t('aq.sum.lost', { n: lost }))}</div>` : ''}
      <div class="dv-total">${icon('coin')}+${this.total}</div>
      <div class="sea-foot">${esc(tFor(this.players[0], 'dive.hint'))}</div>`;
    this.hud.prompt.style.display = 'none';
    this.sumT = 0;
    this.game.audio.play(items.length ? 'fanfare' : 'leave');
  }

  /** The little whale is home: the last card (song.js). */
  songCard() {
    this.ending = 'summary';
    this.hud.panel.style.display = '';
    this.hud.panel.classList.add('low');
    this.hud.panel.innerHTML = `<h2>${esc(t('aq.song.cardTitle'))}</h2><div class="dv-none">${esc(t('aq.song.card'))}</div><div class="sea-foot">${esc(tFor(this.players[0], 'dive.hint'))}</div>`;
    this.sumT = -1;
  }

  /** What Couch may know of: everybody is in the tank, Tilda is beaten, the gulper is a friend. */
  tellHome() { tellHome(this.game, this.save); }

  updateSummary(inp, dt) {
    this.sumT += dt;
    if (this.song) { this.song.update(dt); this.updateDiverLook(dt); this.diver.x += this.diver.vx * dt; this.diver.y += this.diver.vy * dt; this.updateCamera(dt); this.night.update(dt, this.time, CAVE_X); }
    if (this.sumT > 0.4 && inp && (inp.aPressed || inp.bPressed || inp.cPressed) && !this.leaving) {
      this.leaving = true;
      this.game.goHub();
    }
  }

  idle(dt) { this.animate(dt); if (this.song?.over) this.song.update(dt); }

  /** The dive draws with the graphics looks that are on (look.js; simple graphics: straight to the screen). */
  render(renderer) {
    this.look.render(renderer);
  }

  dispose() {
    this.look.dispose();
    this.game.audio.stopAmbience();
    this.toasts.dispose();
    setPictures(null);
    super.dispose();
  }

}

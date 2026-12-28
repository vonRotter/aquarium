import * as THREE from 'three';
import { BaseScene } from '../core/scene.js';
import { setPadLayout } from '../core/input.js';
import { toon, basic } from '../core/palette.js';
import { t, tFor, cap } from '../core/i18n.js';
import { esc } from '../core/ui.js';
import './strings.js';
import { loadSea, startOver } from './save.js';
import { CREATURES, CREATURE_IDS, RELICS, GEAR, GEAR_IDS, icon, setPictures, makeAny } from './things.js';
import { swishFish } from './creatures.js';
import { makeWhale, animateWhale } from './whale.js';
import { RACE_MAX } from './race.js';
import { injectHudStyle } from './hud.js';
import { mesh, box, cyl, sph, makeDiveBoat } from './kit.js';
import { DiveScene, photo } from './dive.js';

// The tank in the child's room: where the game starts, and where every dive ends. Everybody the child has met swims in
// it, treasures stand on its floor, and the toy boat on top is the one they dive from. Beside it: dive (day, evening, or
// night), the workbench with better gear, the sea book, and, when somebody down there is calling, the song.

const W = 11, H = 5.6, D = 3.4, FLOOR = 0.55, TOP = H - 0.55;
const TIMES = ['day', 'evening', 'night'];
const LIGHT = {
  day: { room: 0xf6dcc0, wall: 0xf3cfa8, sky: 0x9fdcff, sun: 1.5, hemi: 1.5, water: 0x8fe0f0, glow: 0.4 },
  evening: { room: 0xd99a86, wall: 0xd98f74, sky: 0xff9f6a, sun: 0.9, hemi: 1.05, water: 0x6fb8e0, glow: 1.2 },
  night: { room: 0x3a3a68, wall: 0x47457c, sky: 0x1c2458, sun: 0.25, hemi: 0.62, water: 0x3f78c8, glow: 2.4 },
};
/** Who stays near the sand, who near the top. */
const PLACE = { flounder: [0.08, 0.1], octopus: [0.1, 0.12], shrimp: [0.12, 0.4], glowShrimp: [0.12, 0.45], seahorse: [0.25, 0.5], flyingfish: [0.75, 0.95], lanternfish: [0.2, 0.5], squid: [0.3, 0.7] };
const GROUP = { mackerel: 4, shrimp: 2, glowShrimp: 2, bream: 2 };

const CSS = `
.tk-menu { right: 3vw; top: 50%; transform: translateY(-50%); width: min(430px, 36vw); background: rgba(255,250,240,.96); border: 4px solid #8a5a32; border-radius: 26px; box-shadow: 0 8px 0 rgba(43,35,64,.28); padding: 16px 18px; box-sizing: border-box; }
.tk-menu h1 { margin: 0 0 2px; text-align: center; font-size: clamp(24px, 2.7vw, 42px); color: #1f6fa8; line-height: 1.1; }
.tk-sub { display: flex; justify-content: center; gap: 14px; font-weight: 700; font-size: clamp(14px, 1.35vw, 21px); margin-bottom: 10px; }
.tk-sub span { display: flex; align-items: center; gap: 5px; } .tk-sub svg { width: 1.3em; height: 1.3em; }
.tk-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; border-radius: 14px; padding: 7px 14px; font-weight: 700; font-size: clamp(16px, 1.6vw, 25px); }
.tk-row small { font-weight: 600; opacity: .7; font-size: .78em; }
.tk-row.on { background: #ffd84a; box-shadow: 0 3px 0 rgba(43,35,64,.18); }
.tk-row.song { color: #4a3aa8; }
.tk-tip { text-align: center; font-weight: 600; opacity: .85; font-size: clamp(13px, 1.2vw, 18px); margin-top: 10px; min-height: 2.6em; line-height: 1.3; }
.tk-book { display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px; }
.tk-book div { position: relative; background: #e2f4fb; border-radius: 14px; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; border: 3px solid transparent; }
.tk-book div.on { border-color: #ff8c42; background: #fff0c0; }
.tk-book img { width: 82%; height: 82%; } .tk-book .no img { filter: brightness(0) opacity(.28); }
.tk-say { margin-top: 12px; min-height: 5.4em; text-align: center; font-size: clamp(15px, 1.45vw, 22px); line-height: 1.35; } .tk-say b { font-size: 1.25em; color: #1f6fa8; }
.tk-goals { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 6px; font-size: clamp(13px, 1.2vw, 18px); }
.tk-goals span { background: #fff; border-radius: 999px; padding: 3px 12px; } .tk-goals .ok { background: #c8f5d0; }
.sea-panel.tk-wide { width: min(980px, 94vw); }
.sea-row.got { opacity: .6; } .sea-row.dear .p { color: #b8503a; }
.sea-row div small { display: block; }
`;

export class TankScene extends BaseScene {
  constructor(game) {
    super(game);
    this.key = 'aquarium';
    this.speedable = true;
    this.padLayout = 'default';
    setPadLayout('default');
    this.save = loadSea(game.roster);
    this.when = game.seaWhen || 'day';
    this.index = 0;
    this.page = null; // null: the menu; 'shop', 'book', 'over'
    this.pick = 0;
    setPictures((id) => photo(game.renderer, id));
    this.camera.fov = 38;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x9a7a6a, 1.5);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
    this.sun.position.set(-6, 12, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -6 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.lamp = new THREE.PointLight(0xbff0ff, 20, 16, 1.6);
    this.lamp.position.set(0, H - 0.6, 1.4);
    this.scene.add(this.hemi, this.sun, this.lamp);
    this.buildRoom();
    this.buildTank();
    this.fillTank();
    this.buildHud();
    this.shine(1);
    game.audio.playMusic('space', { level: 0.6 });
    // the song has started: say so, once
    if (this.songReady && !this.save.told) { this.save.told = true; game.roster.save(); this.index = this.items().indexOf('song'); game.ui.toast(t('aq.home.song'), 6000); }
  }

  get met() { return CREATURE_IDS.filter((id) => this.save.met[id]).length; }
  /** Somebody is calling from the deep: everybody has been met, and the gulper (who guards the trench) is a friend. */
  get songReady() { return this.met >= CREATURE_IDS.length && !!this.save.fun.gulp; }

  // ---------- the room and the tank ----------

  buildRoom() {
    const own = (c) => { const m = toon(c).clone(); m.userData = {}; return m; };
    this.wallMat = own(0xf3cfa8);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), this.wallMat);
    wall.position.set(0, 6, -4.2);
    wall.receiveShadow = true;
    this.scene.add(wall);
    // a panelled lower wall, with a rail
    const low = new THREE.Mesh(new THREE.PlaneGeometry(60, 7), own(0x8fb4c8));
    low.position.set(0, -1.6, -4.15);
    low.receiveShadow = true;
    this.scene.add(low, mesh(box(60, 0.22, 0.16), 0xfff3dc, 0, 1.95, -4.05));
    // the sideboard the tank stands on
    const top = mesh(box(30, 0.5, 6.4), 0xb87848, 0, -0.27, 0);
    this.scene.add(top, mesh(box(30, 6, 5.8), 0x9a6238, 0, -3.5, -0.1));
    for (let i = -3; i <= 3; i++) this.scene.add(mesh(box(3.6, 3.4, 0.12), 0xa86c40, i * 4.2, -2.6, 2.85), mesh(sph(0.16, 12, 8), 0xffd98a, i * 4.2 + 1.3, -2.3, 3));
    // a round window: the time of day
    this.skyMat = new THREE.MeshBasicMaterial({ color: 0x9fdcff });
    const pane = new THREE.Mesh(new THREE.CircleGeometry(1.7, 40), this.skyMat);
    pane.position.set(-9.4, 5.6, -4.1);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.2, 10, 48), toon(0xfff3dc));
    rim.position.copy(pane.position);
    this.scene.add(pane, rim, mesh(box(3.3, 0.12, 0.12), 0xfff3dc, -9.4, 5.6, -4), mesh(box(0.12, 3.3, 0.12), 0xfff3dc, -9.4, 5.6, -4));
    this.moon = mesh(sph(0.34, 16, 12), basic(0xfff6d0), -8.8, 6.3, -4.05, false);
    this.scene.add(this.moon);
    // on the sideboard: a net on a stick in a jar, and a tin of fish food
    const jar = mesh(cyl(0.42, 0.36, 0.9, 16), toon(0xbfeaf4, { transparent: true, opacity: 0.55 }), -7.1, 0.45, 1);
    const stick = mesh(cyl(0.05, 0.05, 2.2, 8), 0xc68a52, -7.0, 1.2, 1);
    stick.rotation.z = -0.22;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 26), toon(0xff7a59));
    hoop.position.set(-6.66, 2.6, 1);
    this.scene.add(jar, stick, hoop, mesh(cyl(0.45, 0.45, 0.7, 20), 0xff7a59, -7.9, 0.35, 0.2), mesh(cyl(0.47, 0.47, 0.14, 20), 0xfff3dc, -7.9, 0.76, 0.2));
  }

  buildTank() {
    const g = this.tank = new THREE.Group();
    this.scene.add(g);
    // frame: a base, four posts, and a rim, in warm brass
    const brass = 0xd8a04a;
    g.add(mesh(box(W + 0.5, 0.35, D + 0.5), 0x7a4a2a, 0, 0.17, 0));
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(box(0.16, H, 0.16), brass, x * W / 2, H / 2 + 0.2, z * D / 2));
    for (const z of [-1, 1]) g.add(mesh(box(W + 0.3, 0.2, 0.2), brass, 0, H + 0.2, z * D / 2));
    for (const x of [-1, 1]) g.add(mesh(box(0.2, 0.2, D + 0.2), brass, x * W / 2, H + 0.2, 0));
    // the sand: little hills
    const sand = new THREE.PlaneGeometry(W - 0.1, D - 0.1, 44, 14);
    sand.rotateX(-Math.PI / 2);
    const P = sand.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, this.sandY(P.getX(i), P.getZ(i)));
    sand.computeVertexNormals();
    const bed = new THREE.Mesh(sand, toon(0xf3dca6));
    bed.receiveShadow = true;
    g.add(bed);
    const front = new THREE.Shape();
    front.moveTo(-W / 2, 0.3);
    for (let i = 0; i <= 30; i++) { const x = -W / 2 + (i / 30) * W; front.lineTo(x, this.sandY(x, D / 2)); }
    front.lineTo(W / 2, 0.3);
    const fm = new THREE.Mesh(new THREE.ShapeGeometry(front), toon(0xe6c88a));
    fm.position.z = D / 2 - 0.05;
    g.add(fm);
    // the back: painted sea, darker down
    const c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 160);
    gr.addColorStop(0, '#dff8ff'); gr.addColorStop(0.45, '#8fd4ee'); gr.addColorStop(1, '#4c94c8');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 160);
    for (const [col, base, amp, n] of [['rgba(60,130,180,.35)', 96, 18, 0], ['rgba(40,100,160,.4)', 120, 14, 2]]) {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, 160);
      for (let i = 0; i <= 256; i += 4) x.lineTo(i, base - Math.abs(Math.sin(i * 0.021 + n)) * amp - Math.sin(i * 0.06 + n) * 4);
      x.lineTo(256, 160); x.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.backMat = new THREE.MeshBasicMaterial({ map: tex });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.backMat);
    back.position.set(0, H / 2 + 0.2, -D / 2);
    g.add(back);
    // the water's top and the glass
    const wt = new THREE.PlaneGeometry(W, D, 40, 10);
    wt.rotateX(-Math.PI / 2);
    this.top = new THREE.Mesh(wt, new THREE.MeshBasicMaterial({ color: 0xc8f6ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    this.top.position.y = TOP;
    this.top.renderOrder = 5;
    g.add(this.top);
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0x8fe0f0, transparent: true, opacity: 0.1, depthWrite: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, TOP - 0.3), this.glassMat);
    glass.position.set(0, (TOP + 0.3) / 2, D / 2);
    glass.renderOrder = 6;
    g.add(glass);
    const sheen = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false });
    for (const [px, w] of [[-3.8, 0.7], [-2.9, 0.22], [3.9, 0.4]]) {
      const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.7, -2.1); s.lineTo(w / 2 - 0.7, -2.1); s.lineTo(w / 2 + 0.7, 2.1); s.lineTo(-w / 2 + 0.7, 2.1);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(s), sheen);
      m.position.set(px, H / 2 + 0.1, D / 2 + 0.02); m.renderOrder = 7;
      g.add(m);
    }
    // water plants in two corners, and round stones
    this.plants = [];
    for (const [px, pz, h, col] of [[-4.7, -0.9, 2.9, 0x3fae6a], [-4.3, -1.2, 2.2, 0x5cc47a], [-4.95, -0.3, 1.8, 0x3fae6a], [4.6, -1.1, 3.2, 0x3fae6a], [4.95, -0.5, 2.1, 0x5cc47a], [4.2, -1.25, 1.7, 0x2f9a5a]]) {
      const p = new THREE.Group();
      p.position.set(px, this.sandY(px, pz), pz);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05, l = mesh(new THREE.ConeGeometry(0.13, h * (0.65 + (i % 3) * 0.17), 5).translate(0, h * (0.65 + (i % 3) * 0.17) / 2, 0), col, Math.cos(a) * 0.16, 0, Math.sin(a) * 0.12);
        l.scale.z = 0.35; l.rotation.set(Math.sin(a) * 0.13, a, -Math.cos(a) * 0.16);
        p.add(l);
      }
      g.add(p);
      this.plants.push(p);
    }
    for (const [px, pz, r, col] of [[-3.3, -1, 0.55, 0x9a94b0], [-2.7, -0.8, 0.32, 0xb0aac4], [3.2, -1.05, 0.5, 0x8f8aa8], [3.75, -0.65, 0.3, 0xb0aac4]]) { const s = mesh(sph(r, 16, 12), col, px, this.sandY(px, pz) + r * 0.3, pz); s.scale.y = 0.72; g.add(s); }
    // the toy boat on top
    const b = this.boat = makeDiveBoat();
    b.scale.setScalar(0.4);
    b.position.set(-1.8, TOP + 0.02, 0);
    g.add(b);
    this.bubbles = Array.from({ length: 9 }, (_, i) => { const m = mesh(sph(0.05 + (i % 3) * 0.02, 10, 8), basic(0xffffff, { transparent: true, opacity: 0.8 }), -3.9, 1, -0.7, false); m.userData.at = i / 9; g.add(m); return m; });
  }

  sandY(x, z) { return FLOOR + Math.sin(x * 0.9 + 0.5) * 0.09 + Math.sin(x * 0.37 + z) * 0.1 - z * 0.05; }

  /** Everybody who has been met, and the treasures. */
  fillTank() {
    const S = this.save;
    this.fish = [];
    let n = 0;
    for (const id of CREATURE_IDS) {
      if (!S.met[id]) continue;
      const k = Math.min(GROUP[id] || 1, S.met[id]), def = CREATURES[id];
      for (let i = 0; i < k; i++) {
        const g = new THREE.Group(), m = makeAny(id), size = (def.size > 1.3 ? 0.62 : 0.66) * (id === 'shrimp' || id === 'glowShrimp' ? 0.85 : 1);
        m.scale.multiplyScalar(size);
        g.add(m);
        const [lo, hi] = PLACE[id] || [0.3, 0.85], span = TOP - FLOOR - 0.75;
        const f = { id, def, g, m, lo: FLOOR + 0.3 + lo * span, hi: FLOOR + 0.3 + hi * span, ph: n * 1.7, dir: n % 2 ? 1 : -1, sp: 0.35 + ((n * 7) % 5) * 0.09, i, wait: 0 };
        f.x = -4 + ((n * 3.7) % 8); f.z = -1 + ((n * 0.61) % 1.9);
        f.y = (f.lo + f.hi) / 2; f.tx = f.x; f.ty = f.y;
        if (def.glow) { const h = mesh(sph(0.5, 16, 12), new THREE.MeshBasicMaterial({ color: def.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0.1, 0, false); g.add(h); f.halo = h; }
        this.tank.add(g);
        this.fish.push(f);
        n++;
      }
    }
    // treasures on the sand, in front
    const at = { goldcup: [0.2, 0.2], oldcoin: [-1.6, 0.75], pearl: [1.55, 0.85], crystalShell: [2.6, 0.4], glowShard: [-2.35, 0.15] };
    for (const id of RELICS) {
      if (!S.found[id]) continue;
      const g = makeAny(id), [x, z] = at[id];
      g.scale.multiplyScalar(id === 'goldcup' ? 1.15 : 0.95);
      g.position.set(x, this.sandY(x, z) - 0.02, z);
      this.tank.add(g);
    }
    // the whales pass by outside: a picture the child remembers
    if (S.home) {
      this.whales = [makeWhale(false), makeWhale(true)];
      this.whales[0].scale.setScalar(0.62); this.whales[1].scale.setScalar(0.3);
      this.whales.forEach((w) => this.tank.add(w));
    }
  }

  // ---------- the page text ----------

  buildHud() {
    injectHudStyle();
    if (!document.getElementById('tk-style')) { const e = document.createElement('style'); e.id = 'tk-style'; e.textContent = CSS; document.head.appendChild(e); }
    const root = document.createElement('div');
    root.className = 'sea-layer';
    this.game.ui.labels.appendChild(root);
    const div = (c) => { const e = document.createElement('div'); e.className = c; root.appendChild(e); return e; };
    this.hud = { root, menu: div('tk-menu'), panel: div('sea-panel tk-wide') };
    this.draw();
  }

  items() { return ['dive', ...(this.songReady || this.save.home ? ['song'] : []), 'shop', 'book', ...(this.save.dives ? ['over'] : [])]; }
  onLanguage() { this.draw(); }
  onDevice() { this.draw(); }

  /** What to go for next, in one line. */
  tip() {
    const S = this.save;
    if (!S.dives) return t('aq.tipFirst');
    if (this.songReady && !S.home) return t('aq.tipSong');
    if (S.heard && !this.songReady) return t(this.met < CREATURE_IDS.length ? 'aq.tipHeard' : 'aq.tipGulper', { n: CREATURE_IDS.length - this.met });
    const next = GEAR_IDS.find((g) => !S[g]);
    if (next && S.coins >= GEAR[next]) return t('aq.tipBuy', { item: t(`aq.g.${next}`) });
    if (this.met < CREATURE_IDS.length) return t('aq.tipMore', { n: CREATURE_IDS.length - this.met });
    return t(S.home ? 'aq.tipHome' : 'aq.tipGulper');
  }

  draw() {
    const S = this.save, P = this.players[0], coin = `<span>${icon('coin')}${S.coins}</span>`;
    const val = { dive: `◀ ${esc(t(`aq.when.${this.when}`))} ▶`, book: `${this.met}/${CREATURE_IDS.length}` };
    this.hud.menu.style.display = this.page ? 'none' : '';
    this.hud.panel.style.display = this.page ? '' : 'none';
    this.hud.menu.innerHTML = `<h1>${esc(t('aq.title'))}</h1><div class="tk-sub">${coin}</div>
      ${this.items().map((k, i) => `<div class="tk-row ${k} ${i === this.index ? 'on' : ''}"><span>${esc(t(`aq.m.${k}`))}</span>${val[k] ? `<small>${val[k]}</small>` : ''}</div>`).join('')}
      <div class="tk-tip">${esc(this.items()[this.index] === 'dive' && S.dives ? t(`aq.whenTip.${this.when}`) : this.tip())}</div>
      <div class="sea-foot">${esc(tFor(P, 'aq.keys'))}</div>`;
    if (this.page === 'shop') {
      this.hud.panel.innerHTML = `<h2>${esc(t('aq.m.shop'))}</h2><div class="tk-sub">${coin}</div><div class="sea-rows">${GEAR_IDS.map((g, i) => {
        const got = S[g], dear = !got && S.coins < GEAR[g];
        return `<div class="sea-row ${i === this.pick ? 'on' : ''} ${got ? 'got' : ''} ${dear ? 'dear' : ''}">${icon(g)}<div>${esc(cap(t(`aq.g.${g}`)))}<small>${esc(t(`aq.gd.${g}`))}</small></div><span></span><div class="p">${got ? '✓' : `${icon('coin')}${GEAR[g]}`}</div></div>`;
      }).join('')}</div><div class="sea-foot">${esc(tFor(P, 'aq.shopKeys'))}</div>`;
    }
    if (this.page === 'book') {
      const id = CREATURE_IDS[this.pick], d = CREATURES[id], got = S.met[id], race = S.fun.race || 0;
      const when = d.when === 'den' ? t('aq.any') : [...d.when].map((c) => t(`aq.when.${{ d: 'day', e: 'evening', n: 'night' }[c]}`)).join(` ${t('aq.or')} `).toLowerCase();
      this.hud.panel.innerHTML = `<h2>${esc(t('aq.m.book'))} ${this.met}/${CREATURE_IDS.length}</h2><div class="tk-book">${CREATURE_IDS.map((q, i) => `<div class="${i === this.pick ? 'on' : ''} ${S.met[q] ? '' : 'no'}">${icon(q)}</div>`).join('')}</div>
        <div class="tk-say"><b>${esc(got ? cap(t(`aq.i.${id}`)) : '???')}</b><br>${esc(`${t(`dive.zone${d.zone}`)} · ${when}`)}<br>${esc(t(`aq.way.${d.way}`))}</div>
        <div class="tk-goals"><span class="${race >= RACE_MAX ? 'ok' : ''}">🐢 ${esc(t('df.sum.race', { n: race, all: RACE_MAX }))}</span><span class="${S.fun.gulp ? 'ok' : ''}">${esc(t(S.fun.gulp ? 'aq.goal.gulpOk' : 'aq.goal.gulp'))}</span><span class="${S.crabs ? 'ok' : ''}">🦀 ${esc(t('crab.dive.helped', { n: S.crabs }))}</span></div>
        <div class="sea-foot">${esc(tFor(P, 'aq.bookKeys'))}</div>`;
    }
    if (this.page === 'over') {
      this.hud.panel.innerHTML = `<h2>${esc(t('aq.m.over'))}</h2><div class="tk-say">${esc(t('aq.overAsk'))}</div><div class="sea-rows">${['no', 'yes'].map((k, i) => `<div class="tk-row ${i === this.pick ? 'on' : ''}"><span>${esc(t(`aq.over.${k}`))}</span></div>`).join('')}</div>`;
    }
  }

  // ---------- the menu ----------

  choose(k) {
    const A = this.game.audio;
    if (k === 'dive' || k === 'song') {
      this.game.seaWhen = this.when;
      A.play('splat');
      this.game.transition(() => new DiveScene(this.game, { when: this.when, song: k === 'song' }));
      return;
    }
    this.page = k;
    this.pick = k === 'shop' ? Math.max(0, GEAR_IDS.findIndex((g) => !this.save[g])) : 0;
    A.play('select');
  }

  buy() {
    const g = GEAR_IDS[this.pick], S = this.save, A = this.game.audio;
    if (S[g]) return;
    if (S.coins < GEAR[g]) { A.play('bump'); this.game.ui.toast(t('aq.dear', { n: GEAR[g] - S.coins }), 1800); return; }
    S.coins -= GEAR[g];
    S[g] = true;
    this.game.roster.save();
    A.play('fanfare');
    this.confetti.burst(new THREE.Vector3(0, 4, 3), 0, { count: 50, speed: 6, up: 4, life: 1.6 });
    this.game.ui.toast(t(`aq.got.${g}`), 3200);
  }

  update(dt) {
    this.animate(dt);
    const P = this.players[0], d = P && this.input(P);
    if (!d) return;
    const n0 = `${this.page}${this.index}${this.pick}${this.when}${this.save.coins}`;
    const A = this.game.audio;
    if (!this.page) {
      const L = this.items();
      if (d.stepY) { this.index = (this.index - d.stepY + L.length) % L.length; A.play('select'); }
      if (d.stepX && L[this.index] === 'dive') { this.when = TIMES[(TIMES.indexOf(this.when) + d.stepX + 3) % 3]; A.play('select'); }
      if (d.okPressed) this.choose(L[this.index]);
    } else if (d.backPressed || (d.type === 'keyboard' && d.cPressed)) { this.page = null; A.play('select'); } else if (this.page === 'shop') {
      if (d.stepY) { this.pick = (this.pick - d.stepY + GEAR_IDS.length) % GEAR_IDS.length; A.play('select'); }
      if (d.okPressed) this.buy();
    } else if (this.page === 'book') {
      if (d.stepX) { this.pick = (this.pick + d.stepX + 16) % 16; A.play('select'); }
      if (d.stepY) { this.pick = (this.pick + 8) % 16; A.play('select'); }
      if (d.okPressed) this.page = null;
    } else {
      if (d.stepY) { this.pick = 1 - this.pick; A.play('select'); }
      if (d.okPressed) {
        if (this.pick) { startOver(this.game.roster); this.game.seaWhen = 'day'; this.game.goHub(); } else this.page = null;
      }
    }
    if (n0 !== `${this.page}${this.index}${this.pick}${this.when}${this.save.coins}`) this.draw();
  }

  idle(dt) { this.animate(dt); }

  /** The light in the room follows the time of day they choose. */
  shine(k) {
    const L = LIGHT[this.when], c = (h) => new THREE.Color(h);
    this.hemi.intensity += (L.hemi - this.hemi.intensity) * k;
    this.sun.intensity += (L.sun - this.sun.intensity) * k;
    this.wallMat.color.lerp(c(L.wall), k);
    this.skyMat.color.lerp(c(L.sky), k);
    this.backMat.color.lerp(c(this.when === 'night' ? 0x7a96d8 : this.when === 'evening' ? 0xdcc8dc : 0xffffff), k);
    this.glassMat.color.lerp(c(L.water), k);
    this.lamp.intensity += (L.glow * 16 - this.lamp.intensity) * k;
    this.moon.visible = this.when === 'night';
  }

  animate(dt) {
    const tm = this.time;
    this.shine(Math.min(1, dt * 3));
    const p = this.top.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 1.5 + tm * 1.6) * 0.045 + Math.sin(p.getZ(i) * 2.2 + tm) * 0.03);
    p.needsUpdate = true;
    this.boat.position.y = TOP + 0.02 + Math.sin(tm * 1.4) * 0.05;
    this.boat.rotation.z = Math.sin(tm * 1.1) * 0.05;
    this.plants.forEach((q, i) => { q.rotation.z = Math.sin(tm * 0.9 + i) * 0.05; });
    for (const b of this.bubbles) { const k = (tm * 0.16 + b.userData.at) % 1; b.position.y = 0.7 + k * (TOP - 0.7); b.position.x = -3.95 + Math.sin(k * 14 + b.userData.at * 9) * 0.09; b.scale.setScalar(0.7 + k * 0.7); }
    const lead = {};
    for (const f of this.fish) {
      f.ph += dt;
      const low = f.def.way === 'hide' || f.def.floor;
      f.wait -= dt;
      if (lead[f.id]) { const q = lead[f.id]; f.tx = q.x - q.dir * 0.75 * f.i; f.ty = q.y + (f.i % 2 ? 0.28 : -0.22); f.dir = q.dir; } else {
        lead[f.id] = f;
        if (f.wait <= 0) { f.wait = 4 + Math.random() * 6; f.tx = -W / 2 + 1 + Math.random() * (W - 2); f.ty = f.lo + Math.random() * (f.hi - f.lo); }
      }
      const dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy), v = Math.min(L, f.sp * (low ? 0.4 : f.i ? 1.3 : 1) * dt);
      if (L > 0.02) { f.x += (dx / L) * v; f.y += (dy / L) * v; if (Math.abs(dx) > 0.15 && !f.i) f.dir = Math.sign(dx); }
      if (low) f.y = this.sandY(f.x, f.z) + (f.id === 'octopus' ? 0.2 : 0.1);
      f.yaw = (f.yaw ?? 0) + Math.atan2(Math.sin((f.dir > 0 ? -0.3 : Math.PI + 0.3) - (f.yaw ?? 0)), Math.cos((f.dir > 0 ? -0.3 : Math.PI + 0.3) - (f.yaw ?? 0))) * Math.min(1, dt * 3);
      f.g.position.set(f.x, f.y + (low ? 0 : Math.sin(f.ph * 1.3) * 0.06), f.z);
      f.g.rotation.y = f.yaw;
      swishFish(f.m, f.ph, f.i, true);
      if (f.halo) f.halo.material.opacity = this.when === 'night' ? 0.2 + Math.sin(f.ph * 1.8) * 0.05 : 0;
    }
    if (this.whales) {
      const x = -7 + ((tm * 0.35) % 14), z = -D / 2 + 0.55;
      this.whales.forEach((w, i) => { const wx = x - i * 1.6; w.visible = Math.abs(wx) < W / 2 - 1.3 + i * 0.6; w.position.set(wx, 3.4 + Math.sin(tm * 0.4 + i) * 0.2 - i * 0.45, z + i * 0.3); w.rotation.y = -0.15; animateWhale(w, tm + i, 0.2); });
    }
  }

  resize(w, h) {
    super.resize(w, h);
    // the tank fills the left two thirds, the menu the right
    const dist = Math.max(17.6, 31 / this.camera.aspect);
    this.camera.position.set(3.55, 4.4, dist);
    this.camera.lookAt(3.55, 2.75, 0);
  }

  dispose() { setPictures(null); super.dispose(); }
}

// The water itself: the swim stroke (lying along the way it swims, kicking in turn, the arms pulling, upright when
// still, a breath of bubbles), the ends of the sea are rock you bump against (a face where the diver stops, in view
// before they get there), the cave's roof is a ceiling, the surface a ceiling, Reduce flashing, and simple graphics.
import { open as openGame, close, test, assert, done } from './helper.mjs';

const X_MIN = -46, X_MAX = 62, REACH = 0.62, errors = [];
const SAVE = { flippers: true, tank: true, seaLamp: true, dives: 3 };
async function dive(when, gfx = null) {
  const page = await openGame({ storage: { 'p.tess-1.aquarium': { v: 1, progress: { aquarium: SAVE } } } });
  page.errors = errors;
  if (gfx) await page.evaluate((g) => window.game.gfx.trial(g), gfx);
  await page.evaluate((when) => { const T = window.game.current; T.when = when; T.choose('dive'); }, when);
  await page.waitForFunction(() => window.game.current?.constructor?.name === 'DiveScene' && !window.game.switching);
  await page.evaluate(() => { window.game.loop = () => {}; window.game.simulate(1.5, 1 / 30); }); // (the test drives the clock)
  return page;
}
const dv = (page, fn, arg) => page.evaluate(([src, arg]) => { const C = window.game.current; return (0, eval)(`(${src})`)(C, C.diver, window.game, arg); }, [String(fn), arg]);
const key = (page, code, down) => page.evaluate(([code, down]) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true })), [code, down]);
const place = (page, x, y, dir = 1) => dv(page, (C, D, G, [x, y, dir]) => { D.x = x; D.y = y; D.vx = 0; D.vy = 0; D.dir = dir; C.camPos.set(x, Math.min(-0.3, y + 0.8), 14); G.simulate(0.3, 1 / 30); }, [x, y, dir]);


const page = await dive('day');

await test('the swim stroke: along the way it swims, flippers kicking in turn, arms pulling; upright when still', async () => {
  await place(page, -30, -6, 1);
  await key(page, 'KeyD', true);
  const frames = [];
  for (let i = 0; i < 40; i++) {
    frames.push(await dv(page, (C, D, G) => {
      G.simulate(1 / 30, 1 / 30);
      const S = C.swim;
      return { a: S.a, l0: S.legs[0].rotation.z, l1: S.legs[1].rotation.z, arm: S.arms[0].rotation.z, vx: D.vx };
    }));
  }
  await key(page, 'KeyD', false);
  const last = frames.slice(20);
  assert(last.every((f) => Math.abs(f.a) < 0.35), 'lies along the way it swims (right): ' + last.map((f) => f.a.toFixed(2)));
  const range = (k) => Math.max(...last.map((f) => f[k])) - Math.min(...last.map((f) => f[k]));
  assert(range('l0') > 0.5 && range('l1') > 0.5, `the legs kick: ${range('l0')} ${range('l1')}`);
  assert(last.some((f) => (f.l0 - 0.06 * -1) * (f.l1 - 0.06) < 0), 'in turn (one up, one down)');
  // (the arms reach forward and pull back: a fast pull, a slow recovery)
  assert(range('arm') > 1.0, 'the arms stroke: ' + range('arm'));
  // a turn passes over the top: swimming left, the angle goes through upright (never a flat flip)
  await key(page, 'KeyA', true);
  const turn = [];
  for (let i = 0; i < 30; i++) turn.push(await dv(page, (C, D, G) => { G.simulate(1 / 30, 1 / 30); return C.swim.a; }));
  await key(page, 'KeyA', false);
  assert(turn.some((a) => Math.abs(a - Math.PI / 2) < 0.5) && Math.abs(turn.at(-1) - Math.PI) < 0.4, 'turns over the top to face left: ' + turn.map((a) => a.toFixed(2)));
  // still: upright, a bob, and a breath of bubbles now and then
  const still = await dv(page, (C, D, G) => {
    G.simulate(2, 1 / 30);
    const ys = [];
    for (let i = 0; i < 60; i++) { G.simulate(1 / 30, 1 / 30); ys.push(C.diver.ch.group.position.y); }
    return { a: C.swim.a, bob: Math.max(...ys) - Math.min(...ys) };
  });
  assert(Math.abs(still.a - Math.PI / 2) < 0.3, 'upright when still: ' + still.a);
  assert(still.bob > 0.03, 'a gentle bob: ' + still.bob);
  const breaths = await dv(page, (C, D, G) => { let n = 0; const u = C.swim.update.bind(C.swim); C.swim.update = (...a) => { const r = u(...a); if (r) n++; return r; }; G.simulate(3.2, 1 / 30); C.swim.update = u; return n; });
  assert(breaths >= 2 && breaths <= 3, 'a breath every 1.5 s when still: ' + breaths);
});

await test('the ends of the dive are rock: the diver stops at the face with a bump, the camera shows the rock first', async () => {
  for (const [side, code, x0] of [[-1, 'KeyA', X_MIN + 9], [1, 'KeyD', X_MAX - 9]]) {
    await place(page, x0, -6, side);
    // the camera stops short of the end, so the rock face is already in view
    const view = await page.evaluate(async ([side, X_MIN, X_MAX, REACH]) => {
      const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n)));
      const C = window.game.current, D = C.diver;
      C.camera.updateMatrixWorld(true);
      const face = new THREE.Vector3(side < 0 ? X_MIN - REACH : X_MAX + REACH, D.y, 0).project(C.camera);
      return { ndc: face.x, camX: C.camera.position.x };
    }, [side, X_MIN, X_MAX, REACH]);
    assert(Math.abs(view.ndc) < 0.95, `the ${side < 0 ? 'west' : 'east'} rock is in view 9 m before the end: ${JSON.stringify(view)}`);
    await key(page, code, true);
    const r = await dv(page, (C, D, G) => { const b0 = C.bumpT ?? null; G.simulate(5, 1 / 30); return { x: D.x, bumped: C.bumpT !== b0 && C.bumpT !== undefined, camX: C.camera.position.x }; });
    await key(page, code, false);
    assert(Math.abs(r.x - (side < 0 ? X_MIN : X_MAX)) < 0.01, 'stops at the end: ' + JSON.stringify(r));
    assert(r.bumped, 'a bump at the rock: ' + JSON.stringify(r));
    assert(Math.abs(r.camX - (side < 0 ? X_MIN + 7.5 : X_MAX - 7.5)) < 0.3, 'the camera stays inside: ' + JSON.stringify(r));
    // the face is right there: from the diver's middle, along the way it swam, rock within its reach (no gap)
    const hit = await page.evaluate(async (side) => {
      const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n)));
      const C = window.game.current, D = C.diver, rc = new THREE.Raycaster();
      C.scene.updateMatrixWorld(true);
      const me = C.diver.ch.group, meshes = [];
      C.scene.traverse((o) => { if (o.isMesh && o.visible && !o.material?.transparent) { for (let q = o; q; q = q.parent) if (q === me) return; meshes.push(o); } });
      const out = [];
      for (const dy of [-0.4, 0, 0.4]) { rc.set(new THREE.Vector3(D.x, D.y + dy, 0), new THREE.Vector3(side, 0, 0)); out.push(rc.intersectObjects(meshes, false)[0]?.distance ?? 99); }
      return out;
    }, side);
    assert(hit.every((d) => d > REACH - 0.35 && d < REACH + 0.3), `the rock face where the diver stops (${side < 0 ? 'west' : 'east'}): ${hit}`);
  }
});

await test('the glow cave\'s roof is a ceiling, its mouth a wall; the surface a ceiling', async () => {
  await place(page, 52, -6, 1);
  await key(page, 'KeyW', true);
  const r = await dv(page, (C, D, G) => { G.simulate(3, 1 / 30); return { y: D.y, roof: C.sea.roofY(D.x) }; });
  await key(page, 'KeyW', false);
  assert(r.y <= r.roof - 0.84 && r.y > r.roof - 1.2, 'under the roof: ' + JSON.stringify(r));
  // from above the mouth, swimming right: the roof's face stops you
  await place(page, 40, -1.5, 1);
  await key(page, 'KeyD', true);
  const m = await dv(page, (C, D, G) => { const out = []; for (let i = 0; i < 90; i++) { G.simulate(1 / 30, 1 / 30); if (D.y > C.sea.roofY(D.x) - 0.85 + 0.01 && D.x > 46 - 0.62) out.push([D.x, D.y]); } return { x: D.x, y: D.y, inside: out.length }; });
  await key(page, 'KeyD', false);
  assert(m.inside === 0, 'never inside the roof rock: ' + JSON.stringify(m));
  // the surface: the diver never goes up through it (nor does the camera)
  await place(page, 0, -3, 1);
  await key(page, 'KeyW', true);
  const s = await dv(page, (C, D, G) => { G.simulate(3, 1 / 30); return { y: D.y, cam: C.camera.position.y }; });
  await key(page, 'KeyW', false);
  assert(s.y <= -0.7 && s.cam < 0, 'under the surface: ' + JSON.stringify(s));
});

await close(page);

await test('Reduce flashing: the caustics stand still, the shafts do not breathe, the plankton is steady', async () => {
  const p = await dive('night');
  const read = () => p.evaluate(() => { const C = window.game.current; window.game.simulate(0.5, 1 / 30); return { caus: C.sea.U.uCausT.value, shaft: C.sea.U.uShaft.value, plank: C.night.plankMat?.opacity }; });
  const a = await read(), b = await read();
  assert(a.caus !== b.caus && a.shaft === 1, 'moving normally: ' + JSON.stringify([a, b]));
  await p.evaluate(() => { const G = window.game, id = G.solo.profile.id; G.assist.saveSettings(id, { ...G.assist.profileSettings(id), calm: true }); G.applyScreenSettings(); });
  const c = await read(), d = await read(), e = await read();
  assert(c.caus === d.caus && d.caus === e.caus, 'caustics still: ' + JSON.stringify([c, d, e]));
  assert(c.shaft === 0 && d.shaft === 0, 'shafts steady');
  assert(c.plank === d.plank && d.plank === e.plank, 'plankton steady: ' + JSON.stringify([c, d, e]));
  await p.evaluate(() => { const G = window.game, id = G.solo.profile.id; G.assist.saveSettings(id, { ...G.assist.profileSettings(id), calm: false }); G.applyScreenSettings(); });
  await close(p);
});

await test('simple graphics: the dive draws straight to the screen with the cheaper sea; each look switches', async () => {
  const p = await dive('day', []);
  const s = await p.evaluate(() => {
    const G = window.game, C = G.current;
    G.simulate(0.2, 1 / 30); C.render(G.renderer);
    return { composer: !!G.gfx.composer, simple: C.sea.shaftsSimple.visible, full: C.sea.shafts.visible, snow: C.sea.snow.visible, caus: C.sea.U.uCaus.value };
  });
  assert(!s.composer && s.simple && !s.full && !s.snow && s.caus === 0, 'simple: ' + JSON.stringify(s));
  // every look on and off in the dive (day and the glow cave), drawing each time
  const r = await p.evaluate(() => {
    const G = window.game, C = G.current, out = [];
    for (const on of [['glow'], ['life'], ['light'], ['mini'], ['glow', 'life', 'light', 'mini'], []]) {
      G.gfx.trial(on);
      for (const x of [0, 52]) { C.diver.x = x; C.diver.y = -6; G.simulate(0.2, 1 / 30); C.render(G.renderer); }
      out.push({ on: { ...G.gfx.on }, rim: (() => { let n = 0; C.diver.ch.group.traverse((o) => { if (o.material?.userData?.rimOf) n++; }); return n; })(), snow: C.sea.snow.visible, caus: C.sea.U.uCaus.value });
    }
    return out;
  });
  assert(r[1].snow && !r[0].snow, 'life: the specks ' + JSON.stringify(r));
  assert(r[2].rim > 0 && r[2].caus === 1 && r[0].rim === 0, 'light: the rim and the caustics ' + JSON.stringify(r));
  assert(r[5].rim === 0 && !r[5].snow, 'all off again ' + JSON.stringify(r));
  await close(p);
});

await test('no errors', () => assert(!errors.length, errors.join('\n')));
done();

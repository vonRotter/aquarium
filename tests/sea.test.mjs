// The rules of the sea and the tank: every creature has its own way, gear opens the deep, the bag has room for so many,
// running out of air costs half the bag and never a new friend, and what the menu does.
import { open, close, ready, sim, press, test, assert, done } from './helper.mjs';

const start = (o) => ({ storage: { 'p.tess-1.aquarium': { v: 1, progress: { aquarium: o } } } });
const gear = { flippers: true, tank: true, seaLamp: true, dives: 3 };
async function dive(page, when) {
  await page.evaluate((w) => { const T = window.game.current; T.when = w; T.choose('dive'); }, when);
  await page.waitForFunction(() => window.game.current.folk && !window.game.switching);
  await page.evaluate(() => {
    window.game.loop = () => {};
    const C = window.game.current, D = C.diver;
    // one creature alone with a diver who stays put; net: blow one at it from where the diver is
    window.lab = {
      one(id, dx, dy = 0) { const f = C.folk.list.find((q) => q.id === id && q.state === 'free'); C.folk.list = [f]; if (f.pack) Object.assign(f.pack, { x: f.x, y: f.y }); D.x = f.x + dx; D.y = f.y + dy; D.vx = D.vy = 0; return f; },
      hold(f, s, dx, dy = 0) { for (let i = 0; i < s * 30; i++) { D.x = f.x + dx; D.y = Math.min(-0.8, f.y + dy); D.vx = D.vy = 0; C.air = 50; window.game.tick(1 / 30); } },
      net(f, aim = 0) { C.netCd = 0; const s = Math.sign(f.x - D.x) || 1; D.dir = s; D.y = f.y; D.vx = D.vy = 0; C.bubbleNet(); for (let i = 0; i < 18; i++) { if (!aim) { D.vx = D.vy = 0; } window.game.tick(1 / 30); } },
    };
  });
}

let page = await open(start(gear));
await dive(page, 'day');
await test('a net from close by gets a shrimp, and the first one is a friend for the tank', async () => {
  const r = await page.evaluate(() => { const C = window.game.current, f = lab.one('shrimp', -2); lab.net(f); window.game.simulate(1, 1 / 30); return [f.state, C.fresh.join(), C.haul.get('shrimp')]; });
  assert(r.join('|') === 'gone|shrimp|1', r.join('|'));
});
await dive2('a pufferfish blows itself up when you are near and the net bounces off; from far away it does not', 'day', () => {
  const C = window.game.current, f = lab.one('puffer', -2);
  lab.hold(f, 1, -2); const puff = f.puff; lab.net(f); const near = f.state;
  lab.hold(f, 4, -4.6); const calm = f.puff; lab.net(f);
  return { ok: puff > 0.8 && near === 'free' && calm < 0.3 && f.state !== 'free' && C.fresh.length <= 1, puff, near, calm, far: f.state };
});
await dive2('a flounder lies under the sand, bursts out when you are over it, and can be caught then', 'day', () => {
  const f = lab.one('flounder', -4, 2), D = window.game.current.diver;
  lab.hold(f, 1, -4, 2); const hid = f.buried; D.x = f.x - 1; D.y = f.y + 1; window.game.tick(1 / 30); window.game.tick(1 / 30); const out = f.buried;
  D.x = f.x - Math.sign(f.tx - f.x) * 1.6; lab.net(f);
  return { ok: hid === 1 && out === 0 && f.state !== 'free', hid, out, state: f.state };
});
await dive2('a sunfish needs three nets in a row, and shakes them off if you wait', 'day', () => {
  const f = lab.one('sunfish', -3);
  lab.net(f); const one = f.nets; lab.hold(f, 8, -3); const off = f.nets;
  for (let i = 0; i < 3; i++) { lab.hold(f, 0.1, -3); lab.net(f); }
  return { ok: one === 1 && off === 0 && f.state !== 'free', one, off, state: f.state };
});
await dive2('a squid jets away from the first net and is tired after that', 'day', () => {
  const f = lab.one('squid', -3), x = f.x;
  lab.net(f); const far = Math.abs(f.x - x), st = f.state; lab.hold(f, 0.6, -3); const tired = f.tired; lab.net(f);
  return { ok: st === 'free' && tired > 0 && f.state !== 'free', far, st, tired, state: f.state };
});
await dive2('a shy one darts off when you rush at it, and stays when you glide', 'day', () => {
  const f = lab.one('bream', -3), D = window.game.current.diver;
  lab.hold(f, 2, -3); const calm = !(f.dash > 0); D.x = f.x - 3; D.y = f.y; D.vx = 6; window.game.tick(1 / 30); window.game.tick(1 / 30);
  return { ok: calm && f.dash > 0, calm, dash: f.dash };
});
await dive2('a flying fish leaps in the evening, and a moon jelly stings at night', 'evening', () => {
  const f = lab.one('flyingfish', -20); let top = -9; for (let i = 0; i < 300; i++) { window.game.tick(1 / 30); top = Math.max(top, f.y); }
  return { ok: top > -0.4 && !window.game.current.folk.list.some((q) => q.id === 'moonJelly'), top };
});
await dive2('... it costs air, and pushes you off', 'night', () => {
  const C = window.game.current, D = C.diver, f = lab.one('moonJelly', 9); window.game.tick(1 / 30); C.air = 40; D.x = f.x + 0.5; D.y = f.y; window.game.tick(1 / 30); window.game.tick(1 / 30);
  return { ok: C.air < 36 && D.vx > 3, air: C.air, vx: D.vx, at: [f.x, f.y, D.x, D.y, f.cd, f.state, C.ending] };
});
async function dive2(name, when, fn) {
  await test(name, async () => {
    await page.evaluate(() => { window.game.current.time += 9; });
    await close(page);
    page = await open(start(gear));
    await dive(page, when);
    const r = await page.evaluate(fn);
    assert(r.ok && !page.errors.length, JSON.stringify(r) + page.errors.join('\n'));
  });
}
await close(page);

page = await open(start({ dives: 3, met: { shrimp: 2 } }));
await dive(page, 'day');
await test('no flippers: the current stops you above the reef; no lamp: the cave is shut', async () => {
  const r = await page.evaluate(() => { const C = window.game.current, D = C.diver; const go = (x, y, vx, vy) => { D.x = x; D.y = y; for (let i = 0; i < 90; i++) { D.vx = vx; D.vy = vy; C.air = 50; window.game.tick(1 / 30); } return [D.x, D.y]; }; return [go(0, -8, 0, -6)[1], go(43, -7, 6, 0)[0]]; });
  assert(r[0] > -11.5 && r[1] < 46, r.join());
});
await test('the bag holds eight; somebody new always finds a place', async () => {
  const r = await page.evaluate(() => { const C = window.game.current; C.haul.clear(); C.bag('clam', 8); const c = C.clams.find((q) => !q.picked); C.pickClam(c); return [c.picked, C.room('shrimp'), C.room('seahorse'), C.bagged]; });
  assert(r.join() === 'false,false,true,8', r.join());
});
await test('out of air: up you go, half of it is lost, and the new friend still moves in', async () => {
  const r = await page.evaluate(() => { const C = window.game.current; C.haul.clear(); C.bag('clam', 5); C.caught('seahorse'); C.coins = 0; const was = C.save.coins; C.diver.x = 0; C.diver.y = -3; C.air = 0.01; for (let i = 0; i < 200; i++) window.game.tick(1 / 30); return { end: C.ending, why: C.why, got: C.save.coins - was, met: C.save.met.seahorse }; });
  assert(r.end === 'summary' && r.why === 'air' && r.met === 1 && r.got === 20 + 14, JSON.stringify(r)); // (5 clams and a seahorse: 28; half is 14, and 20 for the new friend)
  await page.evaluate(() => { window.game.simulate(1, 1 / 30); });
  await press(page, 'KeyE');
  await page.waitForFunction(() => window.game.current.items && !window.game.switching);
});
await test('the tank: who has been met swims there; the workbench sells what you can pay for, and nothing else', async () => {
  assert(await page.evaluate(() => window.game.current.fish.some((f) => f.id === 'seahorse')), 'no seahorse');
  await page.evaluate(() => { const T = window.game.current; T.save.coins = 130; T.index = T.items().indexOf('shop'); });
  await press(page, 'KeyE'); await press(page, 'KeyE');
  let S = await page.evaluate(() => ({ ...window.game.current.save }));
  assert(S.flippers && S.coins === 10, `flippers ${S.flippers}, ${S.coins}`);
  await press(page, 'KeyS'); await press(page, 'KeyE');
  S = await page.evaluate(() => ({ ...window.game.current.save }));
  assert(!S.bag && S.coins === 10, 'sold for too little');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('p.tess-1.aquarium')).progress.aquarium);
  assert(kept.flippers && kept.met.seahorse === 1, JSON.stringify(kept));
});
await test('left and right choose the time of day; the book turns; and starting over asks first', async () => {
  await press(page, 'KeyQ');
  await page.evaluate(() => { const T = window.game.current; T.index = 0; });
  await press(page, 'KeyD');
  assert(await page.evaluate(() => window.game.current.when) === 'evening', 'the time');
  await page.evaluate(() => { const T = window.game.current; T.index = T.items().indexOf('book'); });
  await press(page, 'KeyE'); await press(page, 'KeyD');
  const say = await page.evaluate(() => window.game.current.hud.panel.innerText);
  assert(/Seahorse/.test(say), say);
  await press(page, 'KeyE');
  await page.evaluate(() => { const T = window.game.current; T.index = T.items().indexOf('over'); });
  await press(page, 'KeyE'); await press(page, 'KeyE');
  assert(await page.evaluate(() => window.game.current.save.flippers && !window.game.current.page), 'No did not keep it');
  await press(page, 'KeyE'); await press(page, 'KeyS'); await press(page, 'KeyE');
  await page.waitForFunction(() => window.game.current.save.coins === 0 && !window.game.switching);
  await ready(page); await sim(page, 0.5);
  assert(await page.evaluate(() => !window.game.current.fish.length && !window.game.current.save.dives), 'not empty');
});
await test('no errors', () => assert(!page.errors.length, page.errors.join('\n')));
await close(page);
done();

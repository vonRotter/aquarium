// The last dive: the little whale is untied, led to the echo and all the way back, and is home.
import { open, close, test, assert, done } from './helper.mjs';
import { installBot } from './bot.mjs';

const IDS = 'shrimp seahorse mackerel puffer flounder flyingfish glowShrimp bream parrotfish sunfish moonJelly squid octopus lanternfish moonfish rainbowfish'.split(' ');
const all = { v: 1, coins: 0, dives: 20, flippers: true, tank: true, seaLamp: true, met: Object.fromEntries(IDS.map((k) => [k, 1])), fun: { gulp: 1, race: 0 }, heard: true };
const page = await open({ storage: { 'p.tess-1.aquarium': { v: 1, progress: { aquarium: all } } } });
await installBot(page);
await test('everybody is in the tank and the gulper is a friend: the song can be followed', async () => {
  const items = await page.evaluate(() => window.game.current.items());
  assert(items.includes('song'), items.join());
  await page.evaluate(() => window.game.current.choose('song'));
  await page.waitForFunction(() => window.game.current.song && !window.game.switching);
});
let out;
await test('leaving it alone changes nothing: no way to run out of time before the knots are off', async () => {
  const r = await page.evaluate(() => { for (let i = 0; i < 30 * 40; i++) window.game.tick(1 / 30); const S = window.game.current.song; return [S.stage, window.game.current.ending, S.w.breath]; });
  assert(r[0] === 'net' && !r[1], r.join());
});
await test('a simulated diver brings it home', async () => {
  out = await page.evaluate(async () => {
    const G = window.game, c = G.current, S = c.song, B = window.bot, log = [];
    const T0 = c.time, D = c.diver;
    for (const k of S.knots) { if (!B.go([k.x, k.y], { close: 1.2 })) log.push('knot'); B.tap('KeyE'); }
    const t1 = c.time;
    // swim the way, look after the whale: wait for it, blow ink away, take air at the vents, wait for a gap
    const way = [[4.8, -25], [6, -21.5], [9.6, -18], [11, -17.6], [15.5, -12.5], [19, -8.5], [24, -6], [31, -4.5], [39.5, -4.5], [31, -4.8], [24, -6], [17, -7.4], [8, -9], [-1, -10], [-9, -12.5], [-13.5, -12.6], [-17, -9.5], [-23, -5.8], [-31, -4.8], [-37, -4.8]];
    for (const p of way) {
      for (let t = 0; t < 30 * 40; t++) {
        if (S.over) break;
        const W = S.w, d = Math.hypot(W.x - D.x, W.y - D.y);
        const ink = S.clouds.find((q) => !q.gone && Math.hypot(q.x - D.x, q.y - D.y) < q.s + 4.5 && Math.hypot(q.x - W.x, q.y - W.y) < q.s + 7);
        if (ink) { B.shoot(ink.x, ink.y); B.frame(8); continue; }
        const jel = S.jellies.find((j) => Math.abs(j.x - W.x) < 3.2 && Math.sign(j.x - W.x) === Math.sign(p[0] - W.x) && Math.abs(j.y - (W.y + (D.y - W.y) * 0.4)) < 1.9);
        const air = S.airs.find((a) => W.breath < 15 && Math.abs(a.x - D.x) < 7 && a.y < -2);
        if (W.far) B.steer(W.x, W.y); // (it calls: go back for it)
        else if (air) B.steer(air.x, Math.min(-1.5, Math.max(air.y + 1.2, -30)));
        else if (d > 7 || jel) B.release();
        else if (B.steer(p[0], p[1]) < 1.2) break;
        B.frame();
      }
      log.push(`${p.join()} ${(c.time - t1).toFixed(0)}s b${S.w.breath.toFixed(0)} ${S.stage}`);
      await new Promise((r) => setTimeout(r, 0));
      if (S.over) break;
    }
    B.release();
    B.frame(30 * 9);
    return { stage: S.stage, over: !!S.over, fails: S.fails || 0, secs: c.time - T0, home: c.save.home, card: c.hud.panel.innerText, log };
  });
  console.log(`  ${out.secs.toFixed(0)} s, back to a vent ${out.fails} times`);
  if (process.env.LOG) console.log(out.log.join('\n'));
  assert(out.over && out.home, JSON.stringify(out));
});
await test('the last card comes up, Couch is told, and the tank says the whales are together', async () => {
  assert(/mother/.test(out.card), out.card);
  const done = await page.evaluate(() => JSON.parse(localStorage.getItem('p.tess-1.island.from.aquarium')).done);
  assert(done.beaten > 0 && done.tank > 0 && done.gulper > 0 && !done.races, JSON.stringify(done));
  await page.evaluate(() => { window.bot.frame(45); window.bot.tap('KeyE'); });
  await page.waitForFunction(() => window.game.current.whales && !window.game.switching);
  assert(!page.errors.length, page.errors.join('\n'));
});
await close(page);
done();

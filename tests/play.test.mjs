// The whole game from an empty tank, played by a simulated diver with real keys: everybody can be caught by their own
// way, the money buys the gear in time, and it takes a while. Prints how many dives and minutes it took.
import { open, close, test, assert, done } from './helper.mjs';
import { installBot } from './bot.mjs';

const page = await open();
await installBot(page);
await page.evaluate(() => {
  const B = window.bot, G = window.game;
  const need = { 1: null, 2: 'flippers', 3: 'tank', 4: 'seaLamp' };
  window.play = {
    async dive(when) {
      const { CREATURES } = await import('/src/sea/things.js');
      const T = G.current; T.when = when; T.choose('dive');
      while (G.switching || !G.current.folk) await new Promise((r) => setTimeout(r, 10));
      const c = G.current, S = c.save, D = c.diver, V = c.speed * 0.8, got = [], t0 = c.time;
      const home = () => (Math.hypot(D.x, D.y) / V) * 1.15 + 5; // seconds to the boat, with something to spare
      const late = () => c.air < home();
      const worthIt = () => c.folk.list.filter((q) => q.state === 'free' && !q.skip && (!need[q.def.zone] || S[need[q.def.zone]])).sort((a, b) => score(b) - score(a))[0];
      const score = (q) => (!S.met[q.id] && !c.fresh.includes(q.id) ? 200 : 0) + CREATURES[q.id].worth - Math.hypot(q.x - D.x, q.y - D.y) * 2.4;
      while (!c.ending && !late()) {
        // what lies close by is picked up on the way
        const chest = c.chests.find((q) => !q.open && !q.tried && Math.hypot(q.x - D.x, q.y - D.y) < 12 && (q.x < 46 || S.seaLamp) && (q.y > -11 || S.flippers) && (q.y > -23 || S.tank));
        if (chest) { chest.tried = true; if (B.go([chest.x, chest.y + 0.6], { close: 1.3, secs: 9, stop: late })) B.tap('KeyE'); continue; }
        const clam = c.bagged < c.bagSize - 2 && c.clams.find((q) => !q.picked && !q.tried && Math.hypot(q.x - D.x, q.y - D.y) < 5 && (q.x < 46 || S.seaLamp));
        if (clam) { clam.tried = true; if (B.go([clam.x, clam.y + 0.5], { close: 1.1, secs: 5, stop: late })) B.tap('KeyE'); continue; }
        const q = worthIt();
        if (!q || (c.bagged >= c.bagSize && (S.met[q.id] || c.fresh.includes(q.id)))) break; // (full: home with it)
        const caveWay = q.x > 47 && D.x < 45 ? [44.5, -6.5] : q.x < 45 && D.x > 47 ? [44.5, -6.5] : null;
        if (caveWay && !B.go(caveWay, { secs: 25, stop: late })) break;
        let t = 0, shots = 0;
        while (q.state === 'free' && t < 22 && !late() && !c.ending) {
          t += 1 / 30;
          const side = Math.sign(D.x - q.x) || 1, far = q.def.way === 'hide' && q.buried ? 0 : 3.8;
          const dx = q.x + side * far, tight = Math.abs(D.y - q.y) < 0.8 && Math.abs(D.x - q.x) < 4.9 && Math.abs(D.x - q.x) > 1.3;
          if (tight && !q.buried && !(q.puff > 0.4) && q.y < -0.7 && c.netCd <= 0) { B.release(); B.shoot(q.x - side * 0.1, D.y); shots++; t += 0.2; continue; }
          B.steer(dx, Math.min(-1.2, q.y), 0.3); B.frame();
        }
        if (q.state === 'free') q.skip = true; else { got.push(q.id); B.frame(8); }
        await new Promise((r) => setTimeout(r, 0));
      }
      while (c.fun.racing) { B.steer(c.fun.race.rings[c.fun.race.next]?.x ?? D.x, c.fun.race.rings[c.fun.race.next]?.y ?? D.y); B.frame(); } // (E beside Tilda starts a race)
      // home: out of the cave first, then up and across
      if (D.x > 45) B.go([44, -6.5], { secs: 20 });
      if (Math.abs(D.x) > 5) B.go([0, Math.max(-5, D.y)], { close: 2, secs: 30 });
      B.go([0, -0.9], { close: 0.6, secs: 30, stop: () => D.y > -1.4 && Math.abs(D.x) < 4 });
      for (let i = 0; i < 12 && c.ending !== 'summary'; i++) { B.tap('KeyE'); B.frame(28); }
      if (c.ending !== 'summary') throw new Error(`cannot get out of the water: ${[D.x, D.y, c.air, c.ending, c.hud.prompt.innerText, !!G.offer, !!G.pause, c.time - t0, D.vx, D.vy, c.fun.thief.state, G.switching]}`);
      const out = { when, secs: Math.round(c.time - t0), got: c.fresh.length, n: got.length, total: c.total, why: c.why || 'boat', met: Object.keys(S.met).length, coins: S.coins };
      B.frame(30); B.tap('KeyE');
      for (let i = 0; G.switching || !G.current.items; i++) { if (i > 600) throw new Error('not back at the tank'); await new Promise((r) => setTimeout(r, 10)); }
      // the workbench: the next thing on the list
      const L = G.current;
      for (const g of ['flippers', 'bag', 'tank', 'net', 'seaLamp', 'scooter']) { if (S[g]) continue; const { GEAR } = await import('/src/sea/things.js'); if (S.coins < GEAR[g]) break; L.page = 'shop'; L.pick = ['flippers', 'bag', 'tank', 'net', 'seaLamp', 'scooter'].indexOf(g); L.draw(); B.tap('KeyE'); L.page = null; L.draw(); out.buy = (out.buy ? `${out.buy}+` : '') + g; }
      return out;
    },
  };
});
let n = 0, secs = 0, last;
await test('the first dive ends well, and somebody lives in the tank', async () => {
  last = await page.evaluate(() => window.play.dive('day')); n++; secs += last.secs;
  console.log(' ', JSON.stringify(last));
  assert(last.met >= 2 && last.why === 'boat' && last.total >= 60 && last.total < 300, 'a good first dive');
});
await test('all sixteen can be caught, and all six things bought', async () => {
  const left = () => page.evaluate(async () => { const { CREATURES } = await import('/src/sea/things.js'), S = window.game.current.save; return { miss: Object.keys(CREATURES).filter((k) => !S.met[k]).map((k) => [k, CREATURES[k].when, CREATURES[k].zone]), gear: ['flippers', 'bag', 'tank', 'net', 'seaLamp', 'scooter'].filter((g) => !S[g]) }; });
  for (; n < 40;) {
    const L = await left();
    if (!L.miss.length && !L.gear.length) break;
    const zone = { flippers: 2, tank: 3, seaLamp: 4 }, can = L.miss.filter(([, , z]) => !L.gear.some((g) => zone[g] === z));
    const c = { d: 0, e: 0, n: 0 }; for (const [, w] of can) for (const k of w) c[k]++;
    const when = { d: 'day', e: 'evening', n: 'night' }[Object.keys(c).sort((a, b) => c[b] - c[a])[0]];
    last = await page.evaluate((w) => window.play.dive(w), when); n++; secs += last.secs;
    console.log(' ', JSON.stringify(last));
  }
  const L = await left();
  console.log(`  ${n} dives, ${Math.round(secs / 60)} minutes under water`);
  assert(!L.miss.length && !L.gear.length, JSON.stringify(L));
  assert(n >= 7 && n <= 30, `${n} dives`);
});
await test('no errors', () => assert(!page.errors.length, page.errors.join('\n')));
await close(page);
done();

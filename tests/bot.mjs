// A simulated diver for the tests: it presses real keys (eight directions, E, Space, Q), sees what is on the screen,
// and nothing more. Not a person: it does not get lost, but it does not think ahead either.
export async function installBot(page) {
  await page.evaluate(() => {
    const down = new Set(), key = (c, on) => { if (on === down.has(c)) return; if (on) down.add(c); else down.delete(c); window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true })); };
    const G = () => window.game, C = () => window.game.current;
    const bot = window.bot = {
      release() { for (const c of [...down]) key(c, false); },
      frame(n = 1) { for (let i = 0; i < n; i++) { if (G().offer) G().offer.answer('no'); G().tick(1 / 30); } },
      tap(c) { key(c, true); bot.frame(); key(c, false); bot.frame(); },
      steer(x, y, near = 0.35) {
        const D = C().diver, dx = x - D.x, dy = y - D.y;
        key('KeyD', dx > near); key('KeyA', dx < -near); key('KeyW', dy > near); key('KeyS', dy < -near);
        return Math.hypot(dx, dy);
      },
      /** Swim to a place (or a moving one: a function); false if it took too long or the dive is over. */
      go(at, { close = 1, secs = 20, stop = () => false } = {}) {
        const f = typeof at === 'function' ? at : () => at;
        for (let t = 0; t < secs * 30; t++) {
          const c = C(), p = f();
          if (!c.diver || c.ending || !p) { bot.release(); return false; }
          if (stop()) { bot.release(); return true; }
          if (bot.steer(p[0], p[1], Math.min(0.35, close * 0.5)) < close) { bot.release(); return true; }
          bot.frame();
        }
        bot.release();
        return false;
      },
      /** Turn towards a point and blow a net at it (the net goes the way you swim). */
      shoot(x, y) {
        for (let i = 0; i < 4; i++) { bot.steer(x, y, 0.5); bot.frame(); }
        bot.tap('KeyE');
        bot.release();
      },
    };
  });
}

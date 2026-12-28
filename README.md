# The Aquarium

A child looks into an empty fish tank, and dives. Swim down from the toy boat, blow bubble nets, and bring home the
sixteen kinds who live in the sea. Each has a way of its own that the net has to answer: the pufferfish blows itself up,
the flounder hides under the sand, the squid leaves a cloud of ink. What else is in the bag pays for flippers, a bigger
tank of air, and a lamp for the glow cave. There are races against a turtle, a thief with eight arms, a gulper that
guards the trench, and, when everybody has moved in, a song from the deep. English and Norwegian (bokmål).

It is one of the games a child can start from the living room in [Couch](https://vonrotter.github.io/couch/). It can also
be opened on its own.

Address: **https://vonrotter.github.io/aquarium/** (GitHub Actions deploys `dist` on every push to `main`; Pages must use
**Settings, Pages, Source: GitHub Actions**).

## Controls

| | Keyboard | Gamepad (Xbox names) |
|---|---|---|
| Swim, choose | WASD or arrows | Left stick or D-pad |
| Kick | Space / Enter | A |
| Pick up, open, blow a bubble net | E / right Shift | X (in menus: A) |
| Float up to the boat; back in menus | Q / right Ctrl | B |
| Pause | Esc | Start |

The first other device that is pressed takes over. The pause menu has "Help me play" (game speed, forgiving timing, hold
to toggle, remapping, text size, outlines, less flashing), sound, read-aloud, language, the tank, and the way back to
Couch.

## Development

```
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
npm test         # every test in headless Chromium; npm test -- sea for one file
```

- `src/core`: what every game from Couch has round it: drawing, input, sound, profiles, settings, the pause menu.
- `src/sea`: the game. `tank.js` is the home screen, `dive.js` a dive, `folk.js` who can be caught and how, `things.js`
  who and what there is and what it is worth, `fun.js` and `race.js` what else happens, `song.js` the last dive, `save.js`
  the save, `strings.js` every word.
- `tests/play.test.mjs` plays the whole game with a simulated diver and prints how many dives it took. It is not a
  person: use it to compare prices and rewards, not to say how hard the game is.

The save is `p.<profile>.aquarium` in the browser. Couch reads `p.<profile>.island.from.aquarium`: `tank` (everybody has
moved in), `gulper`, `races`, `beaten` (the whale is home), and `all`.

// The save: what the child has bought, whom they have met, and what they have brought home.
//   coins; dives; gear: flippers, bag, tank, net, seaLamp, scooter
//   met: { <creature>: how many }  the ones who live in the tank now
//   found: { <relic>: true }       treasure standing in the tank
//   fun: Tilda's races, the thief, and the gulper (fun.js); crabs: how many were helped
//   heard: the song in the deep was heard; home: the little whale is home (the game is won)

const fresh = () => ({ v: 1, coins: 0, dives: 0, flippers: false, bag: false, tank: false, net: false, seaLamp: false, scooter: false, met: {}, found: {}, fun: {}, crabs: 0, heard: false, home: false });

/** The save of whoever is playing (made the first time), with what a newer version added filled in. */
export function loadSea(roster) {
  const p = roster.progress, s = p.aquarium && typeof p.aquarium === 'object' ? p.aquarium : (p.aquarium = {});
  for (const [k, v] of Object.entries(fresh())) if (s[k] === undefined || s[k] === null) s[k] = v;
  return s;
}

export function startOver(roster) { roster.progress.aquarium = fresh(); roster.save(); }

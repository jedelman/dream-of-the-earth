import test from "node:test";
import assert from "node:assert/strict";
import { critterHomes, SPAWN, spawnSeason, spawnOf, shallowsNear, clumpsAt, tadpolesAt } from "../web/js/critterlife.js";
import { spawnLine, promptFor } from "../web/js/interactions.js";

const DAY = 86400;
const at = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
const flat = (biomeId, byWater) => (c) => ({ p: { x: (c.lon - 10) * 78700, z: -(c.lat - 45) * 111320 }, h: 50, biomeId, wet: false, byWater, waterY: null });

test("frog spawn comes in early spring where the frog lives: later poleward, half a year on in the south, the tropics any time", () => {
  assert.ok(spawnSeason(52, at(2027, 3, 20)), "spawn in March in England");
  assert.ok(spawnSeason(52, at(2027, 6, 10)), "tadpoles into June");
  assert.equal(spawnSeason(52, at(2027, 10, 1)), null, "none in autumn");
  assert.equal(spawnSeason(52, at(2027, 1, 15)), null, "none in midwinter");
  assert.equal(spawnSeason(-52, at(2027, 3, 20)), null, "southern autumn: none");
  assert.ok(spawnSeason(-52, at(2027, 9, 25)), "southern spring");
  const first = (lat) => { for (let d = 0; d < 366; d++) if (spawnSeason(lat, at(2027, 1, 1) + d * DAY)?.day < 1) return d; return -1; };
  assert.ok(first(60) > first(45) + 20, "later poleward");
  let n = 0;
  for (let i = 0; i < 400; i++) if (spawnSeason(5, at(2027, 4, 1), i / 400 + 0.0007)) n++;
  assert.ok(n > 60 && n < 180, `in the tropics each frog has its own time: ${n}/400`);
});

test("about two in three frogs by the water have spawn in season, and only those by the water; eggs hatch into tadpoles that grow", () => {
  const frogs = critterHomes("frog", 45, 10, flat("oceanic", true));
  assert.ok(frogs.length > 10 && frogs.every((c) => c.byWater));
  assert.ok(critterHomes("frog", 45, 10, flat("oceanic", false)).every((c) => !c.byWater));
  assert.equal(spawnOf({ ...frogs[0], byWater: false }, 52, at(2027, 3, 20)), null, "not away from the water");
  const early = at(2027, 3, 8), has = frogs.filter((c) => spawnOf(c, 52, early + 3 * DAY));
  assert.ok(has.length / frogs.length > 0.4 && has.length / frogs.length < 0.9, `${has.length}/${frogs.length}`);
  assert.deepEqual(frogs.map((c) => spawnOf(c, 52, early + 3 * DAY)), frogs.map((c) => spawnOf(c, 52, early + 3 * DAY)), "the same on every phone");
  const c = has[0], start = early + 3 * DAY - spawnOf(c, 52, early + 3 * DAY).day * DAY;
  const laid = spawnOf(c, 52, start + DAY), hatching = spawnOf(c, 52, start + 15 * DAY), late = spawnOf(c, 52, start + 90 * DAY);
  assert.ok(laid.clumps >= 1 && laid.n === 0 && laid.name === "frog spawn" && !laid.legs);
  assert.ok(hatching.clumps >= 1 && hatching.n >= 3 && hatching.name === "tadpoles", "spawn and new tadpoles together");
  assert.ok(late.clumps === 0 && late.legs && late.size > hatching.size && late.n <= hatching.n, "grown, with legs, fewer");
  assert.equal(spawnOf(c, 52, start + 120 * DAY), null, "gone by summer");
});

test("spawn sits a little way into the nearest water, its clumps together", () => {
  const river = (x) => x > 20; // a river's bank 20 m east
  const s = shallowsNear(0, 0, river);
  assert.ok(s.x > 20 && s.x < 24 && Math.abs(s.z) < 1, JSON.stringify(s));
  assert.equal(shallowsNear(0, 0, () => false), null);
  const lake = (x, z) => Math.hypot(x - 10, z + 30) < 15;
  const l = shallowsNear(0, 0, lake);
  assert.ok(lake(l.x, l.z) && Math.hypot(l.x, l.z) < 22);
  const cl = clumpsAt(s, 3, 0.37);
  assert.equal(cl.length, 3);
  assert.ok(cl.every((p) => Math.hypot(p.x - s.x, p.z - s.z) < 1.5));
  assert.deepEqual(cl, clumpsAt(s, 3, 0.37));
});

test("tadpoles dart about their spot and rest, never far, with no jumps", () => {
  const c = { x: 5, z: -3 };
  let prev = tadpolesAt(c, SPAWN.ring, 10, 0.42, 0), darts = 0, rests = 0;
  for (let t = 1 / 60; t < 20; t += 1 / 60) {
    const now = tadpolesAt(c, SPAWN.ring, 10, 0.42, t);
    assert.equal(now.length, 10);
    for (let i = 0; i < 10; i++) {
      assert.ok(Math.hypot(now[i].x - c.x, now[i].z - c.z) <= SPAWN.ring + 1e-9);
      assert.ok(Math.hypot(now[i].x - prev[i].x, now[i].z - prev[i].z) < 0.35, "no jumps");
      if (now[i].darting) darts++; else rests++;
    }
    prev = now;
  }
  assert.ok(darts > 0 && rests > darts, "mostly resting, now and then a dart");
});

test("spawn and tadpoles have their own words and prompt", () => {
  assert.equal(promptFor({ kind: "critter", species: "spawn", name: "frog spawn" }), "Look at the frog spawn");
  assert.equal(promptFor({ kind: "critter", species: "spawn", name: "tadpoles" }), "Watch the tadpoles");
  assert.match(spawnLine({ name: "frog spawn", n: 0, egg: 0.2, clumps: 2 }, "Nyo", 3, 0), /spawn|egg/i);
  assert.match(spawnLine({ name: "tadpoles", n: 9, legs: false }, "Nyo", 3, 0), /tadpole/i);
  assert.match(spawnLine({ name: "tadpoles", n: 9, legs: true }, "Nyo", 3, 0), /legs/);
  assert.match(spawnLine({ name: "tadpoles", n: 9 }, "Nyo", 3, 0, "still"), /tadpole/i);
  assert.match(spawnLine({ name: "tadpoles", n: 9 }, "Nyo", 3, 0, "scatter"), /tadpole/i);
});

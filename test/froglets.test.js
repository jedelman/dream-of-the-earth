import test from "node:test";
import assert from "node:assert/strict";
import { critterHomes, SPAWN, FROGLET, spawnOf, frogletsOut, frogletsAt, plopAt } from "../web/js/critterlife.js";
import { frogletLine, promptFor } from "../web/js/interactions.js";

const DAY = 86400;
const at = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
const flat = (biomeId, byWater) => (c) => ({ p: { x: (c.lon - 10) * 78700, z: -(c.lat - 45) * 111320 }, h: 50, biomeId, wet: false, byWater, waterY: null });

test("froglets climb out at the end of the tadpoles' season, a few at a time, then head off inland", () => {
  const frogs = critterHomes("frog", 45, 10, flat("oceanic", true));
  const c = { ...frogs.find((f) => spawnOf(f, 52, at(2027, 3, 20))), name: "common frog" };
  const start = at(2027, 3, 20) - spawnOf(c, 52, at(2027, 3, 20)).day * DAY, on = (d) => spawnOf(c, 52, start + d * DAY);
  assert.equal(on(80).froglets.length, 0, "none while they're all tadpoles");
  assert.equal(on(80).name, "tadpoles");
  const counts = [];
  for (let d = 85; d < SPAWN.days; d++) counts.push(on(d)?.froglets.length ?? 0);
  const most = Math.max(...counts);
  assert.ok(most >= 2 && most <= FROGLET.n[1], `a few at once: ${most}`);
  assert.ok(counts.some((n, i) => i > 0 && n > counts[i - 1]) && counts.some((n, i) => i > 0 && n < counts[i - 1]), "some climb out, some leave");
  const peak = 85 + counts.indexOf(most), sp = on(peak);
  assert.equal(sp.name, "froglets");
  assert.ok(sp.froglets.every((f) => f.age >= 0 && f.age < FROGLET.stay[1]));
  assert.equal(on(SPAWN.tads + 1).n, 0, "the tadpoles are gone by then");
  assert.equal(on(SPAWN.days + 1), null, "and the froglets after them");
  const toad = spawnOf({ ...c, name: "toad" }, 52, start + peak * DAY);
  assert.equal(toad.name, "toadlets");
  assert.deepEqual(frogletsOut(0.31, 4, 10, 100), frogletsOut(0.31, 4, 10, 100), "the same on every phone");
});

test("froglets sit on the dry bank, further up as they grow, and hop about their places with no jumps", () => {
  const wet = (x) => x > 20; // the river east of x = 20
  const site = { x: 22, z: 0 }, home = { x: 0, z: 0 };
  const young = frogletsAt(site, home, [{ i: 0, age: 0 }, { i: 1, age: 0 }], 0.5, 0, wet);
  const old = frogletsAt(site, home, [{ i: 0, age: 10 }, { i: 1, age: 10 }], 0.5, 0, wet);
  for (const f of [...young, ...old]) assert.ok(!wet(f.base.x, f.base.z), "on dry ground");
  assert.ok(old[0].base.x < young[0].base.x - 4, "older ones further from the water");
  let prev = frogletsAt(site, home, [{ i: 0, age: 3 }, { i: 1, age: 5 }, { i: 2, age: 1 }], 0.5, 0, wet), hops = 0;
  for (let t = 1 / 60; t < 30; t += 1 / 60) {
    const now = frogletsAt(site, home, [{ i: 0, age: 3 }, { i: 1, age: 5 }, { i: 2, age: 1 }], 0.5, t, wet);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.hypot(now[i].x - now[i].base.x, now[i].z - now[i].base.z) <= FROGLET.ring + 1e-9);
      assert.ok(Math.hypot(now[i].x - prev[i].x, now[i].z - prev[i].z) < 0.2, "no jumps");
      assert.ok(now[i].lift >= 0 && now[i].lift <= 0.5 + 1e-9);
      if (now[i].hopping && !prev[i].hopping) hops++;
    }
    prev = now;
  }
  assert.ok(hops >= 6 && hops <= 30, `now and then a hop: ${hops}`);
});

test("rushed, a froglet plops back into the water, hides, and climbs out again", () => {
  const from = { x: 0, z: 0 }, site = { x: 6, z: 0 };
  assert.equal(plopAt(from, site, -1), null);
  assert.ok(plopAt(from, site, FROGLET.plopS / 2).lift > 0.5, "a leap");
  const hid = plopAt(from, site, FROGLET.plopS + 1);
  assert.ok(hid.under === 1 && hid.x === 6);
  let prev = plopAt(from, site, 0);
  for (let s = 1 / 60; s < FROGLET.plopS + FROGLET.underS + FROGLET.backS; s += 1 / 60) {
    const p = plopAt(from, site, s);
    assert.ok(Math.hypot(p.x - prev.x, p.z - prev.z) < 0.25, "no jumps");
    prev = p;
  }
  assert.ok(Math.hypot(prev.x, prev.z) < 0.05, "back where it sat");
  assert.equal(plopAt(from, site, FROGLET.plopS + FROGLET.underS + FROGLET.backS + 0.01), null);
});

test("froglets have their own words and prompt", () => {
  assert.equal(promptFor({ kind: "critter", species: "spawn", name: "froglets" }), "Look at the froglets");
  assert.equal(promptFor({ kind: "critter", species: "spawn", name: "toadlets" }), "Look at the toadlets");
  assert.match(frogletLine({ name: "froglets", froglets: 5, n: 0 }, "Nyo", 3, 0), /froglets/i);
  assert.match(frogletLine({ name: "froglets", froglets: 5, n: 4 }, "Nyo", 3, 0), /tadpoles are still/);
  assert.match(frogletLine({ name: "toadlets", froglets: 5, n: 0, off: true }, "Nyo", 3, 0), /toads/);
  assert.match(frogletLine({ name: "froglets", froglets: 5 }, "Nyo", 3, 0, "plop"), /water|shallows/);
  assert.match(frogletLine({ name: "toadlets", froglets: 5 }, "Nyo", 3, 0, "still"), /toadlet/);
});

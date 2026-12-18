import test from "node:test";
import assert from "node:assert/strict";
import { critterHomes, SPAWN, FROGLET, spawnOf, frogletsOut, frogletsAt, plopAt, LEAP_ALONG, FROGLET_ALONG, frogletGoesAlong, boldestFroglet, frogletAlongStart, frogletAlongStep, hopBackAt, frogMayGo } from "../web/js/critterlife.js";
import { frogletLine, promptFor, followLine } from "../web/js/interactions.js";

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

test("a froglet that has come to you hops after you when you move off gently, slower than its parents, and goes back", () => {
  // When: the froglets have come to you, you move off gently, on the ground, and nothing else follows you.
  assert.equal(frogletGoesAlong(0.9, 2, 0, false), true);
  assert.equal(frogletGoesAlong(0.2, 2, 0, false), false, "they haven't come to you");
  assert.equal(frogletGoesAlong(0.9, 0.2, 0, false), false, "you're keeping still");
  assert.equal(frogletGoesAlong(0.9, 9, 0, false), false, "a rush sends them into the water instead");
  assert.equal(frogletGoesAlong(0.9, 2, 20, false), false, "not from the air");
  assert.equal(frogletGoesAlong(0.9, 2, 0, true), false, "one follower at a time");
  // Which: the nearest one that's out on the bank.
  assert.equal(boldestFroglet([{ x: 0, z: 0 }, { x: 5, z: 0, under: true }, { x: 3, z: 0 }], { x: 6, z: 0 }), 2);
  assert.equal(boldestFroglet([{ x: 0, z: 0, under: true }], { x: 6, z: 0 }), -1);
  // A river from x = 30 to 40, banks to 36 m either side, dry past that.
  const where = (x) => (x >= 30 && x <= 40 ? "water" : x > 30 - FROGLET_ALONG.bank && x < 40 + FROGLET_ALONG.bank ? "bank" : "dry");
  const home = { x: 26, z: 0 }, dt = 1 / 30;
  const f = frogletAlongStart(0.42, 3, { x: 25, z: 0 }, home, 0);
  assert.deepEqual(frogletAlongStart(0.42, 3, { x: 25, z: 0 }, home, 0).c, f.c, "the same froglet on every phone");
  assert.ok(f.c.size === FROGLET.size && f.i === 3);
  // You crouch along the bank (north) at 3 m/s: it keeps up, a small leap at a time, no jumps, with a tiny croak.
  let me = { x: 22, z: 0, air: 0, speed: 3 }, t = 0, r, prev = null, far = 0, up = 0, croaks = 0;
  for (let k = 0; k < 15 / dt; k++, t += dt) {
    me = { ...me, z: me.z - 3 * dt };
    r = frogletAlongStep(f, me, where, dt, t);
    croaks += r.song;
    if (prev) assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 0.5, "no jumps");
    if (k * dt > 5) far = Math.max(far, Math.hypot(r.pose.x - me.x, r.pose.z - me.z));
    up = Math.max(up, r.pose.lift);
    assert.ok(frogMayGo(where(r.pose.x)));
    prev = r.pose;
    assert.equal(r.done, null, `with you at ${t.toFixed(1)} s`);
  }
  assert.ok(far < 10, `keeps up with a slow walk (${far.toFixed(1)} m off at most)`);
  assert.ok(up > 0.2 && up < 1.5, `small leaps (${up.toFixed(2)} m up)`);
  assert.ok(croaks >= 1, "a croak now and then");
  // Walk on at a trot (12 m/s): a grown frog would keep up a while; the froglet is soon left behind.
  const g = frogletAlongStart(0.42, 3, { x: 25, z: 0 }, home, 0);
  me = { x: 22, z: 0, air: 0, speed: 12 };
  for (t = 0, r = { done: null }; t < 20 && !r.done; t += dt) { me = { ...me, z: me.z - 12 * dt }; r = frogletAlongStep(g, me, where, dt, t); }
  assert.equal(r.done, "lost");
  assert.ok(t < 6, `left behind soon (${t.toFixed(1)} s)`);
  assert.ok(FROGLET_ALONG.leap[1] < LEAP_ALONG.leap[1] && FROGLET_ALONG.s < LEAP_ALONG.s && FROGLET_ALONG.leash < LEAP_ALONG.leash, "a smaller, shorter outing than its parents'");
  // Tired: it turns back on its own after a while, even beside you.
  const h = frogletAlongStart(0.42, 3, { x: 25, z: 0 }, home, 0);
  me = { x: 24, z: 0, air: 0, speed: 0 };
  for (t = 0, r = { done: null }; t < FROGLET_ALONG.s + 2 && !r.done; t += dt) r = frogletAlongStep(h, me, where, dt, t);
  assert.equal(r.done, "tired");
  // Inland, past the banks: it waits at the edge, then goes back.
  const k = frogletAlongStart(0.42, 3, { x: 25, z: 0 }, home, 0);
  me = { x: 22, z: 0, air: 0, speed: 2 };
  for (t = 0, r = { done: null }; t < 40 && !r.done; t += dt) { me = { ...me, x: me.x - 2 * dt }; r = frogletAlongStep(k, me, where, dt, t); assert.ok(frogMayGo(where(r.pose.x)), "never off the banks"); }
  assert.equal(r.done, "stay");
  // Back to its place, hopping, with no jumps; there at the end.
  const from = { x: 10, z: -20 }, to = { x: 26, z: 0 };
  let p0 = hopBackAt(from, to, 0), hops = 0;
  for (let u = 0.002; u <= 1; u += 0.002) {
    const p = hopBackAt(from, to, u);
    assert.ok(Math.hypot(p.x - p0.x, p.z - p0.z) < 0.3, "no jumps");
    if (p.lift > 0.4 && p0.lift <= 0.4) hops++;
    p0 = p;
  }
  assert.ok(hops >= 5, `hops home (${hops})`);
  const end = hopBackAt(from, to, 1);
  assert.ok(Math.hypot(end.x - to.x, end.z - to.z) < 1e-9 && !end.hopping && end.lift === 0);
  // Its words.
  assert.match(followLine("start", "froglet", "froglet"), /go slowly/);
  assert.match(followLine("lost", "toadlet", "froglet"), /toadlet/);
  for (const w of ["tired", "home", "lost", "stay"]) assert.match(followLine(w, "froglet", "froglet"), /back/);
});

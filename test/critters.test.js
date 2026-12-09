import test from "node:test";
import assert from "node:assert/strict";
import { critterHomes, idleAt, startledAt, KINDS, CHANCE, STARTLE_S, FOLLOW, followStart, followStep, HOP_ALONG, hopAlongStart, hopAlongStep, LEAP_ALONG, leapAlongStart, leapAlongStep, frogMayGo, PADDLE_ALONG, paddleAlongStart, paddleAlongStep, BROOD, broodSeason, broodOf, lineBehind, ducklingsAt, LEAD_AWAY, leadAwayWanted, leadAwayStart, leadAwayStep } from "../web/js/critterlife.js";
import { broodLine, leadLine, promptFor } from "../web/js/interactions.js";

// A flat world of one biome around (lat, lon), 1 m per metre east/north.
const flat = (biomeId, h = 50, wet = false) => (c) => ({ p: { x: (c.lon - 10) * 111320 * Math.cos((45 * Math.PI) / 180), z: -(c.lat - 45) * 111320 }, h, biomeId, wet, byWater: false, waterY: wet ? h + 1.2 : null });
const homeOf = (kind) => flat(kind === "frog" ? "rainforest" : "oceanic", 50, kind === "duck");

test("small creatures live where they would: no frogs in the desert, no bunnies in the rainforest, nobody on the ice", () => {
  const count = (kind, biome) => critterHomes(kind, 45, 10, flat(biome)).length;
  assert.equal(count("frog", "desert"), 0);
  assert.equal(count("bunny", "rainforest"), 0);
  for (const k of Object.keys(KINDS)) assert.equal(count(k, "ice"), 0, k);
  assert.ok(count("frog", "rainforest") > 5);
  assert.ok(count("bunny", "steppe") > 5);
  assert.ok(count("bird", "oceanic") > 5);
  assert.equal(critterHomes("frog", 45, 10, flat("rainforest", 2000)).length, 0, "not up a mountain");
  assert.equal(critterHomes("bird", 45, 10, () => null).length, 0, "nobody at sea");
  for (const k of Object.keys(KINDS)) assert.ok(count(k, "oceanic") <= KINDS[k].max);
  for (const b of Object.keys(CHANCE)) for (const k of Object.keys(KINDS)) assert.ok(CHANCE[b][k] >= 0 && CHANCE[b][k] <= 1);
});

test("the same creatures in the same places on every phone, with names and looks for their biome", () => {
  const a = critterHomes("bunny", 45, 10, flat("tundra")), b = critterHomes("bunny", 45, 10, flat("tundra"));
  assert.deepEqual(a, b);
  assert.ok(a.every((c) => c.name === "snow hare"));
  assert.ok(critterHomes("bunny", 45, 10, flat("desert")).every((c) => c.name === "jackrabbit"));
  assert.ok(critterHomes("frog", 45, 10, flat("rainforest")).every((c) => c.name.endsWith("tree frog")));
  assert.ok(critterHomes("bird", 45, 10, flat("oceanic")).every((c) => c.name.startsWith("little ")));
});

test("their day is continuous: no jumps from one moment to the next, never under the ground", () => {
  for (const kind of Object.keys(KINDS)) {
    const [c] = critterHomes(kind, 45, 10, homeOf(kind));
    const perch = kind === "bird" ? { x: c.x + 8, z: c.z - 5, y: 20 } : null;
    let prev = idleAt(c, 1000, perch), far = 0;
    for (let t = 1000.02; t < 1300; t += 0.02) {
      const p = idleAt(c, t, perch);
      assert.ok(p.lift >= -1e-9, `${kind} under the ground at ${t}`);
      const step = Math.hypot(p.x - prev.x, p.z - prev.z, p.lift - prev.lift);
      assert.ok(step < 1.5, `${kind} jumped ${step.toFixed(2)} m at ${t.toFixed(2)}`);
      far = Math.max(far, Math.hypot(p.x - c.x, p.z - c.z));
      prev = p;
    }
    assert.ok(far > 1, `${kind} goes somewhere`);
    assert.ok(far <= KINDS[kind].range + Math.hypot(8, 5) + 0.01, `${kind} stays near home (${far.toFixed(1)} m)`);
  }
});

test("startled, each runs away from you and then it's over", () => {
  for (const kind of Object.keys(KINDS)) {
    const [c] = critterHomes(kind, 45, 10, homeOf(kind));
    const from = { x: c.x, z: c.z, lift: 0 }, away = { x: 1, z: 0 };
    const mid = startledAt(c, from, away, STARTLE_S[kind] * 0.3, 0);
    assert.ok(mid.x > from.x + 1, `${kind} goes away`);
    assert.ok(mid.lift > 0, `${kind} leaves the ground`);
    assert.equal(startledAt(c, from, away, STARTLE_S[kind] + 0.01, 0), null);
  }
});

test("each small creature has its own way of being greeted, and words for running off", async () => {
  const { promptFor, critterLine, fledLine } = await import("../web/js/interactions.js");
  assert.equal(promptFor({ kind: "critter", species: "bunny", name: "snow hare" }), "Pet the snow hare");
  assert.equal(promptFor({ kind: "critter", species: "frog", name: "blue tree frog" }), "Boop the blue tree frog");
  assert.equal(promptFor({ kind: "critter", species: "bird", name: "little red bird" }), "Whistle to the little red bird");
  for (const k of ["bunny", "frog", "bird"]) {
    const a = critterLine(k, "x", "Nyo", 5, 0), b = critterLine(k, "x", "Nyo", 5, 1);
    assert.ok(a.includes("x") && !a.includes("undefined"), a);
    assert.ok(typeof b === "string");
    assert.ok(fledLine(k, "x", true).endsWith("Tap one to walk up gently."));
    assert.ok(!fledLine(k, "x", false).includes("Tap"));
  }
});

test("ducks live only on rivers and lakes, floating at the water's surface; frogs come to the water's edge", () => {
  assert.equal(critterHomes("duck", 45, 10, flat("oceanic")).length, 0, "no ducks on dry land");
  const ducks = critterHomes("duck", 45, 10, flat("oceanic", 50, true));
  assert.ok(ducks.length > 5 && ducks.length <= KINDS.duck.max);
  assert.ok(ducks.every((d) => d.h === 51.2 && d.name), "at the water's surface");
  assert.equal(critterHomes("duck", 45, 10, flat("ice", 50, true)).length, 0);
  for (const k of ["bunny", "frog", "bird"]) assert.equal(critterHomes(k, 45, 10, flat("oceanic", 50, true)).length, 0, `no ${k} in the water`);
  const dry = critterHomes("frog", 45, 10, flat("steppe")).length;
  const bank = critterHomes("frog", 45, 10, (c) => ({ ...flat("steppe")(c), byWater: true })).length;
  assert.ok(bank > dry * 3, `${dry} → ${bank}`);
});

test("when there are more homes than room, the ones kept are the nearest (ducks on a big lake sit round you)", () => {
  const ducks = critterHomes("duck", 45, 10, flat("oceanic", 50, true)), at = flat("oceanic", 50, true);
  assert.equal(ducks.length, KINDS.duck.max, "a big lake fills up");
  const here = at({ lat: 45, lon: 10 }).p, d = ducks.map((c) => Math.hypot(c.x - here.x, c.z - here.z));
  assert.ok(Math.min(...d) < 40, `one close by (${Math.min(...d).toFixed(0)} m)`);
  assert.ok(Math.max(...d) < 0.75 * KINDS.duck.radius, `all round you (${Math.max(...d).toFixed(0)} m at most)`);
  const south = ducks.filter((c) => c.z > here.z).length;
  assert.ok(south > 8 && south < 24, `on every side (${south} of ${ducks.length} south of you)`);
});

test("a little bird you whistle to follows you a little way, then flies home", () => {
  const [c] = critterHomes("bird", 45, 10, homeOf("bird"));
  const ground = () => true, dt = 1 / 30;
  // You stand still: it hops over and settles beside you, a few metres off, pecking about.
  let me = { x: c.x + 10, z: c.z, air: 0, speed: 0 }, f = followStart(c, { x: c.x, z: c.z, lift: 0 }, 0), t = 0, r;
  for (; t < 8; t += dt) r = followStep(c, f, me, ground, dt, t);
  let d = Math.hypot(r.pose.x - me.x, r.pose.z - me.z);
  assert.ok(d >= FOLLOW.near[0] - 0.5 && d <= FOLLOW.near[1] + 1, `settles beside you (${d.toFixed(1)} m)`);
  assert.equal(r.pose.flying, false);
  assert.equal(r.done, null);
  // You walk off at 4 m/s: it flies after you and keeps close, never jumping, never under the ground; and sings now and then.
  let prev = r.pose, songs = 0, far = 0;
  for (; t < 40; t += dt) {
    me = { ...me, x: me.x + 4 * dt, speed: 4 };
    r = followStep(c, f, me, ground, dt, t);
    assert.ok(r.pose.lift >= 0, "never under the ground");
    assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 1.5, "no jumps");
    if (t > 12) far = Math.max(far, Math.hypot(r.pose.x - me.x, r.pose.z - me.z));
    songs += r.song;
    prev = r.pose;
    assert.equal(r.done, null, `still with you at ${t.toFixed(1)} s`);
  }
  assert.ok(far < 20, `keeps up (${far.toFixed(1)} m behind at most)`);
  assert.ok(songs >= 2, "sings now and then");
  // Over water it hovers rather than landing; flying, it flies with you.
  for (let k = 0; k < 150; k++, t += dt) r = followStep(c, f, me, () => false, dt, t);
  assert.ok(r.pose.lift > 1, "hovers over water");
  for (let k = 0; k < 300; k++, t += dt) r = followStep(c, f, { ...me, air: 25 }, ground, dt, t);
  assert.ok(Math.abs(r.pose.lift - 25) < 3 && r.pose.flying, "flies beside you");
  // Walk off from its home: past its leash it turns back.
  const w = followStart(c, { x: c.x, z: c.z, lift: 0 }, 0);
  me = { x: c.x + 5, z: c.z, air: 0, speed: 6 };
  for (t = 0, r = { done: null }; t < FOLLOW.s && !r.done; t += dt) { me = { ...me, x: me.x + 6 * dt }; r = followStep(c, w, me, ground, dt, t); }
  assert.equal(r.done, "home");
  assert.ok(Math.hypot(w.x - c.x, w.z - c.z) < FOLLOW.leash + 5);
  // It tires after a while even if you stay; and a fast creature leaves it behind.
  const g = followStart(c, { x: c.x, z: c.z, lift: 0 }, 0);
  r = followStep(c, g, { x: c.x + 5, z: c.z, air: 0, speed: 0 }, ground, dt, FOLLOW.s + 1);
  assert.equal(r.done, "tired");
  const h = followStart(c, { x: c.x, z: c.z, lift: 0 }, 0);
  r = followStep(c, h, { x: c.x + FOLLOW.lag + 30, z: c.z, air: 0, speed: 60 }, ground, dt, 1);
  assert.equal(r.done, "lost");
});

test("a bunny you pet follows you a little way, bounding, but not into the water or the air", () => {
  const [c] = critterHomes("bunny", 45, 10, homeOf("bunny"));
  const ground = () => true, dt = 1 / 30;
  // You stand still: it bounds over and sits beside you, sniffing now and then, sometimes with a binky.
  let me = { x: c.x + 12, z: c.z, air: 0, speed: 0 }, f = hopAlongStart(c, { x: c.x, z: c.z }, 0), t = 0, r, sniffs = 0, binkies = 0;
  for (; t < 50; t += dt) { r = hopAlongStep(c, f, me, ground, dt, t); sniffs += r.song; binkies += r.binky; }
  let d = Math.hypot(r.pose.x - me.x, r.pose.z - me.z);
  assert.ok(d >= HOP_ALONG.near[0] - 0.7 && d <= HOP_ALONG.near[1] + 1.5, `sits beside you (${d.toFixed(1)} m)`);
  assert.equal(r.done, null);
  assert.ok(sniffs >= 4, `sniffs now and then (${sniffs})`);
  assert.ok(binkies >= 1 && binkies < sniffs, `a binky sometimes (${binkies} of ${sniffs})`);
  // You walk off at 5 m/s: it bounds after you, never jumping, never under the ground, its bounds coming down.
  f = hopAlongStart(c, { x: c.x, z: c.z }, 0);
  me = { x: c.x + 5, z: c.z, air: 0, speed: 5 };
  let prev = null, far = 0, up = 0;
  for (t = 0; t < 25; t += dt) {
    me = { ...me, x: me.x + 5 * dt };
    r = hopAlongStep(c, f, me, ground, dt, t);
    assert.ok(r.pose.lift >= 0 && r.pose.lift <= 1.0 * c.size, "bounds, on the ground");
    if (prev) assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 1.5, "no jumps");
    if (t > 8) far = Math.max(far, Math.hypot(r.pose.x - me.x, r.pose.z - me.z));
    up = Math.max(up, r.pose.lift);
    prev = r.pose;
    assert.equal(r.done, null, `still with you at ${t.toFixed(1)} s`);
    assert.equal(r.pose.flying, false);
  }
  assert.ok(far < 15, `keeps up (${far.toFixed(1)} m off at most)`);
  assert.ok(up > 0.4 * c.size, "it really bounds");
  // Into the water: it stops at the edge (never on the water), waits, then gives up when you swim on.
  const shore = me.x + 3, dry = (x) => x < shore;
  let wet = false;
  for (let k = 0; k < 600 && !r.done; k++, t += dt) {
    me = { ...me, x: me.x + 3 * dt, speed: 3 };
    r = hopAlongStep(c, f, me, dry, dt, t);
    if (!dry(r.pose.x)) wet = true;
  }
  assert.equal(wet, false, "never hops onto the water");
  assert.equal(r.done, "shore");
  // Flying off: it can't come either.
  const a = hopAlongStart(c, { x: c.x, z: c.z }, 0);
  r = hopAlongStep(c, a, { x: c.x + 3, z: c.z, air: HOP_ALONG.lag + 5, speed: 10 }, ground, dt, 1);
  assert.equal(r.done, "shore");
  // Past its leash it turns back; it tires after a while; a fast creature leaves it behind.
  const w = hopAlongStart(c, { x: c.x, z: c.z }, 0);
  me = { x: c.x + 5, z: c.z, air: 0, speed: 6 };
  for (t = 0, r = { done: null }; t < HOP_ALONG.s && !r.done; t += dt) { me = { ...me, x: me.x + 6 * dt }; r = hopAlongStep(c, w, me, ground, dt, t); }
  assert.equal(r.done, "home");
  assert.ok(Math.hypot(w.x - c.x, w.z - c.z) < HOP_ALONG.leash + 5);
  const g = hopAlongStart(c, { x: c.x, z: c.z }, 0);
  assert.equal(hopAlongStep(c, g, { x: c.x + 5, z: c.z, air: 0, speed: 0 }, ground, dt, HOP_ALONG.s + 1).done, "tired");
  const h = hopAlongStart(c, { x: c.x, z: c.z }, 0);
  assert.equal(hopAlongStep(c, h, { x: c.x + HOP_ALONG.lag + 30, z: c.z, air: 0, speed: 60 }, ground, dt, 1).done, "lost");
});

test("a frog you boop on a bank leaps along by the water, swims after you, but keeps to fresh water and its banks", () => {
  const [c] = critterHomes("frog", 45, 10, homeOf("frog"));
  assert.ok(c, "a frog to boop");
  const dt = 1 / 30;
  // A river runs north-south from x = c.x + 30 to c.x + 40; its banks reach 36 m either side; past that it's dry, and
  // past c.x + 200 is the sea.
  const W0 = c.x + 30, W1 = c.x + 40;
  const where = (x) => (x > c.x + 200 ? "no" : x >= W0 && x <= W1 ? "water" : x > W0 - LEAP_ALONG.bank && x < W1 + LEAP_ALONG.bank ? "bank" : "dry");
  assert.equal(frogMayGo("bank") && frogMayGo("water"), true);
  assert.equal(frogMayGo("dry") || frogMayGo("no"), false);
  // You stand on the bank: it leaps over and sits beside you, croaking now and then.
  let me = { x: c.x + 20, z: c.z, air: 0, speed: 0 }, f = leapAlongStart(c, { x: c.x + 10, z: c.z }, 0), t = 0, r, croaks = 0, leaps = 0, was = false;
  for (; t < 20; t += dt) { r = leapAlongStep(c, f, me, where, dt, t); croaks += r.song; if (r.pose.moving && !was) leaps++; was = r.pose.moving; }
  let d = Math.hypot(r.pose.x - me.x, r.pose.z - me.z);
  assert.ok(d <= LEAP_ALONG.near[1] + 1.5, `sits beside you (${d.toFixed(1)} m)`);
  assert.equal(r.done, null);
  assert.ok(croaks >= 2, `croaks now and then (${croaks})`);
  assert.ok(leaps >= 2, `leaps, one leap at a time (${leaps})`);
  assert.equal(r.pose.swim, 0, "on the bank, not in the water");
  // You walk along the bank (north) at 4 m/s: it leaps after you, never jumping, its leaps coming down, sitting between.
  let prev = null, far = 0, up = 0, sat = 0;
  for (let k = 0; k < 20 / dt; k++, t += dt) {
    me = { ...me, z: me.z - 4 * dt, speed: 4 };
    r = leapAlongStep(c, f, me, where, dt, t);
    assert.ok(r.pose.lift >= 0 && r.pose.lift <= 2 * c.size, "leaps, on the ground");
    if (prev) assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 1, "no jumps");
    if (k * dt > 6) far = Math.max(far, Math.hypot(r.pose.x - me.x, r.pose.z - me.z));
    up = Math.max(up, r.pose.lift);
    if (!r.pose.moving) sat++;
    prev = r.pose;
    assert.equal(r.done, null, `still with you at ${t.toFixed(1)} s`);
  }
  assert.ok(far < 14, `keeps up (${far.toFixed(1)} m off at most)`);
  assert.ok(up > 0.6 * c.size, "really leaps");
  assert.ok(sat > 0.1 * (20 / dt), "and sits between leaps");
  // You wade into the river: it plops in after you, and swims beside you, low in the water, a stroke at a time.
  let plops = 0, swum = 0;
  for (let k = 0; k < 12 / dt; k++, t += dt) {
    me = { ...me, x: Math.min(c.x + 35, me.x + 3 * dt), speed: 3 };
    r = leapAlongStep(c, f, me, where, dt, t);
    plops += r.plop;
    if (r.pose.swim === 1) { swum++; assert.ok(r.pose.lift < 0, "floats low in the water"); }
    if (prev) assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 1, "no jumps");
    prev = r.pose;
  }
  assert.equal(plops, 1, "plop");
  assert.ok(swum > 0 && where(r.pose.x) === "water", "swims beside you");
  assert.equal(r.done, null);
  // You go on inland, far from the water: it comes as far as the bank goes, waits there, then gives up.
  f = leapAlongStart(c, { x: r.pose.x, z: r.pose.z }, 0, true); t = 0;
  let dry = false;
  for (let k = 0; k < 40 / dt && !r.done; k++, t += dt) {
    me = { ...me, x: me.x + 4 * dt, speed: 4 };
    r = leapAlongStep(c, f, me, where, dt, t);
    if (!frogMayGo(where(r.pose.x))) dry = true;
  }
  assert.equal(dry, false, "never leaves the banks");
  assert.equal(r.done, "stay");
  // Up into the air, or into the sea: it won't come either.
  const a = leapAlongStart(c, { x: c.x + 20, z: c.z }, 0);
  assert.equal(leapAlongStep(c, a, { x: c.x + 22, z: c.z, air: LEAP_ALONG.lag + 5, speed: 10 }, where, dt, 1).done, "stay");
  const b = leapAlongStart(c, { x: c.x + 20, z: c.z }, 0);
  assert.equal(leapAlongStep(c, b, { x: c.x + 260, z: c.z, air: 0, speed: 10 }, where, dt, 1).done, "stay");
  // Past its leash it turns back; it tires after a while; a fast creature leaves it behind.
  const w = leapAlongStart(c, { x: c.x + 20, z: c.z }, 0);
  me = { x: c.x + 22, z: c.z, air: 0, speed: 5 };
  for (t = 0, r = { done: null }; t < LEAP_ALONG.s && !r.done; t += dt) { me = { ...me, z: me.z + 5 * dt }; r = leapAlongStep(c, w, me, where, dt, t); }
  assert.equal(r.done, "home");
  assert.ok(Math.hypot(w.x - c.x, w.z - c.z) < LEAP_ALONG.leash + 10);
  const g = leapAlongStart(c, { x: c.x + 20, z: c.z }, 0);
  assert.equal(leapAlongStep(c, g, { x: c.x + 22, z: c.z, air: 0, speed: 0 }, where, dt, LEAP_ALONG.s + 1).done, "tired");
  const h = leapAlongStart(c, { x: c.x + 20, z: c.z }, 0);
  assert.equal(leapAlongStep(c, h, { x: c.x + 20, z: c.z + LEAP_ALONG.lag + 30, air: 0, speed: 60 }, where, dt, 1).done, "lost");
});

test("a duck you quack at paddles after you when you swim, in your wake, but keeps to the water", () => {
  const [c] = critterHomes("duck", 45, 10, homeOf("duck"));
  assert.ok(c, "a duck to quack at");
  const dt = 1 / 30;
  // A lake from x = c.x - 100 to c.x + 120 (north and south as far as you like); past it, dry land.
  const wet = (x) => x > c.x - 100 && x < c.x + 120;
  // You float still on the lake: it paddles over and bobs beside you, quacking now and then.
  let me = { x: c.x + 15, z: c.z, speed: 0, onWater: true, under: false }, f = paddleAlongStart(c, { x: c.x, z: c.z }, 0), t = 0, r, quacks = 0;
  for (; t < 20; t += dt) { r = paddleAlongStep(c, f, me, wet, dt, t); quacks += r.song; }
  let d = Math.hypot(r.pose.x - me.x, r.pose.z - me.z);
  assert.ok(d >= PADDLE_ALONG.near[0] - 0.6 && d <= PADDLE_ALONG.near[1] + 1, `bobs beside you (${d.toFixed(1)} m)`);
  assert.equal(r.done, null);
  assert.ok(quacks >= 2, `quacks now and then (${quacks})`);
  // You swim north at 5 m/s: it falls in behind you, in your wake, never jumping, never off the water.
  let prev = r.pose, behind = 0, n = 0;
  for (let k = 0; k < 30 / dt; k++, t += dt) {
    me = { ...me, z: me.z - 5 * dt, speed: 5 };
    r = paddleAlongStep(c, f, me, wet, dt, t);
    assert.ok(Math.hypot(r.pose.x - prev.x, r.pose.z - prev.z) < 0.8, "no jumps");
    assert.ok(wet(r.pose.x), "on the water");
    assert.equal(r.done, null, `still with you at ${t.toFixed(1)} s`);
    if (k * dt > 8) { n++; if (r.pose.z > me.z + 2) behind++; assert.ok(Math.hypot(r.pose.x - me.x, r.pose.z - me.z) < 10, "keeps close"); }
    prev = r.pose;
  }
  assert.ok(behind > 0.9 * n, `in your wake (${behind} of ${n} frames behind you)`);
  // Faster, it keeps up too (its paddling scales with you, up to its top speed).
  for (let k = 0; k < 5 / dt; k++, t += dt) { me = { ...me, z: me.z - 12 * dt, speed: 12 }; r = paddleAlongStep(c, f, me, wet, dt, t); }
  assert.ok(Math.hypot(r.pose.x - me.x, r.pose.z - me.z) < 12 && r.done === null, `keeps up at 12 m/s (${Math.hypot(r.pose.x - me.x, r.pose.z - me.z).toFixed(1)} m, ${r.done})`);
  // You stop and dive under: it dabbles over you, tail up, once said.
  let dabbles = 0, up = 0;
  for (let k = 0; k < 8 / dt; k++, t += dt) { r = paddleAlongStep(c, f, { ...me, speed: 0, under: true }, wet, dt, t); dabbles += r.dabble; up = Math.max(up, r.pose.pitch); }
  assert.equal(dabbles, 1, "one dabble news");
  assert.ok(up > 0.9, "tail up, head under");
  // You climb out east and walk off: it comes to the edge, waits there quacking after you, then flies home.
  const s = paddleAlongStart(c, { x: c.x + 100, z: c.z }, 0);
  me = { x: c.x + 105, z: c.z, speed: 0, onWater: true, under: false };
  let edge = false, off = false;
  for (t = 0, r = { done: null }; t < 60 && !r.done; t += dt) {
    if (t > 3) me = { ...me, x: me.x + 4 * dt, speed: 4, onWater: wet(me.x) };
    r = paddleAlongStep(c, s, me, wet, dt, t);
    if (!wet(r.pose.x)) off = true;
    if (s.waiting) edge = true;
  }
  assert.equal(off, false, "never leaves the water");
  assert.ok(edge, "waits at the edge");
  assert.equal(r.done, "shore");
  // Past its leash it turns back; it tires after a while; a fast creature leaves it behind.
  const w = paddleAlongStart(c, { x: c.x, z: c.z }, 0);
  me = { x: c.x + 3, z: c.z, speed: 6, onWater: true };
  for (t = 0, r = { done: null }; t < PADDLE_ALONG.s && !r.done; t += dt) { me = { ...me, z: me.z + 6 * dt }; r = paddleAlongStep(c, w, me, wet, dt, t); }
  assert.equal(r.done, "home");
  const g = paddleAlongStart(c, { x: c.x, z: c.z }, 0);
  assert.equal(paddleAlongStep(c, g, { x: c.x + 4, z: c.z, speed: 0, onWater: true }, wet, dt, PADDLE_ALONG.s + 1).done, "tired");
  const h = paddleAlongStart(c, { x: c.x, z: c.z }, 0);
  assert.equal(paddleAlongStep(c, h, { x: c.x, z: c.z + PADDLE_ALONG.lag + 30, speed: 60, onWater: true }, wet, dt, 1).done, "lost");
});

test("ducklings come in the breeding season where the duck lives: north in late spring, south half a year on, the tropics any time", () => {
  const at = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
  // Lake Geneva (46.4 N): ducklings in May and June, none in winter.
  assert.ok(broodSeason(46.4, at(2027, 5, 15)));
  assert.ok(broodSeason(46.4, at(2027, 6, 30)));
  assert.equal(broodSeason(46.4, at(2026, 12, 1)), null);
  assert.equal(broodSeason(46.4, at(2027, 3, 1)), null);
  // Lake Taupo (38.8 S): ducklings now (December), none in its winter.
  assert.ok(broodSeason(-38.8, at(2026, 12, 1)));
  assert.equal(broodSeason(-38.8, at(2027, 6, 1)), null);
  // Further from the equator, later: the first broods at 65 N come weeks after those at 35 N.
  const firstDay = (lat) => { for (let d = 0; d < 365; d++) if (broodSeason(lat, at(2027, 1, 1) + d * 86400)) return d; return -1; };
  assert.ok(firstDay(65) - firstDay(35) >= 21, `${firstDay(35)} ${firstDay(65)}`);
  // It runs on through the season: u climbs from 0 to 1.
  const s1 = broodSeason(46.4, at(2027, 5, 1)), s2 = broodSeason(46.4, at(2027, 6, 20));
  assert.ok(s1.u < s2.u && s2.u < 1 && s1.u >= 0);
  // In the tropics each mother keeps her own season: on any day some have ducklings and some don't.
  const seeds = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200);
  const on = seeds.filter((sd) => broodSeason(5, at(2026, 12, 1), sd)).length;
  assert.ok(on > 20 && on < 90, String(on));
});

test("about half the ducks have a brood in season, the same on every phone; ducklings grow and a brood thins", () => {
  const ducks = critterHomes("duck", 45, 10, homeOf("duck"));
  const may = Date.UTC(2027, 4, 10) / 1000, july = Date.UTC(2027, 6, 1) / 1000, winter = Date.UTC(2027, 0, 10) / 1000;
  const lat = 45;
  assert.ok(ducks.length >= 20);
  assert.equal(ducks.filter((c) => broodOf(c, lat, winter)).length, 0, "none in winter");
  const mothers = ducks.filter((c) => broodOf(c, lat, may));
  assert.ok(mothers.length > ducks.length * 0.25 && mothers.length < ducks.length * 0.75, `${mothers.length}/${ducks.length}`);
  assert.deepEqual(mothers.map((c) => broodOf(c, lat, may)), mothers.map((c) => broodOf(c, lat, may)));
  for (const c of mothers) {
    const a = broodOf(c, lat, may), b = broodOf(c, lat, july);
    assert.ok(a.n >= 2 && a.n <= BROOD.n[1]);
    assert.ok(a.size < c.size * 0.5 && a.size > c.size * 0.2, "small beside her");
    if (b) { assert.ok(b.size > a.size, "they grow"); assert.ok(b.n <= a.n, "a brood thins"); }
  }
  assert.equal(broodOf({ ...ducks[0], kind: "bunny" }, lat, may), null, "only ducks");
  const grebe = { ...mothers[0], name: "little grebe" }, mallard = { ...mothers[0], name: "mallard" };
  assert.notDeepEqual(broodOf(grebe, lat, may).body, broodOf(mallard, lat, may).body, "stripy grebe chicks, brown and yellow ducklings");
});

test("ducklings paddle in a line along their mother's trail, spaced out, facing her; bunched up when something rushes near", () => {
  // Straight trail going north (she swam toward -z): the line runs back toward +z.
  const trail = Array.from({ length: 40 }, (_, i) => ({ x: 0, z: i * 0.5 }));
  const pts = lineBehind(trail, 0, [1, 1, 1]);
  assert.deepEqual(pts.map((p) => [p.x, p.z]), [[0, 1], [0, 2], [0, 3]]);
  for (const p of pts) assert.ok(Math.abs(p.yaw) < 1e-9, "facing -z, toward her");
  // Round a corner: every point is on the trail, at the right distance along it.
  const bend = [{ x: 0, z: 0 }, { x: 0, z: 2 }, { x: 2, z: 2 }];
  const b = lineBehind(bend, 0, [1, 2]);
  assert.deepEqual(b.map((p) => [p.x, p.z]), [[0, 1], [1, 2]]);
  // Past the trail's end it runs straight on; with no trail at all, straight behind her.
  assert.deepEqual(lineBehind([{ x: 0, z: 0 }, { x: 0, z: 1 }], 0, [3]).map((p) => [p.x, p.z]), [[0, 3]]);
  const lone = lineBehind([{ x: 5, z: 5 }], Math.PI / 2, [2])[0]; // facing -x: behind is +x
  assert.ok(Math.abs(lone.x - 7) < 1e-9 && Math.abs(lone.z - 5) < 1e-9);
  // The ducklings themselves: in order behind her, spaced, never on top of her or each other; closer when huddled.
  const mother = { x: 0, z: 0, yaw: 0, size: 2 }, brood = { n: 6, size: 0.7 };
  const spread = (h) => { const d = ducklingsAt(mother, trail, brood, 12.3, h); return Math.hypot(d[5].x - mother.x, d[5].z - mother.z); };
  for (const t of [0, 3.7, 50]) {
    const d = ducklingsAt(mother, trail, brood, t);
    assert.equal(d.length, 6);
    for (let i = 0; i < 6; i++) {
      assert.ok(d[i].z > 0.5 * (i + 1), "behind her, in order");
      if (i) assert.ok(Math.hypot(d[i].x - d[i - 1].x, d[i].z - d[i - 1].z) > 0.4, "not on top of each other");
      assert.ok(Math.abs(d[i].yaw) < 0.3, "facing her way");
      assert.ok(d[i].lift >= 0 && d[i].lift < 0.1, "on the water");
    }
  }
  assert.ok(spread(1) < spread(0) * 0.7, "huddled close");
  // No jumps from one moment to the next.
  let prev = ducklingsAt(mother, trail, brood, 0);
  for (let t = 1 / 60; t < 10; t += 1 / 60) {
    const d = ducklingsAt(mother, trail, brood, t);
    for (let i = 0; i < 6; i++) assert.ok(Math.hypot(d[i].x - prev[i].x, d[i].z - prev[i].z) < 0.05);
    prev = d;
  }
});

test("a mother duck with her brood has her own words and prompt", () => {
  const line = broodLine("mallard", 5, "Nyo", 7, 0);
  assert.match(line, /mallard/);
  assert.match(line, /five|Five/);
  assert.match(line, /duckling/);
  assert.equal(promptFor({ kind: "critter", species: "duck", name: "mallard", brood: 5 }), "Quack at the mallard and her ducklings");
  assert.equal(promptFor({ kind: "critter", species: "duck", name: "mallard", brood: 0 }), "Quack at the mallard");
});

test("a mother leads her brood away across the water when you come near, keeps to it, and brings them home once you stay off", () => {
  const c = { kind: "duck", name: "mallard", seed: 0.37, x: 0, z: 0, size: 2 };
  // Near, or rushing; not from high up, and not a slow walk at a distance.
  assert.ok(leadAwayWanted(8, 0, 0));
  assert.ok(leadAwayWanted(15, 9, 0));
  assert.ok(!leadAwayWanted(15, 3, 0));
  assert.ok(!leadAwayWanted(8, 0, 80));
  // A lake: everything with x > -60 and |z| < 40 (a shore to the west, and north and south).
  const wet = (x, z) => x > -60 && x < 200 && Math.abs(z) < 40;
  const idle = { x: 0, z: 0 };
  const dt = 1 / 30;
  // You come at her from the east, slowly, and stop 6 m off: she paddles west, away from you.
  let L = leadAwayStart(c, { x: 0, z: 0, yaw: 0 }, 0), me = { x: 6, z: 0, speed: 1, air: 0 };
  let t = 0, prev = { x: L.x, z: L.z }, maxStep = 0, s;
  const run = (secs, f) => { for (let k = 0; k < secs / dt; k++) { t += dt; f?.(); s = leadAwayStep(c, L, me, wet, idle, dt, t); maxStep = Math.max(maxStep, Math.hypot(s.pose.x - prev.x, s.pose.z - prev.z)); prev = { x: s.pose.x, z: s.pose.z }; assert.ok(wet(s.pose.x, s.pose.z), "always on the water"); if (s.done) return; } };
  run(3);
  assert.equal(L.phase, "lead");
  assert.ok(s.pose.x < -5 && s.pose.moving, "off to the west, away from you");
  assert.ok(Math.abs(s.pose.yaw - Math.atan2(1, 0)) < 0.2, "facing where she goes (west: yaw pi/2)");
  // The shore ahead turns her along it, never onto land; she keeps on while you follow close behind.
  run(20, () => { me = { x: L.x + 7, z: L.z, speed: 3, air: 0 }; });
  assert.equal(L.phase, "lead");
  assert.ok(s.pose.x > -60 && Math.abs(s.pose.z) > 10, "turned along the shore");
  assert.ok(maxStep < LEAD_AWAY.top / 30 + 0.01, "no jumps");
  // You leave and stay off: she waits a moment, watching you, then brings them home the way she came.
  me = { x: 150, z: 0, speed: 0, air: 0 };
  run(1);
  assert.equal(L.phase, "wait");
  assert.ok(!s.pose.moving);
  run(LEAD_AWAY.settle + 0.2);
  assert.equal(L.phase, "back");
  run(200);
  assert.equal(s.done, "home");
  assert.ok(Math.hypot(s.pose.x - idle.x, s.pose.z - idle.z) < 0.5, "home, back in her day");
  assert.ok(maxStep < LEAD_AWAY.top / 30 + 0.01, "no jumps on the way home");
  // Come near again on the way home and she leads them off again; unless she trusts you (you quacked at her).
  L = leadAwayStart(c, { x: 0, z: 0, yaw: 0 }, 0); L.phase = "back"; L.path = [{ x: 0, z: 0 }]; L.x = -20;
  me = { x: -12, z: 0, speed: 1, air: 0 };
  leadAwayStep(c, L, me, wet, idle, dt, 1);
  assert.equal(L.phase, "lead");
  L.phase = "back";
  leadAwayStep(c, L, { ...me, calm: true }, wet, idle, dt, 1);
  assert.equal(L.phase, "back");
  // Cornered (nothing but land round her): she stays put, facing you, and gives up the lead once you're off.
  L = leadAwayStart(c, { x: 0, z: 0, yaw: 0 }, 0);
  const puddle = (x, z) => Math.hypot(x, z) < 1;
  s = leadAwayStep(c, L, { x: 5, z: 0, speed: 1, air: 0 }, puddle, idle, dt, 0.1);
  assert.ok(L.stuck && !s.pose.moving);
  leadAwayStep(c, L, { x: 50, z: 0, speed: 0, air: 0 }, puddle, idle, dt, 0.2);
  assert.equal(L.phase, "wait");
  // Never further than her leash from home.
  L = leadAwayStart(c, { x: 0, z: 0, yaw: 0 }, 0);
  const sea = () => true;
  for (let k = 0; k < 2000; k++) { const st = leadAwayStep(c, L, { x: L.x + 5, z: L.z, speed: 2, air: 0 }, sea, idle, dt, k * dt); assert.ok(Math.hypot(st.pose.x, st.pose.z) < LEAD_AWAY.leash + 1); }
  // Words.
  const line = leadLine("mallard", 5, 7, 0);
  assert.match(line, /mallard/);
  assert.match(line, /five/);
  assert.match(line, /duckling/);
});

// Small creatures: bunnies, frogs and little birds (Jason, 11-09: "Maybe we could add small creatures? Bunnies and
// frogs and little birds"). Where they live and how they move, pure, so Node can test it; critters.js draws them.
//
// Each lives around a home on the global cell grid, chosen by biome, and goes about its day on the shared clock: a
// bunny sits and nibbles, then hops somewhere new; a frog sits, then leaps; a little bird pecks about on the ground
// and now and then flies off to another spot or up into a tree. So everyone sees the same bunny in the same place.
// Only what they do about *you* is local: rush at one and it bolts (a bunny), leaps away (a frog) or takes off (a
// bird), then comes back to its day.
import { cellsAround, unit, hash2 } from "./plantforms.js";

// Dream-sized, like the butterflies (3-5 m wingspans). Since creatures shrank (11-09: Nyo about 5 m long), a bunny
// comes up to half of you, which is bigger for its size than before. range: how far from home it wanders (m);
// startle: how near you can rush (m).
export const KINDS = {
  bunny: { cell: 55, radius: 260, salt: 811, max: 48, size: [2.1, 3], range: 12, startle: 24 },
  frog: { cell: 45, radius: 200, salt: 823, max: 40, size: [1.4, 2], range: 7, startle: 14 },
  bird: { cell: 50, radius: 260, salt: 837, max: 60, size: [1.3, 1.8], range: 14, startle: 26 },
  // Ducks (Jason, 11-19: "OH YELL YES"): on rivers and lakes, paddling about a small patch of water.
  duck: { cell: 40, radius: 300, salt: 851, max: 32, size: [1.7, 2.3], range: 8, startle: 24 },
};
export const CRITTER_TRIANGLES = { bunny: 26, frog: 20, bird: 13, duck: 22 };
/** Frogs come to the water: a home within a few tens of metres of a river or lake is this much likelier to hold one. */
export const FROG_BY_WATER = 4;
/** How likely a home cell is to hold each, by biome (0 = never). Frogs like it wet, bunnies open, birds everywhere with plants; ducks, only on water, most where it's green. */
export const CHANCE = {
  rainforest: { bunny: 0, frog: 0.6, bird: 0.7, duck: 0.5 },
  savanna: { bunny: 0.3, frog: 0.08, bird: 0.45, duck: 0.35 },
  desert: { bunny: 0.15, frog: 0, bird: 0.12, duck: 0.1 },
  colddesert: { bunny: 0.2, frog: 0, bird: 0.1, duck: 0.1 },
  steppe: { bunny: 0.5, frog: 0.03, bird: 0.25, duck: 0.4 },
  coldsteppe: { bunny: 0.45, frog: 0.03, bird: 0.2, duck: 0.4 },
  mediterranean: { bunny: 0.45, frog: 0.15, bird: 0.5, duck: 0.5 },
  subtropical: { bunny: 0.2, frog: 0.4, bird: 0.6, duck: 0.6 },
  highland: { bunny: 0.35, frog: 0.15, bird: 0.45, duck: 0.45 },
  oceanic: { bunny: 0.45, frog: 0.25, bird: 0.55, duck: 0.7 },
  continental: { bunny: 0.4, frog: 0.25, bird: 0.55, duck: 0.7 },
  taiga: { bunny: 0.25, frog: 0.1, bird: 0.45, duck: 0.6 },
  tundra: { bunny: 0.3, frog: 0, bird: 0.2, duck: 0.45 },
  ice: { bunny: 0, frog: 0, bird: 0, duck: 0 },
};

// Looks, by biome: [name, body hsl, accent hsl]. Accent: a bunny's tail and belly, a frog's belly, a bird's breast.
const LOOKS = {
  bunny: (biome, u) =>
    biome === "tundra" || biome === "taiga" ? ["snow hare", [0.6, 0.1, 0.93], [0.6, 0.05, 0.99]]
    : biome === "desert" || biome === "colddesert" || biome === "savanna" ? ["jackrabbit", [0.08, 0.35, 0.62], [0.1, 0.2, 0.9]]
    : [["bunny", [0.07, 0.35, 0.45], [0.1, 0.2, 0.95]], ["bunny", [0.6, 0.06, 0.6], [0.6, 0.05, 0.95]], ["bunny", [0.1, 0.35, 0.8], [0.1, 0.2, 0.97]]][Math.floor(u * 3)],
  frog: (biome, u) =>
    biome === "rainforest" || biome === "subtropical"
      ? [["blue tree frog", [0.58, 0.9, 0.55], [0.15, 0.9, 0.55]], ["red tree frog", [0.99, 0.85, 0.55], [0.6, 0.8, 0.5]], ["yellow tree frog", [0.14, 0.95, 0.55], [0.0, 0.0, 0.12]], ["green tree frog", [0.3, 0.85, 0.5], [0.08, 0.9, 0.6]]][Math.floor(u * 4)]
      : [["frog", [0.27, 0.55, 0.42], [0.15, 0.4, 0.8]], ["frog", [0.2, 0.4, 0.35], [0.12, 0.3, 0.75]], ["toad", [0.09, 0.35, 0.4], [0.1, 0.3, 0.7]]][Math.floor(u * 3)],
  bird: (biome, u) => {
    const bright = biome === "rainforest" || biome === "subtropical" || biome === "savanna";
    const set = bright
      ? [["little blue bird", [0.58, 0.9, 0.55], [0.12, 0.95, 0.6]], ["little red bird", [0.99, 0.85, 0.5], [0.0, 0.0, 0.15]], ["little yellow bird", [0.15, 0.95, 0.55], [0.3, 0.6, 0.35]], ["little green bird", [0.33, 0.8, 0.45], [0.95, 0.8, 0.6]]]
      : biome === "tundra" || biome === "ice" ? [["little snow bird", [0.6, 0.05, 0.92], [0.08, 0.3, 0.35]]]
      : [["little brown bird", [0.08, 0.35, 0.4], [0.05, 0.75, 0.55]], ["little grey bird", [0.6, 0.08, 0.55], [0.15, 0.8, 0.6]], ["little blue bird", [0.6, 0.6, 0.5], [0.1, 0.25, 0.9]], ["little black bird", [0.7, 0.1, 0.15], [0.1, 0.9, 0.55]]];
    return set[Math.floor(u * set.length)];
  },
  // [name, body hsl, accent (head and wings) hsl]
  duck: (biome, u) =>
    biome === "rainforest" || biome === "subtropical" || biome === "savanna"
      ? [["whistling duck", [0.06, 0.6, 0.45], [0.05, 0.2, 0.2]], ["teal duck", [0.1, 0.3, 0.55], [0.45, 0.7, 0.35]]][Math.floor(u * 2)]
      : biome === "tundra" || biome === "taiga" ? [["eider", [0.1, 0.05, 0.9], [0.0, 0.0, 0.12]], ["goldeneye", [0.6, 0.05, 0.92], [0.4, 0.6, 0.18]]][Math.floor(u * 2)]
      : [["mallard", [0.08, 0.3, 0.5], [0.36, 0.75, 0.3]], ["mallard", [0.08, 0.35, 0.45], [0.08, 0.35, 0.45]], ["mandarin duck", [0.07, 0.8, 0.55], [0.6, 0.5, 0.3]], ["little grebe", [0.05, 0.45, 0.3], [0.02, 0.6, 0.35]]][Math.floor(u * 4)],
};

/**
 * Small creatures of one kind near a point: [{ kind, x, z, h (ground), seed, size, name, body, accent, key }].
 * at(cell) -> { p: { x, z }, h, biomeId, wet (on a river or lake), byWater (near one), waterY (its surface) } or null
 * (the sea, say), as for insects. Ducks live only on the water; everyone else only off it.
 */
export function critterHomes(kind, lat, lon, at) {
  const K = KINDS[kind], out = [];
  // Nearest first, so when there are more homes than room (ducks on a big lake), the ones kept are round you. (Before
  // 11-30 the cells came row by row from the south, and on Lake Geneva all 32 ducks sat 100-300 m south of you.)
  const kx = Math.cos((lat * Math.PI) / 180), far = (c) => ((c.lon - lon) * kx) ** 2 + (c.lat - lat) ** 2;
  for (const c of cellsAround(lat, lon, K.radius, K.cell, K.salt).sort((a, b) => far(a) - far(b))) {
    const s = at(c);
    if (!s || !CHANCE[s.biomeId]) continue;
    if (kind === "duck" ? !s.wet : s.wet) continue;
    const chance = kind === "frog" && s.byWater ? Math.min(0.85, Math.max(0.15, CHANCE[s.biomeId].frog * FROG_BY_WATER)) : CHANCE[s.biomeId][kind];
    if (unit(c.h) >= chance) continue;
    if (kind === "frog" && (s.h > 1200 || s.cold)) continue; // not up a mountain, and not in the cold: they're asleep in the mud
    const g = hash2(c.h, 5);
    const [name, body, accent] = LOOKS[kind](s.biomeId, unit(g, 3));
    const home = { kind, x: s.p.x, z: s.p.z, h: kind === "duck" ? s.waterY : s.h, seed: unit(c.h, 12), size: K.size[0] + (K.size[1] - K.size[0]) * unit(g, 17), name, body, accent, key: `${kind}${c.h}` };
    if (kind === "frog" && s.byWater) home.byWater = true; // may leave spawn in the shallows, in its season (12-02)
    out.push(home);
    if (out.length >= K.max) break;
  }
  return out;
}

/**
 * One of a building's residents (livedin.js residents) as a home like critterHomes' own, looking like its kind does
 * in its biome. r: { kind, x, z (world), h (ground), seed, range, key, napsAt (t -> bool) }.
 */
export function residentHome(r, biomeId) {
  const K = KINDS[r.kind], g = hash2(Math.floor(r.seed * 1e9), 5);
  const [name, body, accent] = LOOKS[r.kind](biomeId, unit(g, 3));
  return { kind: r.kind, x: r.x, z: r.z, h: r.h, seed: r.seed, size: K.size[0] + (K.size[1] - K.size[0]) * unit(g, 17), name, body, accent, key: r.key, range: r.range, napsAt: r.napsAt, resident: true };
}

// ---- Their day, on the shared clock ----
const frac = (x) => x - Math.floor(x);
const smooth = (u) => u * u * (3 - 2 * u);
/** A spot around home for step k: within range metres, the same on every phone. */
function spot(c, k) {
  const g = hash2(Math.floor(c.seed * 1e6), k | 0, 97);
  const a = unit(g) * Math.PI * 2, r = (c.range ?? KINDS[c.kind].range) * Math.sqrt(unit(g, 16)); // a building's resident keeps to its square
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
}
const PERIOD = { bunny: 6, frog: 9, bird: 7, duck: 11 };
const MOVE = { bunny: 1.1, frog: 0.7, bird: 1.6, duck: 4 };

/**
 * Where a small creature is at time t (s, the shared clock): { x, z, lift (m above the ground), yaw (radians, 0 =
 * facing -z), squash (1 = at rest), flap (bird wings, radians), pitch (a peck, a crouch), moving, flying }.
 * perch(c): a tree top { x, z, y (above ground) } a bird may fly up into, or null.
 */
export function idleAt(c, t, perch = null) {
  // A building's resident napping in its sunny place (livedin.js): curled up where it lives, breathing slowly.
  if (c.napsAt?.(t)) return { x: c.x, z: c.z, lift: 0, yaw: c.seed * 6.283, squash: 0.62, flap: 0, pitch: 0.12, moving: false, flying: false, napping: true };
  const P = PERIOD[c.kind] * (0.8 + 0.4 * c.seed), phase = c.seed * 97;
  const u = (t + phase) / P, k = Math.floor(u), f = frac(u);
  const move = Math.min(0.45, MOVE[c.kind] / P); // the part of each period spent getting somewhere
  const birdUp = c.kind === "bird" && perch && unit(hash2(Math.floor(c.seed * 1e6), k, 61)) < 0.35; // this time, up into the tree
  const birdWasUp = c.kind === "bird" && perch && unit(hash2(Math.floor(c.seed * 1e6), k - 1, 61)) < 0.35;
  const from = birdWasUp ? { x: perch.x, z: perch.z } : spot(c, k - 1), to = birdUp ? { x: perch.x, z: perch.z } : spot(c, k);
  const fromLift = birdWasUp ? perch.y : 0, toLift = birdUp ? perch.y : 0;
  const yawTo = Math.atan2(-(to.x - from.x), -(to.z - from.z));
  if (f < move) {
    const m = f / move;
    const x = from.x + (to.x - from.x) * smooth(m), z = from.z + (to.z - from.z) * smooth(m);
    if (c.kind === "bunny") {
      const hops = 3, hp = frac(m * hops);
      return { x, z, lift: Math.sin(Math.PI * hp) * 0.7 * c.size, yaw: yawTo, squash: 1 + 0.25 * Math.sin(Math.PI * hp) - (hp > 0.85 ? 0.2 : 0), flap: 0, pitch: -0.25 * Math.sin(Math.PI * hp), moving: true, flying: false };
    }
    if (c.kind === "frog") {
      const crouch = m < 0.2 ? m / 0.2 : 0, air = m < 0.2 ? 0 : (m - 0.2) / 0.8;
      const xx = from.x + (to.x - from.x) * air, zz = from.z + (to.z - from.z) * air;
      return { x: xx, z: zz, lift: Math.sin(Math.PI * air) * 1.1 * c.size, yaw: yawTo, squash: m < 0.2 ? 1 - 0.3 * crouch : 1.15 - 0.15 * air, flap: 0, pitch: m < 0.2 ? 0.2 * crouch : -0.35 * Math.cos(Math.PI * air), moving: true, flying: false };
    }
    if (c.kind === "duck") { // paddles, bobbing a little, its head going with each stroke
      return { x, z, lift: 0.05 * (1 + Math.sin(t * 6 + phase)), yaw: yawTo, squash: 1, flap: 0, pitch: 0.04 * Math.sin(t * 6 + phase), moving: true, flying: false };
    }
    // A bird flies: up in an arc, wings beating, then glides down to land.
    const arc = Math.sin(Math.PI * m) * (3 + 3 * c.seed) * c.size;
    return { x, z, lift: fromLift + (toLift - fromLift) * smooth(m) + arc, yaw: yawTo, squash: 1, flap: Math.sin(t * 40 + phase) * (m < 0.8 ? 1 : 0.3), pitch: -0.15, moving: true, flying: true };
  }
  // Sitting: a bunny nibbles, a frog breathes, a bird pecks and turns about.
  const s = (f - move) / (1 - move), yaw = yawTo + (c.kind === "frog" ? 0 : 0.6 * Math.sin(k * 2.3 + c.seed * 9) * smooth(Math.min(1, s * 3)));
  if (c.kind === "bunny") return { ...to, lift: 0, yaw, squash: 1 + 0.03 * Math.sin(t * 9 + phase), flap: 0, pitch: 0.18 * Math.max(0, Math.sin(t * 2.2 + phase)), moving: false, flying: false };
  if (c.kind === "frog") return { ...to, lift: 0, yaw, squash: 1 + 0.06 * Math.sin(t * 3 + phase), flap: 0, pitch: 0, moving: false, flying: false };
  if (c.kind === "duck") { // floats, and now and then dabbles: tail up, head under
    const dab = Math.max(0, Math.sin(t * 0.9 + phase * 1.3)) ** 10;
    return { ...to, lift: 0.05 * (1 + Math.sin(t * 1.5 + phase)), yaw, squash: 1, flap: 0, pitch: 1.1 * dab, moving: false, flying: false };
  }
  const peck = toLift > 0 ? 0 : Math.max(0, Math.sin(t * 5 + phase)) ** 6 * 0.7;
  return { ...to, lift: toLift, yaw, squash: 1, flap: 0, pitch: peck, moving: false, flying: false };
}

/** How long a startle lasts (s), then how long it takes to come back to its day. */
export const STARTLE_S = { bunny: 2.2, frog: 1.4, bird: 7, duck: 7 }, RETURN_S = 3;

/**
 * Running from you: from where it was (from: { x, z, lift }), away along `away` (a unit { x, z }), `age` seconds in.
 * The same shape of motion as idleAt; null once the startle is over.
 */
export function startledAt(c, from, away, age, t) {
  const D = STARTLE_S[c.kind];
  if (age > D) return null;
  const m = age / D, yaw = Math.atan2(-away.x, -away.z);
  if (c.kind === "bunny") { // three quick bounds, 40 m, then a frozen sit
    const run = Math.min(1, m / 0.6), hp = frac(run * 3);
    const d = 40 * smooth(run);
    return { x: from.x + away.x * d, z: from.z + away.z * d, lift: run < 1 ? Math.sin(Math.PI * hp) * 0.8 * c.size : 0, yaw, squash: run < 1 ? 1.2 : 1, flap: 0, pitch: run < 1 ? -0.3 : 0, moving: run < 1, flying: false };
  }
  if (c.kind === "frog") { // two big leaps
    const leap = Math.min(1, m / 0.9), hp = frac(leap * 2);
    const d = 20 * leap;
    return { x: from.x + away.x * d, z: from.z + away.z * d, lift: leap < 1 ? Math.sin(Math.PI * hp) * 1.2 * c.size : 0, yaw, squash: 1.15, flap: 0, pitch: -0.3, moving: leap < 1, flying: false };
  }
  // A bird bursts up and away, circles, and comes down near where it was.
  const up = Math.min(1, m / 0.25), circle = Math.max(0, (m - 0.25) / 0.75);
  const r = 24, a = circle * Math.PI * 2;
  const cx = from.x + away.x * r, cz = from.z + away.z * r;
  const x = up < 1 ? from.x + away.x * r * smooth(up) : cx - away.x * r * Math.cos(a) + away.z * r * Math.sin(a) * 0.8;
  const z = up < 1 ? from.z + away.z * r * smooth(up) : cz - away.z * r * Math.cos(a) - away.x * r * Math.sin(a) * 0.8;
  const lift = (from.lift || 0) + (22 + 10 * c.seed) * Math.sin(Math.PI * Math.min(1, m * 1.1));
  return { x, z, lift, yaw: up < 1 ? yaw : yaw + a + Math.PI / 2, squash: 1, flap: Math.sin(t * 46) * (circle > 0.85 ? 0.35 : 1), pitch: -0.25, moving: true, flying: true };
}

// ---- A little bird that follows you a little way (11-23, overnight) ----
// design.md's "Next, maybe" for the small creatures: "birds that follow you a little way". Whistle to a little bird and
// it comes along: it flies to a spot beside you and pecks about there; when you move off, it flies after you and lands
// again. It turns back after a while, or when it's come as far from home as it'll go, or when you leave it behind.
// What it does is this phone's alone, like a startle: nothing stored or sent.

/** s: how long it comes along; leash: how far from home it'll go (m); lag: left this far behind, it gives up (m);
 * near: how far from you it lands (m); fly: its own flying speed (m/s), on top of keeping up with you; top: the
 * highest it flies (m over the ground under it); song: seconds between its songs. */
export const FOLLOW = { s: 75, leash: 220, lag: 70, near: [3.5, 7], fly: 12, top: 60, song: [6, 11] };

/** It starts following from where it is (from: { x, z, lift }), t on this phone's clock. */
export function followStart(c, from, t) {
  return { t0: t, x: from.x, z: from.z, lift: from.lift || 0, flying: (from.lift || 0) > 0.3, songAt: t + FOLLOW.song[0], leg: 0, legAt: null, bearing: 0 };
}

/**
 * One step of following. f: the follow (from followStart, changed in place); me: { x, z, air (m above the ground
 * under you), speed }; canSit(x, z): whether it can land there (not on water); dt, t: seconds, this phone's clock.
 * Returns { pose (idleAt's shape), done: null | "tired" | "home" | "lost", song (true now and then) }.
 */
export function followStep(c, f, me, canSit, dt, t) {
  const seed = Math.floor(c.seed * 1e6);
  const leg = Math.floor((t - f.t0) / 9); // every 9 s it picks another spot round you
  const g = hash2(seed, leg, 131);
  const toMe = { x: f.x - me.x, z: f.z - me.z };
  // Its spot: on its own side of you (so it trails behind as you go), turned a little, near[0..1] away. The side is
  // chosen when a leg begins and kept through it, so it doesn't chase its own bearing round you.
  if (f.legAt !== leg) { f.legAt = leg; f.bearing = Math.atan2(toMe.z, toMe.x) + (unit(g) - 0.5) * 1.6; }
  const r = FOLLOW.near[0] + (FOLLOW.near[1] - FOLLOW.near[0]) * unit(g, 9);
  const goal = { x: me.x + Math.cos(f.bearing) * r, z: me.z + Math.sin(f.bearing) * r };
  const youFly = me.air > 4;
  const sit = !youFly && canSit(goal.x, goal.z);
  const goalLift = youFly ? Math.min(FOLLOW.top, me.air) : sit ? 0 : 1.6 + 0.4 * Math.sin(t * 2.1 + c.seed * 9); // over water it hovers
  const d = Math.hypot(goal.x - f.x, goal.z - f.z);

  if (!f.flying && (d > 6 || Math.abs(goalLift - f.lift) > 1)) f.flying = true; // you've moved off: it takes wing
  let moved = 0, hop = 0;
  if (f.flying) {
    const v = Math.min(45, FOLLOW.fly + 1.25 * me.speed) * Math.min(1, 0.35 + d / 8); // slows as it comes in to land
    moved = Math.min(d, v * dt);
    const want = d > 2 ? Math.max(goalLift, Math.min(6, 1.5 + d * 0.25)) : goalLift; // up over the ground, then down
    f.lift += Math.max(-7 * dt, Math.min(9 * dt, want - f.lift));
    if (d < 0.8 && sit && f.lift < 0.08) { f.flying = false; f.lift = 0; } // landed
  } else if (d > 1) { // a few hops to its spot
    moved = Math.min(d, 2.4 * dt);
    hop = Math.abs(Math.sin(t * 9 + c.seed * 9)) * 0.25 * c.size;
  }
  if (d > 1e-6) { f.x += ((goal.x - f.x) / d) * moved; f.z += ((goal.z - f.z) / d) * moved; }
  f.lift = Math.max(0, f.lift);

  const yaw = moved > 0.01 ? Math.atan2(-(goal.x - f.x + 1e-9), -(goal.z - f.z)) : Math.atan2(toMe.x, toMe.z); // faces where it goes, or you
  const peck = !f.flying && moved < 0.01 ? Math.max(0, Math.sin(t * 5 + c.seed * 97)) ** 6 * 0.7 : 0;
  const pose = { x: f.x, z: f.z, lift: f.lift + hop, yaw, squash: 1, flap: f.flying ? Math.sin(t * 40 + c.seed * 97) * (d > 2 ? 1 : 0.4) : 0, pitch: f.flying ? -0.15 : peck, moving: moved > 0.01, flying: f.flying };

  const behind = Math.hypot(f.x - me.x, f.z - me.z, f.lift - Math.max(0, me.air));
  const done = behind > FOLLOW.lag ? "lost" : Math.hypot(f.x - c.x, f.z - c.z) > FOLLOW.leash ? "home" : t - f.t0 > FOLLOW.s ? "tired" : null;
  let song = false;
  if (t >= f.songAt) { song = true; f.songAt = t + FOLLOW.song[0] + (FOLLOW.song[1] - FOLLOW.song[0]) * unit(hash2(seed, ++f.leg, 137)); }
  return { pose, done, song };
}

// ---- A bunny that follows you a little way (11-27, overnight) ----
// The small creatures' "Next, maybe": "a bunny that follows too". Pet a bunny and it comes along: it bounds after you
// and sits a few metres off, nibbling, sniffing the air, now and then a binky. It can't fly or swim: when you go into
// the water or up into the air, it waits at the edge, and if you don't come back it hops home. Like the bird, this
// phone's alone: nothing stored or sent.

/** s, leash, lag, near: as FOLLOW; run: its bounding speed (m/s), on top of keeping up with you, up to top; bound:
 * metres per bound; sniff: seconds between sniffs; binky: the chance a sniff is a binky instead. */
export const HOP_ALONG = { s: 60, leash: 160, lag: 45, near: [3, 6], run: 8, top: 22, bound: 3.4, sniff: [5, 10], binky: 0.35 };

/** It starts following from where it is (from: { x, z }), t on this phone's clock. */
export function hopAlongStart(c, from, t) {
  return { t0: t, x: from.x, z: from.z, run: 0, songAt: t + HOP_ALONG.sniff[0], leg: 0, legAt: null, bearing: 0, binkyAt: -10, waiting: false };
}

/**
 * One step of a bunny following. f: from hopAlongStart (changed in place); me: { x, z, air, speed }; canSit(x, z): dry
 * ground it may hop on; dt, t: seconds, this phone's clock. Returns { pose, done: null | "tired" | "home" | "lost" |
 * "shore", song (a sniff, now and then; with binky true when it's a happy jump) }. "shore": you went where it can't
 * (the water, the air) and stayed there.
 */
export function hopAlongStep(c, f, me, canSit, dt, t) {
  const H = HOP_ALONG, seed = Math.floor(c.seed * 1e6);
  const leg = Math.floor((t - f.t0) / 8);
  const g = hash2(seed, leg, 151);
  const toMe = { x: f.x - me.x, z: f.z - me.z };
  if (f.legAt !== leg) { f.legAt = leg; f.bearing = Math.atan2(toMe.z, toMe.x) + (unit(g) - 0.5) * 1.4; }
  const r = H.near[0] + (H.near[1] - H.near[0]) * unit(g, 9);
  const goal = { x: me.x + Math.cos(f.bearing) * r, z: me.z + Math.sin(f.bearing) * r };
  const youGone = me.air > 4 || !canSit(me.x, me.z); // up in the air, or in the water: it can't come
  const d = Math.hypot(goal.x - f.x, goal.z - f.z);

  let moved = 0;
  const going = d > (f.run > 0 ? 0.6 : 1.5); // once it's bounding it comes all the way in
  if (going) {
    const v = Math.min(H.top, H.run + 1.1 * me.speed) * Math.min(1, 0.4 + d / 6);
    const step = Math.min(d, v * dt), nx = f.x + ((goal.x - f.x) / d) * step, nz = f.z + ((goal.z - f.z) / d) * step;
    if (canSit(nx, nz)) { f.x = nx; f.z = nz; moved = step; f.waiting = false; } else f.waiting = true; // at the water's edge, it stops
  } else f.waiting = false;
  // Its bounds go by distance, so a fast bunny takes long bounds; one stopping mid-bound comes down first.
  if (moved > 0) f.run += moved / H.bound;
  else if (f.run % 1 > 0) f.run = Math.min(Math.floor(f.run) + 1, f.run + dt * 4);
  const hp = f.run % 1, bounding = hp > 0;

  // Sitting by you: a sniff now and then, and sometimes a binky (a twisting jump; 0.7 s).
  let song = false, binky = false;
  if (t >= f.songAt) {
    const u = hash2(seed, ++f.leg, 157);
    f.songAt = t + H.sniff[0] + (H.sniff[1] - H.sniff[0]) * unit(u);
    if (!bounding && !youGone) { song = true; if (unit(u, 5) < H.binky) { binky = true; f.binkyAt = t; } }
  }
  const bk = (t - f.binkyAt) / 0.7, inBinky = bk >= 0 && bk < 1 && !bounding;
  const face = Math.atan2(toMe.x, toMe.z);
  const yaw = moved > 0 ? Math.atan2(-(goal.x - f.x + 1e-9), -(goal.z - f.z)) : face + (inBinky ? Math.sin(Math.PI * bk) * 1.3 : 0);
  const pose = bounding
    ? { x: f.x, z: f.z, lift: Math.sin(Math.PI * hp) * 0.7 * c.size, yaw, squash: 1 + 0.25 * Math.sin(Math.PI * hp) - (hp > 0.85 ? 0.2 : 0), flap: 0, pitch: -0.25 * Math.sin(Math.PI * hp), moving: true, flying: false }
    : inBinky
      ? { x: f.x, z: f.z, lift: Math.sin(Math.PI * bk) * 0.9 * c.size, yaw, squash: 1.2, flap: 0, pitch: -0.4 * Math.sin(2 * Math.PI * bk), moving: true, flying: false }
      : { x: f.x, z: f.z, lift: 0, yaw, squash: 1 + 0.03 * Math.sin(t * 9 + c.seed * 97), flap: 0, pitch: 0.18 * Math.max(0, Math.sin(t * 2.2 + c.seed * 97)), moving: false, flying: false };

  const behind = Math.hypot(f.x - me.x, f.z - me.z, Math.max(0, me.air));
  const done = behind > H.lag ? (youGone ? "shore" : "lost") : Math.hypot(f.x - c.x, f.z - c.z) > H.leash ? "home" : t - f.t0 > H.s ? "tired" : null;
  return { pose, done, song, binky };
}

// ---- A frog that hops along by the water (11-28, overnight) ----
// The small creatures' "Next, maybe": "a frog that hops along by the water". Boop a frog on a river bank or a lake
// shore and it comes along: it leaps after you in a frog's way, a crouch and a long jump and a sit, and croaks now and
// then. Unlike the bunny it swims: go into the river or the lake and it plops in after you and kicks along beside you.
// But it keeps to fresh water and its banks: it won't go into the sea, far inland or up into the air, and if you go
// there it waits at the edge and then hops home. Like the bird and the bunny, this phone's alone: nothing stored or sent.

/** s, leash, lag, near: as FOLLOW; leap: how far one leap goes (m), longer the faster you go; croak: seconds between
 * croaks; bank: how near a river or lake the ground must be for it to go there (m). */
export const LEAP_ALONG = { s: 70, leash: 140, lag: 40, near: [2.5, 5], leap: [2.5, 9], croak: [7, 14], bank: 36 };
/** Where a frog may go: where(x, z) gives "bank" (dry ground by fresh water), "water" (a river or a lake), "dry" (dry
 * ground away from the water) or "no" (the sea). */
export const frogMayGo = (w) => w === "bank" || w === "water";

/** It starts following from where it is (from: { x, z }), in the water or not, t on this phone's clock. */
export function leapAlongStart(c, from, t, inWater = false) {
  return { t0: t, x: from.x, z: from.z, swim: inWater ? 1 : 0, leap: null, restUntil: t + 0.3, songAt: t + 3, leg: 0, legAt: null, bearing: 0, waiting: false, youAt: -1, youOk: true };
}

/**
 * One step of a frog following. f: from leapAlongStart (changed in place); me: { x, z, air, speed }; where(x, z): as
 * frogMayGo's; dt, t: seconds, this phone's clock. Returns { pose (idleAt's shape, plus swim: 0 on the ground to 1
 * floating in the water, for its height), done: null | "tired" | "home" | "lost" | "stay", song (a croak, now and
 * then), plop (it has just leapt into the water) }. "stay": you went where it won't (the sea, away from the water, up
 * into the air) and stayed there.
 */
export function leapAlongStep(c, f, me, where, dt, t, L = LEAP_ALONG) {
  const seed = Math.floor(c.seed * 1e6);
  const leg = Math.floor((t - f.t0) / 8);
  const g = hash2(seed, leg, 171);
  const toMe = { x: f.x - me.x, z: f.z - me.z };
  if (f.legAt !== leg) { f.legAt = leg; f.bearing = Math.atan2(toMe.z, toMe.x) + (unit(g) - 0.5) * 1.4; }
  const r = L.near[0] + (L.near[1] - L.near[0]) * unit(g, 9);
  const goal = { x: me.x + Math.cos(f.bearing) * r, z: me.z + Math.sin(f.bearing) * r };
  if (t - f.youAt > 0.3) { f.youAt = t; f.youOk = me.air <= 4 && frogMayGo(where(me.x, me.z)); } // looked at a few times a second
  const d = Math.hypot(goal.x - f.x, goal.z - f.z);

  // A leap begins: toward its spot, as far as it'll go in one, onto ground (or water) it may go to; if it can't, a
  // shorter one; if not even that, it waits at the edge.
  if (!f.leap && t >= f.restUntil && d > 1.2) {
    const len = Math.min(d, Math.max(L.leap[0], Math.min(L.leap[1], L.leap[0] + (L.gain ?? 0.35) * me.speed)));
    let to = null, w = null;
    for (const k of [1, 0.5]) {
      const x = f.x + ((goal.x - f.x) / d) * len * k, z = f.z + ((goal.z - f.z) / d) * len * k, ww = where(x, z);
      if (frogMayGo(ww)) { to = { x, z, len: len * k }; w = ww; break; }
    }
    if (to) { f.leap = { t0: t, fx: f.x, fz: f.z, tx: to.x, tz: to.z, len: to.len, dur: 0.2 + to.len * 0.03, fromSwim: f.swim, toSwim: w === "water" ? 1 : 0 }; f.waiting = false; }
    else { f.waiting = true; f.restUntil = t + 0.4; }
  } else if (!f.leap && d <= 1.2) f.waiting = false;

  const CROUCH = 0.12;
  let x = f.x, z = f.z, lift = 0, squash = 1, pitch = 0, swim = f.swim, moving = false, plop = false, yaw = Math.atan2(toMe.x, toMe.z);
  if (f.leap) {
    const P = f.leap, u = t - P.t0, both = Math.min(P.fromSwim, P.toSwim);
    yaw = Math.atan2(-(P.tx - P.fx + 1e-9), -(P.tz - P.fz));
    moving = true;
    if (u < CROUCH * (1 - both)) { const k = u / CROUCH; squash = 1 - 0.3 * k; pitch = 0.2 * k; } // gathers itself (a swimmer just kicks)
    else {
      const m = Math.min(1, (u - CROUCH * (1 - both)) / P.dur);
      x = P.fx + (P.tx - P.fx) * m; z = P.fz + (P.tz - P.fz) * m;
      swim = P.fromSwim + (P.toSwim - P.fromSwim) * m;
      lift = Math.sin(Math.PI * m) * (0.5 + 0.12 * P.len) * c.size * (1 - both); // a swimmer's stroke stays in the water
      squash = both ? 0.9 + 0.1 * Math.cos(Math.PI * 2 * m) : 1.15 - 0.15 * m;
      pitch = both ? 0 : -0.35 * Math.cos(Math.PI * m);
      if (m >= 1) {
        f.x = P.tx; f.z = P.tz; f.swim = P.toSwim; f.leap = null;
        f.restUntil = t + (d > 10 ? 0.05 : 0.3 + 0.4 * unit(hash2(seed, Math.floor(t * 10), 173))); // a frog sits between leaps
        if (P.toSwim && !P.fromSwim) plop = true;
      }
    }
  } else if (f.swim) { squash = 1 + 0.04 * Math.sin(t * 3 + c.seed * 97); }
  else squash = 1 + 0.06 * Math.sin(t * 3 + c.seed * 97);
  // In the water it floats low, eyes and back above the surface.
  const pose = { x, z, lift: lift - 0.22 * c.size * swim, yaw, squash, flap: 0, pitch, moving, flying: false, swim };

  let song = false;
  if (t >= f.songAt) {
    f.songAt = t + L.croak[0] + (L.croak[1] - L.croak[0]) * unit(hash2(seed, ++f.leg, 177));
    song = !f.leap && f.youOk;
  }
  const behind = Math.hypot(f.x - me.x, f.z - me.z, Math.max(0, me.air));
  const done = behind > L.lag ? (f.youOk ? "lost" : "stay") : Math.hypot(f.x - c.x, f.z - c.z) > L.leash ? "home" : t - f.t0 > L.s ? "tired" : null;
  return { pose, done, song, plop };
}

// ---- A duck that paddles after you when you swim (11-30, overnight) ----
// The small creatures' last "Next, maybe": "a duck that paddles after you when you swim". Quack at a duck and it comes
// along: when you swim it falls in behind you and keeps in your wake, the way ducks go in a line; when you stop it
// paddles round to your side and bobs there, quacking now and then. Dive under and it dabbles over you, tail up. It
// keeps to the water: go ashore or up into the air and it waits at the edge, then flies home. Like the bird, the bunny
// and the frog, this phone's alone: nothing stored or sent.

/** s, leash, lag, near: as FOLLOW; wake: how far behind you it keeps while you swim (m); paddle: its own speed (m/s),
 * on top of keeping up with you, up to top; quack: seconds between quacks. */
export const PADDLE_ALONG = { s: 80, leash: 260, lag: 45, near: [3, 6], wake: [3.5, 6], paddle: 3, top: 18, quack: [6, 12] };

/** It starts following from where it is (from: { x, z }), t on this phone's clock. */
export function paddleAlongStart(c, from, t) {
  return { t0: t, x: from.x, z: from.z, songAt: t + 2.5, leg: 0, legAt: null, bearing: 0, side: 0, waiting: false, vx: 0, vz: 0, px: null, pz: null, paddling: false, under: false };
}

/**
 * One step of a duck following. f: from paddleAlongStart (changed in place); me: { x, z, speed, onWater (you're at a
 * river's or lake's surface, or in it), under (dived under it) }; wet(x, z): a river or lake there; dt, t: seconds,
 * this phone's clock. Returns { pose (idleAt's shape), done: null | "tired" | "home" | "lost" | "shore", song (a quack,
 * now and then), dabble (you've just dived under, and it dabbles over you) }. "shore": you left the water (ashore, or
 * up into the air) and stayed away.
 */
export function paddleAlongStep(c, f, me, wet, dt, t) {
  const P = PADDLE_ALONG, seed = Math.floor(c.seed * 1e6);
  const leg = Math.floor((t - f.t0) / 8);
  const g = hash2(seed, leg, 191);
  const toMe = { x: f.x - me.x, z: f.z - me.z };
  // Which way you're going, smoothed (you have no heading here, only where you were a frame ago).
  if (f.px !== null && dt > 0) {
    const k = Math.min(1, dt * 2.5);
    f.vx += ((me.x - f.px) / dt - f.vx) * k; f.vz += ((me.z - f.pz) / dt - f.vz) * k;
  }
  f.px = me.x; f.pz = me.z;
  const v = Math.hypot(f.vx, f.vz), swimming = me.onWater && v > 1.2;
  if (f.legAt !== leg) { f.legAt = leg; f.bearing = Math.atan2(toMe.z, toMe.x) + (unit(g) - 0.5) * 1.4; f.side = (unit(g, 3) - 0.5) * 2.4; }
  let goal;
  if (swimming) { // in your wake: behind you, a little to one side
    const ux = f.vx / v, uz = f.vz / v, back = P.wake[0] + (P.wake[1] - P.wake[0]) * unit(g, 9);
    goal = { x: me.x - ux * back - uz * f.side, z: me.z - uz * back + ux * f.side };
    f.bearing = Math.atan2(goal.z - me.z, goal.x - me.x); // so when you stop it stays on that side
  } else {
    const r = P.near[0] + (P.near[1] - P.near[0]) * unit(g, 9);
    goal = { x: me.x + Math.cos(f.bearing) * r, z: me.z + Math.sin(f.bearing) * r };
  }
  const d = Math.hypot(goal.x - f.x, goal.z - f.z);

  let moved = 0;
  if (d > (f.paddling ? 0.4 : 1.2)) { // once it's paddling it comes all the way in
    const sp = Math.min(P.top, P.paddle + 1.1 * me.speed) * Math.min(1, 0.4 + d / 6);
    const step = Math.min(d, sp * dt), nx = f.x + ((goal.x - f.x) / d) * step, nz = f.z + ((goal.z - f.z) / d) * step;
    if (wet(nx, nz)) { f.x = nx; f.z = nz; moved = step; f.waiting = false; } else f.waiting = true; // at the water's edge, it stops
  } else f.waiting = false;
  f.paddling = moved > 0;

  let dabble = false;
  if (me.under && !f.under) dabble = true;
  f.under = !!me.under;
  const ph = c.seed * 97;
  const yaw = moved > 0 ? Math.atan2(-(goal.x - f.x + 1e-9), -(goal.z - f.z)) : Math.atan2(toMe.x, toMe.z) + 0.4 * Math.sin(t * 0.5 + ph);
  // Paddling: a bob with each stroke, its head going with it. Still: it floats, and dabbles now and then; over you
  // while you're under, it dabbles and dabbles, looking for you.
  const dab = f.under ? Math.max(0, Math.sin(t * 1.6 + ph)) ** 2 : Math.max(0, Math.sin(t * 0.9 + ph * 1.3)) ** 10;
  const pose = moved > 0
    ? { x: f.x, z: f.z, lift: 0.05 * (1 + Math.sin(t * 7 + ph)), yaw, squash: 1, flap: 0, pitch: 0.05 * Math.sin(t * 7 + ph), moving: true, flying: false }
    : { x: f.x, z: f.z, lift: 0.05 * (1 + Math.sin(t * 1.5 + ph)), yaw, squash: 1, flap: 0, pitch: 1.1 * dab, moving: false, flying: false };

  let song = false;
  if (t >= f.songAt) {
    f.songAt = t + P.quack[0] + (P.quack[1] - P.quack[0]) * unit(hash2(seed, ++f.leg, 197));
    song = me.onWater || f.waiting; // it quacks after you from the edge, too
  }
  const behind = Math.hypot(f.x - me.x, f.z - me.z);
  const done = behind > P.lag ? (me.onWater ? "lost" : "shore") : Math.hypot(f.x - c.x, f.z - c.z) > P.leash ? "home" : t - f.t0 > P.s ? "tired" : null;
  return { pose, done, song, dabble };
}

// ---- Ducklings behind their mother, in the breeding season (12-01, overnight) ----
// The small creatures' "Next, maybe": "ducklings in a line behind a mother duck in spring". When it's the season where
// a duck lives, about half the mothers have a brood: three to eight ducklings that paddle in a line behind her, along
// the way she went, the way real ducklings do. The season comes from the latitude and the real date (the shared clock),
// so everyone sees the same broods: northern lakes in late spring and early summer, southern ones half a year on, and
// in the tropics, where ducks breed with the rains, each mother on her own time of year. Through the season the
// ducklings grow, and a brood thins a little. A mother with a brood keeps to it: she doesn't fly off when rushed, and
// doesn't come along with you. The line is drawn from her trail (critters.js keeps it), so it follows wherever she goes.

/** start: the day of the year the first broods hatch at the equator's edge, later by perLat days a degree poleward;
 * days: how long there are ducklings about; mothers: the share of ducks with a brood in season; tropics: within this
 * many degrees of the equator, each mother has her own season; n: ducklings in a brood, early on; size: a duckling's
 * size as a share of its mother's, from hatching to the season's end; gap: metres between ducklings, as a share of the
 * mother's size; lead: the first one's distance behind her middle, likewise. */
export const BROOD = { start: 75, perLat: 0.9, days: 80, mothers: 0.5, tropics: 23, n: [3, 8], size: [0.36, 0.56], gap: 0.5, lead: 0.72 };
export const DUCKLING_TRIANGLES = 20;
const DAY = 86400, YEAR = 365.2422 * DAY;

/**
 * How far into its brood's season a duck is: { u (0 hatching .. 1 the season's end), year (which season, for
 * choosing mothers) } or null out of season. lat: where it lives; unix: seconds (the shared clock); seed: the duck's
 * (only the tropics use it).
 */
export function broodSeason(lat, unix, seed = 0) {
  const a = Math.abs(lat);
  const start = a < BROOD.tropics ? unit(hash2(Math.floor(seed * 1e6), 0, 211)) * 365.2422 : BROOD.start + BROOD.perLat * a + (lat < 0 ? 182.6 : 0);
  const d = (unix - start * DAY) / YEAR, year = Math.floor(d), u = ((d - year) * 365.2422) / BROOD.days;
  return u < 1 ? { u, year } : null;
}

/** Duckling colours by the mother's kind: [body hsl, accent (face and belly) hsl]. Most are brown and yellow. */
const DUCKLING_LOOKS = {
  "little grebe": [[0.0, 0.0, 0.16], [0.03, 0.55, 0.62]],
  eider: [[0.07, 0.25, 0.24], [0.08, 0.12, 0.55]],
  goldeneye: [[0.07, 0.18, 0.2], [0.0, 0.0, 0.9]],
  "whistling duck": [[0.08, 0.3, 0.2], [0.13, 0.6, 0.72]],
};
const DUCKLING_DEFAULT = [[0.11, 0.5, 0.45], [0.14, 0.9, 0.66]];

/**
 * A duck's brood now, or null: { n, size (a duckling's, m), body, accent }. c: a duck from critterHomes; lat: where;
 * unix: the shared clock. The same on every phone.
 */
export function broodOf(c, lat, unix) {
  if (c.kind !== "duck") return null;
  const s = broodSeason(lat, unix, c.seed);
  if (!s) return null;
  const g = hash2(Math.floor(c.seed * 1e6), s.year, 223);
  if (Math.abs(lat) >= BROOD.tropics && unit(g) >= BROOD.mothers) return null; // in the tropics, every mother in her season
  const n0 = BROOD.n[0] + Math.floor(unit(g, 5) * (BROOD.n[1] - BROOD.n[0] + 1));
  const n = Math.max(2, Math.round(n0 * (1 - 0.35 * s.u))); // a brood thins a little through the season
  const [body, accent] = DUCKLING_LOOKS[c.name] ?? DUCKLING_DEFAULT;
  return { n, size: c.size * (BROOD.size[0] + (BROOD.size[1] - BROOD.size[0]) * s.u), body, accent };
}

/**
 * Points along a trail, each `gaps[i]` metres further back: [{ x, z, yaw }] (yaw: facing along the trail toward the
 * mother, 0 = facing -z). trail: [{ x, z }], newest (the mother) first. Past the trail's end the line runs straight on
 * back the way it was going, or, with no trail at all, straight behind the mother's yaw.
 */
export function lineBehind(trail, yaw, gaps) {
  const out = [];
  let i = 0, along = 0, want = 0; // along: distance from trail[0] to trail[i]
  for (const gap of gaps) {
    want += gap;
    while (i + 1 < trail.length && along + Math.hypot(trail[i + 1].x - trail[i].x, trail[i + 1].z - trail[i].z) < want) {
      along += Math.hypot(trail[i + 1].x - trail[i].x, trail[i + 1].z - trail[i].z);
      i++;
    }
    const a = trail[i];
    let dx, dz, k; // the direction back from a, and how far along it
    if (i + 1 < trail.length) {
      const b = trail[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      dx = (b.x - a.x) / L; dz = (b.z - a.z) / L; k = want - along;
    } else {
      const p = i > 0 ? trail[i - 1] : null, L = p ? Math.hypot(a.x - p.x, a.z - p.z) : 0;
      if (L > 1e-6) { dx = (a.x - p.x) / L; dz = (a.z - p.z) / L; } else { dx = Math.sin(yaw); dz = Math.cos(yaw); }
      k = want - along;
    }
    out.push({ x: a.x + dx * k, z: a.z + dz * k, yaw: Math.atan2(dx, dz) });
  }
  return out;
}

/**
 * Where each duckling is: [{ x, z, yaw, lift, pitch }]. mother: { x, z, yaw, size }; trail: as lineBehind (her
 * trail, newest first); brood: from broodOf; t: seconds; huddle: 0 .. 1 (1: bunched up close behind her, as when
 * something big rushes near). Each paddles a little from side to side and bobs, and now and then one dabbles.
 */
export function ducklingsAt(mother, trail, brood, t, huddle = 0) {
  const gap = mother.size * BROOD.gap * (1 - 0.45 * huddle), lead = mother.size * BROOD.lead * (1 - 0.3 * huddle);
  const gaps = Array.from({ length: brood.n }, (_, i) => (i === 0 ? lead : gap));
  return lineBehind(trail.length ? trail : [mother], mother.yaw, gaps).map((p, i) => {
    const ph = i * 1.7 + mother.size * 13, sway = 0.12 * mother.size * Math.sin(t * 1.3 + ph) * (1 - 0.6 * huddle);
    const sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw); // to its side
    const dab = Math.max(0, Math.sin(t * 0.7 + ph * 2.1)) ** 16;
    return { x: p.x + sx * sway, z: p.z + sz * sway, yaw: p.yaw + 0.25 * Math.sin(t * 1.3 + ph + 1), lift: 0.03 * (1 + Math.sin(t * 5 + ph)), pitch: 1.0 * dab };
  });
}

// ---- A mother duck leads her brood away from you (12-09, overnight) ----
// The ducklings' "Next, maybe": "a mother duck who leads her brood away from you across the water (now they only bunch
// up)". Come near a mother with her ducklings (or rush at them) and she doesn't fly: she paddles off away from you, quick
// and steady, keeping to the water and turning along the shore where it blocks her, and her ducklings follow in a tight
// line along her wake (the line is drawn from her trail, so it goes wherever she goes). Once you're well off and have
// stayed off a few seconds, she brings them back the way they came, to her day. Quack at her first and she trusts you
// (she only keeps between you and them, as before). Like a startle, this phone's alone: nothing stored or sent.

/** near: how close (m) you may come before she leads them off; rush, rushSpeed: or rush within this far, this fast;
 * air: higher than this over the ground (m), you're not a worry; speed: how fast she paddles (m/s), up to top when
 * you rush; far: she keeps going until you're this far off; go: and at least this far from where she began; leash: never
 * further than this from home; settle: seconds you stay off before she brings them back; back: her speed home (m/s);
 * ahead: how far ahead (m) she looks for water; turns: the turns (radians) she tries, either way, when it's blocked. */
export const LEAD_AWAY = { near: 11, rush: 18, rushSpeed: 6, air: 30, speed: 2.8, top: 4.5, far: 30, go: 12, leash: 70, settle: 5, back: 1.8, ahead: 3, turns: [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5] };

/** Whether you're near enough (or rushing at her) for a mother to lead her brood away: d (m, flat), speed (m/s), air
 * (m over the ground). */
export function leadAwayWanted(d, speed, air) {
  const L = LEAD_AWAY;
  return air < L.air && (d < L.near || (d < L.rush && speed > L.rushSpeed));
}

/** She sets off from where she is (from: { x, z, yaw }), t on this phone's clock. */
export function leadAwayStart(c, from, t) {
  return { t0: t, x: from.x, z: from.z, yaw: from.yaw ?? 0, heading: null, path: [{ x: from.x, z: from.z }], gone: 0, off: 0, phase: "lead", stuck: false, side: 0 };
}

/**
 * One step of a mother leading her brood away. L: from leadAwayStart (changed in place); me: { x, z, speed, air, calm
 * (she trusts you now: quacked at) };
 * wet(x, z): water she may paddle on; idle: where her day has her now ({ x, z }, idleAt); dt, t: seconds. Returns
 * { pose (idleAt's shape), done: null | "home" }. Phases: "lead" (paddling off), "wait" (floating, watching you),
 * "back" (bringing them home along the way they came). Come near again and she leads them off again.
 */
export function leadAwayStep(c, L, me, wet, idle, dt, t) {
  const P = LEAD_AWAY, ph = c.seed * 97;
  const dx = L.x - me.x, dz = L.z - me.z, d = Math.hypot(dx, dz);
  if (L.phase !== "lead" && !me.calm && leadAwayWanted(d, me.speed, me.air)) { L.phase = "lead"; L.off = 0; }
  let moved = 0, yaw = L.yaw;
  const toward = (gx, gz, sp) => { // paddle toward a point, at most sp m/s; returns metres moved
    const D = Math.hypot(gx - L.x, gz - L.z);
    if (D < 1e-6) return 0;
    const step = Math.min(D, sp * dt);
    yaw = Math.atan2(-(gx - L.x), -(gz - L.z));
    L.x += ((gx - L.x) / D) * step; L.z += ((gz - L.z) / D) * step;
    return step;
  };
  if (L.phase === "lead") {
    if (d > P.far && (L.gone > P.go || L.stuck)) L.phase = "wait";
    else {
      // Away from you, turning toward it smoothly; where the water ends ahead (or the leash would be passed), the
      // smallest turn either way that stays on the water, the way she turned last first.
      const want = d > 1e-3 ? Math.atan2(dx, dz) : Math.atan2(-Math.sin(L.yaw), -Math.cos(L.yaw));
      const from = L.heading ?? want;
      const diff = Math.atan2(Math.sin(want - from), Math.cos(want - from));
      const aim = from + Math.max(-2.5 * dt, Math.min(2.5 * dt, diff));
      const homeD = Math.hypot(L.x - c.x, L.z - c.z);
      const ok = (a) => {
        const ax = L.x + Math.sin(a) * P.ahead, az = L.z + Math.cos(a) * P.ahead;
        return wet(ax, az) && (Math.hypot(ax - c.x, az - c.z) < P.leash || Math.hypot(ax - c.x, az - c.z) < homeD);
      };
      let go = null;
      for (const turn of P.turns) {
        for (const s of turn ? [L.side || 1, -(L.side || 1)] : [1]) {
          const a = aim + s * turn;
          if (ok(a)) { go = a; if (turn) L.side = s; break; }
        }
        if (go !== null) break;
      }
      L.stuck = go === null;
      if (go !== null) {
        L.heading = go;
        const sp = Math.min(P.top, P.speed + 0.25 * me.speed);
        const nx = L.x + Math.sin(go) * sp * dt, nz = L.z + Math.cos(go) * sp * dt;
        if (wet(nx, nz)) { moved = Math.hypot(nx - L.x, nz - L.z); L.x = nx; L.z = nz; L.gone += moved; yaw = Math.atan2(-Math.sin(go), -Math.cos(go)); }
      }
      if (!moved) yaw = Math.atan2(dx, dz); // cornered: she faces you, over them
    }
  }
  if (L.phase === "wait") {
    yaw = Math.atan2(dx, dz); // watching you (0 = facing -z, so she faces along -(her place - you))
    L.off += dt;
    if (L.off > P.settle) L.phase = "back";
  } else if (L.phase === "back") {
    // Home the way she came: back along her path, then on to where her day has got to.
    while (L.path.length && Math.hypot(L.path[L.path.length - 1].x - L.x, L.path[L.path.length - 1].z - L.z) < 0.3) L.path.pop();
    const g = L.path.length ? L.path[L.path.length - 1] : idle;
    moved = toward(g.x, g.z, P.back);
    if (!L.path.length && Math.hypot(idle.x - L.x, idle.z - L.z) < 0.12) {
      L.yaw = yaw;
      return { pose: { ...idleAt(c, t), x: L.x, z: L.z }, done: "home" }; // within a hand of her day, which takes over
    }
  }
  if (L.phase === "lead" && moved) { // keep the way back, a point a metre
    const last = L.path[L.path.length - 1];
    if (Math.hypot(L.x - last.x, L.z - last.z) > 1) L.path.push({ x: L.x, z: L.z });
  }
  L.yaw = yaw;
  const pose = moved
    ? { x: L.x, z: L.z, lift: 0.05 * (1 + Math.sin(t * 7 + ph)), yaw, squash: 1, flap: 0, pitch: 0.05 * Math.sin(t * 7 + ph), moving: true, flying: false }
    : { x: L.x, z: L.z, lift: 0.05 * (1 + Math.sin(t * 1.5 + ph)), yaw, squash: 1, flap: 0, pitch: 0, moving: false, flying: false };
  return { pose, done: null };
}

// ---- Frog spawn and tadpoles in the shallows (12-02, overnight) ----
// The ducklings' "Next, maybe": "frog spawn and tadpoles in the shallows in spring". In the season, by about two in three
// frogs that live by a river or a lake there's a clump or two of spawn floating in the shallows nearest their home: jelly
// with a black dot for each egg. After a couple of weeks the eggs hatch and a little crowd of tadpoles wriggles about the
// same spot, darting and resting, for the rest of the season; late on they have back legs. All of it from the latitude,
// the real date and the frog's seed, so everyone sees the same spawn in the same shallows.

/** start: the day of the year the first spawn is laid at the equator's edge, plus perLat days a degree poleward (early
 * March at 52 deg N, late March at 60); days: how long there's spawn or tadpoles; eggs: days the spawn floats before it's
 * gone; hatch: the day the first tadpoles wriggle out; legs: the day back legs show; chance: the share of frogs by the
 * water with spawn; tropics: within this many degrees, each frog's own time of year (with the rains); clumps, n: clumps
 * of spawn and tadpoles at a spot; size: a tadpole's length (m, dream-sized) from hatching to the end; ring: how far (m)
 * they roam from their spot; scatter: how near (m) a rush sends them darting; still: seconds you keep still nearby
 * before they come to you. */
// days: the whole season, to the last froglet gone (12-03: froglets climb out from day `froglet`; tadpoles end at `tads`).
export const SPAWN = { start: -70, perLat: 2.6, days: 128, tads: 110, froglet: 92, eggs: 18, hatch: 12, legs: 70, chance: 0.65, tropics: 23, clumps: [1, 3], n: [6, 14], size: [0.6, 1.05], ring: 2.6, scatter: 9, still: 3 };
export const SPAWN_TRIANGLES = 22, TADPOLE_TRIANGLES = 12, FROGLET_TRIANGLES = 21;
// Froglets on the bank (12-03): how many (of the brood's starting tadpoles), when each climbs out (spread over `out`
// days from SPAWN.froglet), how long it stays by the water before it's off inland (days), how far up the bank it gets
// (m a day, at most `far`), its size (dream-sized: a thumbnail of a frog drawn half a metre long), how often it hops (s).
export const FROGLET = { share: 0.6, n: [3, 8], out: 20, stay: [8, 15], perDay: 0.7, far: 11, side: 4, size: 0.72, hop: [3.5, 8], hopS: 0.38, ring: 1.1, plopS: 0.6, underS: 5, backS: 3.5 };

/** How far into its season a frog's spawn is: { day (0 laid .. SPAWN.days), year } or null out of season. */
export function spawnSeason(lat, unix, seed = 0) {
  const a = Math.abs(lat);
  const start = a < SPAWN.tropics ? unit(hash2(Math.floor(seed * 1e6), 0, 233)) * 365.2422 : SPAWN.start + SPAWN.perLat * a + (lat < 0 ? 182.6 : 0);
  const d = (unix - start * DAY) / YEAR, year = Math.floor(d), day = (d - year) * 365.2422;
  return day < SPAWN.days ? { day, year } : null;
}

/**
 * A frog's spawn now, or null: { clumps (of spawn still floating, 0 once hatched), egg (0 laid .. 1 hatching: the dots
 * turn to commas), n (tadpoles, 0 before they hatch), size (a tadpole's, m), legs (back legs showing), name ("frog spawn"
 * or "tadpoles"), toad }. c: a frog from critterHomes that lives by the water; lat; unix: the shared clock.
 */
export function spawnOf(c, lat, unix) {
  if (c.kind !== "frog" || !c.byWater) return null;
  const s = spawnSeason(lat, unix, c.seed);
  if (!s) return null;
  const g = hash2(Math.floor(c.seed * 1e6), s.year, 239);
  if (unit(g) >= SPAWN.chance) return null;
  const k = SPAWN.clumps[0] + Math.floor(unit(g, 5) * (SPAWN.clumps[1] - SPAWN.clumps[0] + 1));
  const clumps = s.day < SPAWN.eggs ? k : 0, hatched = s.day >= SPAWN.hatch && s.day < SPAWN.tads;
  const u = hatched ? (s.day - SPAWN.hatch) / (SPAWN.tads - SPAWN.hatch) : 0;
  const n0 = SPAWN.n[0] + Math.floor(unit(g, 9) * (SPAWN.n[1] - SPAWN.n[0] + 1));
  const n = hatched ? Math.max(3, Math.round(n0 * (1 - 0.4 * u))) : 0; // fewer as the season goes (herons, fish, froglets leaving)
  const toad = c.name === "toad", froglets = frogletsOut(c.seed, s.year, n0, s.day);
  const name = froglets.length ? (toad ? "toadlets" : "froglets") : n ? "tadpoles" : clumps ? "frog spawn" : null;
  if (!name) return null; // between the last tadpole and the first froglet, or after the last froglet: nothing to see
  return { clumps, egg: Math.min(1, s.day / SPAWN.hatch), n, size: SPAWN.size[0] + (SPAWN.size[1] - SPAWN.size[0]) * u, legs: s.day >= SPAWN.legs, name, toad, day: s.day, froglets };
}

/**
 * The froglets out on the bank on a day of the season: [{ i, age (days since it climbed out) }]. Each climbs out on its
 * own day (from SPAWN.froglet, over FROGLET.out days) and stays by the water a week or two before it's off inland.
 * seed: the frog's; year: the season's; n0: the brood's starting tadpoles.
 */
export function frogletsOut(seed, year, n0, day) {
  const S = Math.floor(seed * 1e6), k = Math.max(FROGLET.n[0], Math.min(FROGLET.n[1], Math.round(n0 * FROGLET.share))), out = [];
  for (let i = 0; i < k; i++) {
    const g = hash2(S, year * 31 + i, 269), from = SPAWN.froglet + unit(g) * FROGLET.out, stay = FROGLET.stay[0] + unit(g, 7) * (FROGLET.stay[1] - FROGLET.stay[0]);
    if (day >= from && day < from + stay) out.push({ i, age: day - from });
  }
  return out;
}

/**
 * Where each froglet is: [{ x, z, yaw, lift, hopping, base: { x, z } }]. site: the shallows (where the spawn was); home:
 * the frog's home (dry ground by the water), which way is up the bank; list: from frogletsOut; t: seconds; wet(x, z):
 * true on a river or lake, so a froglet's place is walked up the bank until it's dry. Each sits on the bank a little
 * further from the water the older it is, spread along the shore, and hops now and then to a new spot near its place.
 */
export function frogletsAt(site, home, list, seed, t, wet = () => false) {
  const S = Math.floor(seed * 1e6), L = Math.hypot(home.x - site.x, home.z - site.z) || 1;
  const ux = (home.x - site.x) / L, uz = (home.z - site.z) / L, out = [];
  for (const { i, age } of list) {
    const g = hash2(S, i, 271), side = (unit(g) * 2 - 1) * FROGLET.side;
    let d = 1.5 + Math.min(FROGLET.far, age * FROGLET.perDay);
    const bx = site.x - uz * side, bz = site.z + ux * side;
    while (d < 40 && wet(bx + ux * d, bz + uz * d)) d += 1; // up onto dry ground
    const base = { x: bx + ux * d, z: bz + uz * d };
    const per = FROGLET.hop[0] + unit(g, 5) * (FROGLET.hop[1] - FROGLET.hop[0]), ph = unit(g, 9) * per;
    const k = Math.floor((t + ph) / per), u = frac((t + ph) / per) * per; // u: seconds into this hop's cycle
    const at = (j) => { const h = hash2(S, i * 7919 + j, 277), a = unit(h) * Math.PI * 2, r = FROGLET.ring * Math.sqrt(unit(h, 11)); return { x: Math.cos(a) * r, z: Math.sin(a) * r }; };
    const a = at(k), b = at(k + 1), hp = Math.min(1, u / FROGLET.hopS), m = smooth(hp), hopping = hp < 1;
    const yaw = Math.hypot(b.x - a.x, b.z - a.z) > 0.05 ? Math.atan2(-(b.x - a.x), -(b.z - a.z)) : Math.atan2(-ux, -uz);
    out.push({ x: base.x + a.x + (b.x - a.x) * m, z: base.z + a.z + (b.z - a.z) * m, yaw, lift: hopping ? Math.sin(Math.PI * hp) * 0.5 : 0, hopping, base });
  }
  return out;
}

/**
 * A froglet's pose after a rush sent it plopping back into the water: { x, z, under (0 on the bank .. 1 hidden under
 * the water), lift } or null once it's back on the bank. from: where it sat; site: the shallows; s: seconds since.
 */
export function plopAt(from, site, s) {
  const { plopS, underS, backS } = FROGLET;
  if (s < 0 || s >= plopS + underS + backS) return null;
  if (s < plopS) { const u = s / plopS, m = smooth(u); return { x: from.x + (site.x - from.x) * m, z: from.z + (site.z - from.z) * m, under: u > 0.85 ? 1 : 0, lift: Math.sin(Math.PI * u) * 1.2 }; }
  if (s < plopS + underS) return { x: site.x, z: site.z, under: 1, lift: 0 };
  const u = (s - plopS - underS) / backS, m = smooth(u); // climbs back out, slowly
  return { x: site.x + (from.x - site.x) * m, z: site.z + (from.z - site.z) * m, under: u < 0.15 ? 1 : 0, lift: Math.abs(Math.sin(Math.PI * u * 4)) * 0.35 };
}

// ---- A froglet that hops along after you a little way (12-18, overnight) ----
// The small creatures' "Next, maybe": "a froglet that hops along after you a little way, like its parents". When the
// froglets have come to sit by you (you kept still, or looked at them) and you then move off gently, the boldest of
// them, the one nearest you, hops after you. It leaps the way a grown frog does (leapAlongStep), only smaller and
// slower, so it keeps up only if you go slowly (a crouch, Shift, is about right); it keeps to fresh water and its banks;
// and soon it hops back to its place on the bank with the others. This phone's alone: nothing stored or sent.

/** As LEAP_ALONG, for a froglet: shorter leaps (m) that lengthen less with your speed (gain), a shorter way from its
 * place (leash, m) and behind you (lag, m), sooner tired (s); pull: how far the froglets must have come to you before one
 * follows (0..1); go: how fast you move off for it to come (m/s; a rush sends them all into the water instead); again:
 * seconds before another from the same bank comes along. */
export const FROGLET_ALONG = { s: 45, leash: 90, lag: 25, near: [1.6, 3.2], leap: [1.2, 4.5], gain: 0.6, croak: [5, 10], bank: 36, pull: 0.5, go: [0.8, 6], again: 30 };

/** Whether one of the froglets round you starts hopping after you: they've come to you (pull), you're moving off gently,
 * on the ground, and nothing else is following you. */
export function frogletGoesAlong(pull, speed, air, busy) {
  const G = FROGLET_ALONG;
  return !busy && pull > G.pull && speed > G.go[0] && speed < G.go[1] && air < 4;
}

/** Which froglet comes: the nearest to you on the bank (froglets: [{ x, z, under }]), or -1 if none is out. */
export function boldestFroglet(froglets, me) {
  let best = -1, bd = Infinity;
  froglets.forEach((f, i) => { const d = Math.hypot(f.x - me.x, f.z - me.z); if (!f.under && d < bd) { bd = d; best = i; } });
  return best;
}

/** A froglet starts following from where it sits (from: { x, z }), its place on the bank (home: { x, z }). Returns the
 * state for frogletAlongStep, with c: the little frog it leaps as (seed from the brood's and its own number). */
export function frogletAlongStart(seed, i, from, home, t, inWater = false) {
  const c = { seed: frac(seed * 7.31 + i * 0.137 + 0.5), size: FROGLET.size, x: home.x, z: home.z };
  return { ...leapAlongStart(c, from, t, inWater), c, i };
}

/** One step of a froglet following: as leapAlongStep, with the froglet's own numbers. */
export const frogletAlongStep = (f, me, where, dt, t) => leapAlongStep(f.c, f, me, where, dt, t, FROGLET_ALONG);

/** Back to its place on the bank after following you: { x, z, lift, yaw, hopping } at u (0 .. 1) of the way, a hop every
 * 2.5 m or so. */
export function hopBackAt(from, to, u) {
  const k = smooth(Math.max(0, Math.min(1, u))), D = Math.hypot(to.x - from.x, to.z - from.z), hp = (k * Math.max(1, Math.round(D / 2.5))) % 1;
  return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, lift: u < 1 ? Math.sin(Math.PI * hp) * 0.5 : 0, yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), hopping: u < 1 };
}

/**
 * The shallows nearest a point: { x, z } a little way into the nearest river or lake within reach (m), or null.
 * wet(x, z): true on a river or lake. Looks along 16 bearings, a metre and a half at a time.
 */
export function shallowsNear(x, z, wet, reach = 36) {
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    for (let d = 0; d <= reach && (!best || d < best.d); d += 1.5) {
      if (!wet(x + dx * d, z + dz * d)) continue;
      best = { d, dx, dz };
      break;
    }
  }
  if (!best) return null;
  const inner = best.d + 1.5; // a step in from the edge, if it's still water there
  const k = wet(x + best.dx * inner, z + best.dz * inner) ? inner : best.d;
  return { x: x + best.dx * k, z: z + best.dz * k };
}

/** Where each clump of spawn floats, round its spot: [{ x, z, yaw }]. The same on every phone. */
export function clumpsAt(site, k, seed) {
  return Array.from({ length: k }, (_, i) => {
    const g = hash2(Math.floor(seed * 1e6), i, 241), a = unit(g) * Math.PI * 2, r = i === 0 ? 0 : 0.9 + 0.5 * unit(g, 7);
    return { x: site.x + Math.cos(a) * r, z: site.z + Math.sin(a) * r, yaw: unit(g, 13) * Math.PI * 2 };
  });
}

/**
 * Where each tadpole is: [{ x, z, yaw, wag (radians, the whole body wriggling), darting }]. centre: { x, z } (their spot,
 * or near you when they come to you); ring: how far they roam (m); n; seed; t: seconds. Each darts to a new place round
 * the centre, then rests a moment, tail going, on its own rhythm.
 */
export function tadpolesAt(centre, ring, n, seed, t) {
  const S = Math.floor(seed * 1e6), out = [];
  for (let i = 0; i < n; i++) {
    const per = 1.6 + unit(hash2(S, i, 251)) * 1.8, ph = unit(hash2(S, i, 257)) * per;
    const k = Math.floor((t + ph) / per), u = frac((t + ph) / per);
    const at = (j) => { const g = hash2(S, i * 7919 + j, 263), a = unit(g) * Math.PI * 2, r = ring * Math.sqrt(unit(g, 11)); return { x: Math.cos(a) * r, z: Math.sin(a) * r }; };
    const a = at(k), b = at(k + 1), dart = Math.min(1, u / 0.3), m = smooth(dart);
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); // facing where it darts (0 = facing -z)
    const darting = dart < 1;
    out.push({ x: centre.x + a.x + (b.x - a.x) * m, z: centre.z + a.z + (b.z - a.z) * m, yaw, wag: (darting ? 0.55 : 0.2) * Math.sin(t * (darting ? 26 : 9) + i * 2.1), darting });
  }
  return out;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { NIGHT_WATER, MOONLIGHT, NIGHT_SKY, SHADOW, phaseLight, moonOnWater, moonOnLand, moonTint, cloudLight, moonLandLine, moonThrough, moonHidden, moonWay, moonLine, moonFromOrbit, moonGlobeLine } from "../web/js/moonlight.js";

const night = { y: 0.6, lit: 1, sunAlt: -30, cover: 0 };

test("the Moon's road: a full Moon in a clear dark sky gives all of it; none by day, below the horizon, new, overcast or behind a hill", () => {
  assert.ok(Math.abs(moonOnWater(night).road - 1) < 1e-9);
  for (const off of [{ sunAlt: 5 }, { sunAlt: -2 }, { y: -0.1 }, { lit: 0 }, { cover: 0.9 }, { hidden: 1 }]) assert.deepEqual(moonOnWater({ ...night, ...off }), { road: 0, night: 0 }, JSON.stringify(off));
  const part = moonOnWater({ ...night, cover: 0.6 }).road;
  assert.ok(part > 0 && part < 1);
});

test("a half Moon gives well under half a full one's light, and more is always brighter", () => {
  assert.ok(phaseLight(0.5) < 0.4 && phaseLight(0.5) > 0.2);
  for (let k = 1; k <= 20; k++) assert.ok(phaseLight(k / 20) > phaseLight((k - 1) / 20));
  assert.equal(phaseLight(1.2), 1);
  assert.equal(phaseLight(-1), 0);
});

test("a low Moon lays as bright a road but lights the whole water less than a high one", () => {
  const low = moonOnWater({ ...night, y: 0.1 }), high = moonOnWater(night);
  assert.ok(Math.abs(low.road - high.road) < 1e-9);
  assert.ok(low.night < 0.2 * high.night);
  assert.ok(NIGHT_WATER.dark < NIGHT_WATER.moon && NIGHT_WATER.moon < 0.3); // darker than the 12-20 night either way
});

test("the clouds it comes through lie toward the Moon, further off the lower it is, and never past 20 km", () => {
  assert.deepEqual(moonThrough({ x: 0, y: 1, z: 0 }), { x: 0, z: 0 });
  const mid = moonThrough({ x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 });
  assert.ok(Math.abs(mid.x - 2000) < 1e-6 && mid.z === 0);
  const low = moonThrough({ x: 0, y: 0.01, z: -1 });
  assert.ok(low.z === -20000 && Math.abs(low.x) < 1e-9);
});

test("a ridge hides a low Moon behind it, not a high one, nor one the other way", () => {
  const ridge = (x) => (x > 2000 && x < 5000 ? 1500 : 0), at = { x: 0, y: 2, z: 0 };
  const dir = (alt, sgn = 1) => ({ x: sgn * Math.cos(alt), y: Math.sin(alt), z: 0 });
  assert.equal(moonHidden(ridge, at, dir(0.2)), 1);
  assert.equal(moonHidden(ridge, at, dir(1.2)), 0);
  assert.equal(moonHidden(ridge, at, dir(0.2, -1)), 0);
  assert.equal(moonHidden(() => 0, at, dir(0.06)), 0); // open water hides nothing
});

test("the words: which way, how full, whose road", () => {
  assert.equal(moonWay({ x: 0, z: -1 }), "north");
  assert.equal(moonWay({ x: 1, z: 1 }), "south-east");
  assert.equal(moonWay({ x: -1, z: 0 }), "west");
  const say = (lit, waxing, y = 0.5) => moonLine({ lit, waxing, dir: { x: 1, y, z: 0 }, water: "Lake Geneva", who: "Nyo" });
  assert.equal(say(0.99, true), "The full Moon is in the east, and its light lies on Lake Geneva in a road of silver that ends at Nyo.");
  assert.match(say(0.8, true), /^The Moon, nearly full, is/);
  assert.match(say(0.8, false), /^The Moon, a little past full, is/);
  assert.match(say(0.99, true, 0.1), /road of amber/); // low, it's drawn amber
  assert.match(say(0.5, true), /^The half Moon is/);
});

// ---- On the land (12-23) ----
test("moonlight on the land: strongest under a full Moon in a clear dark sky, none by day, new or set, some of it left under overcast", () => {
  const all = moonOnLand(night);
  assert.ok(Math.abs(all.land - 1) < 1e-9 && Math.abs(all.aloft - 1) < 1e-9);
  for (const off of [{ sunAlt: 5 }, { sunAlt: -2 }, { y: -0.1 }, { lit: 0 }]) assert.deepEqual(moonOnLand({ ...night, ...off }), { aloft: 0, land: 0 }, JSON.stringify(off));
  const grey = moonOnLand({ ...night, cover: 1 });
  assert.ok(grey.land > 0.1 && grey.land < 0.4 && grey.aloft === all.aloft); // the cloud tops keep all of it
});

test("the light changes hands from the Sun to the Moon without a jump, through dusk and as the Moon rises and fades", () => {
  const day = (alt) => Math.max(0, Math.min(1, (alt + 6) / 16));
  const at = (sunAlt, y, lit = 1) => cloudLight(sunAlt, day(sunAlt), moonOnLand({ y, lit, sunAlt }), y);
  const smooth = (f, from, to, n, what) => {
    for (let k = 1, was = f(from); k <= n; k++) {
      const now = f(from + ((to - from) * k) / n);
      assert.ok(Math.abs(now.level - was.level) < 0.02 && Math.abs(now.shade - was.shade) < 0.03, `${what} at ${k}`);
      if (now.moon !== was.moon) assert.ok(now.level < 0.02 && was.level < 0.02, `${what}: dark when it changes hands`);
      was = now;
    }
  };
  smooth((a) => at(a, 0.6), 20, -30, 1000, "dusk");
  smooth((y) => at(-30, y), -0.05, 0.6, 1000, "moonrise");
  smooth((l) => at(-30, 0.6, l), 0, 1, 1000, "the month");
  assert.deepEqual([at(-30, 0.6).moon, at(30, 0.6).moon, at(-30, 0.6, 0).moon], [true, false, false]);
  assert.ok(Math.abs(at(-30, 0.6, 0).level - 0.12) < 1e-9); // a moonless night is as it was
  assert.ok(at(-30, 0.6).level < 0.6 * at(30, 0.6).level); // and a full Moon is still night
});

test("no spot is darker for the Moon: a cloud's shadow never takes more than the Moon brought", () => {
  for (let c = 0; c <= 1; c += 0.05) for (let l = 0.1; l <= 1; l += 0.1) for (const y of [0.1, 0.5, 1]) {
    const m = moonOnLand({ ...night, y, lit: l, cover: c }), k = cloudLight(-30, 0, m, y);
    if (k.moon) assert.ok((NIGHT_SKY + MOONLIGHT.land * m.land * y) * (1 - SHADOW * k.shade) ** 2.2 >= NIGHT_SKY - 1e-9, `cover ${c}, lit ${l}, y ${y}`);
  }
});

test("its colour: amber low, silver high, blue on the land; and the words", () => {
  assert.deepEqual(moonTint(0), MOONLIGHT.low);
  moonTint(1).forEach((v, i) => assert.ok(Math.abs(v - MOONLIGHT.high[i]) < 1e-9));
  const [r, , b] = moonTint(1, MOONLIGHT.blue);
  assert.ok(b > 2 * r);
  const say = (y, x, cover = 0) => moonLandLine({ lit: 0.99, waxing: true, dir: { x, y, z: 0 }, cover });
  assert.equal(say(0.5, 0.87), "The full Moon is in the east, and the land lies blue and silver under it.");
  assert.equal(say(0.8, -0.6, 0.4), "The full Moon is high in the west, and the land lies blue and silver under it, with the shadows of the clouds sliding over it.");
  assert.match(say(0.1, 1), /low in the east, and the land lies dim and amber/);
  assert.match(say(0.97, 0.2), /almost overhead/);
});

const v3 = (lat, lon) => { const a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180; return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]; };
const eye = (lat, lon, r = 3) => v3(lat, lon).map((x) => x * r);

test("from orbit: a full Moon lights the night side you're over, and pools on the sea there; by day, at new Moon or with it set, nothing", () => {
  const full = { eye: eye(0, 20), moon: v3(5, 10), sun: v3(-5, 190), lit: 1 };
  const m = moonFromOrbit(full);
  assert.ok(m.light > 0.95 && m.pool);
  assert.equal(moonFromOrbit({ ...full, sea: () => false }).pool, false);
  assert.deepEqual(moonFromOrbit({ ...full, lit: 0 }), { light: 0, pool: false });
  assert.deepEqual(moonFromOrbit({ ...full, eye: eye(0, 190) }), { light: 0, pool: false }); // over the day side
  assert.deepEqual(moonFromOrbit({ ...full, moon: v3(0, 200), sun: v3(0, 180) }), { light: 0, pool: false }); // the Moon's round the other side
  assert.ok(moonFromOrbit({ ...full, lit: 0.5 }).light < 0.4);
});

test("from orbit: the pool lies where the water mirrors the Moon at you, between you and the place it's over", () => {
  let at;
  moonFromOrbit({ eye: eye(0, 0, 4), moon: v3(0, 60), sun: v3(0, 200), lit: 1, sea: (n) => { at = n; return true; } });
  assert.ok(Math.abs(at[2]) < 1e-6);
  const e = eye(0, 0, 4).map((x, i) => x - at[i]), l = Math.hypot(...e), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  assert.ok(Math.abs(dot(at, e) / l - dot(at, v3(0, 60))) < 1e-3); // in at the angle it goes out
});

test("from orbit: the words say where the Moon is overhead, and the pool only when there is one", () => {
  const line = moonGlobeLine({ lit: 0.99, waxing: false, under: { lat: 26.6, lon: -70.2 }, pool: true });
  assert.equal(line, "The full Moon stands over 27° north, 70° west, and from up here the night side lies blue under it, with its light in a silver pool on the sea.");
  assert.doesNotMatch(moonGlobeLine({ lit: 0.99, waxing: false, under: { lat: -3, lon: 0.2 }, pool: false }), /pool|0° (north|east)/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { NIGHT_WATER, phaseLight, moonOnWater, moonThrough, moonHidden, moonWay, moonLine } from "../web/js/moonlight.js";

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

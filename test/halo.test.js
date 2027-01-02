import { test } from "node:test";
import assert from "node:assert/strict";
import { RING, dogTurn, dogsOf, iceVeil, haloAt, cloudIn, haloLine } from "../web/js/halo.js";
import { weatherAt } from "../web/js/weather.js";

const T = Date.UTC(2026, 11, 24) / 1000, DEG = Math.PI / 180;
const from = (alt, az) => ({ x: Math.cos(alt * DEG) * Math.sin(az * DEG), y: Math.sin(alt * DEG), z: -Math.cos(alt * DEG) * Math.cos(az * DEG) });
const apart = (a, b) => Math.acos(a.x * b.x + a.y * b.y + a.z * b.z) / DEG;

test("the ring stands about 22 degrees out, and the dogs on it at a low Sun, further out as it climbs, none past ~61 degrees", () => {
  assert.ok(RING > 21.5 && RING < 22.2, RING);
  let last = 0;
  for (const alt of [0, 10, 20, 30, 40, 50, 60]) {
    const sun = from(alt, 200), dogs = dogsOf(sun);
    for (const d of dogs) {
      assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9 && Math.abs(d.y - sun.y) < 1e-12); // at its height
      const out = apart(d, sun);
      assert.ok(out >= RING - 1e-6 && out >= last - 1e-6, `${alt}: ${out}`);
      if (d === dogs[1]) last = out;
    }
    assert.ok(Math.abs(apart(dogs[0], sun) - apart(dogs[1], sun)) < 1e-6);
  }
  assert.equal(dogTurn(61), null);
  assert.equal(dogsOf(from(75, 10)), null);
});

test("the ice runs ahead of the weather: where it's thick, thicker cloud comes sooner and oftener than elsewhere", () => {
  let ring = [0, 0], none = [0, 0], most = 0;
  for (let i = 0; i < 4000; i++) {
    const lat = 40 + (i % 20), lon = -120 + ((i * 7) % 240), t = T + i * 5400, v = iceVeil(lat, lon, t);
    assert.ok(v >= 0 && v <= 1);
    most = Math.max(most, v);
    const cover = (u) => weatherAt(lat, lon, u).cover;
    if (cover(t) > 0.4) continue; // under a sky open enough to see it
    const g = v > 0.4 ? ring : v === 0 ? none : null;
    if (g) { g[0]++; if (cloudIn(cover, t) !== null) g[1]++; }
  }
  assert.ok(most > 0.9 && ring[0] > 100, `${ring}`);
  assert.ok(ring[1] / ring[0] > 0.8, `${ring}`);
  assert.ok(ring[1] / ring[0] > none[1] / none[0] + 0.2, `${ring} ${none}`);
});

test("it's the same for everyone, and drifts: no jumps from one minute to the next", () => {
  for (let i = 0; i < 2000; i++) {
    const t = T + i * 60, a = iceVeil(51.5, 0, t);
    assert.equal(a, iceVeil(51.5, 0, t));
    assert.ok(Math.abs(iceVeil(51.5, 0, t + 60) - a) < 0.12); // a patch of ice has an edge, and the air that carries it wanders too (1-2); main.js eases it
  }
});

test("the Sun's ring by day, a bright Moon's by night, neither at dusk, none without ice; and no jump as one gives way to the other", () => {
  const moon = { veil: 1, sunAlt: -30, moonY: 0.6, lit: 1 };
  assert.deepEqual(haloAt(moon), { by: "moon", ring: 1, dogs: 1, seen: 1 });
  assert.equal(haloAt({ ...moon, sunAlt: 30 }).by, "sun");
  for (const off of [{ veil: 0 }, { sunAlt: -3 }, { moonY: -0.1 }, { lit: 0.4 }, { sunAlt: 0 }]) assert.equal(haloAt({ ...moon, ...off }).by, null, JSON.stringify(off));
  assert.equal(haloAt({ ...moon, cover: 0.9 }).seen, 0);
  assert.equal(haloAt({ ...moon, sunAlt: 60 }).dogs, 0); // too high for dogs, but the ring's there
  assert.equal(haloAt({ ...moon, sunAlt: 60 }).ring, 1);
  let last = null;
  for (let s = 12; s > -14; s -= 0.05) {
    const h = haloAt({ ...moon, sunAlt: s });
    if (last !== null) assert.ok(Math.abs(h.ring - last) < 0.02, `${s}`);
    last = h.ring;
  }
});

test("the log says where it is, its dogs, and when the cloud behind it comes", () => {
  const line = haloLine({ by: "moon", dogs: 1, dir: from(40, 270), hours: 6, who: "Nyo" });
  assert.match(line, /^There's a ring round the Moon in the west, with a bright moondog on either side: /);
  assert.match(line, /thicker cloud will be over Nyo in about 6 hours\./);
  const high = haloLine({ by: "sun", dogs: 0, dir: from(80, 0), hours: null, who: "Nyo" });
  assert.match(high, /round the Sun overhead: /);
  assert.match(high, /pass by/);
  assert.match(haloLine({ by: "sun", dogs: 0, dir: from(20, 0), hours: 1, who: "Nyo" }), /in about an hour\./);
  assert.equal(cloudIn((u) => (u >= T + 5 * 3600 ? 0.7 : 0.2), T), 5);
  assert.equal(cloudIn(() => 0.2, T), null);
});

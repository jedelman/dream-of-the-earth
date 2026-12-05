import test from "node:test";
import assert from "node:assert/strict";
import { windSign, cloudiness, driftLon, WIND } from "../web/js/cloudfield.js";
import { weatherAt, airKm, windKm, CLOUD_BASE } from "../web/js/weather.js";
import { makeNoise3, makeWeather, sampleWrap2 } from "../web/js/skynoise.js";

test("prevailing winds: trades from the east, westerlies, polar easterlies", () => {
  assert.equal(windSign(10), -1);
  assert.equal(windSign(-45), 1);
  assert.equal(windSign(70), -1);
  assert.ok(driftLon(10, 1762560000) >= 0 && driftLon(10, 1762560000) < 360);
});

test("the subtropical highs are the clearest band, and storms live in the tropics", () => {
  assert.ok(cloudiness(25) < cloudiness(5) && cloudiness(25) < cloudiness(50));
  const t = 1762560000;
  const stats = (lats) => {
    let cover = 0, storm = 0, n = 0;
    for (const lat of lats) for (let lon = -180; lon < 180; lon += 0.37) { const w = weatherAt(lat, lon, t); cover += w.cover > 0.2 ? 1 : 0; storm += w.storm > 0.3 ? 1 : 0; n++; }
    return { cover: cover / n, storm: storm / n };
  };
  const doldrums = stats([-8, -4, 0, 4, 8]), highs = stats([22, 26, 30, -22, -26]), tracks = stats([45, 50, 55, -45, -50]);
  assert.ok(highs.cover < doldrums.cover && highs.cover < tracks.cover, JSON.stringify({ doldrums, highs, tracks }));
  assert.ok(doldrums.storm > 0.01 && doldrums.storm > tracks.storm * 2, JSON.stringify({ doldrums, tracks }));
});

test("the weather is the same for everyone and rides the wind", () => {
  const t = 1762560000, lat = 10;
  assert.deepEqual(weatherAt(lat, 40, t), weatherAt(lat, 40, t));
  // Ten minutes later the trades have carried the same air WIND × 600 m west.
  const dLon = (WIND * 600) / (111320 * Math.cos((lat * Math.PI) / 180));
  for (const lon of [40, 41.3, 39.2]) {
    const a = weatherAt(lat, lon, t), b = weatherAt(lat, lon - dLon, t + 600);
    assert.ok(Math.abs(a.n - b.n) < 1e-3, `${a.n} vs ${b.n}`);
  }
  assert.ok(windKm(t) >= 0 && windKm(t) < 40000);
  const [x0] = airKm(lat, 40, t), [x1] = airKm(lat, 40, t + 1000);
  assert.ok(Math.abs(x1 - x0 - (WIND * 1000) / 1000) < 1e-6); // the air moves west, so the place moves east through it
  for (const lon of [0, 90]) { const w = weatherAt(-5, lon, t); assert.ok(w.top >= CLOUD_BASE && w.cover >= 0 && w.cover <= 1); }
});

test("sky noise is seeded and tiles seamlessly", () => {
  const a = makeNoise3(16), b = makeNoise3(16);
  assert.deepEqual(a, b);
  const w = makeWeather(64);
  assert.deepEqual(w, makeWeather(64));
  // Bilinear samples agree across the wrap.
  assert.ok(Math.abs(sampleWrap2(w, 64, 0, 0.3) - sampleWrap2(w, 64, 1, 0.3)) < 1e-9);
  // The texture uses its full range.
  assert.ok(Math.min(...w) === 0 && Math.max(...w) === 255);
});

import { orographic, makeOrography } from "../web/js/weather.js";

test("orography: windward slopes cloud up and rain, lee sides dry out", () => {
  const flat = orographic(0.4, 0, 0), up = orographic(0.4, 0, 1500), down = orographic(0.4, 0, -1500);
  assert.ok(orographic(0.4, 0.5, 0, 2500).cover < 0.2 && orographic(0.4, 0.5, 0, 2500).storm === 0, "behind a high barrier: dry");
  assert.equal(flat.cover, 0.4);
  assert.ok(up.cover > 0.85 && up.storm > 0.2, JSON.stringify(up));
  assert.ok(down.cover < 0.1 && down.storm === 0, JSON.stringify(down));
});

test("a ridge under the westerlies: wet west face, rain shadow east, cap clouds on top", () => {
  // A north-south ridge at 10°E, 3 km high and ~50 km wide, at 45°N (the westerlies blow east).
  const ridge = (lat, lon) => 3000 * Math.max(0, 1 - Math.abs(lon - 10) / 0.3);
  const t0 = 1762560000;
  const mean = (lon) => {
    let cover = 0, storm = 0, n = 0;
    for (let lat = 44; lat <= 46; lat += 0.05) for (let k = 0; k < 6; k++) { const w = weatherAt(lat, lon, t0 + k * 7200, ridge); cover += w.cover; storm += w.storm; n++; }
    return { cover: cover / n, storm: storm / n };
  };
  const plain = mean(8), windward = mean(9.85), lee = mean(10.2);
  assert.ok(windward.cover > plain.cover + 0.15, JSON.stringify({ windward, plain }));
  assert.ok(windward.storm > plain.storm, JSON.stringify({ windward, plain }));
  assert.ok(lee.cover < plain.cover * 0.5, JSON.stringify({ lee, plain }));
  const farLee = mean(11.0); // ~55 km downwind of the crest, on flat ground
  assert.ok(farLee.cover < plain.cover * 0.75, `the rain shadow reaches far downwind: ${JSON.stringify({ farLee, plain })}`);
  assert.ok(weatherAt(45, 10, t0, ridge).base > weatherAt(45, 8, t0, ridge).base + 2000, "the base rides up over the ridge");
  // In the trades (blowing west) the same ridge is wet on its east face instead.
  const tradeRidge = (lat, lon) => ridge(45, lon);
  const meanTrade = (lon) => { let c = 0, n = 0; for (let lat = 14; lat <= 16; lat += 0.05) { c += weatherAt(lat, lon, t0, tradeRidge).cover; n++; } return c / n; };
  assert.ok(meanTrade(10.15) > meanTrade(9.8), "trade winds: the east face is windward");
});

test("the sky's terrain texture: heights and a ~15 km blur, in 30 m steps", () => {
  const spike = (x, z) => (Math.hypot(x, z) < 3000 ? 3000 : 600);
  const o = makeOrography(spike, -60000, -60000, 120000, 64);
  const at = (i, j, c) => o.data[(j * 64 + i) * 4 + c] * 30;
  assert.equal(at(0, 0, 0), 600);
  assert.ok(Math.abs(at(32, 32, 0) - 3000) <= 30); // the peak, sharp
  assert.ok(at(32, 32, 1) < 1500 && at(32, 32, 1) > 600); // blurred into the broad land
  assert.ok(o.min >= 590 && o.max < 1500);
});

test("lenticulars: standing lenses over and downwind of a range, on moist days, never over the plains", async () => {
  const { lensStrength, lensAt, LENS_KM, LENS_UP } = await import("../web/js/weather.js");
  // A range standing 2.5 km over its plains, a moist clear day: full strength.
  assert.ok(lensStrength(2500, 0, 0.8, 0.1, 0) > 0.95);
  assert.equal(lensStrength(400, 0, 0.8, 0.1, 0), 0, "low hills raise none");
  assert.equal(lensStrength(2500, 0, 0.2, 0.1, 0), 0, "dry days have none");
  assert.equal(lensStrength(2500, 0, 0.8, 0.1, 1), 0, "storms hide them");
  assert.ok(lensStrength(2500, 0, 0.8, 1, 0) < 0.25, "overcast mostly hides them");
  // A lens sits ~2.2 km over the crest at a wave's top, and nowhere in its trough.
  assert.equal(lensAt(1, 2000, 0, 1, 2000 + LENS_UP[0]), 1);
  assert.equal(lensAt(1, 2000, LENS_KM / 2, 1, 2000 + LENS_UP[0]), 0);
  assert.equal(lensAt(1, 2000, 0, 1, 2000 + LENS_UP[0] + 600), 0, "smooth and thin: nothing 600 m above the plate");
  assert.equal(lensAt(1, 2000, 0, 1, 2000 + LENS_UP[1]), 1, "a second plate on big days");
  assert.equal(lensAt(0.4, 2000, 0, 1, 2000 + LENS_UP[1]), 0, "but only on big days");
  assert.equal(lensAt(1, 2000, 0, 0, 2000 + LENS_UP[0]), 0, "the footprint breaks bands into lenses");
  // Thinnest at its ends: lens-shaped along the wind.
  const thick = (along) => { let n = 0; for (let a = 3000; a < 6000; a += 10) n += lensAt(1, 2000, along, 1, a) > 0.5 ? 10 : 0; return n; };
  assert.ok(thick(0) > thick(LENS_KM * 0.12) && thick(LENS_KM * 0.12) > thick(LENS_KM * 0.16), [thick(0), thick(LENS_KM * 0.12), thick(LENS_KM * 0.16)].join());
});

test("lenticulars in the weather: a ridge under the westerlies has them, the plains never do", () => {
  const ridge = (lat, lon) => 3000 * Math.max(0, 1 - Math.abs(lon - 10) / 0.3);
  let ridgeDays = 0, plainDays = 0, crest = 0;
  for (let k = 0; k < 400; k++) {
    const t = 1762560000 + k * 21600;
    const r = weatherAt(45, 10.15, t, ridge), p = weatherAt(45, 6, t, ridge);
    if (r.lens > 0.3) { ridgeDays++; crest = r.crest; }
    if (p.lens > 0) plainDays++;
  }
  assert.equal(plainDays, 0);
  assert.ok(ridgeDays > 40 && ridgeDays < 360, `some days, not all: ${ridgeDays}/400`);
  assert.ok(crest > 2000, `the crest is the ridge's broad top upwind: ${crest}`);
});

test("sea breezes: an afternoon line inland that creeps with the day, clear sea air behind it, a land breeze at night", async () => {
  const { seaBreeze, breezeCover, declination, BREEZE_FAR } = await import("../web/js/weather.js");
  // The declination: ~+23.4 at the June solstice, ~-23.4 at the December one, ~0 at the equinoxes.
  assert.ok(Math.abs(declination(Date.UTC(2026, 5, 21) / 1000) - 23.44) < 1);
  assert.ok(Math.abs(declination(Date.UTC(2026, 11, 21) / 1000) + 23.44) < 1);
  assert.ok(Math.abs(declination(Date.UTC(2026, 2, 20) / 1000)) < 2);
  // At 0° longitude local solar time is UTC. Florida-ish latitude in July.
  const at = (h, lat = 27, month = 6) => seaBreeze(lat, 0, Date.UTC(2026, month, 15, h) / 1000);
  assert.equal(at(8).day, 0, "none in the morning");
  assert.ok(at(15).day > 0.95, "full in the afternoon");
  assert.ok(at(22).day === 0 && at(3).night > 0.5, "a land breeze before dawn");
  assert.ok(at(12).front < at(16).front && at(16).front < 41, "the front creeps inland");
  assert.ok(at(15, 60, 11).day < 0.05, "faint in a high-latitude winter");
  assert.ok(at(15, -33, 11).day > 0.9, "strong in a southern summer");
  // The cover across a coast at 3 pm: clear over the coastal sea, clear behind the front, cloud at it.
  const b = at(15), add = (km) => { const k = breezeCover(km, b); return 0.3 * k.mul + k.add; };
  assert.ok(add(b.front) > 0.6, `the line: ${add(b.front)}`);
  assert.ok(add(b.front - 15) < 0.2, "the sea air behind it is clear");
  assert.ok(add(-10) < 0.2, "the coastal sea is clear");
  assert.ok(Math.abs(add(b.front + 40) - 0.3) < 0.01, "far inland, untouched");
  assert.deepEqual(breezeCover(-BREEZE_FAR, b), { add: 0, mul: 1, line: 0 }, "far out to sea, untouched");
  // At night, the line is offshore.
  const n = at(4), k = (km) => breezeCover(km, n).add;
  assert.ok(k(-12) > 0.15 && k(10) === 0 && k(-40) < 0.01);
});

test("the shore distance in the sky's terrain texture, and the breeze in weatherAt", async () => {
  const { coastKm, weatherAt, BREEZE_FAR } = await import("../web/js/weather.js");
  // A coast running north-south at x = 0: sea to the west, land to the east, 1 km cells.
  const size = 64, h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = i >= 32 ? 50 : -20;
  const c = coastKm(h, size, 1);
  assert.equal(c[10 * size + 32], 0.5);
  assert.equal(c[10 * size + 31], -0.5);
  assert.equal(c[10 * size + 52], 20.5);
  assert.equal(c[10 * size + 2], -29.5);
  const allLand = coastKm(new Float32Array(16).fill(100), 4, 1);
  assert.ok(allLand.every((v) => v === BREEZE_FAR), "no sea: all far");
  // In weatherAt: a straight coast at 0° longitude, a July afternoon at 27° N; average over many days.
  const flat = () => 10, coast = (lat, lon) => lon * 111.32 * Math.cos((27 * Math.PI) / 180);
  const mean = (km) => {
    const lon = km / (111.32 * Math.cos((27 * Math.PI) / 180));
    let s = 0, n = 0;
    for (let d = 1; d <= 30; d++) for (let lat = 26.5; lat <= 27.5; lat += 0.1) {
      s += weatherAt(lat, lon, Date.UTC(2026, 6, d, 15) / 1000, flat, coast).cover; n++; // 3 pm solar at 0°
    }
    return s / n;
  };
  const b = (await import("../web/js/weather.js")).seaBreeze(27, 0, Date.UTC(2026, 6, 1, 15) / 1000);
  const line = mean(b.front), behind = mean(b.front - 15), sea = mean(-15), far = mean(150);
  assert.ok(line > far + 0.25, JSON.stringify({ line, far }));
  assert.ok(behind < far && sea < far, JSON.stringify({ behind, sea, far }));
  // Without a coast function nothing changes.
  const t = Date.UTC(2026, 6, 1, 15) / 1000;
  assert.equal(weatherAt(27, 0.3, t, flat).cover, weatherAt(27, 0.3, t, flat, null).cover);
});

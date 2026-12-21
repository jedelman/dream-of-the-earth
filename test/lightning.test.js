import test from "node:test";
import assert from "node:assert/strict";
import { placeOfAir, hash3, flashIn, flashGlow, flashesNear, flashRate, slotOf, boltPath, thunderDelay, lightningLine, FLASH_ODDS, FLASH_SLOT, FLASH_LEN, BOLT_CELL_KM } from "../web/js/lightning.js";
import { airKm } from "../web/js/weather.js";

test("hash3 is a fixed 32-bit hash (the shader's must match it bit for bit)", () => {
  assert.equal(hash3(0, 0, 0), 0);
  const h = hash3(65536, 65537, 42);
  assert.ok(Number.isInteger(h) && h >= 0 && h < 2 ** 32);
  assert.equal(h, hash3(65536, 65537, 42));
  assert.notEqual(h, hash3(65537, 65536, 42));
  // Pinned, so a change to the hash (which would part it from the shader's) fails here.
  assert.equal(hash3(1, 2, 3), 72785788);
});

test("a cell at full storm flashes about FLASH_ODDS of its slots, at times and places inside them", () => {
  let n = 0, ground = 0;
  for (let s = 0; s < 1200; s++) for (let i = 0; i < 20; i++) {
    const f = flashIn(i - 10, 3, s);
    if (!f) continue;
    n++; if (f.ground) ground++;
    assert.ok(f.at >= 0 && f.at + FLASH_LEN <= FLASH_SLOT);
    assert.ok(f.px >= 0.3 && f.px <= 0.7 && f.pz >= 0.3 && f.pz <= 0.7);
  }
  const share = n / 24000;
  assert.ok(Math.abs(share - FLASH_ODDS) < 0.02, `share ${share}`);
  assert.ok(ground / n > 0.25 && ground / n < 0.45);
});

test("weak storms don't flash; the glow is a few strokes inside FLASH_LEN", () => {
  assert.equal(flashRate(0.3), 0);
  assert.equal(flashRate(0.9), 1);
  assert.equal(flashGlow(-0.01), 0);
  assert.equal(flashGlow(FLASH_LEN + 0.01), 0);
  assert.ok(flashGlow(0) > 0.9 && flashGlow(0.13) > flashGlow(0.12));
  const t = 1_800_000_000;
  assert.equal(flashesNear(0, 0, 30, t, () => 0.2).length, 0);
  const all = flashesNear(0, 0, 30, t, () => 1);
  assert.ok(all.length > 0);
  for (const f of all) {
    assert.ok(Math.hypot(f.qx, f.qz) <= 30);
    assert.ok(f.start >= t - FLASH_SLOT && f.start <= t + FLASH_SLOT);
    assert.equal(slotOf(f.start), slotOf(t));
  }
  // Everyone under the storm sees the same flashes.
  assert.deepEqual(flashesNear(0, 0, 30, t + 0.5, () => 1).map((f) => f.start), all.map((f) => f.start));
});

test("the slot counts within the hour, as the sky shader's clock does", () => {
  assert.equal(slotOf(3600 * 5), 0);
  assert.equal(slotOf(3600 * 5 + FLASH_SLOT * 7 + 0.5), 7);
  assert.equal(3600 % FLASH_SLOT, 0);
});

test("an air point maps back to its place", () => {
  const t = 1_790_000_000;
  for (const [lat, lon] of [[-0.75, 32.5], [27, -81], [60, 170], [-33, -179.9]]) {
    const [qx, qz] = airKm(lat, lon, t);
    const p = placeOfAir(qx, qz, t, lon);
    assert.ok(Math.abs(p.lat - lat) < 1e-9 && Math.abs(p.lon - lon) < 1e-6, `${lat},${lon} → ${p.lat},${p.lon}`);
  }
  assert.ok(BOLT_CELL_KM > 0);
});

test("a bolt runs from the cloud to the ground, ending where it strikes", () => {
  const b = boltPath(12345, 2000, 40);
  assert.deepEqual(b.main.at(-1), [0, 40, 0]);
  assert.equal(b.main[0][1], 2000);
  for (let i = 1; i < b.main.length; i++) assert.ok(b.main[i][1] < b.main[i - 1][1]);
  assert.ok(b.forks.length >= 1 && b.forks.length <= 2);
  assert.deepEqual(boltPath(12345, 2000, 40), b);
});

test("thunder is late by the distance, and the log counts it", () => {
  assert.ok(Math.abs(thunderDelay(3.43) - 10) < 1e-9);
  assert.match(lightningLine(3.4, 0), /10 seconds/);
  assert.match(lightningLine(0.3, 1), /one second.*right overhead/);
});

import { crawls, crawlerPath, crawlSpread, compassWord, crawlerLine, CRAWL_STORM, CRAWL_ODDS, CRAWL_KM, CRAWL_GROW } from "../web/js/lightning.js";

test("spider lightning: only in-cloud flashes in strong storms crawl, about CRAWL_ODDS of them", () => {
  let cloud = 0, crawl = 0;
  for (let s = 0; s < 1500; s++) for (let i = 0; i < 20; i++) {
    const f = flashIn(i - 10, -7, s);
    if (!f) continue;
    if (f.ground) { assert.equal(crawls(f, 1), false); continue; }
    assert.equal(crawls(f, CRAWL_STORM - 0.01), false);
    cloud++;
    if (crawls(f, 1)) crawl++;
  }
  assert.ok(Math.abs(crawl / cloud - CRAWL_ODDS) < 0.04, `share ${crawl / cloud}`);
  assert.equal(crawls(null, 1), false);
  // flashesNear marks them, and a weaker storm that still flashes has none.
  const t = 1_800_000_000;
  let some = 0;
  for (let k = 0; k < 40; k++) {
    for (const f of flashesNear(0, 0, 30, t + k * FLASH_SLOT, () => 1)) { if (f.crawl) { some++; assert.equal(f.ground, false); } }
    for (const f of flashesNear(0, 0, 30, t + k * FLASH_SLOT, () => 0.65)) assert.equal(f.crawl, false);
  }
  assert.ok(some > 0);
});

test("a crawler's path hugs the cloud base, branches, spreads outward and is the same for everyone", () => {
  for (const seed of [1, 99, 123456, 0xdeadbeef, 4000000000]) {
    const y = 1500, p = crawlerPath(seed, y), q = crawlerPath(seed, y);
    assert.deepEqual(p, q);
    assert.ok(p.segs.length >= 22 + 4 * 3, `segments ${p.segs.length}`); // the main channel plus at least four legs
    const ends = new Set(["0,1500,0"]);
    for (const g of [...p.segs].sort((a, b) => a.t - b.t)) {
      assert.ok(g.t > 0 && g.t <= 1);
      assert.ok(Math.abs(g.a[1] - y) <= 130 && Math.abs(g.b[1] - y) <= 130);
      // every segment starts where an earlier one (or the flash) is
      assert.ok(ends.has(g.a.join(",")), "connected");
      ends.add(g.b.join(","));
    }
    assert.ok(p.km > CRAWL_KM[0] * 0.4 && p.km <= CRAWL_KM[1], `reach ${p.km}`);
    assert.ok(p.heading >= -Math.PI && p.heading <= Math.PI);
  }
  // seeds differ, paths differ
  assert.notDeepEqual(crawlerPath(1, 1500).segs[3], crawlerPath(2, 1500).segs[3]);
});

test("the crawler's heading is the way its far end lies (x east, z south)", () => {
  for (const seed of [5, 6, 7, 8]) {
    const p = crawlerPath(seed, 1000), main = p.segs.filter((g) => g.t > 0).sort((a, b) => a.t - b.t);
    const far = p.segs.reduce((m, g) => (Math.hypot(g.b[0], g.b[2]) > Math.hypot(m[0], m[2]) ? g.b : m), [0, 0, 0]);
    assert.ok(main.length > 0 && Math.hypot(far[0], far[2]) / 1000 >= p.km - 1e-9);
  }
  assert.equal(compassWord(0), "east");
  assert.equal(compassWord(Math.PI / 2), "north");
  assert.equal(compassWord(Math.PI), "west");
  assert.equal(compassWord(-Math.PI), "west");
  assert.equal(compassWord(-Math.PI / 2), "south");
  assert.equal(compassWord((3 * Math.PI) / 4), "north-west");
});

test("a crawler spreads over CRAWL_GROW seconds; the log's words", () => {
  assert.equal(crawlSpread(-1), 0);
  assert.equal(crawlSpread(0), 0);
  assert.ok(crawlSpread(CRAWL_GROW / 2) > 0.49 && crawlSpread(CRAWL_GROW / 2) < 0.51);
  assert.equal(crawlSpread(CRAWL_GROW * 2), 1);
  assert.match(crawlerLine(1.2, 13.6, 0, 0), /^Spider lightning overhead: it ran 14 km east along the underside of the storm/);
  assert.match(crawlerLine(9.4, 8, Math.PI / 2, 1), /^A crawler, about 9 km off: lightning raced 8 km north across the cloud base/);
  assert.equal(crawlerLine(5, 5, 0, -1), crawlerLine(5, 5, 0, 1));
});

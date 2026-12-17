import test from "node:test";
import assert from "node:assert/strict";
import { fogField, fogTopAt, fogBelow, fogGrow, fogLikely, fogAmount, fogHere, fogLine, fogNight, sunAltitude, FOG_DEPTH, FOG_REACH, FOG_CELL } from "../web/js/valleyfog.js";

const at = (y, mo, d, h, m = 0) => Date.UTC(y, mo - 1, d, h, m) / 1000; // at lon 0, UTC is local solar time (near enough)

// A valley running north-south through x = 0, 800 m deep, between broad ridges; flat plain beyond x = 12 km; sea past 30 km east.
const valley = (x, z) => {
  if (x > 30000) return -50;
  if (x > 12000) return 300;
  return 300 + 800 * Math.min(1, Math.abs(x) / 5000) - (x < -12000 ? 800 : 0);
};

test("fog pools on a valley's floor, not on its ridges, the plain or the sea", () => {
  const f = fogField(valley);
  assert.equal(f.n, Math.round((2 * FOG_REACH) / FOG_CELL) + 1);
  const floorTop = fogTopAt(f, 0, 0, 1);
  assert.ok(floorTop != null && floorTop > 300 + 60 && floorTop <= 300 + FOG_DEPTH + 30, `valley floor top ${floorTop}`);
  // On the ridge the fog's top (if any is near) lies well under the ground.
  const ridgeTop = fogTopAt(f, -6000, 0, 1);
  assert.ok(ridgeTop == null || ridgeTop < valley(-6000, 0) - 300);
  assert.equal(fogTopAt(f, 20000, 0, 1), null, "flat plain");
  assert.equal(fogTopAt(f, 33000, 0, 1), null, "sea");
  assert.equal(fogTopAt(f, 1e6, 0, 1), null, "off the grid");
  // It grows with the night: thinner at half grown.
  assert.ok(fogTopAt(f, 0, 0, 0.5) < floorTop && fogTopAt(f, 0, 0, 0.5) > 300);
});

test("flat country makes no fog sheet", () => {
  const f = fogField(() => 200);
  assert.equal(f.depth.reduce((a, b) => Math.max(a, b), 0), 0);
});

test("from a ridge you look down on the fog; in the valley you're in it", () => {
  const f = fogField(valley);
  const below = fogBelow(f, -6000, 0, valley(-6000, 0) + 5, 1);
  assert.ok(below > 60, `thickness below ${below}`);
  assert.equal(fogHere(fogTopAt(f, -6000, 0, 1), valley(-6000, 0) + 5, below, 0.9), "above");
  assert.equal(fogHere(fogTopAt(f, 0, 0, 1), 302, 0, 0.9), "in");
  assert.equal(fogHere(fogTopAt(f, 0, 0, 1), 302, 0, 0.1), null, "too little fog to speak of");
  assert.equal(fogHere(null, 300, 0, 0.9), null, "on the plain");
  assert.equal(fogBelow(f, 20000, 0, 305, 1, 2000), 0, "nothing below on the plain");
});

test("the fog builds through the night, holds till the sun climbs, and burns off", () => {
  // 45° N, mid-October.
  assert.equal(fogGrow(45, 0, at(2026, 10, 15, 15)), 0, "afternoon");
  assert.equal(fogGrow(45, 0, at(2026, 10, 15, 19, 30)), 0, "evening");
  assert.ok(fogGrow(45, 0, at(2026, 10, 15, 23)) > 0.2 && fogGrow(45, 0, at(2026, 10, 15, 23)) < 0.9, "building at 23:00");
  assert.ok(fogGrow(45, 0, at(2026, 10, 16, 5)) > 0.95, "full before dawn");
  assert.ok(sunAltitude(45, 0, at(2026, 10, 16, 8)) > 4 && fogGrow(45, 0, at(2026, 10, 16, 8)) > 0.5, "still there just after sunrise");
  assert.ok(fogGrow(45, 0, at(2026, 10, 16, 11, 30)) < 0.1, "burnt off by late morning");
  // A midsummer morning burns it off sooner than a midwinter one.
  assert.ok(fogGrow(50, 0, at(2026, 6, 21, 8)) < fogGrow(50, 0, at(2026, 12, 21, 10)));
  // By local solar time: 7 a.m. at 90° E is 01:00 UTC.
  assert.ok(Math.abs(fogGrow(45, 90, at(2026, 10, 16, 1)) - fogGrow(45, 0, at(2026, 10, 16, 7))) < 0.05);
  assert.equal(fogGrow(45, 0, at(2026, 12, 21, 14)), 0, "gone by mid-afternoon even in winter");
});

test("some nights are foggy and some aren't, the same for everyone; dry climates seldom", () => {
  const t = at(2026, 10, 16, 5);
  assert.equal(fogLikely(46.2, 8.1, t), fogLikely(46.2, 8.1, t));
  let wet = 0, arid = 0, n = 0, changed = 0;
  for (let lat = -50; lat <= 60; lat += 1.3) for (let lon = -170; lon < 180; lon += 2.9) {
    const w = fogLikely(lat, lon, t, "wet"), a = fogLikely(lat, lon, t, "arid");
    assert.ok(w >= 0 && w <= 1);
    wet += w > 0.5 ? 1 : 0; arid += a > 0.5 ? 1 : 0; n++;
    if (Math.abs(fogLikely(lat, lon, t + 86400) - w) > 0.5) changed++;
  }
  assert.ok(wet / n > 0.55 && wet / n < 0.85, `wet share ${wet / n}`);
  assert.ok(arid / n < 0.3, `arid share ${arid / n}`);
  assert.ok(changed / n > 0.1, "the next night is drawn afresh");
  // One night's draw holds from evening to morning.
  assert.equal(fogNight(0, at(2026, 10, 15, 21)), fogNight(0, at(2026, 10, 16, 9)));
  assert.notEqual(fogNight(0, at(2026, 10, 16, 9)), fogNight(0, at(2026, 10, 16, 21)));
});

test("cloud and wind keep the fog away", () => {
  let place = null;
  for (let lon = 0; lon < 60 && !place; lon += 0.7) if (fogLikely(46, lon, at(2026, 10, 16, 5)) > 0.95) place = lon;
  assert.ok(place != null, "a foggy night somewhere");
  const t = at(2026, 10, 16, 5) - (place / 15) * 3600; // 5 a.m. there
  assert.ok(fogAmount(46, place, t, 0.1, 0) > 0.9);
  assert.equal(fogAmount(46, place, t, 0.9, 0), 0, "overcast");
  assert.equal(fogAmount(46, place, t, 0.1, 0.6), 0, "a storm");
  assert.equal(fogAmount(46, place, t + 9 * 3600, 0.1, 0), 0, "the afternoon");
});

test("the log's words", () => {
  assert.match(fogLine("in", 0), /fog/);
  assert.match(fogLine("above", 0), /valleys are full of fog/);
  assert.notEqual(fogLine("above", 0), fogLine("above", 1));
  assert.notEqual(fogLine("in", 3), fogLine("above", 3));
});

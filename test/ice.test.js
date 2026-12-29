import test from "node:test";
import assert from "node:assert/strict";
import { iceCm, iceOutDays, lakeWater, riverWater, bears, BEARS_CM, slideStep, iceGrip, thickText, iceLine, knockLine } from "../web/js/ice.js";
import { ribbon } from "../web/js/inland.js";
import { promptFor } from "../web/js/interactions.js";

const on = (m, d = 15, y = 2026) => Date.UTC(y, m - 1, d) / 1000;
// Köppen classes as the game's map has them there (read from web/data/koppen on 12-29).
const LAKES = { baikal: [22, 51.85, 31700], khovsgol: [23, 50.45, 2760], inari: [27, 68.9, 1040], mendota: [25, 43.05, 40], ladoga: [26, 60, 17700], geneva: [15, 46.5, 580], titicaca: [12, -15.8, 8300], victoria: [2, -1, 68000] };
const lake = (n, unix) => { const [k, lat, km2] = LAKES[n]; return iceCm(k, lat, unix, lakeWater(km2)); };
const river = (k, lat, rank, unix) => iceCm(k, lat, unix, riverWater(rank));

test("lakes freeze when they should: small ones first, Baikal in January, Geneva never", () => {
  assert.ok(!bears(lake("baikal", on(12, 5))) && bears(lake("baikal", on(1, 25))) && lake("baikal", on(6)) === 0);
  assert.ok(bears(lake("inari", on(12, 29))) && lake("inari", on(7)) === 0);
  assert.ok(bears(lake("khovsgol", on(1))) && lake("khovsgol", on(4)) > 100 && lake("khovsgol", on(8)) === 0);
  assert.ok(lake("mendota", on(12, 5)) === 0 && bears(lake("mendota", on(2))) && lake("mendota", on(5)) === 0);
  assert.ok(lake("ladoga", on(12, 29)) === 0 && bears(lake("ladoga", on(3)))); // a great lake, long after the ponds
  for (let m = 1; m <= 12; m++) for (const n of ["geneva", "titicaca", "victoria"]) assert.equal(lake(n, on(m)), 0, `${n} ${m}`);
});

test("rivers: the Lena from November to May, the Moskva in winter, the Rhine, the Thames and the Mississippi at Memphis never", () => {
  for (const m of [11, 12, 1, 3, 5]) assert.ok(bears(river(27, 62, 1, on(m))), `Lena ${m}`);
  for (const m of [7, 8, 9]) assert.equal(river(27, 62, 1, on(m)), 0, `Lena ${m}`);
  assert.ok(bears(river(26, 55.7, 6, on(1))) && river(26, 55.7, 6, on(6)) === 0);
  for (let m = 1; m <= 12; m++) for (const [k, lat, r] of [[15, 50.9, 3], [15, 51.5, 5], [14, 35.1, 1]]) assert.equal(river(k, lat, r, on(m)), 0);
});

test("ice: half a year apart in the south, no leaps from day to day, the same every year", () => {
  const w = lakeWater(5);
  assert.ok(Math.abs(iceCm(26, 60, on(2), w) - iceCm(26, -60, on(8, 16), w)) < 6);
  let last = iceCm(26, 60, on(9), w);
  for (let d = 1; d < 366; d++) { const c = iceCm(26, 60, on(9) + d * 86400, w); assert.ok(Math.abs(c - last) < 8, `day ${d}: ${last} to ${c}`); assert.ok(c >= 0 && c < 260); last = c; }
  assert.ok(Math.abs(iceCm(26, 60, on(2, 15, 2026), w) - iceCm(26, 60, on(2, 15, 2030), w)) < 2);
});

test("when it goes out: the day it says is the day the ice is gone", () => {
  const w = lakeWater(1040), now = on(12, 29), cm = iceCm(27, 68.9, now, w), days = iceOutDays(27, 68.9, now, w, cm);
  assert.ok(days > 100 && days < 200, String(days));
  assert.ok(iceCm(27, 68.9, now + (days - 2) * 86400, w) > 0);
  assert.equal(iceCm(27, 68.9, now + (days + 2) * 86400, w), 0);
  assert.equal(iceOutDays(27, 68.9, now, w, 0), null);
  assert.equal(iceOutDays(30, 85, now, w, 200), null); // the ice cap's doesn't go out
});

test("sliding: let go and you glide on; crouched, your claws bite; the frame rate makes no odds", () => {
  const go = (grip, n) => { let v = { x: 10, z: 0 }, x = 0; for (let i = 0; i < n; i++) { v = slideStep(v, { x: 0, z: 0 }, grip, 2 / n); x += (v.x * 2) / n; } return { v, x }; };
  const free = go(iceGrip(false, false), 120), claws = go(iceGrip(true, false), 120);
  assert.ok(free.v.x > 2 && free.x > 9 && claws.v.x < 0.1 && claws.x < 3);
  assert.ok(Math.abs(go(0.7, 60).v.x - go(0.7, 240).v.x) < 1e-9);
  const turned = slideStep({ x: 10, z: 0 }, { x: 0, z: 10 }, 0.7, 0.1);
  assert.ok(turned.x > 9 && turned.z < 1); // you turn, and go on the way you were going
});

test("a river's ribbon carries its ice; the words", () => {
  const r = ribbon([[0, 0], [0, 100], [0, 200]], 30, (x, z) => (z > 150 ? 0 : 50), 1, 2, (x, z) => 40 + z / 10);
  assert.deepEqual(r.ice, [40, 40, 50, 50]);
  assert.equal(r.ice.length, r.pos.length / 3);
  assert.deepEqual([3, 62, 131].map(thickText), ["3 cm", "60 cm", "1.3 m"]);
  assert.match(iceLine({ kind: "lake", name: "Lake Inari", ice: 60 }), /^You step out onto Lake Inari\. .*60 cm thick/);
  assert.match(iceLine({ kind: "lake", name: "Lake Inari", ice: 5 }), /too thin to stand on/);
  assert.match(iceLine({ kind: "river", name: "Lena", ice: 65 }), /onto the Lena\. It's still running, under 65 cm/);
  assert.match(knockLine({ kind: "river", name: "Lena", ice: 65 }, 150, on(12, 29)), /the ice of the Lena, 65 cm thick.*goes out in May\.$/);
  assert.match(knockLine({ kind: "lake", ice: 200 }, null, on(12, 29)), /the ice of the lake, 2\.0 m thick.*all year\.$/);
  assert.equal(promptFor({ kind: "water", water: "lake", name: "X", ice: BEARS_CM }), "Knock on the ice");
  assert.equal(promptFor({ kind: "water", water: "lake", name: "X", ice: 2 }), "Drink from X");
});

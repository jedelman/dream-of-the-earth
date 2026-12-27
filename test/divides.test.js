import test from "node:test";
import assert from "node:assert/strict";
import { makeFrame } from "../web/js/geo.js";
import { drainField, divideLines, labelAt, makeDivides, smooth, crossLine, partLine, rainGoes, sightLine } from "../web/js/divides.js";

const frame = makeFrame(47, 5);
/** Two valleys running north-south with a ridge between them that wanders east and west of x = 0. */
const crest = (z) => 2500 * Math.sin(z / 6000);
const ridge = (x, z) => 900 - Math.min(700, Math.abs(x - crest(z)) * 0.08);
/** The 0.1° tiles, about the right place but a few kilometres off it, and in steps. */
const tiles = (off = 3000) => (lat, lon) => { const p = frame.toLocal(Math.floor(lat * 10) / 10 + 0.05, Math.floor(lon * 10) / 10 + 0.05); return p.x + off < 0 ? 7 : 9; };
const field = drainField(frame, ridge, tiles());

test("the ridge is found on the land, not where the coarse tiles put it", () => {
  const D = makeDivides(field);
  let worst = 0, n = 0;
  for (const l of D.lines) for (const [x, z] of l) if (Math.abs(z) < 18000) { worst = Math.max(worst, Math.abs(x - crest(z))); n++; }
  assert.ok(n > 60, `${n} points`);
  assert.ok(worst < 500, `${Math.round(worst)} m off the crest`);
});

test("either side of the line as drawn drains its own way, to the metre", () => {
  const D = makeDivides(field);
  for (const z of [-12000, -3000, 0, 7000, 14000]) {
    const n = D.nearest(crest(z), z, 1000);
    const { left, right } = D.sidesOf(n);
    assert.deepEqual([left, right].sort(), [7, 9]);
    assert.equal(D.sideAt(n.x + n.uz * 3, n.z - n.ux * 3), left);
    assert.equal(D.sideAt(n.x - n.uz * 3, n.z + n.ux * 3), right);
    assert.equal(D.sideAt(crest(z) - 3000, z), 7);
    assert.equal(D.sideAt(crest(z) + 3000, z), 9);
  }
  assert.equal(D.nearest(9000, 0, 500), null);
});

test("two worlds a few kilometres apart find the same ridge", () => {
  const f2 = makeFrame(47.05, 5.08), at = (x, z) => { const ll = f2.toLatLon(x, z), p = frame.toLocal(ll.lat, ll.lon); return ridge(p.x, p.z); };
  const g = drainField(f2, at, tiles());
  let diff = 0, n = 0;
  for (let x = -12000; x <= 12000; x += 500) for (let z = -12000; z <= 12000; z += 500) {
    const ll = frame.toLatLon(x, z), q = f2.toLocal(ll.lat, ll.lon);
    n++; if (labelAt(field, x, z) !== labelAt(g, q.x, q.z)) diff++;
  }
  assert.ok(diff / n < 0.01, `${diff} of ${n} differ`);
});

test("no divide crosses a river: one that cuts through the ridge keeps its basin all along", () => {
  const river = []; for (let x = -15000; x <= 5000; x += 200) river.push([x, 1000]);
  const g = drainField(frame, ridge, tiles(0), { rivers: [river] });
  for (const [x, z] of river) assert.equal(labelAt(g, x, z), 7);
});

test("a waymark near the edge stays in its river's basin", () => {
  const ll = frame.toLatLon(crest(0) + 400, 0);
  assert.equal(labelAt(field, crest(0) + 400, 0), 9);
  assert.equal(labelAt(drainField(frame, ridge, tiles(), { marks: [{ ...ll, id: 7 }] }), crest(0) + 400, 0), 7);
});

test("where everything drains one way there's no divide; nor along a shore the tiles draw crookedly", () => {
  assert.equal(drainField(frame, ridge, () => 3), null);
  assert.equal(makeDivides(null), null);
  // Land west of x = 6 km all draining to 3, but the tiles call its last few kilometres sea.
  const coast = drainField(frame, (x) => (x < 6000 ? 200 - x / 100 : -20), (lat, lon) => (frame.toLocal(lat, lon).x < 1000 ? 3 : 0));
  assert.equal(makeDivides(coast), null);
  assert.equal(labelAt(coast, 4000, 0), 3);
  assert.equal(labelAt(coast, 9000, 0), null); // the sea
});

test("where three basins meet, three lines do", () => {
  // Three ridges running out from the middle, valleys between.
  const cone = (x, z) => 1500 - 0.02 * Math.hypot(x, z) + 60 * Math.cos(3 * Math.atan2(z, x)) * Math.min(1, Math.hypot(x, z) / 2000);
  const third = (lat, lon) => { const p = frame.toLocal(lat, lon), a = (Math.atan2(p.z, p.x) + 2 * Math.PI) % (2 * Math.PI); return 1 + Math.floor(a / ((2 * Math.PI) / 3)); };
  const lines = divideLines(drainField(frame, cone, third)), ends = lines.flatMap((l) => [l[0], l.at(-1)]);
  const meet = ends.filter((p) => ends.filter((q) => p[0] === q[0] && p[1] === q[1]).length === 3);
  assert.ok(meet.length >= 3);
});

test("smoothing keeps a line's ends, and a ring closed", () => {
  const l = smooth([[0, 0], [1, 1], [2, 0], [3, 1]], 5);
  assert.deepEqual([l[0], l[3]], [[0, 0], [3, 1]]);
  const r = smooth([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], 3);
  assert.deepEqual(r[0], r.at(-1));
});

test("the words", () => {
  const loire = { key: "loire", kind: "river", river: "Loire", label: "Loire basin" }, rhone = { key: "rhone", kind: "river", river: "Rhône", label: "Rhône basin" }, chad = { key: "chad", kind: "lake", lake: "Lake Chad", label: "Lake Chad basin" };
  assert.equal(crossLine({ b: loire, away: "500 km west" }, { b: rhone, away: "300 km south" }), "You cross the divide. Behind you, rain runs to the Loire and the sea, 500 km west. From here on it runs to the Rhône and the sea, 300 km south.");
  assert.equal(crossLine({ b: null }, { b: null }), "");
  assert.equal(rainGoes(chad, "90 km north"), "to Lake Chad, 90 km north, and never reaches the sea");
  assert.match(crossLine({ b: null }, { b: chad }), /rain runs straight down to the sea\. From here on it runs to Lake Chad, and never/);
  assert.match(partLine({ b: loire, away: "500 km west", way: "west" }, { b: rhone, away: "300 km south", way: "east" }, "750 km"), /Half sets off west, to the Loire and the sea, 500 km west; half east, to the Rhône .* A hair apart here, 750 km apart when/);
  assert.match(sightLine(loire, chad, "1.2 km", "north"), /the Loire basin on this side, Lake Chad basin on the other/);
});

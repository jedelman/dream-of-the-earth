import { test } from "node:test";
import assert from "node:assert/strict";
import { landSeason, landKind, landLine, usualTemp, yearTurn, groundCoats, plantSeason, stirring, WARMTH, SNOW } from "../web/js/seasons.js";
import { biomeFor, KOPPEN } from "../web/js/biome.js";
import { plantForm, bareForm, PLANT_TRIANGLES, VARIANTS } from "../web/js/plantforms.js";
import { treeLine } from "../web/js/interactions.js";

const on = (m, d = 15, y = 2026) => Date.UTC(y, m - 1, d) / 1000;
const kind = (k, lat, m, relief = 0) => landKind(biomeFor(k, relief, lat, 100), landSeason(k, lat, on(m), relief, 100));

test("the year turns: warmest in July north and January south, and hardly at all on the equator", () => {
  assert.ok(yearTurn(50, on(7, 20)) > 0.99 && yearTurn(-50, on(7, 20)) < -0.99 && yearTurn(-50, on(1, 18)) > 0.99);
  assert.ok(usualTemp(15, 48.8, on(7)) > 17 && usualTemp(15, 48.8, on(1)) < 5);
  assert.ok(Math.abs(usualTemp(29, -3, on(1)) - usualTemp(29, -3, on(7))) < 0.5); // a high equatorial mountain
  assert.ok(Math.abs(usualTemp(15, 50, on(7), 1000) - (usualTemp(15, 50, on(7)) - 6.5)) < 1e-9); // colder up a mountain
  assert.ok(usualTemp(14, 41, on(1)) < usualTemp(14, 27, on(1)) - 8); // Florida's winter isn't New Jersey's
});

test("every class keeps inside its own definition", () => {
  for (const [k, [hot, cold]] of Object.entries(WARMTH)) {
    const c = KOPPEN[k][0];
    assert.ok(hot >= cold);
    if (c[0] === "A") assert.ok(cold >= 18, c);
    if (c[0] === "C") assert.ok(cold > -3 && cold < 18 && hot > 10, c);
    if (c[0] === "D") assert.ok(cold < 0 && hot > 10, c);
    if (c === "ET") assert.ok(hot > 0 && hot < 10); if (c === "EF") assert.ok(hot < 0);
    if ("CD".includes(c[0]) && c[2] === "a") assert.ok(hot >= 22, c);
    if ("CD".includes(c[0]) && c[2] === "b") assert.ok(hot < 22, c);
  }
});

test("the seasons come where and when they do", () => {
  assert.deepEqual([1, 4, 7, 11].map((m) => kind(15, 48.8, m)), ["bare", "spring", null, "turning"]); // Paris
  assert.deepEqual([1, 5, 7, 9].map((m) => kind(26, 55.7, m)), ["snow", "spring", null, null]); // Moscow
  assert.deepEqual([1, 7].map((m) => kind(28, 62, m)), ["snow", null]); // Yakutsk
  assert.deepEqual([2, 8].map((m) => kind(9, 38, m)), ["green", "gold"]); // northern California
  assert.deepEqual([2, 8].map((m) => kind(3, -12.5, m)), ["lush", "straw"]); // Darwin
  assert.deepEqual([2, 8].map((m) => kind(3, 19, m)), ["straw", "lush"]); // Mumbai
  assert.deepEqual([1, 7].map((m) => kind(15, -42.9, m)), [null, "bare"]); // Hobart
  assert.deepEqual([1, 4, 7, 10].map((m) => kind(1, -3, m)), [null, null, null, null]); // the Amazon
  assert.equal(kind(14, 36.9, 1), "bare"); // Norfolk: bare, no snow
  assert.equal(landSeason(14, 36.9, on(1)).snow, 0);
  assert.ok(landSeason(15, 46, on(1), 1500).snow > 0.95 && landSeason(15, 46, on(7), 1500).snow === 0); // a snowline that comes and goes
});

test("nothing jumps from one day to the next, all year round", () => {
  // The fastest is eastern Siberia: 58 degrees from winter to summer is at most 0.5 a day, and snow goes over 5 degrees,
  // steepest in the middle (1.5 times), so 0.15 of it a day.
  for (const [k, lat] of [[15, 48], [26, 55], [28, 62], [14, 36], [9, 38], [3, 15], [3, -15], [11, 27], [7, 45], [29, 47]])
    for (let d = 0; d < 366; d++) {
      const a = landSeason(k, lat, on(1, 1) + d * 86400), b = landSeason(k, lat, on(1, 1) + (d + 1) * 86400);
      for (const f of ["snow", "bare", "brown", "dry"]) assert.ok(Math.abs((a[f] ?? 0) - (b[f] ?? 0)) < 0.155, `${k} ${f} day ${d}: ${a[f]} ${b[f]}`);
      for (const f of ["snow", "bare", "turn", "fresh", "brown"]) assert.ok(a[f] >= 0 && a[f] <= 1);
    }
});

test("the ground: snow in patches, less on rock; the ice stays as it is; the tropics keep their green", () => {
  const half = { ...landSeason(26, 55, on(1)), snow: 0.4 }, snowOn = (n, rock) => groundCoats("continental", half, n, rock).find(([h]) => h === SNOW)?.[1] ?? 0;
  assert.ok(snowOn(0) > 0.9 && snowOn(1) < 0.1);
  const deep = landSeason(26, 55, on(1));
  assert.ok(groundCoats("continental", deep, 0.5, true).at(-1)[1] < groundCoats("continental", deep, 0.5).at(-1)[1]);
  assert.deepEqual(groundCoats("ice", landSeason(30, -80, on(7))), []);
  assert.deepEqual(groundCoats("rainforest", landSeason(1, -3, on(7))), []);
});

test("the trees: oaks drop their leaves one by one and the same ones first, evergreens never; grass goes under the snow", () => {
  const s = { ...landSeason(15, 48.8, on(11)), bare: 0.5, turn: 1, snow: 0 }, bare = (u) => plantSeason("quercus", "oceanic", s, u, 0.5).bare;
  assert.ok(bare(0.2) && !bare(0.8));
  assert.ok(plantSeason("quercus", "oceanic", s, 0.8, 0.5).coats.length > 0);
  const deep = landSeason(26, 55, on(1));
  assert.ok(!plantSeason("quercus", "mediterranean", landSeason(9, 38, on(1)), 0.1, 0.1).bare); // live oaks
  assert.ok(!plantSeason("picea", "continental", deep, 0.1, 0.1).bare && plantSeason("picea", "continental", deep, 0.1, 0.1).coats.some(([h]) => h === SNOW));
  assert.ok(plantSeason("grass", "continental", deep, 0.5, 0.5).gone && !plantSeason("grass", "oceanic", landSeason(15, 48, on(7)), 0.01, 0.5).gone);
  assert.deepEqual(plantSeason("ceiba", "rainforest", landSeason(1, -3, on(1)), 0.5, 0.5), { gone: false, bare: false, coats: [] });
});

test("a bare oak: the same trunk, no leaves, within the budget", () => {
  for (let v = 0; v < VARIANTS; v++) {
    const f = plantForm("quercus", v), b = bareForm(f);
    assert.ok(b.triangles <= PLANT_TRIANGLES && b.bulbs.length === 0 && b.segments.length > f.segments.length);
    assert.deepEqual(b.segments.slice(0, f.segments.length), f.segments);
    assert.ok(Math.max(...b.segments.map((s) => s.b[1])) > 0.85, "as tall as it was");
  }
});

test("the cold keeps small things in, and the words fit", () => {
  assert.ok(stirring(0).butterflies === 0 && !stirring(2).frogs && stirring(20).butterflies === 1 && stirring(20).fireflies);
  for (const k of ["snow", "patches", "bare", "turning", "spring", "gold", "green", "straw", "lush"]) assert.ok(landLine(k, -7).length > 20 && landLine(k, 2) !== landLine(k, 3));
  assert.match(treeLine("quercus", 5, false, 0, { bare: true }), /bare oak/);
  assert.match(treeLine("picea", 5, false, 0, { snowy: true }), /spruce/);
  assert.equal(treeLine("quercus", 5), treeLine("quercus", 5, false, 0, {}));
});

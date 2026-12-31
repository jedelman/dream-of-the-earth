import test from "node:test";
import assert from "node:assert/strict";
import { snowing, snowVeil, snowSight, newSettle, settleStep, FLAKE_REST_S, flakeOf, flakeLines, flakeLine, snowLine } from "../web/js/snowfall.js";
import { usualTemp } from "../web/js/seasons.js";
import { weatherAt } from "../web/js/weather.js";

const share = (k, lat, lon, month) => { // the share of a month's hours with snow falling
  let n = 0, all = 0;
  for (let y = 2025; y < 2028; y++) for (let h = 0; h < 28 * 24; h += 4) {
    const u = Date.UTC(y, month - 1, 1, h) / 1000, w = weatherAt(lat, lon, u);
    all++; if (snowing(usualTemp(k, lat, u), w.cover, w.storm, k) > 0.1) n++;
  }
  return n / all;
};

test("it snows where and when it should: Moscow, Buffalo and Sapporo in January; never London, Norfolk or Quito", () => {
  for (const [k, la, lo] of [[26, 55.7, 37.6], [25, 42.9, -78.9], [26, 43, 141.3]]) {
    const jan = share(k, la, lo, 1);
    assert.ok(jan > 0.08 && jan < 0.6, `${la},${lo}: ${jan}`);
    assert.equal(share(k, la, lo, 7), 0);
  }
  for (const [k, la, lo] of [[15, 51.5, -0.1], [14, 36.85, -76.3], [15, -0.2, -78.5]]) assert.equal(share(k, la, lo, 1), 0);
});

test("no cloud, no snow; no cold, no snow; more cloud, more snow; dry winters and bitter cold bring less", () => {
  assert.equal(snowing(-5, 0.2), 0);
  assert.equal(snowing(3, 1, 1), 0);
  let last = 0;
  for (let c = 0.3; c <= 1; c += 0.05) { const a = snowing(-5, c); assert.ok(a >= last && a <= 1); last = a; }
  assert.ok(snowing(-5, 1, 0, 21) < snowing(-5, 1, 0, 26));
  assert.ok(snowing(-40, 1) < 0.5 * snowing(-5, 1) && snowing(-40, 1) > 0);
});

test("falling snow closes in the view, never opens it", () => {
  assert.equal(snowSight(50000, 0), 50000);
  assert.ok(Math.abs(snowSight(50000, 1) - 700) < 1e-6);
  assert.equal(snowSight(300, 1), 300); // already in fog
  let last = 50000;
  for (let a = 0; a <= 1.001; a += 0.05) { const f = snowSight(50000, snowVeil(a)); assert.ok(f <= last + 1e-9 && f > 0); last = f; }
});

const run = (s, o, seconds, dt = 0.05) => { const events = []; for (let t = 0; t < seconds; t += dt) { s = settleStep(s, { amount: 0.8, speed: 0, grounded: true, wet: false, squeaked: false, dt, ...o }); if (s.event) events.push([s.event, t]); } return { s, events }; };

test("keep still and it settles, and one flake lands on your nose; then none for a while", () => {
  const { s, events } = run(newSettle(), {}, 60);
  assert.equal(s.k, 1);
  assert.deepEqual(events.map((e) => e[0]), ["flake"]);
  assert.ok(events[0][1] > 4.5 && events[0][1] < 6);
  assert.equal(run(newSettle(), {}, FLAKE_REST_S + 20).events.length, 2);
  assert.equal(run(newSettle(), { amount: 0 }, 60).events.length, 0);
});

test("run, fly or squeak and it comes off, said once; creep and it stays; in the water it melts, with nothing said", () => {
  const covered = run(newSettle(), {}, 60).s;
  for (const o of [{ speed: 12 }, { grounded: false }, { squeaked: true }]) {
    const { s, events } = run(covered, o, 1);
    assert.equal(s.k, 0);
    assert.deepEqual(events.map((e) => e[0]), ["shake"]);
  }
  assert.ok(run(covered, { speed: 3 }, 20).s.k > 0.95);
  const wet = run(covered, { grounded: false, wet: true }, 3);
  assert.ok(wet.s.k === 0 && wet.events.length === 0);
  const thin = { ...newSettle(), k: 0.1 };
  assert.equal(run(thin, { speed: 12 }, 1).events.length, 0); // too little to shake off
  assert.ok(run(covered, { amount: 0 }, 30).s.k < 0.8); // the snow over, it goes
});

test("a flake's shape goes by how cold it was where it grew; the same seed, the same flake", () => {
  const kinds = new Set();
  for (let seed = 1; seed < 400; seed++) for (const t of [0, -6, -14, -25]) {
    const f = flakeOf(t, seed);
    kinds.add(f.kind);
    assert.ok(f.up >= 0.4 && f.up <= 2.4 && f.grew < t);
    if (f.kind === "needle") assert.ok(f.grew <= -4 && f.grew > -9);
    if (f.kind === "star") assert.ok(f.grew <= -12 && f.grew > -19);
    if (f.kind === "column") assert.ok(f.grew <= -19);
    assert.deepEqual(flakeLines(f), flakeLines(flakeOf(t, seed)));
  }
  assert.deepEqual([...kinds].sort(), ["column", "needle", "plate", "sector", "star"]);
});

test("plates and stars are six-sided: turned a sixth of the way round, they're the same", () => {
  const key = (x, y) => `${Math.round(x * 1000) + 0},${Math.round(y * 1000) + 0}`, ends = (l) => l.flatMap(([a, b, c, d]) => [[a, b], [c, d]]);
  const C = Math.cos(Math.PI / 3), S = Math.sin(Math.PI / 3), shapes = new Set();
  for (const kind of ["plate", "sector", "star"]) for (let seed = 1; seed < 60; seed++) {
    const lines = flakeLines({ kind, seed }), pts = ends(lines);
    shapes.add(JSON.stringify(lines));
    for (const [x, y] of pts) {
      assert.ok(Math.hypot(x, y) < 1.1);
      const X = x * C - y * S, Y = x * S + y * C;
      assert.ok(pts.some(([p, q]) => Math.hypot(p - X, q - Y) < 1e-6), `${kind} ${seed} ${key(x, y)}`);
    }
  }
  assert.ok(shapes.size > 170); // hardly two alike
});

test("the words", () => {
  const f = { kind: "star", grew: -14.6, up: 2.04, seed: 1 };
  assert.equal(flakeLine(f, "Nyo", false), "A snowflake lands on Nyo's nose: a star with six feathered arms. It grew about 2.0 km up, where it's −15 °C.");
  assert.match(flakeLine(f, "Nyo", true), /All six sides match/);
  assert.match(flakeLine({ kind: "plate", grew: -2.2, up: 0.42 }, "Nyo", true), /about 400 m up, where it's −2 °C\.$/);
  assert.notEqual(snowLine(0.9), snowLine(0.4));
  assert.notEqual(snowLine(0.4), snowLine(0.1));
});

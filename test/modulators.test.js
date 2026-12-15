import test from "node:test";
import assert from "node:assert/strict";
import {
  POLYTOPES, BODIES, hull3, astralOf, astralPoints, astralShape, modulate, sameMods, stream, longitudes, MODS, MOD_INFO,
  TREE, GROUND, STAKES, PLINTH,
} from "../web/js/modulators.js";
import { makeSite, makeMove, parseMove, moveUri, OPS } from "../web/js/builds.js";

const T = Date.UTC(2026, 11, 15, 12) / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A hull is closed (every edge in exactly two faces, once each way), Euler's V - E + F = 2, and holds every point. */
function checkHull(P, faces) {
  const edges = new Map(), used = new Set();
  for (const [a, b, c] of faces) for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = `${p},${q}`; assert.ok(!edges.has(k), `edge ${k} twice`); edges.set(k, 1); used.add(p); }
  for (const k of edges.keys()) { const [p, q] = k.split(","); assert.ok(edges.has(`${q},${p}`), `edge ${k} has no twin`); }
  assert.equal(used.size - edges.size / 2 + faces.length, 2, "Euler");
  for (const f of faces) {
    const n = cross(sub(P[f[1]], P[f[0]]), sub(P[f[2]], P[f[0]])), l = Math.hypot(...n);
    for (const p of P) assert.ok(dot(n, sub(p, P[f[0]])) / l < 1e-6, "a point outside a face");
  }
}

test("hull3: a cube, a tetrahedron, and random clouds", () => {
  const cube = []; for (let m = 0; m < 8; m++) cube.push([m & 1 ? 1 : -1, m & 2 ? 1 : -1, m & 4 ? 1 : -1]);
  const cf = hull3(cube);
  assert.equal(cf.length, 12);
  checkHull(cube, cf);
  const tet = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.1, 0.1, 0.1]];
  assert.equal(hull3(tet).length, 4);
  checkHull(tet, hull3(tet));
  for (let s = 1; s <= 20; s++) {
    const r = stream(s), P = Array.from({ length: 60 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]);
    checkHull(P, hull3(P));
  }
  assert.deepEqual(hull3([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]]), [], "flat points have no hull");
});

test("polytopes: the right number of corners, all on the unit sphere", () => {
  const want = { "5-cell": 5, tesseract: 16, "16-cell": 8, "24-cell": 24, "600-cell": 120, penteract: 32, "5-orthoplex": 10 };
  for (const p of POLYTOPES) {
    assert.equal(p.verts.length, want[p.name], p.name);
    for (const v of p.verts) { assert.equal(v.length, p.dims); assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-12); }
  }
  // The 600-cell's corners are all a golden-ratio step from their nearest neighbours: 12 of them each.
  const six = POLYTOPES.find((p) => p.name === "600-cell").verts, d = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  const nearest = Math.min(...six.slice(1).map((v) => d(six[0], v)));
  assert.equal(six.filter((v) => Math.abs(d(six[0], v) - nearest) < 1e-9).length, 12);
});

test("the Hull of the Heavens: turned by the sky, the same for the same seed and moment", () => {
  assert.equal(longitudes(T).length, BODIES.length);
  for (let s = 1; s < 60; s++) {
    const seed = Math.imul(s, 2654435761) >>> 0, { polytope, planes } = astralOf(seed);
    assert.equal(planes.length, (polytope.dims * (polytope.dims - 1)) / 2);
    const P = astralPoints(seed, T);
    assert.equal(P.length, polytope.verts.length);
    for (const p of P) { assert.equal(p.length, 3); assert.ok(Math.hypot(...p) <= 1 + 1e-9); }
    checkHull(P, hull3(P));
    assert.deepEqual(astralPoints(seed, T), P, "deterministic");
  }
  // Every polytope turns up for some seed.
  const seen = new Set(); for (let s = 0; s < 400; s++) seen.add(astralOf(s).polytope.name);
  assert.equal(seen.size, POLYTOPES.length);
  // The sky moves it: a day later the Moon has turned its plane about 13 degrees.
  const a = astralPoints(7, T), b = astralPoints(7, T + 86400);
  assert.ok(a.some((p, i) => Math.hypot(...sub(p, b[i])) > 0.01));
  const shape = astralShape(7, T, 40);
  assert.ok(shape.pos.length > 0 && shape.pos.length === shape.col.length);
  for (let i = 0; i < shape.pos.length; i += 3) assert.ok(Math.hypot(shape.pos[i], shape.pos[i + 1], shape.pos[i + 2]) <= 20 + 1e-6);
});

/** A little scene: a 10 m box building (tag 0) on ground at 5 m, a tree (TREE), a square (GROUND) and a stake. */
function scene() {
  const g = { pos: [], col: [], tag: [] };
  const tri = (a, b, c, tag) => { g.pos.push(...a, ...b, ...c); g.col.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5); g.tag.push(tag, tag, tag); };
  const box = (x0, x1, y0, y1, z0, z1, tag) => {
    const q = (a, b, c, d) => { tri(a, b, c, tag); tri(a, c, d, tag); };
    q([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]); q([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]);
    q([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]); q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]);
    q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]);
  };
  box(40, 60, 5, 35, -60, -40, 0);
  box(80, 81, 5, 12, -80, -79, TREE);
  tri([0, 5.1, 0], [100, 5.1, 0], [100, 5.1, -100], GROUND);
  box(0, 0.5, 5, 7.6, -0.5, 0, STAKES);
  return g;
}
const ys = (g, want) => g.tag.flatMap((t, i) => (want(t) ? [g.pos[i * 3 + 1]] : []));
const opts = { side: 100, floor: 5 };

test("levitation lifts each building and tree, and leaves the ground", () => {
  const g = scene(), m = modulate(g, [{ op: "m_levitate", seed: 9 }], opts);
  assert.ok(Math.min(...ys(m.main, (t) => t === 0)) >= 5 + 6);
  assert.ok(Math.min(...ys(m.main, (t) => t === TREE)) >= 5 + 3);
  assert.deepEqual(ys(m.main, (t) => t === GROUND), ys(g, (t) => t === GROUND));
  assert.deepEqual(modulate(g, [{ op: "m_levitate", seed: 9 }], opts), m, "deterministic");
});

test("twist turns a building more the higher it goes, splitting tall walls", () => {
  const g = scene(), m = modulate(g, [{ op: "m_twist", seed: 3 }], opts);
  assert.ok(m.main.tag.length > g.tag.length, "walls were split");
  const at = (y) => m.main.tag.flatMap((t, i) => (t === 0 && Math.abs(m.main.pos[i * 3 + 1] - y) < 1e-9 ? [[m.main.pos[i * 3], m.main.pos[i * 3 + 2]]] : []));
  const corner = (pts) => pts.reduce((a, p) => (p[0] + p[1] > a[0] + a[1] ? p : a));
  const bottom = corner(at(5)), top = corner(at(35));
  assert.deepEqual(bottom.map((x) => Math.round(x * 1e6) / 1e6), [60, -40], "the base doesn't turn");
  assert.ok(Math.hypot(top[0] - 60, top[1] + 40) > 1, "the top does");
  // A turn about the building's own middle: every point keeps its distance from the axis.
  const r = (x, z) => Math.hypot(x - 50, z + 50);
  assert.ok(Math.abs(r(...top) - r(60, -40)) < 1e-6);
});

test("the hanging city: buildings upside down above a ground in the sky", () => {
  const g = scene(), m = modulate(g, [{ op: "m_hang", seed: 5 }], opts);
  const b = ys(m.main, (t) => t === 0), ground = ys(m.main, (t) => t === GROUND);
  assert.ok(Math.min(...b) > 35, "the lowest roof is above where the roof was");
  const sky = Math.max(...ground);
  assert.ok(sky > Math.max(...b) - 0.2 && sky < Math.max(...b) + 2, "it hangs from the sky ground");
  assert.deepEqual(ys(m.main, (t) => t === STAKES), ys(g, (t) => t === STAKES), "the stakes stay put");
});

test("crystal moves the walls into crystal and adds shards above them", () => {
  const g = scene(), m = modulate(g, [{ op: "m_crystal", seed: 2 }], opts);
  assert.equal(ys(m.main, (t) => t === 0).length, 0);
  assert.ok(m.crystal.tag.filter((t) => t === 0).length === g.tag.filter((t) => t === 0).length);
  const shards = ys(m.crystal, (t) => t === STAKES);
  assert.ok(shards.length >= 14 * 24 && Math.min(...shards) > 30, "shards float");
  for (let i = 0; i < m.crystal.col.length; i++) assert.ok(m.crystal.col[i] >= 0.6 && m.crystal.col[i] <= 1);
});

test("the Hull of the Heavens sits above the site; ghost flags ride through every modulator", () => {
  const g = scene(); g.gh = g.tag.map((t) => (t === 0 ? 1 : 0));
  const mods = MODS.map((op, i) => ({ op, seed: 100 + i }));
  const m = modulate(g, mods, opts);
  assert.equal(m.astral.length, 1);
  const [a] = m.astral;
  assert.ok(a.centre[0] > 0 && a.centre[0] < 100 && a.centre[2] < 0 && a.centre[2] > -100 && a.size > 20);
  assert.ok(a.centre[1] - a.size / 2 > 5, "above the ground");
  for (const out of [m.main, m.crystal]) {
    assert.equal(out.gh.length, out.tag.length);
    assert.equal(out.pos.length, out.tag.length * 3);
    for (let i = 0; i < out.tag.length; i++) if (out.tag[i] === 0) assert.equal(out.gh[i], 1);
  }
  assert.ok(sameMods(mods, mods.map((x) => ({ ...x }))));
  assert.ok(!sameMods(mods, mods.slice(1)));
  for (const op of MODS) assert.ok(MOD_INFO[op]?.title && MOD_INFO[op]?.about, op);
});

test("impossible moves are moves: whole-site only, round-trip through a record", () => {
  const J = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", now = new Date("2026-12-15T12:00:00Z");
  const site = parseMove(makeSite({ lat: 36.85, lon: -76.29, side: 120, seed: 1, now }), moveUri(J, "3mabcdefghijk"), T);
  const root = site.chain;
  const rec = makeMove({ chain: root, op: "m_astral", seed: 42, now: new Date("2026-12-15T12:00:00Z") });
  const back = parseMove(rec, moveUri(J, "3mabcdefghijl"), T);
  assert.equal(back.chain.at(-1).op, "m_astral");
  assert.throws(() => makeMove({ chain: root, op: "m_twist", target: "SITE", seed: 1 }));
  assert.equal(parseMove({ ...rec, target: "SITE" }, moveUri(J, "3mabcdefghijm"), T), null);
  assert.ok(MODS.every((op) => !OPS.includes(op)));
});

test("each polytope knows its edges, and the Hull carries them as lines", () => {
  const want = { "5-cell": 10, tesseract: 32, "16-cell": 24, "24-cell": 96, "600-cell": 720, penteract: 80, "5-orthoplex": 40 };
  for (const p of POLYTOPES) assert.equal(p.edges.length, want[p.name], p.name);
  for (let s = 0; s < 30; s++) {
    const shape = astralShape(s, T, 30), { polytope } = astralOf(s);
    assert.equal(shape.lines.length, polytope.edges.length * 6);
  }
});

test("a plinth stays on the ground when its building floats, hangs, turns or turns to crystal", () => {
  const g = scene();
  g.pos.push(40, 4, -40, 60, 4, -40, 60, 5, -40);
  g.col.push(...Array(9).fill(0.5));
  g.tag.push(PLINTH, PLINTH, PLINTH);
  for (const op of ["m_levitate", "m_hang", "m_crystal", "m_twist"]) assert.deepEqual(ys(modulate(g, [{ op, seed: 1 }], opts).main, (t) => t === PLINTH), [4, 4, 5], op);
});

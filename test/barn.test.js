import test from "node:test";
import assert from "node:assert/strict";
import { makeSite, makeMove, makeRatify, parseMove, parseRatify, whatStands, moveUri, OPS, MODS, SITE } from "../web/js/builds.js";
import { barnRaising, namesText, hueOf, raisingHues, lanterns, bookTally, newlyRaised, BARN_S, BARN_MIN, LANTERN_SPACING } from "../web/js/barn.js";
import { makeAtlasRecord, parseAtlasRecord, atlasKey } from "../web/js/atlas-record.js";

const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", CLAUDE = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb", KIN = "did:plc:cccccccccccccccccccccccc";
const FOURTH = "did:plc:dddddddddddddddddddddddd";
const T0 = Date.parse("2026-12-15T12:00:00Z") / 1000;
const at = (s) => new Date((T0 + s) * 1000);
let tick = 0;
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
const tid = () => { let n = tick++, s = ""; for (let i = 0; i < 11; i++) { s = B32[n % 32] + s; n = Math.floor(n / 32); } return `3m${s}`; };
const move = (did, value, s) => { const uri = moveUri(did, tid()); return { uri, ...parseMove(value, uri, T0 + s + 10) }; };
const ratify = (did, chain, s = 0) => ({ did, ...parseRatify(makeRatify({ chain, now: at(s) }), T0 + s + 10) });

/** Jason stakes a site, Claude proposes a pattern on it and Jason ratifies it; Kin ratifies the site; who else tends is up to each test. */
function aSite(s0 = 0) {
  const site = move(JASON, makeSite({ lat: 36.86, lon: -76.29, seed: 7, now: at(s0) }), s0);
  const p = move(CLAUDE, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(s0 + 60) }), s0 + 60);
  return { site, p };
}

test("tending: whatStands keeps the latest each person made or ratified anything at a site, newest first", () => {
  const { site, p } = aSite();
  const [s] = whatStands({ moves: [site, p], ratifies: [ratify(KIN, site.chain, 120), ratify(JASON, p.chain, 300), ratify(KIN, site.chain, 30)], nowS: T0 + 400 });
  assert.deepEqual(s.tended.map((t) => t.did), [JASON, KIN, CLAUDE]);
  assert.equal(s.tended[0].at, T0 + 300); // Jason's ratification is later than his staking
  assert.equal(s.tended[1].at, T0 + 120); // Kin's later ratification, not the earlier one
  assert.equal(s.tended.length, new Set(s.tended.map((t) => t.did)).size);
});

test("a barn raising takes three people within a day; two, or three over more than a day, isn't one", () => {
  const { site, p } = aSite();
  const two = whatStands({ moves: [site, p], nowS: T0 + 400 })[0];
  assert.equal(barnRaising(two, T0 + 400), null);
  const three = whatStands({ moves: [site, p], ratifies: [ratify(KIN, site.chain, 200)], nowS: T0 + 400 })[0];
  assert.deepEqual(barnRaising(three, T0 + 400), [KIN, CLAUDE, JASON]);
  assert.equal(BARN_MIN, 3);
  // A day later Jason's staking is stale: two left.
  assert.equal(barnRaising(three, T0 + 61 + BARN_S), null);
  // A fourth tending revives it; the stale one stays out.
  const four = whatStands({ moves: [site, p], ratifies: [ratify(KIN, site.chain, 200), ratify(FOURTH, p.chain, BARN_S)], nowS: T0 + BARN_S + 30 })[0];
  assert.deepEqual(barnRaising(four, T0 + BARN_S + 30), [FOURTH, KIN, CLAUDE]);
  // Something dated far in the future doesn't count.
  assert.equal(barnRaising({ tended: [{ did: JASON, at: T0 }, { did: KIN, at: T0 }, { did: CLAUDE, at: T0 + 5000 }] }, T0), null);
  assert.equal(barnRaising(null, T0), null);
});

test("lanterns ring the rope, every tender's colour in turn, and come out the same each time", () => {
  const dids = [JASON, KIN, CLAUDE];
  const a = lanterns(120, dids), b = lanterns(120, dids);
  assert.deepEqual(a, b);
  assert.equal(a.n, 4 * Math.round(120 / LANTERN_SPACING));
  assert.equal(a.tris.pos.length, a.n * 36 * 9);
  assert.equal(a.tris.col.length, a.tris.pos.length);
  assert.equal(a.lines.pos.length, a.n * 6);
  for (let i = 0; i < a.tris.pos.length; i += 3) {
    const [x, y, z] = a.tris.pos.slice(i, i + 3);
    assert.ok(x >= -2.5 && x <= 122.5 && z <= 2.5 && z >= -122.5, `on the rope: ${x}, ${z}`);
    assert.ok(y > 5 && y < 16, `aloft: ${y}`);
  }
  for (const c of a.tris.col) assert.ok(c >= 0 && c <= 1);
  // Everyone at a raising gets their own colour, far apart even when their own hues all but match (Kin's and Claude's do).
  assert.ok(Math.abs(hueOf(KIN) - hueOf(CLAUDE)) < 0.01);
  const hues = raisingHues(dids), gap = (x, y) => Math.min(Math.abs(x - y), 1 - Math.abs(x - y));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(gap(hues[i], hues[j]) > 0.33 - 1e-9, `${hues}`);
  const other = [CLAUDE, KIN, JASON], again = raisingHues(other); // listed in another order, the same colour for each
  for (const d of dids) assert.equal(again[other.indexOf(d)], hues[dids.indexOf(d)]);
  assert.equal(raisingHues([JASON])[0], hueOf(JASON));
  // A small site still gets two on each side; nobody, none.
  assert.equal(lanterns(10, dids).n, 8);
  assert.equal(lanterns(120, []).n, 0);
  // Lanterns stand on the ground they're given.
  const hill = lanterns(120, dids, () => 30);
  assert.ok(Math.min(...hill.lines.pos.filter((_, i) => i % 3 === 1)) >= 32);
});

test("namesText reads as a list", () => {
  assert.equal(namesText(["@a"]), "@a");
  assert.equal(namesText(["@a", "@b"]), "@a and @b");
  assert.equal(namesText(["@a", "@b", "@c"]), "@a, @b and @c");
});

test("the pattern book fills with your own moves that stand, at when they were first ratified", () => {
  const { site, p } = aSite();
  const q = move(JASON, makeMove({ chain: p.chain, op: "path_network", seed: 3, now: at(120) }), 120);
  const sites = whatStands({ moves: [site, p, q], ratifies: [ratify(KIN, q.chain, 500), ratify(CLAUDE, q.chain, 400)], nowS: T0 + 900 });
  // Jason's: the path network stands (ratified first by Claude at 400); his staking doesn't count as a pattern.
  assert.deepEqual(newlyRaised(sites, JASON), { path_network: T0 + 400 });
  assert.deepEqual(newlyRaised(sites, CLAUDE), { p37_house_cluster: T0 + 500 }); // only Kin ratified Claude's move
  assert.deepEqual(newlyRaised(sites, JASON, { path_network: T0 }), {}); // already in the book, earlier
  assert.deepEqual(newlyRaised(sites, JASON, { path_network: T0 + 9999 }), { path_network: T0 + 400 }); // an earlier time wins
  assert.deepEqual(newlyRaised(sites, null), {});
  // A sketch nobody ratified isn't raised.
  const sketchOnly = whatStands({ moves: [site, p, q], ratifies: [ratify(KIN, site.chain, 500)], nowS: T0 + 900 });
  assert.deepEqual(newlyRaised(sketchOnly, CLAUDE), {});
  assert.ok(!(SITE in newlyRaised(sites, JASON)));
});

test("the tally counts patterns and impossible things, and names the impossible ones only once there are some", () => {
  const t0 = bookTally({}, OPS, MODS);
  assert.equal(t0.words, `patterns raised 0 of ${OPS.length}`);
  const t = bookTally({ [OPS[0]]: 1, [OPS[3]]: 2, [MODS[1]]: 3, nonsense: 4 }, OPS, MODS);
  assert.deepEqual([t.patterns, t.of, t.weird, t.ofWeird], [2, OPS.length, 1, MODS.length]);
  assert.equal(t.words, `patterns raised 2 of ${OPS.length} · impossible things 1 of ${MODS.length}`);
});

test("the pattern book rides in the atlas record, checked on the way back in", () => {
  const been = { nodes: {}, marks: {}, basins: {}, seen: new Set(), patterns: { path_network: T0, m_twist: T0 + 5, "Not A Key": T0 } };
  const rec = makeAtlasRecord({}, T0 * 1000, been);
  assert.deepEqual(rec.patterns, [{ key: "path_network", at: T0 }, { key: "m_twist", at: T0 + 5 }]);
  const back = parseAtlasRecord(JSON.parse(JSON.stringify({ ...rec, patterns: [...rec.patterns, { key: "../evil", at: 1 }, { key: "x".repeat(80), at: 1 }, { key: "p1_ok", at: -5 }] })));
  assert.deepEqual(back.patterns, { path_network: T0, m_twist: T0 + 5 });
  assert.notEqual(atlasKey({}, been), atlasKey({}, { ...been, patterns: {} }));
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skyAt, clockText, solarHour, litFraction, litWindows, splitPanes, paneColours, residents, napping, LIT, UNLIT, DARK_PANE, MAX_RESIDENTS } from "../web/js/livedin.js";
import { initSync, subdivide_parcel, list_operators } from "../web/vendor/street-smarts/street_smarts_web.js";
import { makePlanner, M_PER_DEG } from "../web/js/plan.js";
import { makeSite, makeMove, parseMove, chainKeys, moveUri } from "../web/js/builds.js";

const T = Date.UTC(2026, 11, 15, 16, 0, 0) / 1000; // 16:00 UTC, 15 December 2026
const SYDNEY = [-33.87, 151.21], NORFOLK = [36.87, -76.3];

test("the sky over a place: day in Norfolk, night in Sydney, told by the sun", () => {
  const syd = skyAt(...SYDNEY, T), nor = skyAt(...NORFOLK, T);
  assert.equal(syd.part, "night");
  assert.ok(syd.sun.altitude < -18);
  assert.equal(clockText(syd.hour), "2:04 a.m."); // UTC + 151.21°/15 = 10 h 05 min, less the minute's rounding down
  assert.match(syd.words, /^Night there: by the sun it's 2:04 a\.m\., and the Moon is (up, \d+% lit|down)\.$/);
  assert.equal(nor.part, "day");
  assert.equal(nor.words, `Day there: by the sun it's ${clockText(nor.hour)}`);
  assert.equal(clockText(0), "12:00 a.m.");
  assert.equal(clockText(12.5), "12:30 p.m.");
  assert.equal(clockText(23.99), "11:59 p.m.");
  assert.ok(Math.abs(solarHour(0, T) - 16) < 1e-9);
});

test("windows: none lit by day, most in the evening, fewer by 3 a.m., the same on every phone", () => {
  const lon = NORFOLK[1], at = (h) => T + ((h - solarHour(lon, T) + 48) % 24) * 3600; // when it's h o'clock by the sun
  const count = (h) => litWindows(400, 9, skyAt(...NORFOLK, at(h)), at(h), lon).reduce((a, b) => a + b, 0);
  assert.equal(count(12), 0);
  assert.equal(litFraction(skyAt(...NORFOLK, at(12))), 0);
  const eve = count(20.5), late = count(3);
  assert.ok(eve > 200, `evening ${eve}`);
  assert.ok(late < eve / 2, `3 a.m. ${late}`);
  assert.deepEqual(litWindows(400, 9, skyAt(...NORFOLK, at(20.5)), at(20.5), lon), litWindows(400, 9, skyAt(...NORFOLK, at(20.5)), at(20.5), lon));
  // A window lit at 3 a.m. was lit at 11 p.m. too: they go dark one by one, they don't come back on.
  const a = litWindows(400, 9, skyAt(...NORFOLK, at(23)), at(23), lon), b = litWindows(400, 9, skyAt(...NORFOLK, at(3)), at(3), lon); // the same night
  assert.ok(b.every((x, i) => !x || a[i]));
});

test("panes are found by their colour, two triangles a window, and coloured lit or dark", () => {
  const tri = (c) => ({ pos: Array(9).fill(1), col: [...c, ...c, ...c], tag: [5, 5, 5] });
  const all = [tri([0.8, 0.8, 0.7]), tri(DARK_PANE), tri(DARK_PANE), tri([0.5, 0.3, 0.1]), tri(DARK_PANE), tri(DARK_PANE)];
  const t = { pos: all.flatMap((x) => x.pos), col: all.flatMap((x) => x.col), tag: all.flatMap((x) => x.tag) };
  const { rest, panes, windows } = splitPanes(t);
  assert.equal(windows, 2);
  assert.equal(rest.pos.length / 9, 2);
  assert.equal(panes.pos.length / 9, 4);
  assert.equal(panes.tag.length, 12);
  const col = paneColours(panes, Uint8Array.from([0, 1]));
  assert.deepEqual([...col.slice(0, 3)].map((x) => +x.toFixed(3)), UNLIT);
  assert.deepEqual([...col.slice(18, 21)].map((x) => +x.toFixed(3)), LIT);
});

// A grown building to live in: the same sequence as plan.test.js, up to its sunny place.
initSync({ module: fs.readFileSync(new URL("../web/vendor/street-smarts/street_smarts_web_bg.wasm", import.meta.url)) });
const planner = makePlanner({ subdivide_parcel, list_operators });
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
let tick = 0;
const tid = () => { let k = tick++, s = ""; for (let i = 0; i < 11; i++) { s = B32[k % 32] + s; k = Math.floor(k / 32); } return `3m${s}`; };
const NOW = new Date("2026-12-15T12:00:00Z"), NOW_S = NOW.getTime() / 1000 + 10, JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";
function grown() {
  let chain = parseMove(makeSite({ lat: 36.86, lon: -76.29, side: 120, seed: 7, now: NOW }), moveUri(JASON, tid()), NOW_S).chain, g = planner.grow(chain, chainKeys(chain));
  for (const [i, step] of ["p29_density_rings@SITE", "p37_house_cluster@SITE", "path_network", "p53_main_gateways", "p95_building_complex@BLOCK", "p21_four_story_limit", "p108_connected_buildings", "p96_number_of_stories", "p107_wings_of_light", "p161_sunny_place"].entries()) {
    let [op, target = "*"] = step.split("@");
    if (target === "BLOCK") target = g.plan.parcels.find((p) => /^BLOCK_/.test(p.spec ?? "") || /^BLOCK_/.test(p.id)).id;
    chain = parseMove(makeMove({ chain, op, target, seed: 7 + i, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
    g = planner.grow(chain, chainKeys(chain));
  }
  return g.plan;
}

test("who lives there: in the squares, the same every time, and someone napping in the sunny place at midday", () => {
  const plan = grown(), side = 120, rs = residents(plan, { side, seed: 7 });
  assert.ok(rs.length > 0 && rs.length <= MAX_RESIDENTS);
  assert.deepEqual(residents(plan, { side, seed: 7 }), rs);
  for (const r of rs) {
    assert.ok(r.kind === "bunny" || r.kind === "bird");
    assert.ok(r.x >= 0 && r.x <= side && r.z <= 0 && r.z >= -side, `${r.key} on the site`);
  }
  const sunny = rs.filter((r) => r.sunny);
  assert.equal(sunny.length, plan.open_space.filter((o) => /sunny/.test(o.id)).length ? 1 : 0, "a sunny place has its napper");
  const lon = NORFOLK[1], noon = T + ((13 - solarHour(lon, T) + 48) % 24) * 3600, night = noon + 12 * 3600;
  for (const r of sunny) {
    assert.equal(napping(r, skyAt(...NORFOLK, noon)), true);
    assert.equal(napping(r, skyAt(...NORFOLK, night)), false);
  }
  assert.ok(rs.filter((r) => !r.sunny).every((r) => !napping(r, skyAt(...NORFOLK, noon))));
  // South of the equator the drawing is mirrored, and so are they: still on the site.
  for (const r of residents(plan, { side, south: true, seed: 7 })) assert.ok(r.z <= 0 && r.z >= -side);
  assert.ok(M_PER_DEG > 100000);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import { initSync, subdivide_parcel, list_operators } from "../web/vendor/street-smarts/street_smarts_web.js";
import { makePlanner } from "../web/js/plan.js";
import { makeSite, makeMove, parseMove, chainKeys, moveUri } from "../web/js/builds.js";

// buildings.js imports "three" as the page's import map names it; point that at the vendored copy.
const THREE_URL = new URL("../web/vendor/three.module.js", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) { return n(s === "three" ? ${JSON.stringify(THREE_URL)} : s, c); }`)}`);
const { growthTriangles, siteTriangles } = await import("../web/js/buildings.js");

initSync({ module: fs.readFileSync(new URL("../web/vendor/street-smarts/street_smarts_web_bg.wasm", import.meta.url)) });
const planner = makePlanner({ subdivide_parcel, list_operators });

const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", KIN = "did:plc:cccccccccccccccccccccccc";
const NOW = new Date("2026-12-15T12:00:00Z"), NOW_S = NOW.getTime() / 1000 + 10;
const SEQUENCE = [
  "p29_density_rings@SITE", "p37_house_cluster@SITE", "path_network", "p53_main_gateways", "p95_building_complex@BLOCK",
  "p21_four_story_limit", "p108_connected_buildings", "p96_number_of_stories", "p107_wings_of_light", "p117_sheltering_roof",
  "p118_roof_garden", "p119_arcades", "p127_intimacy_gradient", "p197_thick_walls", "p116_cascade_of_roofs",
  "p221_natural_doors_and_windows", "p171_tree_places", "m_twist",
];
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
let tick = 0;
const tid = () => { let k = tick++, s = ""; for (let i = 0; i < 11; i++) { s = B32[k % 32] + s; k = Math.floor(k / 32); } return `3m${s}`; };

/** Every step of growing a site: { op, before, after } with each a { plan, mods }. */
function steps() {
  let chain = parseMove(makeSite({ lat: 36.86, lon: -76.29, side: 120, seed: 7, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
  let grown = planner.grow(chain, chainKeys(chain));
  const root = chain[0], out = [{ op: "site", before: null, after: { plan: grown.plan, mods: grown.mods } }];
  SEQUENCE.forEach((step, i) => {
    let [op, target = "*"] = step.split("@");
    if (target === "BLOCK") target = grown.plan.parcels.find((p) => /^BLOCK_/.test(p.spec ?? "") || /^BLOCK_/.test(p.id)).id;
    chain = parseMove(makeMove({ chain, op, target, seed: 7 + i, now: NOW }), moveUri(i % 2 ? JASON : KIN, tid()), NOW_S).chain;
    const was = { plan: grown.plan, mods: grown.mods };
    grown = planner.grow(chain, chainKeys(chain));
    out.push({ op, before: was, after: { plan: grown.plan, mods: grown.mods } });
  });
  return { root, out };
}

const count = (t) => (t?.pos.length ?? 0) / 9;
const keys = (t) => {
  const out = [];
  for (let i = 0; t && i < t.pos.length; i += 9) {
    const v = [];
    for (let j = 0; j < 3; j++) v.push([0, 1, 2].map((a) => Math.round(t.pos[i + j * 3 + a] * 100)).join(","));
    out.push(v.sort().join("|"));
  }
  return out;
};
const flat = () => 0;
const { root, out: STEPS } = steps();

test("each step of growing splits the building exactly: what carries on, what rises, what grows", () => {
  for (const s of STEPS) {
    const g = growthTriangles(root, s.before, s.after, flat);
    const whole = siteTriangles({ root, stands: s.after.plan, standsMods: s.after.mods }, flat);
    const parts = count(g.base.solid) + count(g.rise.solid) + count(g.grow.solid) + count(g.base.crystal) + count(g.rise.crystal) + count(g.grow.crystal);
    assert.equal(parts, count(whole.solid) + count(whole.crystal), s.op);
  }
});

test("a pattern that adds a roof raises only the roof: the walls it had stay put", () => {
  const s = STEPS.find((x) => x.op === "p117_sheltering_roof");
  const g = growthTriangles(root, s.before, s.after, flat);
  const had = new Set(keys(siteTriangles({ root, stands: s.before.plan, standsMods: s.before.mods }, flat).solid));
  assert.ok(count(g.rise.solid) > 0);
  assert.equal(count(g.grow.solid), 0);
  assert.ok(keys(g.rise.solid).every((k) => !had.has(k)), "everything that rises is new");
  assert.ok(keys(g.base.solid).every((k) => had.has(k)), "everything that stays was there");
});

test("a pattern with nothing to show moves nothing, and an impossible thing raises the whole building", () => {
  const quiet = STEPS.find((x) => x.op === "p127_intimacy_gradient"), g = growthTriangles(root, quiet.before, quiet.after, flat);
  assert.equal(count(g.rise.solid) + count(g.grow.solid), 0);
  const twist = STEPS.find((x) => x.op === "m_twist"), w = growthTriangles(root, twist.before, twist.after, flat);
  assert.equal(count(w.base.solid), 0);
  assert.ok(count(w.rise.solid) > 0);
});

test("a building that gets taller grows from its old height", () => {
  const s = STEPS.find((x) => x.op === "p171_tree_places");
  const taller = structuredClone(s.after.plan), b = taller.buildings[0];
  b.height_m *= 1.5;
  const g = growthTriangles(root, s.after, { plan: taller, mods: s.after.mods }, flat);
  assert.ok(count(g.grow.solid) > 0);
  assert.equal(count(g.rise.solid), 0);
  assert.ok(Math.abs(g.grow.from - 1 / 1.5) < 0.01, `from ${g.grow.from}`);
});

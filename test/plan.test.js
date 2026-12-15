import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { initSync, subdivide_parcel, list_operators } from "../web/vendor/street-smarts/street_smarts_web.js";
import { makePlanner, fingerprint, titleOf } from "../web/js/plan.js";
import { makeSite, makeMove, parseMove, chainKeys, moveUri, OPS, MODS, SITE, SITE_ID } from "../web/js/builds.js";

initSync({ module: fs.readFileSync(new URL("../web/vendor/street-smarts/street_smarts_web_bg.wasm", import.meta.url)) });
const engine = { subdivide_parcel, list_operators };

const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", KIN = "did:plc:cccccccccccccccccccccccc";
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
let tick = 0;
const tid = () => { let n = tick++, s = ""; for (let i = 0; i < 11; i++) { s = B32[n % 32] + s; n = Math.floor(n / 32); } return `3m${s}`; };
const NOW = new Date("2026-12-15T12:00:00Z"), NOW_S = NOW.getTime() / 1000 + 10;

// The sequence that grows a 120 m site into two buildings with roofs, rooms, windows, doors and trees (found 12-15).
const SEQUENCE = [
  "p29_density_rings@SITE", "p37_house_cluster@SITE", "path_network", "p53_main_gateways", "p95_building_complex@BLOCK",
  "p21_four_story_limit", "p108_connected_buildings", "p96_number_of_stories", "p107_wings_of_light", "p117_sheltering_roof",
  "p118_roof_garden", "p119_arcades", "p127_intimacy_gradient", "p197_thick_walls", "p116_cascade_of_roofs",
  "p129_common_areas_at_the_heart", "p130_entrance_room", "p131_the_flow_through_rooms", "p133_staircase_as_a_stage",
  "p221_natural_doors_and_windows", "p110_main_entrance", "p102_family_of_entrances", "p160_building_edge",
  "p161_sunny_place", "p126_something_roughly_in_the_middle", "p172_garden_growing_wild", "p171_tree_places",
];

/** Grow a site through the sequence as two players taking turns would, writing real records. */
function build(planner, { side = 120, seed = 7 } = {}) {
  const siteUri = moveUri(JASON, tid());
  let chain = parseMove(makeSite({ lat: 36.86, lon: -76.29, side, seed, now: NOW }), siteUri, NOW_S).chain;
  let grown = planner.grow(chain, chainKeys(chain));
  SEQUENCE.forEach((step, i) => {
    let [op, target = "*"] = step.split("@");
    if (target === "BLOCK") target = grown.plan.parcels.find((p) => /^BLOCK_/.test(p.spec ?? "") || /^BLOCK_/.test(p.id)).id;
    const uri = moveUri(i % 2 ? JASON : KIN, tid());
    chain = parseMove(makeMove({ chain, op, target, seed: seed + i, now: NOW }), uri, NOW_S).chain;
    grown = planner.grow(chain, chainKeys(chain));
  });
  return { chain, grown };
}

test("the vendored engine knows exactly the patterns a move record may name", () => {
  assert.deepEqual(JSON.parse(list_operators()).map((o) => o.name), OPS);
});

test("a chain of moves grows two buildings, and every step runs", () => {
  const { grown } = build(makePlanner(engine));
  assert.equal(grown.steps.length, SEQUENCE.length + 1);
  assert.deepEqual(grown.steps.filter((s) => !s.ok), []);
  const p = grown.plan;
  assert.ok(p.buildings.length >= 1);
  assert.ok(p.buildings.every((b) => b.height_m > 3 && b.floors >= 1 && b.openings.length > 0));
  assert.ok(p.trees.length > 10);
});

test("the same moves grow the same plan, cached or from scratch, on a fresh engine or not", () => {
  const a = makePlanner(engine), b = makePlanner(engine);
  const one = build(a), again = b.grow(one.chain, chainKeys(one.chain));
  assert.equal(fingerprint(again.json), fingerprint(one.grown.json));
  assert.equal(again.json, one.grown.json);
  // Pinned: if this changes after re-vendoring street-smarts, every standing building would change shape. Re-pin only
  // on purpose (and say so in the PR), never to make the test pass.
  assert.equal(fingerprint(one.grown.json), "7aea88e5");
});

test("a move that can't run on what's below it changes nothing and says why", () => {
  const planner = makePlanner(engine);
  const site = parseMove(makeSite({ lat: 0, lon: 0, seed: 1, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
  const chain = parseMove(makeMove({ chain: site, op: "p117_sheltering_roof", seed: 2, now: NOW }), moveUri(KIN, tid()), NOW_S).chain;
  const grown = planner.grow(chain, chainKeys(chain));
  assert.equal(grown.steps[1].ok, false);
  assert.ok(grown.steps[1].why.length > 0);
  assert.equal(grown.json, planner.grow(site, chainKeys(site)).json);
});

test("on a bare site, the patterns offered start with laying it out", () => {
  const planner = makePlanner(engine);
  const site = parseMove(makeSite({ lat: 0, lon: 0, seed: 1, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
  const t0 = performance.now();
  const offered = planner.options(planner.grow(site, chainKeys(site)));
  const ms = performance.now() - t0;
  const names = offered.map((o) => o.op);
  assert.ok(names.includes("p37_house_cluster"), names.join(" "));
  assert.equal(offered.find((o) => o.op === "p37_house_cluster").target, SITE_ID);
  assert.ok(!names.includes("p117_sheltering_roof"), "no roofs before there's a building");
  assert.ok(ms < 2000, `options took ${ms} ms`);
});

test("patterns have short names for people", () => {
  assert.equal(titleOf("p37_house_cluster", "Alexander et al., A Pattern Language, Pattern 37 (House Cluster)"), "House Cluster (37)");
  assert.equal(titleOf("path_network", "Alexander et al., APL — Patterns 52/98/120 (Network of Paths, …)"), "Network of Paths (52)");
  const planner = makePlanner(engine);
  for (const op of OPS) assert.ok(planner.info(op)?.title, op);
  assert.equal(planner.info(SITE), undefined);
});

test("impossible moves leave the plan alone and gather as mods, in order; each is offered once", () => {
  const planner = makePlanner(engine), { chain } = build(planner);
  const twisted = parseMove(makeMove({ chain, op: "m_twist", seed: 5, now: NOW }), moveUri(KIN, tid()), NOW_S).chain;
  const both = parseMove(makeMove({ chain: twisted, op: "m_crystal", seed: 6, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
  const plain = planner.grow(chain, chainKeys(chain)), grown = makePlanner(engine).grow(both, chainKeys(both));
  assert.equal(grown.json, plain.json);
  assert.deepEqual(grown.mods, [{ op: "m_twist", seed: 5 }, { op: "m_crystal", seed: 6 }]);
  assert.ok(grown.steps.slice(-2).every((s) => s.ok));
  assert.deepEqual(plain.mods, []);
  // A pattern after an impossible move still grows, and keeps the mods.
  const more = parseMove(makeMove({ chain: twisted, op: "p118_roof_garden", seed: 9, now: NOW }), moveUri(JASON, tid()), NOW_S).chain;
  assert.deepEqual(planner.grow(more, chainKeys(more)).mods, [{ op: "m_twist", seed: 5 }]);
  const offered = planner.options(grown).filter((o) => MODS.includes(o.op)).map((o) => o.op);
  assert.deepEqual(offered, MODS.filter((op) => op !== "m_twist" && op !== "m_crystal"));
  assert.ok(planner.info("m_astral").impossible);
});

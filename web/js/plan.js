// Plans: what a chain of moves grows. Every move is one of Christopher Alexander's patterns applied by street-smarts'
// engine (vendored as WebAssembly, web/vendor/street-smarts/), and the same chain grows the same plan on every phone, so
// a building travels as its moves, never as geometry. Plans are drawn north-up in a sandbox square at (0°, 0°), where a
// degree is 111,320 m both ways; buildings.js places that square at the site. Pure apart from the engine it is given.
import { SITE, SITE_ID, OPS, MODS, isMod } from "./builds.js";
import { MOD_INFO } from "./modulators.js";

export const M_PER_DEG = 111320;
const CACHE = 48; // grown plans kept, by key

/** A bare site: a square of grass `side` metres across, nothing on it yet. */
export function freshPlan(side) {
  const d = side / M_PER_DEG;
  const ring = [[0, 0], [d, 0], [d, d], [0, d], [0, 0]].map(([lng, lat]) => ({ lng, lat }));
  return {
    id: "site", bbox_wgs84: [0, 0, d, d],
    parcels: [{ id: SITE_ID, polygon: { outer: ring, holes: [] }, area_acres: (side * side) / 4046.8564224, use_category: null, spec: null }],
    buildings: [], streets: [], open_space: [], boundaries: [{ id: "site_perimeter", centerline: ring, kind: "jurisdictional" }],
    activity_nodes: [], pattern_fields: [], trees: [], ground_cover: [], transit: [],
    metadata: { source: "dream-of-the-earth", fetched_at: "0", license: "MIT", layer_provenance: {}, label: "site" },
  };
}

/** A pattern's short name for people: "House Cluster (37)". */
export function titleOf(op, display = "") {
  const m = /Pattern (\d+) \(([^)]+)\)/.exec(display);
  if (m) return `${m[2]} (${m[1]})`;
  const named = { block_grouping: "Block Grouping", path_network: "Network of Paths (52)", building_shape: "Building Shape" };
  return named[op] ?? op.replace(/^p\d+_/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/**
 * A planner over an initialised street-smarts module (`subdivide_parcel`, `list_operators`). It keeps the last few
 * plans by key, so a chain that grows by one move replays one move, not the whole building.
 */
export function makePlanner(engine) {
  const listed = JSON.parse(engine.list_operators());
  const info = new Map(listed.map((o) => [o.name, { title: titleOf(o.name, o.source?.display), about: o.description, source: o.source }]));
  for (const op of MODS) info.set(op, { ...MOD_INFO[op], impossible: true });
  const cache = new Map(); // key -> { json, plan, steps }

  const remember = (key, v) => {
    cache.delete(key);
    cache.set(key, v);
    while (cache.size > CACHE) cache.delete(cache.keys().next().value);
  };

  /** One move on a plan's JSON: the next JSON, or the engine's reason it can't. Never throws. */
  function apply(json, op, target, seed) {
    try {
      const out = JSON.parse(engine.subdivide_parcel(json, target, op, "null", BigInt(seed >>> 0)));
      return { json: JSON.stringify(out.neighborhood), plan: out.neighborhood };
    } catch (e) {
      return { error: String(e?.message ?? e).replace(/^Error:\s*/, "").slice(0, 300) };
    }
  }

  /**
   * Grows a chain (parsed entries, root first) with its keys (builds.chainKeys). A move that can't run on what's below
   * it changes nothing and says why, the same way on every phone. An impossible move (a modulator) leaves the plan as it
   * is and joins `mods`, which the drawing applies. Returns { plan, json, mods: [{ op, seed }], steps: [{ key, op, ok, why }] }.
   */
  function grow(chain, keys) {
    if (!chain.length || chain[0].op !== SITE) throw new Error("a plan grows from a site");
    let from = 0, at = null;
    for (let i = chain.length - 1; i >= 0; i--) {
      const hit = cache.get(keys[i]);
      if (hit) { from = i + 1; at = hit; remember(keys[i], hit); break; }
    }
    if (!at) {
      const plan = freshPlan(chain[0].side), json = JSON.stringify(plan);
      at = { json, plan, mods: [], steps: [{ key: keys[0], op: SITE, ok: true }] };
      remember(keys[0], at);
      from = 1;
    }
    for (let i = from; i < chain.length; i++) {
      const e = chain[i];
      if (isMod(e.op)) {
        at = { json: at.json, plan: at.plan, mods: [...at.mods, { op: e.op, seed: e.seed }], steps: [...at.steps, { key: keys[i], op: e.op, ok: true }] };
        remember(keys[i], at);
        continue;
      }
      const r = apply(at.json, e.op, e.target, e.seed);
      const step = r.error ? { key: keys[i], op: e.op, ok: false, why: r.error } : { key: keys[i], op: e.op, ok: true };
      at = r.error ? { ...at, steps: [...at.steps, step] } : { json: r.json, plan: r.plan, mods: at.mods, steps: [...at.steps, step] };
      remember(keys[i], at);
    }
    return at;
  }

  /** Where a pattern could go on a plan: the whole site, the raw site parcel, and the first block, as the plan has them. */
  function targetsFor(plan) {
    const out = ["*"];
    if (plan.parcels.some((p) => p.id === SITE_ID)) out.push(SITE_ID);
    const block = plan.parcels.find((p) => /^BLOCK_/.test(p.spec ?? "") || /^BLOCK_/.test(p.id));
    if (block) out.push(block.id);
    return out;
  }

  /**
   * The patterns that would change this plan, each at the first target where it does: what a player may propose next.
   * A pattern that runs but changes nothing isn't offered. Then the impossible things not yet done here, each once.
   */
  function options(grown) {
    const out = [], done = new Set(grown.mods.map((m) => m.op));
    for (const op of OPS) {
      for (const target of targetsFor(grown.plan)) {
        const r = apply(grown.json, op, target, 1);
        if (!r.error && r.json !== grown.json) { out.push({ op, target, ...info.get(op) }); break; }
      }
    }
    for (const op of MODS) if (!done.has(op)) out.push({ op, target: "*", ...info.get(op) });
    return out;
  }

  return { grow, options, info: (op) => info.get(op), names: () => listed.map((o) => o.name) };
}

/** A short fingerprint of a plan, for checking that every phone grew the same one. */
export function fingerprint(json) {
  let h = 2166136261;
  for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

let loading = null;
/** The browser's planner: loads the engine the first time it's asked for (368 KB gzipped). */
export function planner() {
  loading ??= import("../vendor/street-smarts/street_smarts_web.js").then(async (m) => { await m.default(); return makePlanner(m); });
  return loading;
}

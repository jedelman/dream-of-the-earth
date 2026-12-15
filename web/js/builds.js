// Building together: propose and ratify (Jason, 12-15: "Collaborative architecture - propose and ratify!").
//
// A building is the moves that made it, never its geometry. A move is one of Christopher Alexander's patterns applied
// to a plan (street-smarts' operators, see plan.js), with a seed, so every phone that replays the same moves grows
// the same building. Each move is a record in its maker's own repo (`org.jason-edelman.dream.move`). The first move
// of a site stakes it: where it stands, which way it faces, how big it is.
//
// A move stands as a stake, a ghost, until someone other than its maker ratifies it (`org.jason-edelman.dream.ratify`):
// Jason's research-watch rule, "only trust independent agreement", built into the walls. Every record carries the moves
// beneath it (its chain), so a building can be replayed from any one of them, and a ratification affirms the whole
// chain it carries: everything in it that the ratifier didn't make. Ratifications fade with the moon like cairns, and
// renewing one starts another moon; a move stands while any fresh ratification covers it, so a building stands as
// long as anyone tends any part of it, and the top floors fall before the foundations.
//
// A site is shown only to mutuals, unless its maker stakes it for everyone (Jason, 12-15: "allow buildings to be shared
// to publicly"). Then the site entry says so, and so does every record built on it (`public`, the buildings page's
// address, which the backlink index lists them under): each maker chooses it with their own record. A public site is
// open: anyone who may see it may build on it, and the buildings page shows it to anyone. Its entries count only while a
// record in their maker's own repo vouches for them (vouchedChain), so nobody can put words in a stranger's mouth.
//
// Records from other people are untrusted: every field is checked against hard caps (no text, no geometry, only
// pattern names from a fixed list, ids, integers). Pure, so Node can test it.
import { placeOf } from "./places.js";
import { WORLD_URL, fadeOf, MOON_S } from "./artifacts.js";

export const MOVE = "org.jason-edelman.dream.move";
export const RATIFY = "org.jason-edelman.dream.ratify";
/** The public buildings page: every record on a public site points here, so the backlink index can list them. */
export const PUBLIC_URL = "https://dream-of-the-earth.jason-edelman.org/buildings";
export { MOON_S };

/** street-smarts' 39 pattern operators, in its registry's order (plan.test.mjs checks this against the wasm). */
export const OPS = [
  "p29_density_rings", "p37_house_cluster", "p95_building_complex", "block_grouping", "path_network",
  "p53_main_gateways", "p107_wings_of_light", "building_shape", "p61_small_public_squares", "p21_four_story_limit",
  "p108_connected_buildings", "p96_number_of_stories", "p117_sheltering_roof", "p118_roof_garden",
  "p124_activity_pockets", "p119_arcades", "p127_intimacy_gradient", "p197_thick_walls", "p116_cascade_of_roofs",
  "p129_common_areas_at_the_heart", "p130_entrance_room", "p131_the_flow_through_rooms", "p133_staircase_as_a_stage",
  "p221_natural_doors_and_windows", "p192_windows_overlooking_life", "p164_street_windows",
  "p165_opening_to_the_street", "p100_pedestrian_street", "p110_main_entrance", "p102_family_of_entrances",
  "p160_building_edge", "p34_interchange", "p87_individually_owned_shops", "p9_scattered_work", "p161_sunny_place",
  "p126_something_roughly_in_the_middle", "p172_garden_growing_wild", "p64_pools_and_streams", "p171_tree_places",
];
/**
 * Impossible things (Jason, 12-15: "Getting weird with the patterns using spatial modulators! Doing stuff that's
 * physically impossible!"): moves like any pattern, but street-smarts never sees them. They bend the space a building
 * is drawn in (modulators.js), each from its seed alone, and always target the whole site.
 */
export const MODS = ["m_levitate", "m_twist", "m_hang", "m_crystal", "m_astral"];
export const isMod = (op) => MODS.includes(op);
const OP_SET = new Set([...OPS, ...MODS]);
export const SITE = "site"; // the op of a site's first move
export const SITE_ID = "SITE"; // the site's one parcel in a fresh plan
export const SIDE_MIN = 80, SIDE_MAX = 240, SIDE_DEFAULT = 120; // metres; smaller sites can't hold two blocks
export const CHAIN_MAX = 64; // moves under any one record
export const PER_MAKER = 48; // records read from any one maker at a site
const MAX_FUTURE_S = 3600;

const DID_RE = /^did:(plc:[a-z2-7]{24}|web:[a-zA-Z0-9.%-]{1,253})$/;
const TID_RE = /^[a-z2-7]{13}$/;
const TARGET_RE = /^(\*|[A-Za-z0-9_.:-]{1,64})$/;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const when = (s) => (typeof s === "string" && s.length <= 40 ? Date.parse(s) / 1000 : NaN);

/** at://did/org.jason-edelman.dream.move/tid → { did, rkey }, or null. */
export function parseMoveUri(uri) {
  if (typeof uri !== "string" || uri.length > 400) return null;
  const m = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(uri);
  if (!m || m[2] !== MOVE || !DID_RE.test(m[1]) || !TID_RE.test(m[3])) return null;
  return { did: m[1], rkey: m[3] };
}
export const moveUri = (did, rkey) => `at://${did}/${MOVE}/${rkey}`;

/** A short, stable hash of a string (cyrb53), as base 36. */
function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** What a move is, as a string: its uri and everything that decides what it builds (and, for a site, who sees it). */
const content = (e) => e.op === SITE
  ? `${e.uri}|site|${e.seed}|${e.latE6}|${e.lonE6}|${e.side}${e.public ? "|public" : ""}`
  : `${e.uri}|${e.op}|${e.target}|${e.seed}`;

/**
 * Keys for a chain of entries, root first. A key hashes the key beneath it with the entry's content, so the same
 * move on a different history (or edited after it was ratified) is a different move.
 */
export function chainKeys(chain) {
  const keys = [];
  let below = "";
  for (const e of chain) { below = hash(`${below}>${content(e)}`); keys.push(below); }
  return keys;
}

/** One entry of a chain, checked: a move's content and its uri. The root must be a site; nothing else may be. */
function parseEntry(x, isRoot) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const at = parseMoveUri(x.uri);
  if (!at || !int(x.seed, 0, 0xffffffff)) return null;
  if (isRoot) {
    if (x.op !== SITE) return null;
    if (!int(x.latE6, -85e6, 85e6) || !int(x.lonE6, -180e6, 180e6) || !int(x.side, SIDE_MIN, SIDE_MAX)) return null;
    if (x.public !== undefined && x.public !== PUBLIC_URL) return null;
    const e = { uri: x.uri, did: at.did, op: SITE, seed: x.seed, latE6: x.latE6, lonE6: x.lonE6, side: x.side };
    if (x.public) e.public = true;
    return e;
  }
  if (!OP_SET.has(x.op) || typeof x.target !== "string" || !TARGET_RE.test(x.target) || (isMod(x.op) && x.target !== "*")) return null;
  return { uri: x.uri, did: at.did, op: x.op, target: x.target, seed: x.seed };
}
/** What a record carries of an entry (the did is in its uri). */
export const entryOf = (e) => e.op === SITE
  ? { uri: e.uri, op: SITE, seed: e.seed, latE6: e.latE6, lonE6: e.lonE6, side: e.side, ...(e.public ? { public: PUBLIC_URL } : {}) }
  : { uri: e.uri, op: e.op, target: e.target, seed: e.seed };
/** Whether a chain's site is staked for everyone. */
export const isPublic = (chain) => !!chain?.[0]?.public;
/** What a record on this chain's site carries to say so: `public`, or nothing. */
const publicOf = (chain) => (isPublic(chain) ? { public: PUBLIC_URL } : {});
/** A record says it's public exactly when its site is. */
const honest = (value, chain) => (value.public === undefined ? !isPublic(chain) : value.public === PUBLIC_URL && isPublic(chain));

function parseChain(chain) {
  if (!Array.isArray(chain) || chain.length > CHAIN_MAX) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < chain.length; i++) {
    const e = parseEntry(chain[i], i === 0);
    if (!e || seen.has(e.uri)) return null;
    seen.add(e.uri);
    out.push(e);
  }
  return out;
}
const placeOfSite = (root) => placeOf(root.latE6 / 1e6, root.lonE6 / 1e6).url;

function sinceOf(value, nowS) {
  const made = when(value.createdAt), renewed = value.renewedAt === undefined ? made : when(value.renewedAt);
  if (!Number.isFinite(made) || !Number.isFinite(renewed)) return NaN;
  const since = Math.max(made, renewed);
  return since > nowS + MAX_FUTURE_S ? NaN : since;
}

// ---- Making records ----

/**
 * A site's first move: staking it. lat/lon in degrees, side in metres. Plans stay north-up (no heading), because the
 * sun patterns (Sunny Place, Wings of Light) depend on true north. `everyone`: staked for everyone, not just mutuals.
 */
export function makeSite({ lat, lon, side = SIDE_DEFAULT, seed, everyone = false, now = new Date() }) {
  const latE6 = Math.round(lat * 1e6), lonE6 = Math.round(lon * 1e6);
  return {
    $type: MOVE, world: WORLD_URL, place: placeOf(latE6 / 1e6, lonE6 / 1e6).url,
    op: SITE, seed: seed >>> 0, latE6, lonE6,
    side: Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(side))),
    ...(everyone ? { public: PUBLIC_URL } : {}),
    createdAt: now.toISOString(),
  };
}

/** A move on a site: `chain` is the entries it builds on, root first (as from a parsed record's `chain`). */
export function makeMove({ chain, op, target = "*", seed, now = new Date() }) {
  if (!chain.length || chain.length >= CHAIN_MAX) throw new Error("a move needs a site under it, and room in the chain");
  if (!OP_SET.has(op) || !TARGET_RE.test(target) || (isMod(op) && target !== "*")) throw new Error(`not a pattern: ${op} @ ${target}`);
  return {
    $type: MOVE, world: WORLD_URL, place: placeOfSite(chain[0]), site: chain[0].uri, ...publicOf(chain),
    op, target, seed: seed >>> 0, chain: chain.map(entryOf), createdAt: now.toISOString(),
  };
}

/** A ratification of the last entry of `chain` (and so of everything under it that the ratifier didn't make). */
export function makeRatify({ chain, now = new Date() }) {
  return {
    $type: RATIFY, world: WORLD_URL, place: placeOfSite(chain[0]), site: chain[0].uri, ...publicOf(chain),
    chain: chain.map(entryOf), createdAt: now.toISOString(),
  };
}

/** The same record, renewed now: another moon. */
export const renew = (value, now = new Date()) => ({ ...value, renewedAt: now.toISOString() });

// ---- Reading records ----

/**
 * Someone's move record, checked: { chain, since } where chain runs root first and ends with this move, or null.
 * `uri` is where the record was read from (the record doesn't hold its own address).
 */
export function parseMove(value, uri, nowS = Date.now() / 1000) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.$type !== undefined && value.$type !== MOVE) return null;
  if (value.world !== undefined && value.world !== WORLD_URL) return null;
  if (!parseMoveUri(uri)) return null;
  const since = sinceOf(value, nowS);
  if (!Number.isFinite(since)) return null;
  let chain;
  if (value.op === SITE) {
    if (value.chain !== undefined && !(Array.isArray(value.chain) && value.chain.length === 0)) return null;
    const self = parseEntry({ ...value, uri }, true);
    if (!self) return null;
    chain = [self];
  } else {
    const below = parseChain(value.chain);
    if (!below || below.length === 0 || below.length >= CHAIN_MAX) return null;
    if (value.site !== below[0].uri) return null;
    const self = parseEntry({ uri, op: value.op, target: value.target, seed: value.seed }, false);
    if (!self || below.some((e) => e.uri === uri)) return null;
    chain = [...below, self];
  }
  if (value.place !== placeOfSite(chain[0])) return null; // it must be indexed where its site stands
  if (!honest(value, chain)) return null;
  return { chain, since };
}

/** Someone's ratification, checked: { chain, since } (the ratified move last), or null. */
export function parseRatify(value, nowS = Date.now() / 1000) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.$type !== undefined && value.$type !== RATIFY) return null;
  if (value.world !== undefined && value.world !== WORLD_URL) return null;
  const since = sinceOf(value, nowS);
  if (!Number.isFinite(since)) return null;
  const chain = parseChain(value.chain);
  if (!chain || chain.length === 0 || value.site !== chain[0].uri) return null;
  if (value.place !== placeOfSite(chain[0])) return null;
  if (!honest(value, chain)) return null;
  return { chain, since };
}

// ---- What stands ----

/**
 * What stands at each site, from records the viewer may see (already filtered: mutuals' and their own, and on a public
 * site anyone's the viewer may see, vouched for).
 * moves: [{ uri, chain, since }] (parsed move records); ratifies: [{ did, chain, since }] (parsed ratifications).
 *
 * Returns [{ root, built, sketches }] per site:
 * - built: the standing chain, root first, each entry with { key, ratifiedBy: [dids], ratifiedAt }. A move stands
 *   while a fresh ratification by someone other than its maker carries it; from the root, each step goes to the
 *   standing child ratified first. Empty while the site itself is only staked.
 * - tended: [{ did, at }], newest first: the latest each person made or ratified anything there (barn.js).
 * - sketches: fresh proposals that build on the standing tip (or on a staked site), newest first, each
 *   { uri, did, chain, key, since, fade, ghosts } where ghosts are its entries above the standing tip. A proposal
 *   that another one carries on from is left out: it's among that one's ghosts.
 */
export function whatStands({ moves = [], ratifies = [], nowS = Date.now() / 1000 }) {
  const entries = new Map(); // key -> { ...entry, key, parent }
  const add = (chain) => {
    const keys = chainKeys(chain);
    chain.forEach((e, i) => { if (!entries.has(keys[i])) entries.set(keys[i], { ...e, key: keys[i], parent: i ? keys[i - 1] : null }); });
    return keys;
  };
  const cover = new Map(); // key -> { by: Set(did), at: earliest since }
  const tended = new Map(); // site key -> Map(did -> latest since)
  const tend = (root, did, at) => { const m = tended.get(root) || tended.set(root, new Map()).get(root); if (!(m.get(did) >= at)) m.set(did, at); };
  for (const r of ratifies) {
    if (fadeOf(r.since, nowS) <= 0) continue;
    const keys = add(r.chain);
    tend(keys[0], r.did, r.since);
    r.chain.forEach((e, i) => {
      if (e.did === r.did) return; // nobody ratifies their own move
      const c = cover.get(keys[i]) || { by: new Set(), at: Infinity };
      c.by.add(r.did);
      c.at = Math.min(c.at, r.since);
      cover.set(keys[i], c);
    });
  }
  const byKey = new Map(); // a chain cut short (cutChain) can repeat another record's proposal: keep the freshest
  for (const m of moves) {
    const fade = fadeOf(m.since, nowS);
    if (fade <= 0 || !m.chain.length) continue;
    const keys = add(m.chain), key = keys[keys.length - 1];
    tend(keys[0], m.chain[m.chain.length - 1].did, m.since);
    if ((byKey.get(key)?.since ?? -Infinity) >= m.since) continue;
    byKey.set(key, { uri: m.chain[m.chain.length - 1].uri, did: m.chain[m.chain.length - 1].did, chain: m.chain, keys, key, since: m.since, fade });
  }
  const proposals = [...byKey.values()];
  const children = new Map();
  for (const e of entries.values()) if (e.parent) (children.get(e.parent) || children.set(e.parent, []).get(e.parent)).push(e);
  const sites = new Map(); // root key -> { root, built, sketches }
  for (const e of entries.values()) if (!e.parent) sites.set(e.key, { root: e, built: [], sketches: [], tended: [...(tended.get(e.key) ?? [])].map(([did, at]) => ({ did, at })).sort((a, b) => b.at - a.at || (a.did < b.did ? -1 : 1)) });
  const order = (a, b) => cover.get(a.key).at - cover.get(b.key).at || (a.key < b.key ? -1 : 1);
  for (const site of sites.values()) {
    let at = site.root;
    while (at && cover.has(at.key)) {
      const c = cover.get(at.key);
      site.built.push({ ...at, ratifiedBy: [...c.by].sort(), ratifiedAt: c.at });
      at = (children.get(at.key) || []).filter((k) => cover.has(k.key)).sort(order)[0];
    }
  }
  for (const p of proposals) {
    const site = sites.get(p.keys[0]);
    if (!site) continue;
    const tip = site.built.length ? site.built[site.built.length - 1].key : null;
    const from = tip ? p.keys.indexOf(tip) : -1;
    if (tip && from < 0) continue; // it branches off below the standing tip: a road not taken
    if (from === p.keys.length - 1) continue; // already standing
    site.sketches.push({ ...p, ghosts: p.chain.slice(from + 1).map((e, i) => ({ ...e, key: p.keys[from + 1 + i] })) });
  }
  for (const site of sites.values()) {
    // A sketch that another sketch carries on from is shown inside it, not again on its own.
    const inner = new Set(site.sketches.flatMap((x) => x.keys.slice(0, -1)));
    site.sketches = site.sketches.filter((x) => !inner.has(x.key)).sort((a, b) => b.since - a.since || (a.key < b.key ? -1 : 1));
  }
  return [...sites.values()].filter((s) => s.built.length || s.sketches.length);
}

/** A chain up to (not including) the first move by someone in `hidden`: what of it the viewer may see. */
export function cutChain(chain, hidden) {
  const i = chain.findIndex((e) => hidden.has(e.did));
  return i < 0 ? chain : chain.slice(0, i);
}

/**
 * What a record read from `did`'s own repo vouches for: every entry in its chain that `did` made. Add them to `into`
 * (a Set of entry contents). A record's last entry is its own move; the others are moves of theirs it builds on.
 */
export function vouch(did, chain, into = new Set()) {
  for (const e of chain) if (e.did === did) into.add(content(e));
  return into;
}
/**
 * A chain up to (not including) the first entry that no record in its maker's own repo vouches for (`vouched`, from
 * vouch()). On a public site this is what counts: a stranger's record can't make up a move and say someone else made
 * it, and a maker who takes back every record of a move takes it, and what was built on it, out of the building.
 */
export function vouchedChain(chain, vouched) {
  const i = chain.findIndex((e) => !vouched.has(content(e)));
  return i < 0 ? chain : chain.slice(0, i);
}

/** May this viewer ratify a sketch? Only if it carries a move they didn't make above what already stands. */
export const canRatify = (viewer, sketch) => sketch.ghosts.some((e) => e.did !== viewer);

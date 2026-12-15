// Barn raising (12-15, Jason's fourth pick for buildings): when three or more people have tended a building within a
// day, lanterns go up all round its site, one colour for each of them, and a bell rings for everyone there. And the
// pattern book: which of Alexander's patterns (and the impossible things) you've raised, filling in as you build.
// Pure, and tested in Node.
import { hashString, mulberry32 } from "./rng.js";
import { SITE } from "./builds.js";

/** How long a day of tending lasts, and how many it takes to raise a barn. */
export const BARN_S = 86400, BARN_MIN = 3;

/**
 * A barn raising at a site (builds.js whatStands: its `tended`, the latest each person did there): the dids of everyone
 * who has tended it in the last day, newest first, if there are at least three; otherwise null.
 */
export function barnRaising(site, nowS) {
  const who = (site?.tended || []).filter((t) => t.at > nowS - BARN_S && t.at <= nowS + 600).map((t) => t.did);
  return who.length >= BARN_MIN ? who : null;
}

/** "@a, @b and @c" */
export function namesText(names) {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Someone's own hue (0-1), from their did. */
export const hueOf = (did) => (hashString(String(did)) % 3600) / 3600;
/**
 * The lantern colours at one raising, one for each tender and as far apart as there are tenders (two people's own hues
 * can all but match): in order of their own hues, the first keeps theirs and the rest go evenly round the wheel.
 * Returns hues in the order of dids.
 */
export function raisingHues(dids) {
  const order = dids.map((d, i) => ({ i, h: hueOf(d), d })).sort((a, b) => a.h - b.h || (a.d < b.d ? -1 : 1));
  const out = new Array(dids.length);
  order.forEach((o, k) => { out[o.i] = (order[0].h + k / dids.length) % 1; });
  return out;
}

function hsl(h, s, l) {
  const k = (n) => (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
}

export const LANTERN_SPACING = 10; // metres round the rope
/**
 * Lanterns tethered all round a site's rope (x east 0..side, z 0..-side, as buildings.js draws a site): paper lanterns
 * of every tender's colour in turn (raisingHues), 6 to 10 m up, each on a string down to the rope. ground(x, z) gives the terrain.
 * Returns { tris: { pos, col }, lines: { pos, col }, n }.
 */
export function lanterns(side, dids, ground = () => 0) {
  const tris = { pos: [], col: [] }, lines = { pos: [], col: [] };
  if (!dids?.length) return { tris, lines, n: 0 };
  const hues = raisingHues(dids), per = Math.max(2, Math.round(side / LANTERN_SPACING)), r = mulberry32(hashString(dids.join(",")) >>> 0);
  const g = (x, z) => Math.max(0, ground(x, z));
  const corners = [[0, 0], [side, 0], [side, -side], [0, -side]];
  let k = 0;
  for (let c = 0; c < 4; c++) {
    const [ax, az] = corners[c], [bx, bz] = corners[(c + 1) % 4];
    for (let i = 0; i < per; i++, k++) {
      const f = (i + 0.5) / per, x = ax + (bx - ax) * f, z = az + (bz - az) * f, foot = g(x, z) + 2.15, y = foot + 6 + 4 * r();
      const hue = hues[k % hues.length], body = hsl(hue, 0.85, 0.62), cap = hsl(hue, 0.6, 0.3), glow = hsl(hue, 0.9, 0.78);
      const w = 1.5 + 0.4 * r(), hgt = 2 + 0.6 * r(), top = [x, y + hgt, z], bottom = [x, y - hgt, z];
      const ring = (dy, rad) => Array.from({ length: 6 }, (_, j) => [x + Math.cos((j * Math.PI) / 3) * rad, y + dy, z + Math.sin((j * Math.PI) / 3) * rad]);
      const up = ring(hgt * 0.42, w * 0.85), mid = ring(0, w), down = ring(-hgt * 0.42, w * 0.85);
      const tri = (a, b, c2, col) => { tris.pos.push(...a, ...b, ...c2); for (let n = 0; n < 3; n++) tris.col.push(...col); };
      for (let j = 0; j < 6; j++) {
        const j1 = (j + 1) % 6;
        tri(top, up[j1], up[j], cap);
        tri(up[j], up[j1], mid[j1], body); tri(up[j], mid[j1], mid[j], body);
        tri(mid[j], mid[j1], down[j1], glow); tri(mid[j], down[j1], down[j], glow);
        tri(down[j], down[j1], bottom, cap);
      }
      lines.pos.push(x, foot, z, x, y - hgt, z);
      lines.col.push(...cap, ...cap);
    }
  }
  return { tris, lines, n: k };
}

// ---- The pattern book ----

/**
 * How far your pattern book has got: book is { [op]: when first raised (s) }; ops, the patterns there are; mods, the
 * impossible things. Returns { patterns, of, weird, ofWeird, words }.
 */
export function bookTally(book, ops, mods) {
  const has = (o) => book?.[o] != null;
  const patterns = ops.filter(has).length, weird = mods.filter(has).length;
  const words = `patterns raised ${patterns} of ${ops.length}${weird ? ` · impossible things ${weird} of ${mods.length}` : ""}`;
  return { patterns, of: ops.length, weird, ofWeird: mods.length, words };
}

/**
 * What's newly in your pattern book from what stands (whatStands sites): every move of yours that stands, at the time
 * it was first ratified, unless the book has it already (or has it earlier). Returns { [op]: at } of what's new.
 */
export function newlyRaised(sites, me, book = {}) {
  const out = {};
  if (!me) return out;
  for (const s of sites) for (const e of s.built) {
    if (e.did !== me || e.op === SITE) continue;
    const at = Math.round(e.ratifiedAt ?? 0);
    if ((book[e.op] == null || at < book[e.op]) && (out[e.op] == null || at < out[e.op])) out[e.op] = at;
  }
  return out;
}

// A building lived in (12-15, Jason's third pick for buildings: "Lived in"): the sky where it stands, which of its
// windows are lit, and the small creatures that live in its squares and nap in its sunny places. Pure, and tested in
// Node: the same site at the same moment gives the same thing on every phone.
//
// There's no time-zone data in the game, so the time it gives is the sun's: local mean solar time, from the site's
// longitude. It says so ("by the sun"), since a clock on the wall there can be an hour or more off it.
import { sunPosition } from "./sun.js";
import { moonEcliptic, horizontal } from "./astro.js";
import { moonPhase } from "./moon.js";
import { hashString, mulberry32 } from "./rng.js";
import { M_PER_DEG } from "./plan.js";

const unitHash = (...xs) => { let h = 2166136261; for (const x of xs) h = Math.imul(h ^ (x | 0), 16777619) ^ (h >>> 13); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Hours (0-24) of local mean solar time at longitude lon at t (unix seconds). */
export const solarHour = (lon, t) => ((((t / 3600 + lon / 15) % 24) + 24) % 24);

/** "3:12 a.m." */
export function clockText(hour) {
  const m = Math.floor(hour * 60) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
}

/**
 * The sky over a place at t: { sun: { altitude, azimuth }, moon: { altitude, azimuth, lit (0-1), waxing }, hour (solar),
 * part: "day" | "dawn" | "dusk" | "night", words }. Altitude and azimuth in degrees, azimuth clockwise from north.
 */
export function skyAt(lat, lon, t) {
  const sun = sunPosition(new Date(t * 1000), lat, lon);
  const m = horizontal(moonEcliptic(t), t, lat, lon), ph = moonPhase(t);
  const moon = { altitude: m.altitude, azimuth: m.azimuth, lit: (1 - Math.cos(ph * 2 * Math.PI)) / 2, waxing: ph < 0.5 };
  const hour = solarHour(lon, t);
  const part = sun.altitude > 6 ? "day" : sun.altitude > -6 ? (hour < 12 ? "dawn" : "dusk") : "night";
  const time = `by the sun it's ${clockText(hour)}`;
  const moonWords = moon.altitude > 0 ? `the Moon is up, ${Math.round(moon.lit * 100)}% lit` : "the Moon is down";
  const words = part === "day" ? `Day there: ${time}` // "a.m." already ends the sentence
    : part === "dawn" ? `Dawn there: ${time}, and the first windows are going dark.`
    : part === "dusk" ? `Dusk there: ${time}, and the windows are lighting up.`
    : `Night there: ${time}, and ${moonWords}.`;
  return { sun, moon, hour, part, words };
}

/**
 * How many of a building's windows are lit, 0-1: none in daylight, most in the evening, fewer as the night goes on,
 * a few again before dawn.
 */
export function litFraction(sky) {
  if (sky.sun.altitude > 4) return 0;
  const h = sky.hour, dark = Math.min(1, (4 - sky.sun.altitude) / 10); // comes on through dusk
  const f = h >= 16 && h < 22 ? 0.75 : h >= 22 ? 0.75 - (h - 22) * 0.22 : h < 4.5 ? 0.31 - h * 0.05 : 0.35; // 22:00 → 2:00 dims; before dawn a few
  return Math.max(0.05, Math.min(0.8, f)) * dark;
}

/**
 * Which of n windows are lit (a Uint8Array of 0/1). Each window has its own bedtime each night (a solar day starting
 * at noon, so a night isn't split at midnight), so windows go dark one by one as the night goes on, and a different
 * few each night.
 */
export function litWindows(n, seed, sky, t, lon) {
  const out = new Uint8Array(n), f = litFraction(sky);
  if (!f) return out;
  const night = Math.floor((t / 3600 + lon / 15 - 12) / 24);
  for (let i = 0; i < n; i++) out[i] = unitHash(seed, i, night, 7) < f ? 1 : 0;
  return out;
}

/**
 * The warm light of a lit window; the colour windows are made in (buildings.js COLORS.window, how splitPanes knows
 * them); and how a dark one is drawn. Panes are drawn unlit, so a dark one is darker than it's made: otherwise, by day,
 * glass would show paler than the wall it's in.
 */
export const LIT = [1, 0.78, 0.42], DARK_PANE = [0.13, 0.16, 0.21], UNLIT = [0.035, 0.042, 0.06];

/**
 * Split a building's triangles ({ pos, col, tag }, as buildings.js makes them) into its windows' panes and the rest,
 * keeping order: a pane is a triangle the colour of a window. Windows are quads, two triangles each, so pane k / 2 is
 * window k. Returns { rest, panes, windows (how many) }.
 */
export function splitPanes(t, pane = DARK_PANE) {
  const rest = { pos: [], col: [], tag: [] }, panes = { pos: [], col: [], tag: [] };
  const isPane = (i) => [0, 1, 2].every((j) => Math.abs(t.col[i * 9 + j * 3] - pane[0]) < 1e-6 && Math.abs(t.col[i * 9 + j * 3 + 1] - pane[1]) < 1e-6 && Math.abs(t.col[i * 9 + j * 3 + 2] - pane[2]) < 1e-6);
  for (let i = 0; i < t.pos.length / 9; i++) {
    const o = isPane(i) ? panes : rest;
    o.pos.push(...t.pos.slice(i * 9, i * 9 + 9));
    o.col.push(...t.col.slice(i * 9, i * 9 + 9));
    o.tag.push(...t.tag.slice(i * 3, i * 3 + 3));
  }
  return { rest, panes, windows: Math.ceil(panes.pos.length / 18) };
}

/** Colours for panes (a Float32Array, three per vertex), lit windows warm and the rest dark glass. */
export function paneColours(panes, lit) {
  const out = new Float32Array(panes.pos.length);
  for (let v = 0; v < panes.pos.length / 3; v++) {
    const c = lit[Math.floor(v / 6)] ? LIT : UNLIT;
    out.set(c, v * 3);
  }
  return out;
}

// ---- Who lives there ----

const areaOf = (ring) => { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
function inside(ring, x, z) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export const MAX_RESIDENTS = 8; // a site's worth

/**
 * The small creatures that live in a plan's squares: [{ kind ("bunny" | "bird"), x, z (site metres: x east, z south,
 * as buildings.js draws), seed (0-1), range (m they wander), sunny (lives in a sunny place: naps there), key }].
 * A courtyard or plaza is a bird's; a common, a bunny's; a sunny place always has someone napping in it.
 */
export function residents(plan, { side, south = false, seed = 0 }) {
  const xz = (p) => { const n = p.lat * M_PER_DEG; return [p.lng * M_PER_DEG, -(south ? side - n : n)]; };
  const out = [];
  const sunnyFirst = [...(plan?.open_space || [])].sort((a, b) => /sunny/.test(b.id ?? "") - /sunny/.test(a.id ?? ""));
  for (const o of sunnyFirst) {
    if (out.length >= MAX_RESIDENTS) break;
    const ring = (o.polygon?.outer || []).map(xz), sunny = /sunny/.test(o.id ?? "");
    if (ring.length < 3) continue;
    const area = areaOf(ring);
    if (area < (sunny ? 4 : 30)) continue; // a sunny place can be a small nook by a wall
    const r = mulberry32((hashString(String(o.id)) ^ seed) >>> 0);
    const n = sunny ? 1 : Math.min(2, Math.floor(area / 400 + r()));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let k = 0; k < n && out.length < MAX_RESIDENTS; k++) {
      let at = null;
      for (let tries = 0; tries < 24 && !at; tries++) { const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(); if (inside(ring, x, z)) at = [x, z]; }
      if (!at) continue;
      const kind = sunny || o.kind !== "plaza" ? "bunny" : "bird";
      out.push({ kind, x: at[0], z: at[1], seed: r(), range: Math.max(1.5, Math.min(6, Math.sqrt(area) / 4)), sunny, key: `res${seed}:${o.id}:${k}` });
    }
  }
  return out;
}

/** Whether a resident is napping at t: one in a sunny place does, through the warm middle of a sunny day. */
export function napping(r, sky) {
  return !!r.sunny && sky.sun.altitude > 15 && sky.hour >= 11 && sky.hour < 16;
}

// Life under the sea: shoals of little fish and forests of kelp (from the list since 11-08: "maybe kelp and fish
// underwater"). Where they are and how they move, pure, so Node can test it; fish.js draws them.
//
// Like the small creatures on land, each shoal lives round a home on the global cell grid and goes about its day on
// the shared clock, so everyone sees the same shoal in the same water. A shoal swims a slow loop round its home at
// its own depth; rush through it and it bursts apart and gathers again; touch it gently and it swirls round you.
// Only those two are local. Kelp grows in forests on cool, shallow seabeds, reaching for the surface.
import { cellsAround, unit, hash2 } from "./plantforms.js";

// Dream-sized, like everything small: a fish about a third of you. cell/radius in metres; chance: of a sea cell deep
// enough holding a shoal; max: how many at once.
export const SHOAL = { cell: 80, radius: 340, salt: 853, max: 22, chance: 0.45, minDepth: 4, fish: [5, 10], size: [1.1, 1.8] };
export const KELP = { cell: 14, radius: 160, salt: 871, max: 420, depth: [3, 26], lat: [30, 66], forest: 0.5, chance: 0.6 };
export const FISH_TRIANGLES = 14, KELP_TRIANGLES = 24;

/** The sea's warmth by latitude, which is what decides who lives in it: "tropical", "temperate" or "cold". */
export function seaBand(lat) {
  const a = Math.abs(lat);
  return a < 28 ? "tropical" : a < 52 ? "temperate" : "cold";
}

// Looks, by band: [name, body hsl, accent (belly, fins) hsl].
const LOOKS = {
  tropical: [["little blue reef fish", [0.6, 0.85, 0.5], [0.14, 0.95, 0.55]], ["little yellow reef fish", [0.14, 0.95, 0.55], [0.6, 0.6, 0.45]], ["little orange reef fish", [0.06, 0.95, 0.55], [0.0, 0.0, 0.97]], ["little violet reef fish", [0.78, 0.6, 0.5], [0.15, 0.9, 0.6]]],
  temperate: [["little silver fish", [0.58, 0.12, 0.72], [0.58, 0.05, 0.95]], ["little blue-backed fish", [0.56, 0.55, 0.38], [0.55, 0.1, 0.9]], ["little bronze fish", [0.09, 0.5, 0.45], [0.1, 0.25, 0.85]]],
  cold: [["little ice fish", [0.52, 0.18, 0.85], [0.52, 0.1, 0.97]], ["little grey fish", [0.6, 0.08, 0.5], [0.1, 0.15, 0.85]]],
};
// Lake fish (the reefs' "Next, maybe": "lake fish"), by the same crude warmth: cichlids and tilapia in warm lakes,
// perch, roach and minnows in the middle latitudes, char and grayling in cold ones. Duller than the sea's reef fish.
const LAKE_LOOKS = {
  tropical: [["little blue cichlids", [0.58, 0.75, 0.52], [0.13, 0.85, 0.6]], ["little yellow cichlids", [0.13, 0.9, 0.55], [0.6, 0.5, 0.4]], ["little tilapia", [0.3, 0.2, 0.45], [0.02, 0.55, 0.6]]],
  temperate: [["little perch", [0.2, 0.45, 0.42], [0.06, 0.8, 0.55]], ["little roach", [0.58, 0.1, 0.7], [0.02, 0.75, 0.55]], ["little minnows", [0.28, 0.25, 0.4], [0.1, 0.3, 0.8]]],
  cold: [["little char", [0.55, 0.3, 0.35], [0.03, 0.8, 0.55]], ["little grayling", [0.62, 0.12, 0.5], [0.8, 0.35, 0.55]]],
};

/**
 * Shoals near a point: [{ key, x, z, y (its swimming height), floor, top, lake, n, size, seed, name, body, accent, band }].
 * at(cell) -> { p: { x, z }, floor (the bed's height, m; < 0 under the sea), top (the surface, default 0: the sea),
 * lake (its name, if it's a lake: then lake fish) } or null.
 */
export function shoalHomes(lat, lon, at) {
  const out = [];
  for (const c of cellsAround(lat, lon, SHOAL.radius, SHOAL.cell, SHOAL.salt)) {
    if (unit(c.h) >= SHOAL.chance) continue;
    const s = at(c);
    const top = s ? s.top ?? 0 : 0;
    if (!s || top - s.floor < SHOAL.minDepth) continue;
    const g = hash2(c.h, 7), band = seaBand(c.lat), set = (s.lake ? LAKE_LOOKS : LOOKS)[band];
    const [name, body, accent] = set[Math.floor(unit(g, 3) * set.length)];
    const size = SHOAL.size[0] + (SHOAL.size[1] - SHOAL.size[0]) * unit(g, 17);
    const high = 1.5 + size * 0.6, low = Math.max(high, Math.min(top - s.floor - 1.2 - size * 0.5, 30)); // under the surface, over the bed, not too deep to meet
    const y = top - (high + (low - high) * unit(c.h, 9));
    const n = SHOAL.fish[0] + Math.floor(unit(g, 11) * (SHOAL.fish[1] - SHOAL.fish[0] + 1));
    out.push({ key: `shoal${c.h}`, x: s.p.x, z: s.p.z, y, floor: s.floor, top, lake: s.lake ?? null, n: Math.min(n, SHOAL.fish[1]), size, seed: unit(c.h, 12), name, body, accent, band });
    if (out.length >= SHOAL.max) break;
  }
  return out;
}

const smooth = (u) => u * u * (3 - 2 * u);
const wrapAngle = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** How far a shoal's loop reaches from home (m), and how long a lap takes (s). */
export const loopOf = (s) => ({ r: 16 + 16 * s.seed, period: 50 + 40 * s.seed });

/**
 * Where a shoal's middle is at time t (s, the shared clock): { x, y, z, yaw (0 = facing -z) }. A figure of eight
 * round home, bobbing a little, the same on every phone.
 */
export function shoalAt(s, t) {
  const { r, period } = loopOf(s), w = (Math.PI * 2) / period, a = w * t + s.seed * 40;
  const x = s.x + r * Math.sin(a), z = s.z + r * 0.6 * Math.sin(2 * a);
  const dx = r * w * Math.cos(a), dz = r * 0.6 * 2 * w * Math.cos(2 * a);
  return { x, y: s.y + 0.6 * Math.sin(a * 3 + s.seed * 9), z, yaw: Math.atan2(-dx, -dz) };
}

/**
 * One fish of a shoal at time t: { x, y, z, yaw, pitch, wag (tail phase, radians) }. Each keeps its own place in the
 * shoal, drifting about it. burst: 0..1, how far it's been scattered (a rush); swirl: 0..1, how far round you it has
 * swum (a touch); me: where you are, for the swirl; at: the shoal's middle ({ x, y, z, yaw }) when it isn't on its
 * loop (following you, or swimming home), else null.
 */
export function fishAt(s, i, t, burst = 0, swirl = 0, me = null, at = null) {
  const mid = at ?? shoalAt(s, t), g = hash2(Math.floor(s.seed * 1e6), i, 29);
  const spread = s.size * (1.2 + 0.35 * Math.sqrt(s.n));
  // A place in the shoal: a lens wider than it is tall, slowly wandering.
  const a0 = unit(g) * Math.PI * 2, r0 = Math.sqrt(unit(g, 16)) * spread, h0 = (unit(g, 8) - 0.5) * spread * 0.5;
  const drift = 0.25 * Math.sin(t * (0.4 + unit(g, 4) * 0.3) + i);
  let ox = Math.cos(a0 + drift) * r0, oz = Math.sin(a0 + drift) * r0, oy = h0 + 0.3 * Math.sin(t * 0.7 + i * 1.7);
  let yaw = mid.yaw + 0.25 * Math.sin(t * 0.9 + i * 2.1), pitch = 0;
  let cx = mid.x, cy = mid.y, cz = mid.z, wagRate = 9 + 3 * unit(g, 2);
  if (swirl > 0 && me) {
    // Round you, once, then back to the shoal's own way.
    const k = Math.sin(Math.PI * swirl), ring = 5 + s.size * 2 + r0 * 0.5;
    const ang = a0 + Math.PI * 2 * smooth(swirl) * 1.5;
    const sx = me.x + Math.cos(ang) * ring, sz = me.z + Math.sin(ang) * ring, sy = me.y + h0 * 0.5;
    cx += (sx - (cx + ox)) * k; cz += (sz - (cz + oz)) * k; cy += (sy - (cy + oy)) * k;
    yaw += wrapAngle(Math.atan2(Math.sin(ang), -Math.cos(ang)) - yaw) * k; // along the ring, the short way round
    wagRate += 8 * k;
  }
  if (burst > 0) {
    // Outward from the middle, each its own way, then gathering again.
    const out = 1 + 6 * burst, L = Math.hypot(ox, oz) || 1;
    ox *= out; oz *= out; oy *= 1 + 2 * burst;
    yaw = burst > 0.05 ? Math.atan2(-ox / L, -oz / L) : yaw;
    pitch = (unit(g, 6) - 0.5) * 0.6 * burst;
    wagRate += 18 * burst;
  }
  return { x: cx + ox, y: Math.min((s.top ?? 0) - 0.6, cy + oy), z: cz + oz, yaw, pitch, wag: t * wagRate + i * 1.3 };
}

/** A rush through a shoal: how scattered it is `age` seconds on (0..1); quick out, slow back. 0 once over. */
export const BURST_S = 4.5;
export function burstAt(age) {
  if (age < 0 || age >= BURST_S) return 0;
  return age < 0.35 ? smooth(age / 0.35) : (1 - (age - 0.35) / (BURST_S - 0.35)) ** 2;
}
/** A touch: how far round you the shoal has swum (0..1), `age` seconds on; null once over. */
export const SWIRL_S = 3.2;
export const swirlAt = (age) => (age < 0 || age >= SWIRL_S ? null : age / SWIRL_S);

/**
 * Kelp near a point: [{ key, x, z, floor, height, seed }]. It grows in forests (patches some 160 m across) on cool,
 * shallow seabeds, 3 to 26 m down, reaching most of the way to the surface. at(cell) as for shoals.
 */
export function kelpHomes(lat, lon, at) {
  const out = [];
  const a = Math.abs(lat);
  if (a < KELP.lat[0] - 0.5 || a > KELP.lat[1] + 0.5) return out;
  for (const c of cellsAround(lat, lon, KELP.radius, KELP.cell, KELP.salt)) {
    const al = Math.abs(c.lat);
    if (al < KELP.lat[0] || al > KELP.lat[1]) continue;
    if (unit(hash2(Math.floor(c.lat * 700), Math.floor(c.lon * 700), KELP.salt + 5)) >= KELP.forest) continue; // not a forest here
    if (unit(c.h) >= KELP.chance) continue;
    const s = at(c);
    if (!s) continue;
    const depth = -s.floor;
    if (depth < KELP.depth[0] || depth > KELP.depth[1]) continue;
    const height = Math.max(2, Math.min(22, (depth - 0.8) * (0.7 + 0.25 * unit(c.h, 5))));
    out.push({ key: `kelp${c.h}`, x: s.p.x, z: s.p.z, floor: s.floor, height, seed: unit(c.h, 12) });
    if (out.length >= KELP.max) break;
  }
  return out;
}

// ---- Touching a shoal ----
const pickOf = (list, h) => list[h % list.length];
const SHOAL_LINES = (n, me) => [
  `The shoal of ${n} swirls once round ${me}, then goes back to its own way.`,
  `The ${n} flicker round you like a handful of thrown light.`,
  `A shoal of ${n} turns all at once, as if it had one mind, and circles you.`,
  `The ${n} nibble at ${me}'s whiskers, then dart off together.`,
];
/** The log line for a shoal touched gently. name is plural-ready ("little silver fish"). */
export function shoalLine(name, me, seed, n = 0) {
  return pickOf(SHOAL_LINES(name, me), hash2(seed | 0, n, 89));
}
export const SCATTER_LINE = (name, first) => `The ${name} scatter from you in a flash.` + (first ? " Swim up slowly, or tap the shoal." : "");

// ---- Reefs (Jason, 11-19: "Then let's do reefs!") ----
// Coral grows in reefs (patches some 120 m across, a little over half of them) on warm seabeds, 1.5 to 30 m down, where
// the sea is reef water (seaBand "tropical": the coldest month at 18 °C or more once the sea's warmth is in, else within
// 28° of the equator). Four forms, dream-sized: brain coral (a lumpy dome), staghorn (a thicket of branches), table coral
// (a plate on a stalk) and sea fans (a flat lace that sways). The same for everyone.
export const REEF = { cell: 9, radius: 150, salt: 887, max: 600, depth: [1.5, 30], patch: 0.55, chance: 0.55 };
export const CORAL_FORMS = ["brain", "staghorn", "table", "fan"];
const CORAL_SIZE = { brain: [1.4, 3.2], staghorn: [1.6, 3.6], table: [2, 4.4], fan: [1.6, 3.4] };
const CORAL_NAMES = { brain: "brain coral", staghorn: "staghorn coral", table: "table coral", fan: "sea fan" };
// Colours: [hue, saturation, lightness], a reef's whole range, brighter in the shallows.
const CORAL_HUES = [[0.97, 0.75, 0.62], [0.08, 0.85, 0.6], [0.13, 0.85, 0.6], [0.55, 0.6, 0.55], [0.78, 0.55, 0.6], [0.33, 0.5, 0.5], [0.02, 0.6, 0.45], [0.9, 0.65, 0.65]];

/**
 * Coral near a point: [{ key, form, name, x, z, floor, size, yaw, seed, hsl }]. at(cell) as for shoals; warmth(lat, lon)
 * as for seaBand, or null.
 */
export function coralHomes(lat, lon, at, warmth = () => null) {
  const out = [];
  if (seaBand(lat, warmth(lat, lon)) !== "tropical") return out;
  for (const c of cellsAround(lat, lon, REEF.radius, REEF.cell, REEF.salt)) {
    if (unit(hash2(Math.floor(c.lat * 900), Math.floor(c.lon * 900), REEF.salt + 3)) >= REEF.patch) continue; // not a reef here
    if (unit(c.h) >= REEF.chance) continue;
    const s = at(c);
    if (!s) continue;
    const depth = -s.floor;
    if (depth < REEF.depth[0] || depth > REEF.depth[1]) continue;
    const g = hash2(c.h, 13), form = CORAL_FORMS[Math.floor(unit(g, 2) * CORAL_FORMS.length)], [lo, hi] = CORAL_SIZE[form];
    const size = Math.min(lo + (hi - lo) * unit(g, 9), depth * 0.6);
    const [h, sat, l] = CORAL_HUES[Math.floor(unit(g, 5) * CORAL_HUES.length)];
    const shallow = Math.max(0, 1 - depth / REEF.depth[1]); // brighter near the light
    out.push({ key: `coral${c.h}`, form, name: CORAL_NAMES[form], x: s.p.x, z: s.p.z, floor: s.floor, size, yaw: unit(c.h, 7) * Math.PI * 2, seed: unit(c.h, 12), hsl: [h, sat, Math.min(0.8, l * (0.8 + 0.35 * shallow))] });
    if (out.length >= REEF.max) break;
  }
  return out;
}
const CORAL_LINES = (n) => [`You brush the ${n}. It glows, very softly, from somewhere inside.`, `The ${n} lights up where you touch it, and the light spreads slowly out to its edges.`, `Tiny things living in the ${n} pull back in, then peek out again.`, `The ${n} is rough and warm, and full of small lives.`];
/** The log line for coral brushed gently. */
export const coralLine = (name, seed, n = 0) => pickOf(CORAL_LINES(name), hash2(seed | 0, n, 97));

// ---- Reef fish that keep to the coral, and anemones (11-21, overnight; on the list since the reefs: "reef fish that keep
// to the coral; anemones") ----
// Some coral heads have a few little fish of their own, hovering over it in a small loop. Come close and they duck into
// it; keep still a while and they come out again. Anemones grow among the coral, each with two anemonefish living in its
// tentacles; visit one and they come out round you, then go home. Where they are is shared (computed from the coral, the
// cell grid and the clock); hiding and visiting are this phone's alone.
export const REEF_FISH = { share: 0.45, n: [1, 4], size: [0.45, 0.8], max: 600, hideR: 4, settleS: 3 };
export const ANEMONE = { cell: 24, radius: 150, salt: 907, max: 60, depth: [1.5, 20], chance: 0.35, size: [1.6, 3], fish: 2, fishSize: 0.7 };
export const ANEMONE_TRIANGLES = 18;
// [name (plural-ready), body hsl, accent hsl]
const REEF_FISH_LOOKS = [
  ["little blue damselfish", [0.6, 0.9, 0.55], [0.6, 0.9, 0.7]],
  ["little green chromis", [0.45, 0.7, 0.55], [0.5, 0.6, 0.75]],
  ["little butterflyfish", [0.14, 0.95, 0.6], [0.0, 0.0, 0.95]],
  ["little red cardinalfish", [0.0, 0.75, 0.5], [0.05, 0.6, 0.75]],
  ["little rainbow wrasse", [0.8, 0.6, 0.55], [0.35, 0.8, 0.55]],
];
const ANEMONE_HUES = [[0.92, 0.6, 0.7], [0.3, 0.45, 0.6], [0.75, 0.45, 0.62], [0.12, 0.4, 0.8], [0.5, 0.45, 0.65]];
export const ANEMONEFISH = { name: "anemonefish", body: [0.07, 0.95, 0.55], accent: [0, 0, 0.97] };

/** The little fish living on a coral head, or null: { n, size, name, body, accent, seed }. The same for everyone. */
export function reefFishOf(c) {
  const g = hash2(Math.floor(c.seed * 1e6), 41);
  if (unit(g) >= REEF_FISH.share) return null;
  const [name, body, accent] = REEF_FISH_LOOKS[Math.floor(unit(g, 3) * REEF_FISH_LOOKS.length)];
  const n = REEF_FISH.n[0] + Math.floor(unit(g, 5) * (REEF_FISH.n[1] - REEF_FISH.n[0] + 1));
  return { n: Math.min(n, REEF_FISH.n[1]), size: REEF_FISH.size[0] + (REEF_FISH.size[1] - REEF_FISH.size[0]) * unit(g, 7), name, body, accent, seed: unit(g, 9) };
}

/**
 * One reef fish of coral c at time t: { x, y, z, yaw, wag, scale }. It hovers over its coral head in a small loop of its
 * own, now and then darting a little way out and back. hide: 0..1, how far it has ducked into the coral (scale shrinks
 * with it, so a hidden fish is out of sight inside).
 */
export function reefFishAt(c, rf, i, t, hide = 0) {
  const g = hash2(Math.floor(rf.seed * 1e6), i, 43), ph = unit(g) * Math.PI * 2, w = 0.35 + 0.3 * unit(g, 2);
  const r = c.size * 0.45 + 0.4 + 0.5 * unit(g, 4), top = c.floor + c.size * (c.form === "table" ? 0.55 : 0.75) + 0.3 + 0.6 * unit(g, 6);
  // A dart: a quick run out and back, once every 6 to 10 s, each fish on its own beat.
  const beat = 6 + 4 * unit(g, 8), u = ((t + unit(g, 10) * beat) % beat) / beat, dart = u < 0.12 ? Math.sin((Math.PI * u) / 0.12) : 0;
  const a = w * t + ph, rr = r * (1 + 1.2 * dart);
  let x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr, y = top + 0.25 * Math.sin(t * 0.8 + ph * 3);
  const yaw = Math.atan2(Math.sin(a), -Math.cos(a)); // along its loop
  const k = smooth(Math.max(0, Math.min(1, hide))), hx = c.x + Math.cos(ph) * c.size * 0.12, hy = c.floor + c.size * 0.3, hz = c.z + Math.sin(ph) * c.size * 0.12;
  x += (hx - x) * k; y += (hy - y) * k; z += (hz - z) * k;
  return { x, y, z, yaw, wag: t * (8 + 3 * unit(g, 12) + 14 * dart + 10 * k) + i, scale: 1 - 0.85 * k };
}

/**
 * How hidden a coral's fish are after dt more seconds: h (0..1) now; d: how far you are from the coral (m); still: how
 * long you've kept still (s). They duck in fast when you come within reach, and come out slowly once you've kept still
 * for a while or gone.
 */
export function hideStep(h, dt, d, size, still) {
  const want = d < REEF_FISH.hideR + size && still < REEF_FISH.settleS ? 1 : 0;
  return want ? Math.min(1, h + dt / 0.3) : Math.max(0, h - dt / 1.6);
}

/**
 * Anemones near a point, on reefs (the same patches as the coral): [{ key, x, z, floor, size, hsl, seed }]. at(cell) and
 * warmth as for coral.
 */
export function anemoneHomes(lat, lon, at, warmth = () => null) {
  const out = [];
  if (seaBand(lat, warmth(lat, lon)) !== "tropical") return out;
  for (const c of cellsAround(lat, lon, ANEMONE.radius, ANEMONE.cell, ANEMONE.salt)) {
    if (unit(hash2(Math.floor(c.lat * 900), Math.floor(c.lon * 900), REEF.salt + 3)) >= REEF.patch) continue; // only on a reef
    if (unit(c.h) >= ANEMONE.chance) continue;
    const s = at(c);
    if (!s) continue;
    const depth = -s.floor;
    if (depth < ANEMONE.depth[0] || depth > ANEMONE.depth[1]) continue;
    const size = Math.min(ANEMONE.size[0] + (ANEMONE.size[1] - ANEMONE.size[0]) * unit(c.h, 3), depth * 0.5);
    const hsl = ANEMONE_HUES[Math.floor(unit(c.h, 5) * ANEMONE_HUES.length)];
    out.push({ key: `anemone${c.h}`, x: s.p.x, z: s.p.z, floor: s.floor, size, hsl, seed: unit(c.h, 12) });
    if (out.length >= ANEMONE.max) break;
  }
  return out;
}

/**
 * One of an anemone's two fish at time t: { x, y, z, yaw, wag }. At home it weaves through the tentacles; visited
 * (visit: 0..1 of the way through, me: where you are) it comes out, circles your nose once and goes home.
 */
export function anemoneFishAt(a, i, t, visit = 0, me = null) {
  const ph = a.seed * 40 + i * Math.PI, w = 0.9 + 0.25 * i;
  const ang = w * t + ph, r = a.size * (0.25 + 0.12 * Math.sin(t * 0.6 + i));
  let x = a.x + Math.cos(ang) * r, z = a.z + Math.sin(ang) * r, y = a.floor + a.size * (0.55 + 0.15 * Math.sin(t * 1.1 + i * 2));
  let yaw = Math.atan2(Math.sin(ang), -Math.cos(ang)), rate = 10;
  if (visit > 0 && me) {
    const k = Math.sin(Math.PI * visit), va = Math.PI * 2 * smooth(visit) + i * Math.PI, ring = 1.8;
    const sx = me.x + Math.cos(va) * ring, sz = me.z + Math.sin(va) * ring, sy = me.y + 0.3 * (i ? 1 : -1);
    x += (sx - x) * k; y += (sy - y) * k; z += (sz - z) * k;
    yaw += wrapAngle(Math.atan2(Math.sin(va), -Math.cos(va)) - yaw) * k;
    rate += 10 * k;
  }
  return { x, y, z, yaw, wag: t * rate + i * 2 };
}
export const VISIT_S = 3.5;
export const visitAt = (age) => (age < 0 || age >= VISIT_S ? null : age / VISIT_S);

const ANEMONE_LINES = (me) => [
  `The two anemonefish come out to look at ${me}, then dive back into their anemone.`,
  `The anemone pulls its tentacles in at your touch. Its two fish circle you, very bold for their size.`,
  `Two anemonefish dart out, nip at ${me}'s whiskers, and go home to their anemone.`,
  `The anemone's tentacles sting a little, the way a good joke does. Its fish don't mind ${me} at all.`,
];
/** The log line for an anemone visited. */
export const anemoneLine = (me, seed, n = 0) => pickOf(ANEMONE_LINES(me), hash2(seed | 0, n, 101));
/** Said when a coral's fish first hide from you. */
export const HIDE_LINE = (name, coral, first) => `The ${name} duck into the ${coral}.` + (first ? " Keep still a while and they'll come out again." : "");

// ---- Reef fish that trail you a little way off their coral (12-10, overnight) ----
// The sea's "Next, maybe": "reef fish that follow you a few metres off their coral and dart back". Keep still by a coral
// head until its fish come out to you, and they've got used to you: drift off slowly and they come along, keeping a little
// way off you, but only as far as they dare from their coral (a few metres). Go further and they dart back home. Rush,
// or leave the water, and the spell breaks. Real damselfish and their neighbours keep to a patch of reef like this. Where
// they are at home is shared; the trailing is this phone's alone, like the hiding.

/** leash: how far from their coral they'll come (m, plus the coral's size); gap: how far off your skin they keep (m);
 * rush: a speed that breaks it (m/s); come: how long they take to come along (s); dart: how long the dart home takes
 * (s); past: once you're this far beyond where they'll come (m), they go home; rest: after that, how long before they'll
 * come along again (s); told: how far from their coral before the log says they're trailing you (m, plus its size). */
export const REEF_TRAIL = { leash: 6, gap: 1.2, rush: 3.5, come: 1.4, dart: 0.6, past: 2.5, rest: 12, told: 3 };

/**
 * A coral head's fish and you, after dt more seconds. s: { on, k (0..1, how far they've come along), told, rest } or
 * null; c: the coral; me: { x, y, z, r (your body's radius), swimming }; still: how long you've kept still (s); speed
 * (m/s); hide: how hidden they are now (0..1); t: this phone's clock (s).
 * Returns { on, k, told, rest, what: "trail" | "home" | "fled" | null }.
 */
export function trailStep(s, dt, c, me, still, speed, hide, t) {
  let { on = false, k = 0, told = false, rest = -Infinity } = s ?? {};
  const d = Math.hypot(c.x - me.x, c.z - me.z), r = me.r ?? 1.4;
  let what = null;
  if (!on) {
    // They take to you once they've come all the way out with you close and still.
    const near = Math.hypot(d, c.floor + c.size * 0.6 - me.y) < REEF_FISH.hideR + c.size + r;
    if (me.swimming && near && hide === 0 && still >= REEF_FISH.settleS && t >= rest) { on = true; told = false; }
  } else if (!me.swimming || speed > REEF_TRAIL.rush) {
    on = false; what = speed > REEF_TRAIL.rush ? "fled" : "home";
  } else if (d > c.size + REEF_TRAIL.leash + REEF_TRAIL.gap + r + REEF_TRAIL.past) {
    on = false; rest = t + REEF_TRAIL.rest; what = "home";
  } else if (!told && d > c.size + REEF_TRAIL.told + r) { told = true; what = "trail"; }
  k = on ? Math.min(1, k + dt / REEF_TRAIL.come) : Math.max(0, k - dt / REEF_TRAIL.dart);
  if (!on && k === 0) told = false;
  return { on, k, told, rest, what };
}

/**
 * Where a coral's fish gather when they trail you: { x, y, z }, between their coral and you, a little way off your skin,
 * never further from the coral than the leash, never above you or into the seabed.
 */
export function trailPoint(c, me) {
  const r = me.r ?? 1.4, dx = me.x - c.x, dz = me.z - c.z, d = Math.hypot(dx, dz) || 1e-6;
  const top = c.floor + c.size * (c.form === "table" ? 0.55 : 0.75) + 0.6;
  const along = Math.max(0, Math.min(d - r - REEF_TRAIL.gap, c.size * 0.5 + REEF_TRAIL.leash));
  const y = Math.max(c.floor + 0.6, Math.min(me.y, top + 4));
  return { x: c.x + (dx / d) * along, y, z: c.z + (dz / d) * along };
}

/**
 * A reef fish trailing you: its place at home (from reefFishAt) drawn toward the trail point by k (0..1), loosely
 * gathered there in a little knot of their own, facing you, now and then nosing toward you.
 */
export function trailFishAt(home, c, rf, i, t, k, me) {
  if (!(k > 0)) return home;
  const p = trailPoint(c, me), g = hash2(Math.floor(rf.seed * 1e6), i, 47), ph = unit(g) * Math.PI * 2;
  const a = ph + (0.6 + 0.3 * unit(g, 2)) * t, rr = 0.5 + 0.6 * unit(g, 4);
  const beat = 3 + 2 * unit(g, 6), u = ((t + unit(g, 8) * beat) % beat) / beat, nose = u < 0.2 ? Math.sin((Math.PI * u) / 0.2) : 0;
  const tx = me.x - p.x, tz = me.z - p.z, td = Math.hypot(tx, tz) || 1e-6, push = 0.8 * nose * Math.min(1, td);
  const sx = p.x + Math.cos(a) * rr + (tx / td) * push, sz = p.z + Math.sin(a) * rr + (tz / td) * push;
  const sy = p.y + 0.35 * Math.sin(t * 1.1 + ph * 2) + 0.4 * (unit(g, 10) - 0.5);
  const m = smooth(Math.max(0, Math.min(1, k)));
  const x = home.x + (sx - home.x) * m, y = home.y + (sy - home.y) * m, z = home.z + (sz - home.z) * m;
  const face = Math.atan2(-(me.x - x), -(me.z - z) + 1e-9);
  return { x, y, z, yaw: home.yaw + wrapAngle(face - home.yaw) * m, wag: home.wag + t * 6 * m * (1 + nose), scale: home.scale + (1 - home.scale) * m };
}

const TRAIL_LINES = {
  trail: (name, coral, me) => [`The ${name} come along with ${me}, a little way off their ${coral}, all eyes.`, `The ${name} trail after ${me}, as far from their ${coral} as they dare.`, `The ${name} follow ${me} off their ${coral}, nosing after it.`],
  home: (name, coral) => [`That's as far as they go: the ${name} dart back to their ${coral}.`, `The ${name} turn at the edge of their patch and dart home to the ${coral}.`, `The ${name} won't leave their ${coral} any further. Back they dart.`],
  fled: (name, coral) => [`Too quick: the ${name} dart back to their ${coral}.`],
};
/** A trailing coral's news: "trail", "home" or "fled". name: the fish (plural); me: your creature's name. */
export const trailLine = (what, name, coral, me = "you", k = 0) => pickOf(TRAIL_LINES[what](name, coral, me), hash2(k | 0, 11, 113));

// ---- Damselfish that nip at you over their patch (12-11, overnight) ----
// The sea's "Next, maybe": "reef fish that nip at a creature that lingers over a damselfish's patch (real damselfish
// chase much bigger fish off)". Little blue damselfish don't hide from you and don't take to you: their coral head is
// their patch, and linger over it and they come up at you, each one darting in to nip your side and back, over and over,
// until you swim off it. They see you to its edge, then go home, very pleased with themselves. Where they are at home is
// shared; the defending is this phone's alone, like the hiding.

/** patch: how far round their coral is theirs (m, plus half the coral's size and your radius); over: how high over the
 * coral's top it's still theirs (m); linger: how long you can hang about over it before they come at you (s); slow:
 * moving slower than this (m/s) counts as lingering; past: how far beyond their patch before they give up (m); leash:
 * how far from their coral they'll chase (m, plus half its size); gap: how far off your skin they wait between nips (m);
 * beat: seconds between one fish's nips; lunge: the part of a beat spent darting in and back; come/back: how long they
 * take to come up at you, and to go home (s). */
export const DAMSEL = { patch: 3, over: 6, linger: 2, slow: 2.5, past: 2.5, leash: 5, gap: 1.4, beat: [1.1, 1.9], lunge: 0.28, come: 0.4, back: 0.8 };
/** Which of a reef's little fish defend their patch. */
export const defends = (rf) => !!rf && /damselfish/.test(rf.name);

/**
 * A damselfish patch and you, after dt more seconds. s: { on, k (0..1, how far they've come up at you), linger } or
 * null; c: the coral; me: { x, y, z, r, swimming }; speed (m/s). Returns { on, k, linger, what: "nip" (they've come at
 * you) | "off" (they've seen you off their patch) | null }.
 */
export function defendStep(s, dt, c, me, speed) {
  let { on = false, k = 0, linger = 0 } = s ?? {};
  const r = me.r ?? 1.4, d = Math.hypot(c.x - me.x, c.z - me.z), edge = c.size * 0.5 + DAMSEL.patch + r;
  const over = me.swimming && d < edge && me.y < c.floor + c.size + DAMSEL.over + r;
  let what = null;
  if (!on) {
    linger = over && speed < DAMSEL.slow ? linger + dt : 0;
    if (linger >= DAMSEL.linger) { on = true; what = "nip"; }
  } else if (!me.swimming) { on = false; linger = 0; }
  else if (d > edge + DAMSEL.past || me.y > c.floor + c.size + DAMSEL.over + r + DAMSEL.past) { on = false; linger = 0; what = "off"; }
  k = on ? Math.min(1, k + dt / DAMSEL.come) : Math.max(0, k - dt / DAMSEL.back);
  return { on, k, linger, what };
}

/**
 * A damselfish defending its patch: its place at home (from reefFishAt) drawn by k (0..1) up to wait a little way off
 * your skin, between its coral and you, each on its own side; and on its own beat it darts in to nip you and back.
 * Never further from its coral than the leash, never into the seabed. Returns the pose, plus lunge (0..1, how far in it
 * is), beat (which of its nips this is, to count them) and bite (it's touching you, at the height of a lunge).
 */
export function defendFishAt(home, c, rf, i, t, k, me) {
  if (!(k > 0)) return { ...home, lunge: 0, beat: -1, bite: false };
  const r = me.r ?? 1.4, g = hash2(Math.floor(rf.seed * 1e6), i, 53);
  const dx = me.x - c.x, dz = me.z - c.z, d = Math.hypot(dx, dz) || 1e-6, ux = dx / d, uz = dz / d;
  // Each fish waits on its own side of the line from their coral to you.
  const side = (i - (rf.n - 1) / 2) * 0.9 + 0.3 * (unit(g) - 0.5), px = -uz, pz = ux;
  const reach = c.size * 0.5 + DAMSEL.leash, along = Math.max(0, Math.min(d - r - DAMSEL.gap, reach));
  const floor = c.floor + 0.5, wy = Math.max(floor, Math.min(me.y + 0.5 * (unit(g, 2) - 0.5), c.floor + c.size + DAMSEL.over + 2));
  const wx = c.x + ux * along + px * side, wz = c.z + uz * along + pz * side;
  // The nip: dart in to your skin and back, on a beat of its own.
  const beat = DAMSEL.beat[0] + (DAMSEL.beat[1] - DAMSEL.beat[0]) * unit(g, 4), tt = t + unit(g, 6) * beat;
  const n = Math.floor(tt / beat), u = tt / beat - n, lunge = u < DAMSEL.lunge ? Math.sin((Math.PI * u) / DAMSEL.lunge) : 0;
  const tx = me.x - wx, ty = me.y - wy, tz = me.z - wz, td = Math.hypot(tx, ty, tz) || 1e-6;
  const inTo = Math.max(0, td - r - 0.1), canReach = inTo < DAMSEL.gap + 1.2; // out at the leash's end, they only glare
  const go = canReach ? lunge * smooth(Math.max(0, Math.min(1, k))) : 0;
  const sx = wx + (tx / td) * inTo * go, sz = wz + (tz / td) * inTo * go, sy = Math.max(floor, wy + (ty / td) * inTo * go);
  const m = smooth(Math.max(0, Math.min(1, k))), wob = 0.15 * Math.sin(t * 3.1 + i * 2);
  const x = home.x + (sx - home.x) * m, y = home.y + (sy + wob - home.y) * m, z = home.z + (sz - home.z) * m;
  const face = Math.atan2(-(me.x - x), -(me.z - z) + 1e-9);
  return {
    x, y, z, yaw: home.yaw + wrapAngle(face - home.yaw) * m, wag: home.wag + t * (8 + 20 * go) * m, scale: home.scale + (1 - home.scale) * m,
    lunge: go, beat: n, bite: k >= 0.95 && go > 0.9,
  };
}

const DEFEND_LINES = {
  nip: (name, coral, me) => [
    `The ${name} don't want ${me} over their ${coral}. Up they come, and nip!`,
    `Nip, nip: the ${name} come at ${me} from their ${coral}, each one smaller than ${me}'s eye. This patch is theirs.`,
    `The ${name} rise off their ${coral}, fins up, and dart in to nip at ${me}'s sides.`,
  ],
  off: (name, coral, me) => [
    `The ${name} see ${me} off their patch and go back to their ${coral}, very pleased with themselves.`,
    `That's far enough for the ${name}: they turn at the edge of their patch and go home to their ${coral}.`,
    `The ${name} chase ${me} to the edge of their patch, then settle back over their ${coral}.`,
  ],
};
/** A damselfish patch's news: "nip" or "off". first: the first time, say how to get away. */
export const defendLine = (what, name, coral, me = "you", k = 0, first = false) =>
  pickOf(DEFEND_LINES[what](name, coral, me), hash2(k | 0, 13, 127)) + (what === "nip" && first ? " Swim on off their patch and they'll leave you be." : "");

// ---- A shoal that follows you a little way (11-24, overnight) ----
// The sea's and reefs' "Next, maybe": "fish that follow a sea-born creature a little way". Greet a shoal while you're in
// the water and, once it has swirled round you, it falls in behind you and comes along: it keeps a few metres off on its
// own side of you, at about your depth (under the surface, over the bed), and catches up when you swim on. It turns back
// after a while, or when it's as far from home as it'll go, or when you leave it behind or leave the water (it never
// swims where there's no water), and swims home to its loop. This phone's alone, like a scatter: nothing stored or sent.

/** s: how long it comes along; leash: how far from home it'll go (m); lag: left this far behind, it gives up (m);
 * near: how far from you its middle keeps (m); swim: its own speed (m/s), on top of keeping up with you; back: its speed
 * home (m/s); dry: how long you can be out of the water before it turns back (s); bubble: seconds between bubbles. */
export const SHOAL_FOLLOW = { s: 60, leash: 180, lag: 45, near: [4, 7.5], swim: 6, back: 5, dry: 3, bubble: [7, 13] };

/** It starts following from where its middle is (from: { x, y, z, yaw }), t on this phone's clock. */
export function shoalFollowStart(s, from, t) {
  return { t0: t, x: from.x, y: from.y, z: from.z, yaw: from.yaw ?? 0, legAt: null, bearing: 0, rise: 0, dry: 0, n: 0, bubbleAt: t + SHOAL_FOLLOW.bubble[0] };
}

/**
 * One step of following. f: the follow (from shoalFollowStart, changed in place); me: { x, y, z, speed, swimming };
 * floorAt(x, z): the bed's height there, or null where there's no water for it (ashore, or out of its lake); dt, t:
 * seconds, this phone's clock. Returns { at: { x, y, z, yaw } (its middle, for fishAt), done: null | "tired" | "home" |
 * "lost" | "shore", bubble (true now and then) }.
 */
export function shoalFollowStep(s, f, me, floorAt, dt, t) {
  const seed = Math.floor(s.seed * 1e6), top = s.top ?? 0;
  const leg = Math.floor((t - f.t0) / 8); // every 8 s it picks another place round you
  const g = hash2(seed, leg, 149);
  // Its place: on its own side of you (so it trails behind as you swim), turned a little. The side is chosen when a leg
  // begins and kept through it, so it doesn't chase its own bearing round you.
  if (f.legAt !== leg) { f.legAt = leg; f.bearing = Math.atan2(f.z - me.z, f.x - me.x) + (unit(g) - 0.5) * 1.4; f.rise = (unit(g, 5) - 0.5) * 2.5; }
  const r = SHOAL_FOLLOW.near[0] + (SHOAL_FOLLOW.near[1] - SHOAL_FOLLOW.near[0]) * unit(g, 9);
  const gx = me.x + Math.cos(f.bearing) * r, gz = me.z + Math.sin(f.bearing) * r;
  const bed = floorAt(gx, gz);
  let moved = 0, d = 0;
  if (bed !== null && me.swimming) { // never out of the water
    const hi = top - 1.2 - s.size * 0.5, lo = bed + 1 + s.size * 0.6;
    const gy = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, me.y + f.rise));
    const dx = gx - f.x, dy = gy - f.y, dz = gz - f.z;
    d = Math.hypot(dx, dy, dz);
    const v = Math.min(40, SHOAL_FOLLOW.swim + 1.2 * me.speed) * Math.min(1, 0.3 + d / 6); // eases in as it arrives
    moved = Math.min(d, v * dt);
    if (d > 1e-6) { f.x += (dx / d) * moved; f.y += (dy / d) * moved; f.z += (dz / d) * moved; }
    if (moved > 0.02 && Math.hypot(dx, dz) > 0.3) f.yaw += wrapAngle(Math.atan2(-dx, -dz) - f.yaw) * Math.min(1, dt * 4); // turns the way it swims
  }
  f.dry = me.swimming ? 0 : f.dry + dt;
  const behind = Math.hypot(f.x - me.x, f.y - me.y, f.z - me.z);
  const done = f.dry > SHOAL_FOLLOW.dry ? "shore" : behind > SHOAL_FOLLOW.lag ? (bed === null ? "shore" : "lost") : Math.hypot(f.x - s.x, f.z - s.z) > SHOAL_FOLLOW.leash ? "home" : t - f.t0 > SHOAL_FOLLOW.s ? "tired" : null;
  let bubble = false;
  if (t >= f.bubbleAt) { bubble = true; f.bubbleAt = t + SHOAL_FOLLOW.bubble[0] + (SHOAL_FOLLOW.bubble[1] - SHOAL_FOLLOW.bubble[0]) * unit(hash2(seed, ++f.n, 151)); }
  return { at: { x: f.x, y: f.y, z: f.z, yaw: f.yaw }, done, bubble };
}

/** How long the swim home takes (s), from where it turned back (from: { x, y, z }) to its loop at time t. */
export function shoalHomeS(s, from, t) {
  const h = shoalAt(s, t);
  return Math.max(2, Math.hypot(h.x - from.x, h.y - from.y, h.z - from.z) / SHOAL_FOLLOW.back);
}
/**
 * Swimming home: its middle `age` seconds after it turned back from `from` ({ x, y, z }), dur from shoalHomeS, at time t
 * (the shared clock, so it rejoins its loop where everyone sees it). null once it's home.
 */
export function shoalHomeAt(s, from, age, dur, t) {
  if (age >= dur) return null;
  const h = shoalAt(s, t), k = smooth(Math.max(0, age / dur));
  const x = from.x + (h.x - from.x) * k, y = from.y + (h.y - from.y) * k, z = from.z + (h.z - from.z) * k;
  const toward = Math.atan2(-(h.x - from.x), -(h.z - from.z) + 1e-9);
  return { x, y, z, yaw: k < 0.8 ? toward : toward + wrapAngle(h.yaw - toward) * ((k - 0.8) / 0.2) };
}

const SHOAL_FOLLOW_LINES = {
  start: () => "Then they fall in behind you: they'll come along a little way.", // follows the greeting, which names them
  tired: (n) => `The ${n} have come far enough. They turn, all at once, and swim for home.`,
  home: (n) => `The ${n} won't go any further from home. They turn back.`,
  lost: (n) => `You've left the ${n} behind. They go back to their own water.`,
  shore: (n) => `The ${n} won't leave the water. They turn back for home.`,
};
/** A following shoal's news: "start", or why it went home. */
export const shoalFollowLine = (what, name) => SHOAL_FOLLOW_LINES[what](name);

// ---- A cleaner station (11-25, overnight; the sea's "Next, maybe": "a cleaner station (little fish that pick at a
// creature that waits by the coral)") ----
// On a reef, a few big coral heads (brain and table coral, the ones without fish of their own) are cleaning stations:
// two or three little cleaner wrasse dance over them, bobbing up and down. Keep still beside one and they come out to
// you and pick you over, nose to tail; keep still until they've done and they go back to dancing, and that station rests
// a while. Move off and they dart home. Where the stations are and the dance are shared (computed from the coral and the
// clock); the cleaning is this phone's alone, like a hiding reef fish.

/** share: of the eligible coral heads; reach: how near you must be (m, plus your own size); wait: how long you keep still
 * before they come (s); come/go: how long they take to reach you and to go home (s); cleanS: how long they pick you
 * over (s); rest: how long a station rests after cleaning you (s); seen: how near you notice the station (m). */
export const CLEANER = { share: 0.15, n: [2, 3], size: 0.8, reach: 5, wait: 1.5, come: 1.2, go: 0.7, cleanS: 8, rest: 40, seen: 14 };
// The bluestreak cleaner wrasse's look, near enough: a pale blue fish with a dark stripe (here, its belly and fins).
export const CLEANER_LOOK = { name: "little cleaner wrasse", body: [0.55, 0.75, 0.78], accent: [0.62, 0.5, 0.12] };

/** A coral head's cleaning station, or null: { n, size, name, body, accent, seed }. The same for everyone. */
export function cleanerOf(c) {
  if (c.form !== "brain" && c.form !== "table") return null;
  if (reefFishOf(c)) return null; // a head with fish of its own isn't a station
  const g = hash2(Math.floor(c.seed * 1e6), 61);
  if (unit(g) >= CLEANER.share) return null;
  const n = CLEANER.n[0] + Math.floor(unit(g, 3) * (CLEANER.n[1] - CLEANER.n[0] + 1));
  return { n: Math.min(n, CLEANER.n[1]), size: CLEANER.size, name: CLEANER_LOOK.name, body: CLEANER_LOOK.body, accent: CLEANER_LOOK.accent, seed: unit(g, 5) };
}

/**
 * One cleaner of station cl (on coral c) at time t: { x, y, z, yaw, wag }. At home it dances over its coral, bobbing up
 * and down as it circles. come (0..1): how far it has come out to you; me: { x, y, z (your middle), r (your body's radius, m) }. With
 * you, it circles you slowly at your skin, side-on, turning in to face you as it darts in to pick and back out.
 */
export function cleanerAt(c, cl, i, t, come = 0, me = null) {
  const g = hash2(Math.floor(cl.seed * 1e6), i, 67), ph = unit(g) * Math.PI * 2 + (i * Math.PI * 2) / cl.n;
  const top = c.floor + c.size * (c.form === "table" ? 0.5 : 0.65);
  const a = 0.45 * t + ph, r0 = c.size * 0.35 + 0.3;
  let x = c.x + Math.cos(a) * r0, z = c.z + Math.sin(a) * r0;
  let y = top + 0.35 + 0.5 * Math.abs(Math.sin(1.7 * t + ph)); // the dance: a bob, over and over
  let yaw = Math.atan2(Math.sin(a), -Math.cos(a)), rate = 9 + 3 * unit(g, 2);
  const k = smooth(Math.max(0, Math.min(1, come)));
  if (k > 0 && me) {
    const r = Math.max(0.6, me.r ?? 1.4), spin = i % 2 ? 1 : -1;
    const u = (t * 0.8 + unit(g, 4)) % 1, peck = u < 0.3 ? Math.sin((Math.PI * u) / 0.3) : 0; // dart in, pick, back out
    const va = ph + 0.3 * spin * t, ring = r * (1.05 - 0.15 * peck) + 0.3;
    const sx = me.x + Math.cos(va) * ring, sz = me.z + Math.sin(va) * ring, sy = me.y + r * (0.45 + 0.3 * Math.sin(0.6 * t + i * 2.1)); // the upper half, where you (and the camera) can see them
    x += (sx - x) * k; y += (sy - y) * k; z += (sz - z) * k;
    // Side-on as it circles you (which is how you see it), turning in to face you as it darts in to pick.
    const face = Math.atan2(-(me.x - x), -(me.z - z) + 1e-9), round = Math.atan2(Math.sin(va) * spin, -Math.cos(va) * spin);
    const want = round + wrapAngle(face - round) * smooth(Math.min(1, peck * 1.6));
    yaw += wrapAngle(want - yaw) * k;
    rate += 8 * k * (0.5 + peck);
  }
  return { x, y, z, yaw, wag: t * rate + i };
}

/**
 * A station's cleaning after dt more seconds. s: { come (0..1), picked (s), rest (the clock until which it rests) };
 * d: how far you are from it (m); r: your size (m); still: how long you've kept still (s); t: this phone's clock (s).
 * Returns { come, picked, rest, what: "came" | "left" | "clean" | null }.
 */
export function cleanStep(s, dt, d, r, still, t) {
  let { come = 0, picked = 0, rest = -Infinity } = s ?? {};
  const resting = t < rest, near = d < CLEANER.reach + r, want = near && still >= CLEANER.wait && !resting;
  let what = null;
  const was = come;
  come = want ? Math.min(1, come + dt / CLEANER.come) : Math.max(0, come - dt / CLEANER.go);
  if (want && come >= 1) {
    if (was < 1 && picked === 0) what = "came";
    picked += dt;
    if (picked >= CLEANER.cleanS) { what = "clean"; picked = 0; rest = t + CLEANER.rest; }
  } else if (!want && picked > 0) { what = "left"; picked = 0; }
  return { come, picked, rest, what };
}

const CLEANER_LINES = {
  seen: (me, coral, n) => [`A cleaning station: ${n} little cleaner wrasse dance over the ${coral}. Keep still beside it and they'll come to you.`],
  came: (me) => [`The little cleaner wrasse come out and pick ${me} over, nose to tail. It tickles. Keep still.`, `The little cleaner wrasse are all over ${me}, nibbling at every nook. Keep still a little longer.`, `Little cleaner wrasse dart in and out round ${me}, picking. Keep very still.`],
  left: (me, coral) => [`The little cleaner wrasse dart back to their ${coral}. They'll come again if you keep still.`],
  clean: (me, coral) => [`The little cleaner wrasse have picked ${me} clean, and go back to dancing over their ${coral}.`, `Done: ${me} has never been so clean. The little cleaner wrasse go back to their ${coral}.`, `The little cleaner wrasse finish with ${me}, and bob away home to their ${coral}.`],
};
/** A cleaning station's news: "seen", "came", "left" or "clean". me: your creature's name; n: how many cleaners, in words. */
export const cleanerLine = (what, me, coral, n = "two", k = 0) => pickOf(CLEANER_LINES[what](me, coral, n), hash2(k | 0, 7, 109));

// Fish in the rivers (11-29, overnight; the reefs' "Next, maybe": "fish in the bigger rivers"). A river's water is drawn
// as a ribbon laid on the land, with no depth to dive, so its fish are what you see of them from the bank: now and then
// one leaps clear of the water, upstream into the current, and falls back in, leaving a ring on each side. Each lives at
// a home on the global cell grid, inside the ribbon, and leaps on the shared clock, so everyone by the river sees the
// same fish leap at the same moment. Keep still by the water a while and one leaps close beside you: that's yours alone.
// cell/radius in metres; chance: of a cell over a river holding a fish; size: dream-sized, like the shoals' (a fish of
// 2 m by a creature of 5); period: seconds between its leaps; air: seconds out of the water; ring: how long a ring
// lasts; still: seconds of keeping still before one leaps by you; rest: seconds before another will.
export const RIVER_FISH = { cell: 60, radius: 320, salt: 881, max: 24, chance: 0.5, size: [1.6, 2.4], period: [9, 22], air: 1.1, ring: 2.6, still: 4, rest: 25, edge: 4 };
const RIVER_LOOKS = {
  tropical: [["little tigerfish", [0.12, 0.25, 0.7], [0.0, 0.85, 0.55]], ["little arowana", [0.13, 0.35, 0.72], [0.02, 0.6, 0.5]], ["little silver barb", [0.15, 0.12, 0.78], [0.05, 0.8, 0.55]]],
  temperate: [["little trout", [0.16, 0.35, 0.5], [0.0, 0.65, 0.6]], ["little chub", [0.58, 0.18, 0.55], [0.04, 0.7, 0.55]], ["little barbel", [0.1, 0.4, 0.45], [0.08, 0.5, 0.75]]],
  cold: [["little salmon", [0.6, 0.2, 0.62], [0.58, 0.08, 0.92]], ["little grayling", [0.65, 0.15, 0.5], [0.85, 0.35, 0.55]], ["little char", [0.55, 0.3, 0.38], [0.03, 0.8, 0.55]]],
};

// The salmon run (12-08, overnight; the river fish's "Next, maybe": "a salmon run in autumn (more leaps, all upstream) on
// the bigger cold rivers"). North of minLat, in the northern autumn, the rivers fill with salmon home from the sea: more
// fish, leaping more often and higher, every one of them upstream, in their spawning red. How strong the run is comes
// from the date alone (a smooth rise and fall over `days` from day-of-year `start`, strongest at `peak` of the way), so
// everyone by a river sees the same run. A simplification, from memory (unverified): real runs differ by species and
// river (Pacific salmon from summer, Atlantic salmon spawning into winter), and not every northern river has one. Since 12-25
// only rivers that reach the open sea do (basins.js's toOpenSea): not the Volga, nor any that ends in a lake or a desert.
// minLat: degrees north; start: day of the year it begins (18 Aug); days: how long it lasts; chance: of a river cell
// holding a fish at the run's height (RIVER_FISH.chance otherwise); share: of the river's own fish that are salmon at
// the height; period: seconds between a salmon's leaps; spread: radians either side of straight upstream; big: a
// salmon's size against the river's own fish (its leap grows with it); max: how many fish near you at most.
export const RUN = { minLat: 45, start: 230, days: 95, peak: 0.45, chance: 0.9, share: 0.85, period: [3.5, 8], spread: 0.12, big: 1.4, max: 40 };
export const RUN_LOOK = ["little salmon", [0.99, 0.72, 0.46], [0.36, 0.45, 0.3]]; // red flanks, a dark green head and back

/** How strong the salmon run is at (lat, unix seconds): 0 (none) .. 1 (its height). The same on every phone. */
export function runStrength(lat, unix) {
  if (!(lat >= RUN.minLat)) return 0;
  const d = ((unix / 86400 / 365.2422) % 1 + 1) % 1 * 365.2422; // day of the year, near enough
  const u = (d - RUN.start) / RUN.days;
  if (u <= 0 || u >= 1) return 0;
  // A smooth hump, 0 at both ends, 1 at `peak`.
  const v = u < RUN.peak ? u / RUN.peak : (1 - u) / (1 - RUN.peak);
  return v * v * (3 - 2 * v);
}

/**
 * Fish homes in the rivers near a point: [{ key, x, z, top (the river's surface there), yaw (the way it leaps, 0 = -z),
 * size, len (how far it leaps), height (how high), period, off, seed, name, body, accent, band, river, run (a salmon of
 * the run) }]. at(cell) -> { p: { x, z }, top, flow ({ x, z } downstream, or null for still water), river (its name) } or
 * null: only points well inside a river's water. run: the run's strength there (runStrength), 0 out of season.
 */
export function riverFishHomes(lat, lon, at, run = 0) {
  const out = [], chance = RIVER_FISH.chance + (RUN.chance - RIVER_FISH.chance) * run, max = run > 0 ? RUN.max : RIVER_FISH.max;
  for (const c of cellsAround(lat, lon, RIVER_FISH.radius, RIVER_FISH.cell, RIVER_FISH.salt)) {
    const k = unit(c.h);
    if (k >= chance) continue;
    const s = at(c);
    if (!s) continue;
    const g = hash2(c.h, 5), band = seaBand(c.lat), set = RIVER_LOOKS[band];
    // A salmon of the run: every extra fish the run brings, and most of the river's own at its height; never in still water.
    const salmon = run > 0 && !!s.flow && (k >= RIVER_FISH.chance || unit(c.h, 47) < RUN.share * run);
    const [name, body, accent] = salmon ? RUN_LOOK : set[Math.floor(unit(g, 3) * set.length)];
    const size = (RIVER_FISH.size[0] + (RIVER_FISH.size[1] - RIVER_FISH.size[0]) * unit(g, 17)) * (salmon ? RUN.big : 1);
    // Upstream, into the current, give or take a little (a salmon hardly at all); in still water, any way at all.
    const up = s.flow ? Math.atan2(s.flow.x, s.flow.z) : unit(g, 23) * Math.PI * 2; // yaw 0 faces -z, so facing -flow
    const yaw = up + (unit(g, 29) - 0.5) * (salmon ? RUN.spread * 2 : 0.9);
    const [p0, p1] = salmon ? RUN.period : RIVER_FISH.period, period = p0 + (p1 - p0) * unit(c.h, 31);
    const len = size * (1.4 + unit(g, 37)), height = size * (0.9 + 0.5 * unit(g, 41)); // a bigger fish leaps further and higher
    out.push({ key: `rfish${c.h}`, x: s.p.x, z: s.p.z, top: s.top, yaw, size, len, height, period, off: unit(c.h, 43) * period, air: RIVER_FISH.air * (salmon ? 1.15 : 1), seed: unit(c.h, 12), name, body, accent, band, river: s.river ?? null, run: salmon });
    if (out.length >= max) break;
  }
  return out;
}

/** When a river fish's latest leap began, on clock t (s), and when its next begins. */
export function leapTimes(h, t) {
  const k = Math.floor((t + h.off) / h.period), start = k * h.period - h.off;
  return { start, next: start + h.period };
}

/**
 * A river fish at time t: { x, y, z, yaw, pitch, wag, u (0..1 through the leap) } while it's out of the water, else null.
 * It comes up just short of home, arcs over it and goes back in just past, nose first, its body along the arc.
 */
export function leapAt(h, t) {
  const p = t - leapTimes(h, t).start;
  if (p < 0 || p >= h.air) return null;
  const u = p / h.air, fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw), s = (u - 0.5) * h.len;
  const rise = h.height * 4 * u * (1 - u) - 0.5; // from under the surface and back under it
  const pitch = -Math.atan2(h.height * 4 * (1 - 2 * u), h.len); // as the shoals' (+ noses down): up on the way out, down on the way in
  return { x: h.x + fx * s, y: h.top + rise, z: h.z + fz * s, yaw: h.yaw, pitch, wag: Math.sin(u * Math.PI * 6) * 0.9, u };
}

/** The rings a river fish has left on the water at time t: [{ x, z, top, age (s) }], where it came out and where it went in. */
export function ringsAt(h, t) {
  const { start } = leapTimes(h, t), out = [], fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw);
  for (const [s, age] of [[-0.42, t - start], [0.42, t - start - h.air]]) // where the arc meets the surface
    if (age >= 0 && age < RIVER_FISH.ring) out.push({ x: h.x + fx * s * h.len, z: h.z + fz * s * h.len, top: h.top, age });
  return out;
}

/**
 * A leap just for you: the fish of home h (its look) leaps once at time t0 from a point (x, z, top) in the water, the
 * way h does (upstream). Returns a home of its own, so leapAt and ringsAt draw it; it leaps only the once.
 */
export function leapHere(h, x, z, top, t0) {
  return { ...h, key: `${h.key}:here`, x, z, top, period: 1e9, off: -t0, here: true };
}

/** What the log says the first time you see the salmon running in a river. */
export function runLine(river, i = 0) {
  const where = river ? `the ${river}` : "this river";
  return [`The salmon are running in ${where}: home from the sea, red now, every one of them leaping upstream.`, `It's the salmon run. ${where[0].toUpperCase() + where.slice(1)} is full of them, red with it, all heading upstream to where they were born.`][i % 2];
}

/** What the log says when a river fish leaps where you can see it (n: how many you've seen; i: a seed; run: a salmon of the run). */
export function leapLine(name, river, i = 0, here = false, me = "you", run = false) {
  const where = river ? `the ${river}` : "the river";
  if (run && here) return [`You keep still by ${where}. A ${name} leaps right past ${me}, red and silver, on its way upstream.`, `A ${name} clears the water beside ${me}, red with the run, and pushes on upstream.`][i % 2];
  if (run) return [`A ${name} leaps in ${where}, red with the run.`, `Another ${name} throws itself upstream in ${where}.`, `A ${name} leaps clear of ${where}, heading for where it was born.`][i % 3];
  if (here) return [`You keep still by ${where}. A ${name} leaps, close enough to splash ${me}, and is gone.`, `A ${name} leaps right beside ${me}, silver for a moment, and is gone back into ${where}.`][i % 2];
  return [`A ${name} leaps in ${where}.`, `Something flashes in ${where}: a ${name}, leaping upstream.`, `A ${name} jumps clear of ${where} and falls back with a splash.`][i % 3];
}

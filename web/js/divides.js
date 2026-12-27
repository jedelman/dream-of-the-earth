// The divides in the world itself: the ridges where the rain parts (12-27, overnight; watersheds, the last of the "see"
// stage. Jason, 11-10: "All 3, in stages"; know, see, enter). The basin tiles know which river a place drains to only to
// 0.1° (about 11 km), and are often a cell or so off at the edges, far too coarse to walk along. So round a world's middle
// the edges are worked out again on the land as it's drawn: each basin starts from ground well inside it (and from its
// rivers and waymarks), and all of them flood uphill at once, lowest ground first; where two floods meet is the ridge
// between them. Everything comes from the terrain, the basin tiles and the rivers the world already has, so it's the same
// for everyone; nothing stored or sent. Pure, so Node can test it; dividefx.js draws it.

/** The grid, in degrees of latitude (about 330 m); how far it reaches from the world's middle (m). */
export const DIV_STEP = 0.003, DIV_REACH = 26000;
/** How far inside its 0.1° edge a basin's ground is taken as surely its own (m): the ridge is looked for in between. */
export const DIV_SURE = 11000;
/** A river's water is one basin's when this share of its cells lie in it. */
const RIVER_SHARE = 0.7;
const SEA = -1, NONE = -2;

/** A little binary heap of cells, lowest first, ties by who came first. */
function makeHeap() {
  const h = [], k = [], o = [];
  let n = 0;
  const less = (a, b) => h[a] < h[b] || (h[a] === h[b] && o[a] < o[b]);
  const swap = (a, b) => { [h[a], h[b]] = [h[b], h[a]]; [k[a], k[b]] = [k[b], k[a]]; [o[a], o[b]] = [o[b], o[a]]; };
  return {
    get size() { return h.length; },
    push(height, cell) {
      let i = h.push(height) - 1; k.push(cell); o.push(n++);
      while (i > 0) { const p = (i - 1) >> 1; if (!less(i, p)) break; swap(i, p); i = p; }
    },
    pop() {
      const top = [h[0], k[0]], last = h.length - 1;
      swap(0, last); h.pop(); k.pop(); o.pop();
      for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < last && less(l, m)) m = l; if (r < last && less(r, m)) m = r; if (m === i) break; swap(i, m); i = m; }
      return top;
    },
  };
}

/** Metres from every cell to the nearest cell where on(k) (a chamfer transform, good to a few per cent). */
function distanceFrom(on, w, h, dx, dz) {
  const d = new Float32Array(w * h).fill(1e9), dg = Math.hypot(dx, dz);
  for (let k = 0; k < d.length; k++) if (on(k)) d[k] = 0;
  const relax = (k, i, j, ii, jj, c) => { if (ii >= 0 && jj >= 0 && ii < w && jj < h) { const v = d[jj * w + ii] + c; if (v < d[k]) d[k] = v; } };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; relax(k, i, j, i - 1, j, dx); relax(k, i, j, i, j - 1, dz); relax(k, i, j, i - 1, j - 1, dg); relax(k, i, j, i + 1, j - 1, dg); }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; relax(k, i, j, i + 1, j, dx); relax(k, i, j, i, j + 1, dz); relax(k, i, j, i + 1, j + 1, dg); relax(k, i, j, i - 1, j + 1, dg); }
  return d;
}

/**
 * Which basin each bit of ground round a world's middle drains to, ridge by ridge.
 * frame: geo.js's makeFrame at the middle; heightAt(x, z): the land (m; 0 or less is the sea); idAt(lat, lon): the basin
 * tiles' id (0 the sea or a basin too small to name); rivers: [[[x, z], …], …], their middle lines; marks: [{ lat, lon, id }],
 * places known to be in a basin (its waymarks, its spring).
 * Returns { w, h, x0, z0, dx, dz, label } (label: the basin's id, 0 a small one, negative the sea or unknown), or null
 * where everything drains the same way, which is nearly everywhere.
 */
export function drainField(frame, heightAt, idAt, { rivers = [], marks = [], reach = DIV_REACH, step = DIV_STEP, sure = DIV_SURE } = {}) {
  // Cells on one grid for the whole Earth, so two worlds a few kilometres apart find the same ridge.
  const lonStep = step * 2 ** Math.max(0, Math.round(Math.log2(1 / Math.cos((Math.min(80, Math.abs(frame.lat0)) * Math.PI) / 180))));
  const a = frame.toLatLon(-reach, reach), one = frame.toLocal(frame.lat0 - step, frame.lon0 + lonStep), dx = one.x, dz = one.z;
  const p0 = frame.toLocal((Math.floor(a.lat / step) + 0.5) * step, (Math.floor(a.lon / lonStep) + 0.5) * lonStep);
  const w = Math.floor((2 * reach) / dx) + 1, h = Math.floor((2 * reach) / dz) + 1, x0 = p0.x, z0 = p0.z - (h - 1) * dz;
  const X = (i) => x0 + i * dx, Z = (j) => z0 + j * dz;
  const coarse = new Int32Array(w * h), ids = new Set();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ll = frame.toLatLon(X(i), Z(j)), id = idAt(ll.lat, ll.lon) || 0; coarse[j * w + i] = id; ids.add(id); }
  if (ids.size < 2) return null;
  const ground = new Float32Array(w * h), label = new Int32Array(w * h).fill(NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; ground[k] = heightAt(X(i), Z(j)); if (!(ground[k] > 0)) label[k] = SEA; }

  // Ground surely a basin's own: well inside its 0.1° edge (as far inside as a narrow one goes). A basin too small to
  // name has no fallback, and keeps off the shore too, or every strip of beach the tiles call sea would be a basin.
  const edge = distanceFrom((k) => { const i = k % w, c = coarse[k]; return (i + 1 < w && coarse[k + 1] !== c) || (i > 0 && coarse[k - 1] !== c) || (k + w < w * h && coarse[k + w] !== c) || (k >= w && coarse[k - w] !== c); }, w, h, dx, dz);
  const shore = distanceFrom((k) => label[k] === SEA, w, h, dx, dz);
  const deepest = new Map();
  for (let k = 0; k < label.length; k++) if (label[k] !== SEA) deepest.set(coarse[k], Math.max(deepest.get(coarse[k]) ?? 0, edge[k]));
  for (let k = 0; k < label.length; k++) {
    if (label[k] === SEA) continue;
    const c = coarse[k];
    if (c ? edge[k] >= Math.min(sure, 0.7 * deepest.get(c)) : edge[k] >= sure && shore[k] >= sure) label[k] = c;
  }
  const cellAt = (x, z) => { const i = Math.round((x - x0) / dx), j = Math.round((z - z0) / dz); return i >= 0 && j >= 0 && i < w && j < h ? j * w + i : -1; };
  // A river is one basin's from end to end: no ridge crosses it.
  for (const line of rivers) {
    const cells = new Set(), count = new Map();
    for (let q = 0; q < line.length; q++) {
      const [ax, az] = line[Math.max(0, q - 1)], [bx, bz] = line[q], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (Math.min(dx, dz) / 2)));
      for (let s = 1; s <= n; s++) { const k = cellAt(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n); if (k >= 0 && label[k] !== SEA) cells.add(k); }
    }
    for (const k of cells) count.set(coarse[k], (count.get(coarse[k]) ?? 0) + 1);
    const [id, n] = [...count].sort((p, q) => q[1] - p[1] || p[0] - q[0])[0] ?? [0, 0];
    if (n < RIVER_SHARE * cells.size || (!id && n * Math.min(dx, dz) < 12000)) continue;
    for (const k of cells) label[k] = id;
  }
  for (const m of marks) { const l = frame.toLocal(m.lat, m.lon), k = cellAt(l.x, l.z); if (k >= 0 && label[k] !== SEA) label[k] = m.id; }

  // The flood: every basin rises at once, lowest ground first, and stops where it meets another.
  const heap = makeHeap(), around = (k) => { const i = k % w, out = []; if (i > 0) out.push(k - 1); if (i + 1 < w) out.push(k + 1); if (k >= w) out.push(k - w); if (k + w < w * h) out.push(k + w); return out; };
  for (let k = 0; k < label.length; k++) if (label[k] >= 0 && around(k).some((q) => label[q] === NONE)) heap.push(ground[k], k);
  while (heap.size) {
    const [level, k] = heap.pop();
    for (const q of around(k)) if (label[q] === NONE) { label[q] = label[k]; heap.push(Math.max(level, ground[q]), q); }
  }
  return { w, h, x0, z0, dx, dz, label };
}

/** The field's basin id at a local point (0 a small basin), or null in the sea, outside it, or where nothing is known. */
export function labelAt(f, x, z) {
  const i = Math.round((x - f.x0) / f.dx), j = Math.round((z - f.z0) / f.dz);
  if (!(i >= 0 && j >= 0 && i < f.w && j < f.h)) return null;
  const l = f.label[j * f.w + i];
  return l >= 0 ? l : null;
}

/** The ridges between basins as lines, [[[x, z], …], …]: between the cells, joined end to end, and their steps smoothed. */
export function divideLines(f) {
  const { w, h, label } = f, at = new Map(), links = new Map();
  const node = (key, x, z) => { if (!at.has(key)) { at.set(key, [f.x0 + x * f.dx, f.z0 + z * f.dz]); links.set(key, []); } return key; };
  const join = (p, q) => { links.get(p).push(q); links.get(q).push(p); };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = label[j * w + i], b = label[j * w + i + 1], c = label[(j + 1) * w + i + 1], d = label[(j + 1) * w + i];
    if (a < 0 || b < 0 || c < 0 || d < 0 || (a === b && b === c && c === d)) continue;
    const cut = [];
    if (a !== b) cut.push(node(`h${i},${j}`, i + 0.5, j));
    if (b !== c) cut.push(node(`v${i + 1},${j}`, i + 1, j + 0.5));
    if (c !== d) cut.push(node(`h${i},${j + 1}`, i + 0.5, j + 1));
    if (d !== a) cut.push(node(`v${i},${j}`, i, j + 0.5));
    if (cut.length === 2) join(cut[0], cut[1]);
    else { const m = node(`m${i},${j}`, i + 0.5, j + 0.5); for (const q of cut) join(q, m); } // three basins meet here
  }
  const lines = [], used = new Set(), tag = (p, q) => (p < q ? `${p}|${q}` : `${q}|${p}`);
  const walk = (from, next) => {
    const path = [from];
    for (let p = from, q = next; ;) {
      used.add(tag(p, q)); path.push(q);
      const on = links.get(q);
      if (on.length !== 2) break;
      const r = on[0] === p ? on[1] : on[0];
      if (used.has(tag(q, r))) break;
      p = q; q = r;
    }
    lines.push(path.map((k) => at.get(k)));
  };
  for (const [k, on] of links) if (on.length !== 2) for (const q of on) if (!used.has(tag(k, q))) walk(k, q);
  for (const [k, on] of links) for (const q of on) if (!used.has(tag(k, q))) walk(k, q); // what's left are rings
  return lines.map((l) => smooth(l, 4));
}

/** A line with its corners eased, n times over; its ends stay put (or meet, if it's a ring). */
export function smooth(line, n) {
  const ring = line.length > 3 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1];
  let p = line;
  for (; n > 0; n--) {
    const mid = (a, b, c) => [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    const q = p.map((v, k) => (k > 0 && k < p.length - 1 ? mid(p[k - 1], v, p[k + 1]) : v));
    if (ring) q[0] = q[q.length - 1] = mid(p[p.length - 2], p[0], p[1]);
    p = q;
  }
  return p;
}

/**
 * The divides of a world, to ask about: { field, lines, nearest(x, z, within), sideAt(x, z) }, or null where there are none.
 */
export function makeDivides(field) {
  const lines = field ? divideLines(field).filter((l) => l.length > 2) : [];
  if (!lines.length) return null;
  const B = 1000, buckets = new Map();
  for (const l of lines) for (let k = 1; k < l.length; k++) {
    const a = l[k - 1], b = l[k];
    for (let i = Math.floor(Math.min(a[0], b[0]) / B); i <= Math.floor(Math.max(a[0], b[0]) / B); i++)
      for (let j = Math.floor(Math.min(a[1], b[1]) / B); j <= Math.floor(Math.max(a[1], b[1]) / B); j++) {
        const key = i * 100000 + j;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push([a, b]);
      }
  }
  /** The nearest point of a divide within r metres: { x, z, d, ux, uz (the way it runs there) }, or null. */
  function nearest(x, z, r = 500) {
    let best = null;
    for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++)
      for (const [a, b] of buckets.get(i * 100000 + j) ?? []) {
        const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2));
        const px = a[0] + vx * t, pz = a[1] + vz * t, d = Math.hypot(x - px, z - pz);
        if (d <= (best?.d ?? r)) { const L = Math.sqrt(L2); best = { x: px, z: pz, d, ux: vx / L, uz: vz / L }; }
      }
    return best;
  }
  /** The two basins either side of a divide at one of its points: { left, right } ids, left being (uz, -ux) from it. */
  function sidesOf(n) {
    const look = (s) => { for (const r of [450, 700, 300]) { const l = labelAt(field, n.x + n.uz * r * s, n.z - n.ux * r * s); if (l !== null) return l; } return null; };
    return { left: look(1), right: look(-1) };
  }
  /** The basin a point drains to, exact at the line as drawn (the cells' own edge is a few hundred metres rough). */
  function sideAt(x, z) {
    const n = nearest(x, z, 400);
    if (!n) return labelAt(field, x, z);
    const s = sidesOf(n);
    return (x - n.x) * n.uz - (z - n.z) * n.ux >= 0 ? s.left : s.right;
  }
  return { field, lines, nearest, sidesOf, sideAt };
}

// ---- Words ----
/** Where a basin's rain goes. b: basins.js's basin, or null for one too small to name; away: "640 km west", or "". */
export function rainGoes(b, away = "") {
  const far = away ? `, ${away}` : "";
  if (b?.kind === "river") return `to the ${b.river} and the sea${far}`;
  if (b?.kind === "lake") return `to ${b.lake}${far}, and never reaches the sea`;
  if (b?.kind === "hollow") return "to the lowest ground, and never reaches the sea";
  return "straight down to the sea";
}
const same = (a, b) => (a?.key ?? null) === (b?.key ?? null);
/** Stepping over a divide. from, to: { b, away }. */
export function crossLine(from, to) {
  if (same(from.b, to.b)) return "";
  return `You cross the divide. Behind you, rain runs ${rainGoes(from.b, from.away)}. From here on it runs ${rainGoes(to.b, to.away)}.`;
}
/** Seeing one near for the first time: there's a line of light on that ridge. here, there: basins; way: "north-east". */
export function sightLine(here, there, km, way) {
  const name = (b) => (b ? `the ${b.label}`.replace(/^the (Lake|Lago|Lac) /, "$1 ") : "a small basin by the sea");
  return `The blue light along the ridge ${km} ${way} is a divide, where the rain parts: ${name(here)} on this side, ${name(there)} on the other. Your river compass shows it.`;
}
/**
 * Letting water fall on a divide, half each way. a, b: { b, away, way } (way: the side it runs down, "west"); apart: how far
 * apart the two rivers' mouths are ("2,900 km"), when both reach the sea.
 */
export function partLine(a, b, apart = "") {
  const half = (s) => `${s.way}, ${rainGoes(s.b, s.away)}`;
  return `You let a drop of water fall on the ridge, and it parts. Half sets off ${half(a)}; half ${half(b)}.${apart ? ` A hair apart here, ${apart} apart when they reach the sea.` : ""}`;
}

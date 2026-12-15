// Buildings: a grown plan (plan.js) drawn low-poly at its site. Walls rise from a plinth on the highest ground under
// them, roofs follow street-smarts' roof segments (Cascade of Roofs), windows and doors sit where its patterns put them,
// and streets, squares and trees lie on the ground. What stands is solid; what's only sketched (a proposal nobody else
// has ratified yet) is a ghost, lavender and see-through, over it. The drawing, not the plan, is mirrored south of the
// equator, so a plan's sunny side faces the sun there too.
import * as THREE from "three";
import { curved } from "./curvature.js";
import { layerTransparent } from "./skyshader.js";
import { M_PER_DEG } from "./plan.js";
import { modulate, sameMods, astralShape, TREE, GROUND, STAKES, PLINTH } from "./modulators.js";
import { skyAt, litWindows, splitPanes, paneColours, residents, napping, DARK_PANE } from "./livedin.js";
import { lanterns } from "./barn.js";

const MAX_SITES = 12; // drawn at once
const MAX_OPENINGS = 900; // per building
const GHOST = new THREE.Color(0.8, 0.76, 1);

const COLORS = {
  wall: [0.86, 0.8, 0.7], wallHigh: [0.9, 0.84, 0.74], plinth: [0.55, 0.5, 0.44], roof: [0.62, 0.36, 0.28], roofFlat: [0.56, 0.54, 0.5],
  garden: [0.42, 0.56, 0.3], window: DARK_PANE, door: [0.36, 0.22, 0.12], shop: [0.5, 0.3, 0.12], canopy: [0.6, 0.42, 0.3],
  street: [0.5, 0.47, 0.43], plaza: [0.68, 0.62, 0.52], common: [0.5, 0.64, 0.36], park: [0.38, 0.58, 0.3], pocket: [0.64, 0.6, 0.5],
  sponge: [0.36, 0.55, 0.52], other: [0.55, 0.55, 0.45], trunk: [0.36, 0.26, 0.18], stake: [0.85, 0.82, 0.74], rope: [0.92, 0.86, 0.6],
};

/** A small, stable hash of a string, 0..1, for a tree's own shade. */
function shade(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Triangles { pos, col } as a three.js geometry. */
export function geometryOf(t) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(t.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(t.col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
const isEmpty = (t) => !t || t.pos.length === 0;

/**
 * A Hull of the Heavens (a from siteTriangles' astral list) as the sky turns it at time t: the crystal hull, with the
 * polytope's own edges glowing inside it. Turn it later with turnHull.
 */
export function hullObject(a, t, mat, lineMat) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat), lines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat);
  m.add(lines);
  m.position.set(...a.centre);
  m.renderOrder = 3;
  lines.renderOrder = 3;
  m.frustumCulled = false;
  lines.frustumCulled = false;
  m.userData.hull = a;
  turnHull(m, t);
  return m;
}
export function turnHull(m, t) {
  const a = m.userData.hull, shape = astralShape(a.seed, t, a.size), lines = m.children[0];
  m.geometry.dispose();
  m.geometry = geometryOf(shape);
  lines.geometry.dispose();
  lines.geometry = new THREE.BufferGeometry();
  lines.geometry.setAttribute("position", new THREE.Float32BufferAttribute(shape.lines, 3));
  lines.geometry.setAttribute("color", new THREE.Float32BufferAttribute(shape.lineCol, 3));
}
export function disposeHull(m) { m.geometry.dispose(); m.children[0].geometry.dispose(); }

/**
 * Triangles, coloured per vertex, collected into one of two buckets. Each vertex also carries a tag saying what it
 * belongs to (a building's index, TREE + a tree's, GROUND, STAKES), so the modulators can bend each part as a whole.
 */
class Tris {
  constructor() { this.pos = []; this.col = []; this.tag = []; this.at = GROUND; }
  tri(a, b, c, color) { this.pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { this.col.push(...color); this.tag.push(this.at); } }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  /** A quad lying on the ground, wound to face up whichever way its corners came (so shadows fall on it right). */
  flat(a, b, c, d, color) {
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (up >= 0) this.quad(a, b, c, d, color); else this.quad(a, d, c, b, color);
  }
  geometry() { return geometryOf(this); }
  get empty() { return this.pos.length === 0; }
}

const signedArea = (ring) => { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const open = (ring) => (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring.slice(0, -1) : ring);

/**
 * Triangles for a plan, in site coordinates: x east and z south (-north) in metres from the site's south-west corner,
 * y the world's height. ground(x, z) gives the terrain there. Features in `base` (a Set of their JSON) are drawn solid,
 * others as ghosts; stakes are solid when `staked` is "standing". Returns { solid, ghost } (Tris).
 */
export function planTriangles(plan, { side, south = false, ground, base = null, known = null, taller = null, staked = "ghost" }) {
  const solid = new Tris(), ghost = new Tris(), changed = new Tris(), altered = new Tris();
  // known: ids of features that were there before. One of those that differs from base goes to `changed` if it's
  // among `taller` (it grew), and otherwise to `altered` (same height, something about it new), not to `ghost`.
  const bucket = (f) => (!base || base.has(JSON.stringify(f)) ? solid : taller?.has(f.id) ? changed : known?.has(f.id) ? altered : ghost);
  const mark = (tag) => { solid.at = tag; ghost.at = tag; changed.at = tag; altered.at = tag; };
  const xz = (p) => { const x = p.lng * M_PER_DEG, n = p.lat * M_PER_DEG; return [x, -(south ? side - n : n)]; };
  const g = (x, z) => Math.max(0, ground(x, z));

  // A slab: walls round a ring from `bottom` to top(x, z), and a cap. holes: rings walled facing inward.
  function slab(out, outer, holes, bottom, top, wallColor, capColor) {
    const walls = (ring, inward) => {
      const r = signedArea(ring) > 0 !== inward ? [...ring].reverse() : ring;
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
        out.quad([ax, bottom, az], [bx, bottom, bz], [bx, top(bx, bz), bz], [ax, top(ax, az), az], wallColor);
      }
    };
    walls(outer, false);
    for (const h of holes) walls(h, true);
    const contour = outer.map(([x, z]) => new THREE.Vector2(x, z)), hs = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
    const pts = [...outer, ...holes.flat()];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, hs)) {
      const a = [pts[i][0], top(...pts[i]), pts[i][1]], b = [pts[j][0], top(...pts[j]), pts[j][1]], c = [pts[k][0], top(...pts[k]), pts[k][1]];
      // Face up: (b - a) x (c - a) has y = (bz - az)(cx - ax) - (bx - ax)(cz - az).
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (up >= 0) out.tri(a, b, c, capColor); else out.tri(a, c, b, capColor);
    }
  }

  // A roof over a footprint: flat and shed as slabs (a shed's top tilts down its slope), gable and hip as a pyramid.
  function roof(out, ring, holes, form, base0) {
    const eave = base0 + form.eave_height_m, ridge = base0 + Math.max(form.eave_height_m + 0.2, form.ridge_height_m);
    if (form.shape === "gable" || form.shape === "hip") {
      const r = signedArea(ring) > 0 ? [...ring].reverse() : ring;
      const cx = r.reduce((s, p) => s + p[0], 0) / r.length, cz = r.reduce((s, p) => s + p[1], 0) / r.length;
      for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; out.tri([p[0], eave, p[1]], [q[0], eave, q[1]], [cx, ridge, cz], COLORS.roof); }
      return;
    }
    let top = () => ridge;
    if (form.shape === "shed") {
      const a = (form.slope_azimuth_deg * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a) * (south ? -1 : 1);
      const d = ring.map(([x, z]) => x * dx + z * dz), lo = Math.min(...d), hi = Math.max(...d) || lo + 1;
      top = (x, z) => ridge - ((x * dx + z * dz - lo) / (hi - lo || 1)) * (ridge - eave);
    }
    slab(out, ring, holes, eave, top, COLORS.wallHigh, form.occupiable ? COLORS.garden : form.shape === "flat" ? COLORS.roofFlat : COLORS.roof);
  }

  for (const [bi, b] of (plan.buildings || []).entries()) {
    mark(bi);
    const out = bucket(b), outer = open(b.polygon.outer.map(xz)), holes = (b.polygon.holes || []).map((h) => open(h.map(xz)));
    if (outer.length < 3) continue;
    const gs = outer.map(([x, z]) => g(x, z)), base0 = Math.max(...gs), low = Math.min(...gs) - 0.6;
    const eave = base0 + (b.roof?.eave_height_m ?? b.height_m);
    mark(PLINTH);
    slab(out, outer, holes, low, () => base0 + 0.4, COLORS.plinth, COLORS.plinth);
    mark(bi);
    slab(out, outer, holes, base0 + 0.4, () => eave, COLORS.wall, COLORS.roofFlat);
    if (b.roof_segments?.length) for (const s of b.roof_segments) roof(out, open(s.footprint.outer.map(xz)), (s.footprint.holes || []).map((h) => open(h.map(xz))), s.form, base0);
    else if (b.roof) roof(out, outer, holes, b.roof, base0);
    // Windows and doors: dark panes a hand's breadth proud of the wall, on the edge and floor the plan names.
    const fh = b.height_m / Math.max(1, b.floors), raw = { outer: b.polygon.outer.map(xz), hole: (b.polygon.holes?.[0] || []).map(xz) };
    for (const o of (b.openings || []).slice(0, MAX_OPENINGS)) {
      const ring = o.on_hole ? raw.hole : raw.outer, n = ring.length - 1;
      if (n < 2 || o.ring_index >= n) continue;
      const [ax, az] = ring[o.ring_index], [bx, bz] = ring[o.ring_index + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      // Outward: away from the building's mass (for a courtyard's ring, into the courtyard).
      const ccw = signedArea(open(ring)) > 0, sgn = (ccw ? 1 : -1) * (o.on_hole ? -1 : 1), nx = uz * sgn * 0.08, nz = -ux * sgn * 0.08;
      const cx = ax + (bx - ax) * o.t + nx, cz = az + (bz - az) * o.t + nz, w = Math.min(o.width_m, len) / 2;
      const y0 = base0 + 0.4 + o.floor * fh + (o.kind === "window" ? o.sill_height_m : 0), y1 = base0 + 0.4 + o.floor * fh + o.head_height_m;
      const col = o.kind === "window" ? COLORS.window : o.kind === "door" ? COLORS.door : COLORS.shop;
      out.quad([cx - ux * w, y0, cz - uz * w], [cx + ux * w, y0, cz + uz * w], [cx + ux * w, y1, cz + uz * w], [cx - ux * w, y1, cz - uz * w], col);
    }
    // Canopies and arcades: a thin roof out from the wall over part of an edge.
    for (const c of b.canopies || []) {
      const ring = c.on_hole ? raw.hole : raw.outer, n = ring.length - 1;
      if (n < 2 || c.ring_index >= n) continue;
      const [ax, az] = ring[c.ring_index], [bx, bz] = ring[c.ring_index + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const ccw = signedArea(open(ring)) > 0, sgn = (ccw ? 1 : -1) * (c.on_hole ? -1 : 1);
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = uz * sgn, nz = -ux * sgn, d = Math.min(c.depth_m, 6);
      const p = (t) => [ax + (bx - ax) * t, az + (bz - az) * t], [sx, sz] = p(c.t_start), [ex, ez] = p(c.t_end);
      const y = base0 + 0.4 + (c.floor || 0) * fh + Math.min(c.height_m, fh);
      const ring2 = [[sx, sz], [ex, ez], [ex + nx * d, ez + nz * d], [sx + nx * d, sz + nz * d]];
      slab(out, ring2, [], y - 0.25, () => y, COLORS.canopy, COLORS.canopy);
    }
  }

  // The ground: squares, commons and pockets as patches, streets as ribbons, each just above the terrain.
  mark(GROUND);
  for (const o of plan.open_space || []) {
    const out = bucket(o), ring = open(o.polygon.outer.map(xz));
    if (ring.length < 3) continue;
    const col = COLORS[o.kind] || COLORS.other;
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const v = [i, j, k].map((m) => [ring[m][0], g(ring[m][0], ring[m][1]) + 0.12, ring[m][1]]);
      const up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]);
      if (up >= 0) out.tri(v[0], v[1], v[2], col); else out.tri(v[0], v[2], v[1], col);
    }
  }
  for (const s of plan.streets || []) {
    const out = bucket(s), line = s.centerline.map(xz), w = Math.min(s.row_width_m || 6, 24) / 2;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const steps = Math.max(1, Math.ceil(len / 6)), nx = (-(bz - az) / len) * w, nz = ((bx - ax) / len) * w;
      for (let k = 0; k < steps; k++) {
        const p = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps], q = [ax + ((bx - ax) * (k + 1)) / steps, az + ((bz - az) * (k + 1)) / steps];
        const v = (x, z) => [x, g(x, z) + 0.2, z];
        out.flat(v(p[0] - nx, p[1] - nz), v(q[0] - nx, q[1] - nz), v(q[0] + nx, q[1] + nz), v(p[0] + nx, p[1] + nz), COLORS.street);
      }
    }
  }

  // Trees: a trunk and a crown, shaped by their form (an umbrella spreads, an avenue tree stands tall).
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position.array;
  for (const [ti, t] of (plan.trees || []).entries()) {
    mark(TREE + ti);
    const out = bucket(t), [x, z] = xz(t.location), y = g(x, z), h = Math.min(Math.max(t.height_m, 2), 30), r = Math.min(Math.max(t.crown_radius_m, 0.8), 10);
    const [sx, sy] = t.form === "umbrella" ? [1.15, 0.5] : t.form === "avenue" ? [0.8, 1.15] : t.form === "square" ? [1, 0.85] : [0.95, 1];
    const tw = 0.15 + h * 0.015, cy = h - r * sy;
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * Math.PI * 2, a1 = ((k + 1) / 5) * Math.PI * 2;
      out.quad([x + Math.cos(a0) * tw, y - 0.3, z + Math.sin(a0) * tw], [x + Math.cos(a1) * tw, y - 0.3, z + Math.sin(a1) * tw], [x + Math.cos(a1) * tw, cy, z + Math.sin(a1) * tw], [x + Math.cos(a0) * tw, cy, z + Math.sin(a0) * tw], COLORS.trunk);
    }
    const s = shade(t.id || `${x},${z}`), leaf = [0.2 + 0.12 * s, 0.38 + 0.18 * s, 0.16 + 0.06 * s];
    for (let i = 0; i < ico.length; i += 9) {
      const v = (m) => [x + ico[i + m] * r * sx, y + cy + ico[i + m + 1] * r * sy, z + ico[i + m + 2] * r * sx];
      out.tri(v(0), v(3), v(6), leaf);
    }
  }

  // Stakes at the corners, a rope between them and a worn band inside it: the site itself, visible from afar.
  if (staked) {
    mark(STAKES);
    const out = staked === "standing" ? solid : ghost, corners = [[0, 0], [side, 0], [side, side], [0, side]].map(([e, n]) => [e, -(south ? side - n : n)]);
    for (const [x, z] of corners) {
      const y = g(x, z), s = 0.25;
      slab(out, [[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]], [], y - 0.3, () => y + 2.6, COLORS.stake, COLORS.stake);
    }
    const cx = side / 2, cz = corners[0][1] + (corners[2][1] - corners[0][1]) / 2;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      for (let k = 0; k < 24; k++) {
        const p = [ax + ((bx - ax) * k) / 24, az + ((bz - az) * k) / 24], q = [ax + ((bx - ax) * (k + 1)) / 24, az + ((bz - az) * (k + 1)) / 24];
        const y0 = g(p[0], p[1]), y1 = g(q[0], q[1]);
        out.quad([p[0], y0 + 1.9, p[1]], [q[0], y1 + 1.9, q[1]], [q[0], y1 + 2.15, q[1]], [p[0], y0 + 2.15, p[1]], COLORS.rope);
        // The band: 2 m wide, inside the rope.
        const inP = [p[0] + Math.sign(cx - p[0]) * 2 * (ax === bx ? 1 : 0), p[1] + Math.sign(cz - p[1]) * 2 * (az === bz ? 1 : 0)];
        const inQ = [q[0] + Math.sign(cx - q[0]) * 2 * (ax === bx ? 1 : 0), q[1] + Math.sign(cz - q[1]) * 2 * (az === bz ? 1 : 0)];
        const v = (x, z) => [x, g(x, z) + 0.1, z];
        out.flat(v(...p), v(...q), v(...inQ), v(...inP), COLORS.rope);
      }
    }
  }
  return { solid, ghost, changed, altered };
}

/** A triangle's corners rounded to the centimetre, in a fixed order: the same triangle gives the same key. */
function triKey(t, i) {
  const v = [];
  for (let j = 0; j < 3; j++) v.push(Math.round(t.pos[i + j * 3] * 100) + "," + Math.round(t.pos[i + j * 3 + 1] * 100) + "," + Math.round(t.pos[i + j * 3 + 2] * 100));
  return v.sort().join("|");
}

/** Copy triangle number i/9 of `from` onto the end of `to`. */
function copyTri(from, i, to) {
  to.pos.push(...from.pos.slice(i, i + 9));
  to.col.push(...from.col.slice(i, i + 9));
  to.tag.push(...from.tag.slice(i / 3, i / 3 + 3));
}

/** The set a plan's features are compared against: what's drawn solid when another plan is drawn over it. */
export function featureSet(plan) {
  const out = new Set();
  for (const k of ["buildings", "open_space", "streets", "trees"]) for (const f of plan?.[k] || []) out.add(JSON.stringify(f));
  return out;
}

/** Lavender for what's only sketched: a colour mixed most of the way to GHOST. */
function tint(t) {
  for (let i = 0; i < t.col.length; i += 3) { t.col[i] = t.col[i] * 0.45 + GHOST.r * 0.55; t.col[i + 1] = t.col[i + 1] * 0.45 + GHOST.g * 0.55; t.col[i + 2] = t.col[i + 2] * 0.45 + GHOST.b * 0.55; }
  return t;
}
/** Two buckets as one, each vertex flagged with which it came from (gh 0 or 1). */
function join(...parts) {
  return {
    pos: parts.flatMap((p) => p.pos), col: parts.flatMap((p) => p.col), tag: parts.flatMap((p) => p.tag),
    gh: parts.flatMap((p, i) => p.tag.map(() => i)),
  };
}
/** The vertices flagged gh (whole triangles: a triangle's three vertices share a flag). */
function pick(t, gh) {
  const out = { pos: [], col: [] };
  for (let i = 0; i < t.gh.length; i++) if (t.gh[i] === gh) { out.pos.push(t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]); out.col.push(t.col[i * 3], t.col[i * 3 + 1], t.col[i * 3 + 2]); }
  return out;
}
const plus = (a, b) => ({ pos: [...a.pos, ...b.pos], col: [...a.col, ...b.col] });

/**
 * A site's triangles: what stands, all solid (with its stakes), bent by its impossible moves (modulators.js); then the
 * sketch over it as a ghost, paler and lavender so it reads as not yet real. The ghost shows only what the sketch
 * changes, unless the sketch adds an impossible move: then all of it, bent, glows over what stands.
 * site: { root, stands, sketch, standsMods, sketchMods }; ground(x, z) in site coordinates. Returns { solid, ghost,
 * crystal } ({ pos, col }, or null) and { astral, ghostAstral } (the Hulls of the Heavens to raise: [{ seed, centre,
 * size }]).
 */
export function siteTriangles(site, ground) {
  const side = site.root.side, opts = { side, south: site.root.latE6 < 0, ground }, floor = Math.max(0, ground(side / 2, -side / 2));
  const out = { solid: null, ghost: null, crystal: null, astral: [], ghostAstral: [] };
  if (site.stands) {
    const m = modulate(planTriangles(site.stands, { ...opts, staked: "standing" }).solid, site.standsMods ?? [], { side, floor });
    out.solid = m.main;
    out.crystal = isEmpty(m.crystal) ? null : m.crystal;
    out.astral = m.astral;
  }
  if (site.sketch) {
    const same = !!site.stands && sameMods(site.standsMods, site.sketchMods);
    const t = planTriangles(site.sketch, { ...opts, base: same ? featureSet(site.stands) : new Set(), staked: site.stands ? false : "ghost" });
    const m = modulate(join(t.solid, t.ghost), site.sketchMods ?? [], { side, floor });
    out.ghost = tint(same ? plus(pick(m.main, 1), pick(m.crystal, 1)) : plus(m.main, m.crystal));
    out.ghostAstral = same ? [] : m.astral;
  }
  return out;
}

/**
 * Watching a building grow: between what stood before and what stands after (each { plan, mods }; before's plan null
 * for nothing yet), `base` is what carries on unchanged ({ solid, crystal, astral }); `rise` is what's new, to be drawn
 * rising from the ground (at `floor`); and `grow` is the buildings that got taller, to be drawn growing from their
 * old height (from: the old height over the new, about the ground). Of a building that changed without growing, the
 * triangles it had before carry on and only its new ones rise. An impossible thing changes the whole building, so
 * then all of it rises.
 */
export function growthTriangles(root, before, after, ground) {
  const side = root.side, opts = { side, south: root.latE6 < 0, ground }, floor = Math.max(0, ground(side / 2, -side / 2));
  const none = { solid: null, crystal: null, from: 1 };
  if (!before?.plan || !sameMods(before.mods, after.mods)) {
    const m = modulate(planTriangles(after.plan, { ...opts, staked: "standing" }).solid, after.mods ?? [], { side, floor });
    return { floor, base: { solid: null, crystal: null, astral: [] }, rise: { solid: m.main, crystal: m.crystal, astral: m.astral }, grow: none };
  }
  const ids = (plan) => new Set(["buildings", "open_space", "streets", "trees"].flatMap((k) => (plan[k] || []).map((f) => f.id)).filter((x) => x != null));
  // A building that got taller grows from its old height to its new one; the tallest one sets how far.
  const was = new Map((before.plan.buildings || []).map((b) => [b.id, b.height_m]));
  const grew = (after.plan.buildings || []).filter((b) => was.has(b.id) && b.height_m > was.get(b.id) * 1.02);
  const top = (hs) => Math.max(0, ...hs);
  const from = grew.length ? Math.min(1, Math.max(0.05, top(grew.map((b) => was.get(b.id))) / (top(grew.map((b) => b.height_m)) || 1))) : 1;
  const t = planTriangles(after.plan, {
    ...opts, base: featureSet(before.plan), known: ids(before.plan), taller: new Set(grew.map((b) => b.id)), staked: "standing",
  });
  // Something that changed without growing (a roof, arcades, windows): what it had before stays put, and only what's
  // new about it rises.
  if (!t.altered.empty) {
    const had = new Set(), old = planTriangles(before.plan, { ...opts, staked: "standing" }).solid;
    for (let i = 0; i < old.pos.length; i += 9) had.add(triKey(old, i));
    for (let i = 0; i < t.altered.pos.length; i += 9) copyTri(t.altered, i, had.has(triKey(t.altered, i)) ? t.solid : t.ghost);
  }
  const m = modulate(join(t.solid, t.ghost, t.changed), after.mods ?? [], { side, floor });
  return {
    floor,
    base: { solid: pick(m.main, 0), crystal: pick(m.crystal, 0), astral: m.astral },
    rise: { solid: pick(m.main, 1), crystal: pick(m.crystal, 1), astral: [] },
    grow: { solid: pick(m.main, 2), crystal: pick(m.crystal, 2), from },
  };
}
/** Ease out, for rising: fast, then settling. */
export const riseEase = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const RISE_MS = 1600;
const STILL = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; // nothing rises

export function buildBuildings(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const solidMat = curved(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), "-building");
  // Ghosts sit a hair in front of what stands, so a sketch that changes a wall glows on it rather than flickering.
  const ghostMat = curved(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.4, depthWrite: false, emissive: new THREE.Color(0.16, 0.12, 0.3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), "-buildingghost");
  // Crystal: see-through, shining, lit a little from within.
  const crystalMat = curved(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false, shininess: 140, specular: new THREE.Color(1, 1, 1), emissive: new THREE.Color(0.18, 0.12, 0.32) }), "-buildingcrystal");
  const live = new Map(); // site key -> { site, root, solid, ghost, crystal, hulls, x, z, clearing }
  const edgeMat = curved(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }), "-hulledge");
  const ghostEdgeMat = curved(new THREE.LineBasicMaterial({ color: GHOST, transparent: true, opacity: 0.5, depthWrite: false }), "-hullghostedge");
  // Windows: unlit, so a lit one glows at night (livedin.js decides which are lit, from the sky where the site is).
  const paneMat = curved(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), "-buildingpane");
  // A barn raising's lanterns (barn.js), glowing, and the strings they're tethered by.
  const lanternMat = curved(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), "-lantern");
  const stringMat = curved(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }), "-lanternstring");
  function addLanterns(out, site, ground) {
    if (!site.raising?.length) return;
    const L = lanterns(site.root.side, site.raising, ground);
    const m = new THREE.Mesh(geometryOf(L.tris), lanternMat), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(L.lines.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(L.lines.col, 3));
    const strings = new THREE.LineSegments(g, stringMat);
    m.frustumCulled = strings.frustumCulled = false;
    out.lanterns = new THREE.Group();
    out.lanterns.add(m, strings);
    out.root.add(out.lanterns);
  }
  let hullsAt = 0, litAt = 0;
  let version = 0;
  const centreOf = (root) => {
    const lat = root.latE6 / 1e6 + root.side / 2 / M_PER_DEG;
    return { lat, lon: root.lonE6 / 1e6 + root.side / 2 / (M_PER_DEG * Math.max(0.05, Math.cos((lat * Math.PI) / 180))) };
  };
  /** Light a site's windows as the sky over it is now. */
  function light(e) {
    if (!e.panes) return;
    const t = Date.now() / 1000, c = centreOf(e.site.root), lit = litWindows(e.windows, e.site.root.seed ?? 0, skyAt(c.lat, c.lon, t), t, c.lon), key = lit.join("");
    if (key === e.litKey) return;
    e.litKey = key;
    const a = e.panes.geometry.getAttribute("color");
    a.array.set(paneColours(e.paneTris, lit));
    a.needsUpdate = true;
  }
  /** Who lives in a site's squares (livedin.js), in world metres, each knowing when it naps. */
  function residentsOf(site, sw) {
    if (!site.stands) return [];
    const c = centreOf(site.root);
    return residents(site.stands, { side: site.root.side, south: site.root.latE6 < 0, seed: site.root.seed ?? 0 }).map((r) => {
      let at = -Infinity, naps = false;
      const napsAt = (t) => { if (Math.abs(t - at) > 60) { at = t; naps = napping(r, skyAt(c.lat, c.lon, t)); } return naps; };
      return { ...r, x: sw.x + r.x, z: sw.z + r.z, napsAt };
    });
  }

  /** A site's meshes. prev: what was drawn there before; if what stands has grown since, the new parts rise. */
  function mesh(site, world, prev = null) {
    const lat = site.root.latE6 / 1e6, lon = site.root.lonE6 / 1e6, sw = world.frame.toLocal(lat, lon);
    const ground = (x, z) => world.terrain.heightAt(sw.x + x, sw.z + z);
    if (!STILL && prev?.stands && site.stands && prev.stands !== site.stands) {
      const g = growthTriangles(site.root, { plan: prev.stands, mods: prev.standsMods }, { plan: site.stands, mods: site.standsMods }, ground);
      if (!isEmpty(g.rise.solid) || !isEmpty(g.rise.crystal) || g.rise.astral.length || g.grow.from < 0.98) return rising(site, world, sw, g);
    }
    const { solid, ghost, crystal, astral, ghostAstral } = siteTriangles(site, ground);
    const root = new THREE.Group();
    root.position.set(sw.x, 0, sw.z);
    root.userData.site = site.key;
    const side = site.root.side, out = { site, root, x: sw.x + side / 2, z: sw.z - side / 2, solid: null, ghost: null, crystal: null, hulls: [] };
    out.clearing = (site.stands ?? site.sketch)?.buildings?.length ? { x0: sw.x - 2, x1: sw.x + side + 2, z0: sw.z - side - 2, z1: sw.z + 2 } : null;
    out.residents = residentsOf(site, sw);
    const { rest, panes, windows } = solid ? splitPanes(solid, DARK_PANE) : { rest: null, panes: null, windows: 0 };
    if (!isEmpty(rest)) { out.solid = new THREE.Mesh(geometryOf(rest), solidMat); out.solid.frustumCulled = false; root.add(out.solid); }
    if (!isEmpty(panes)) {
      out.panes = new THREE.Mesh(geometryOf(panes), paneMat);
      out.panes.frustumCulled = false;
      out.paneTris = panes;
      out.windows = windows;
      root.add(out.panes);
      light(out);
    }
    if (!isEmpty(ghost)) { out.ghost = new THREE.Mesh(geometryOf(ghost), ghostMat); out.ghost.frustumCulled = false; out.ghost.renderOrder = 4; root.add(out.ghost); }
    if (!isEmpty(crystal)) { out.crystal = new THREE.Mesh(geometryOf(crystal), crystalMat); out.crystal.frustumCulled = false; out.crystal.renderOrder = 3; root.add(out.crystal); }
    for (const [list, mat, lm] of [[astral, crystalMat, edgeMat], [ghostAstral, ghostMat, ghostEdgeMat]]) for (const a of list) { const m = hullObject(a, Date.now() / 1000, mat, lm); out.hulls.push(m); root.add(m); }
    addLanterns(out, site, ground);
    layerTransparent(root);
    group.add(root);
    return out;
  }
  /** What stood, still; what's new, rising from the ground over a second and a half. Then update() draws it whole. */
  function rising(site, world, sw, g) {
    const root = new THREE.Group();
    root.position.set(sw.x, 0, sw.z);
    root.userData.site = site.key;
    const side = site.root.side, out = { site, root, x: sw.x + side / 2, z: sw.z - side / 2, solid: null, ghost: null, crystal: null, hulls: [], world, riseFrom: performance.now(), parts: [] };
    out.clearing = site.stands?.buildings?.length ? { x0: sw.x - 2, x1: sw.x + side + 2, z0: sw.z - side - 2, z1: sw.z + 2 } : null;
    out.residents = residentsOf(site, sw);
    const riser = new THREE.Group(), grower = new THREE.Group();
    riser.position.y = g.floor;
    riser.scale.y = 0.001;
    grower.position.y = g.floor;
    grower.scale.y = g.grow.from;
    out.riser = riser;
    out.grower = grower;
    out.growFrom = g.grow.from;
    const add = (parent, tris, mat, order, lift = 0) => {
      if (isEmpty(tris)) return;
      const geo = geometryOf(tris);
      if (lift) geo.translate(0, -lift, 0);
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      parent.add(m);
      out.parts.push(m);
    };
    add(root, g.base.solid, solidMat, 0);
    add(root, g.base.crystal, crystalMat, 3);
    add(riser, g.rise.solid, solidMat, 0, g.floor);
    add(riser, g.rise.crystal, crystalMat, 3, g.floor);
    add(grower, g.grow.solid, solidMat, 0, g.floor);
    add(grower, g.grow.crystal, crystalMat, 3, g.floor);
    const now = Date.now() / 1000;
    for (const a of g.base.astral) { const m = hullObject(a, now, crystalMat, edgeMat); out.hulls.push(m); root.add(m); }
    for (const a of g.rise.astral) { const m = hullObject({ ...a, centre: [a.centre[0], a.centre[1] - g.floor, a.centre[2]] }, now, crystalMat, edgeMat); out.hulls.push(m); riser.add(m); }
    root.add(riser, grower);
    addLanterns(out, site, (x, z) => world.terrain.heightAt(sw.x + x, sw.z + z));
    layerTransparent(root);
    group.add(root);
    return out;
  }
  function dispose(e) {
    group.remove(e.root);
    e.solid?.geometry.dispose();
    e.panes?.geometry.dispose();
    if (e.lanterns) for (const o of e.lanterns.children) o.geometry.dispose();
    e.ghost?.geometry.dispose();
    e.crystal?.geometry.dispose();
    for (const m of e.hulls) disposeHull(m);
    for (const m of e.parts ?? []) m.geometry.dispose();
  }

  return {
    group,
    /**
     * What to draw: sites [{ key, root (the site entry), stands (the plan that stands, or null), sketch (a plan drawn
     * over it as a ghost where it differs, or null), sig (changes when either does) }], placed in this world.
     */
    set(sites, world) {
      const keep = new Set();
      for (const s of sites.slice(0, MAX_SITES)) {
        keep.add(s.key);
        const e = live.get(s.key);
        if (e && e.site.sig === s.sig) { e.site = s; continue; }
        if (e) dispose(e);
        live.set(s.key, mesh(s, world, e?.site));
        version++;
      }
      for (const [k, e] of live) if (!keep.has(k)) { dispose(e); live.delete(k); version++; }
    },
    /** Re-place every site in this world (after a regrow, the coordinates move). */
    place(world) {
      for (const [k, e] of live) { dispose(e); live.set(k, mesh(e.site, world)); }
      version++;
    },
    /** Who lives in the squares of the buildings drawn (livedin.js), in world metres: for critters.js. */
    residents() { return [...live.values()].flatMap((e) => e.residents ?? []); },
    /** Squares where the world's plants shouldn't be drawn: sites with a building on them. */
    clearings() { return [...live.values()].map((e) => e.clearing).filter(Boolean); },
    /** Changes whenever what's drawn does. */
    get version() { return version; },
    update(t) {
      ghostMat.opacity = 0.34 + 0.1 * Math.sin(t * 1.6);
      // Rising: the new parts grow up out of the ground, then the site is drawn whole again.
      for (const [k, e] of live) {
        if (!e.riser) continue;
        const f = (performance.now() - e.riseFrom) / RISE_MS;
        e.riser.scale.y = Math.max(0.001, riseEase(f));
        e.grower.scale.y = e.growFrom + (1 - e.growFrom) * riseEase(f);
        if (f >= 1) { dispose(e); live.set(k, mesh(e.site, e.world)); }
      }
      crystalMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(t * 0.9);
      // Windows light up through the evening and go dark one by one through the night: looked at every 20 seconds.
      if (Date.now() - litAt > 20000) { litAt = Date.now(); for (const e of live.values()) light(e); }
      // The Hulls bob, and every minute turn to where the sky has gone (slowly: the Moon moves half a degree an hour).
      const turn = Date.now() - hullsAt > 60000;
      if (turn) hullsAt = Date.now();
      for (const e of live.values()) if (e.lanterns) e.lanterns.position.y = Math.sin(t * 0.7 + e.x * 0.01) * 0.6; // they bob
      for (const e of live.values()) for (const m of e.hulls) {
        const a = m.userData.hull;
        m.position.y = a.centre[1] + Math.sin(t * 0.6 + (a.seed % 100)) * 0.8;
        if (turn) turnHull(m, Date.now() / 1000);
      }
    },
    /** Sites whose middle is within r metres of (x, z): [{ key, x, z, site }]. */
    near(x, z, r) {
      const out = [];
      for (const e of live.values()) {
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < r) out.push({ key: e.site.key, x: e.x, z: e.z, metres: d, site: e.site });
      }
      return out.sort((a, b) => a.metres - b.metres);
    },
    /** The site key a raycast hit belongs to, or null. */
    siteOf(object) {
      for (let o = object; o; o = o.parent) if (o.userData.site) return o.userData.site;
      return null;
    },
    get count() { return live.size; },
  };
}

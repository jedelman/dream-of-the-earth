// Small creatures, drawn: bunnies, frogs and little birds, a couple of dozen triangles each, one instanced mesh per
// kind. Where they are comes from critterlife.js (homes by biome, a day on the shared clock); what they do about you
// is decided here, on this phone only: rush at one and it runs, touch one gently and it answers.
import * as THREE from "three";
import { KINDS, critterHomes, residentHome, idleAt, startledAt, RETURN_S, followStart, followStep, hopAlongStart, hopAlongStep, HOP_ALONG, leapAlongStart, leapAlongStep, frogMayGo, LEAP_ALONG, paddleAlongStart, paddleAlongStep, broodOf, leadAwayWanted, leadAwayStart, leadAwayStep, ducklingsAt, BROOD, SPAWN, spawnOf, shallowsNear, clumpsAt, tadpolesAt, FROGLET, frogletsAt, plopAt, FROGLET_ALONG, frogletGoesAlong, boldestFroglet, frogletAlongStart, frogletAlongStep, hopBackAt } from "./critterlife.js";
import { biomeFor } from "./biome.js";
import { stirring, usualTemp } from "./seasons.js";
import { koppenAt } from "./koppen.js";
import { curved } from "./curvature.js";
import { BREATH } from "./breath.js";

const REGROW_M = 100;
const CALM_S = 20; // touched gently, it trusts you for a while
const TOUCH_S = 1.1;
const BODY = 0, ACCENT = 1, FIXED = 2;
const DARK = [0.06, 0.05, 0.08], PINK = [1, 0.62, 0.7], BEAK = [1, 0.62, 0.15];
const BREATH_RATE = { bunny: 5.5, frog: 2.6, bird: 7, duck: 4, duckling: 6 }, BREATH_AMP = { bunny: 0.06, frog: 0.09, bird: 0.06, duck: 0.05, duckling: 0.07 };
const SPAWN_MAX = 60, TADPOLES_MAX = 240; // spawn and tadpoles in the shallows (12-02): at most 40 frogs, three clumps or fourteen tadpoles each, but only those by the water and in season
const FROGLETS_MAX = 160; // froglets on the bank (12-03): at most eight to a brood, and only some broods have climbed out
const JELLY = [0.62, 0.72, 0.6], GATHER_S = 9;
const DUCKLINGS_MAX = 160; // room for every brood round you (at most 32 ducks, half of them mothers, eight each) // radians a second; fraction

// ---- Shapes: forward is -z, feet at y = 0, about a metre long (scaled by each one's size) ----
function shape(kind) {
  const pos = [], part = [], col = [], wing = [];
  const tri = (a, b, c, p = BODY, colour = [1, 1, 1], w = 0) => { for (const v of [a, b, c]) { pos.push(...v); part.push(p); col.push(...colour); wing.push(w); } };
  // An octahedron from its six points; belly faces (those touching the bottom point) can take the accent.
  const octa = (front, back, top, bottom, left, right, bellyPart = BODY, p = BODY, colour) => {
    for (const [a, b] of [[front, left], [left, back], [back, right], [right, front]]) {
      tri(top, b, a, p, colour);
      tri(bottom, a, b, bellyPart === BODY ? p : bellyPart, colour);
    }
  };
  const tetra = (c, r, p, colour) => {
    const [x, y, z] = c, v = [[x, y + r, z], [x - r, y - r * 0.5, z + r * 0.6], [x + r, y - r * 0.5, z + r * 0.6], [x, y - r * 0.5, z - r]];
    tri(v[0], v[1], v[2], p, colour); tri(v[0], v[2], v[3], p, colour); tri(v[0], v[3], v[1], p, colour); tri(v[1], v[3], v[2], p, colour);
  };
  if (kind === "bunny") {
    // A loaf with high haunches, the head on its chest, leaf-shaped ears, a cotton tail.
    octa([0, 0.3, -0.36], [0, 0.3, 0.42], [0, 0.66, 0.12], [0, 0.02, 0.04], [-0.3, 0.26, 0.08], [0.3, 0.26, 0.08], ACCENT);
    octa([0, 0.44, -0.64], [0, 0.5, -0.2], [0, 0.68, -0.4], [0, 0.26, -0.4], [-0.17, 0.48, -0.4], [0.17, 0.48, -0.4]);
    tri([-0.165, 0.54, -0.5], [-0.165, 0.5, -0.44], [-0.17, 0.57, -0.44], FIXED, DARK); // eyes
    tri([0.165, 0.54, -0.5], [0.17, 0.57, -0.44], [0.165, 0.5, -0.44], FIXED, DARK);
    for (const sd of [-1, 1]) { // ears
      const bi = [0.04 * sd, 0.66, -0.38], bo = [0.14 * sd, 0.64, -0.34], to = [0.17 * sd, 0.96, -0.28], tip = [0.09 * sd, 1.14, -0.26];
      tri(bi, bo, to); tri(bi, to, tip);
    }
    tetra([0, 0.42, 0.46], 0.12, ACCENT); // a cotton tail
  } else if (kind === "frog" || kind === "froglet") {
    if (kind === "froglet") tri([0, 0.2, 0.26], [0, 0.12, 0.28], [0, 0.17, 0.5]); // the stub of a tail, nearly gone
    octa([0, 0.22, -0.42], [0, 0.2, 0.32], [0, 0.44, -0.04], [0, 0.03, -0.04], [-0.34, 0.18, 0], [0.34, 0.18, 0], ACCENT);
    tetra([-0.15, 0.44, -0.24], 0.085, FIXED, DARK); // eyes
    tetra([0.15, 0.44, -0.24], 0.085, FIXED, DARK);
    tri([-0.3, 0.12, 0.08], [-0.48, 0.03, 0.32], [-0.22, 0.03, 0.34], BODY); // back legs
    tri([0.3, 0.12, 0.08], [0.22, 0.03, 0.34], [0.48, 0.03, 0.32], BODY);
    tri([-0.24, 0.12, -0.2], [-0.36, 0.01, -0.34], [-0.2, 0.01, -0.3], BODY); // front legs
    tri([0.24, 0.12, -0.2], [0.2, 0.01, -0.3], [0.36, 0.01, -0.34], BODY);
  } else if (kind === "duck") {
    // A boat of a body riding low, a round head on a short neck (the accent), a flat bill, a tail tipped up, wings folded.
    octa([0, 0.16, -0.42], [0, 0.2, 0.44], [0, 0.42, 0.02], [0, -0.04, 0], [-0.24, 0.16, 0], [0.24, 0.16, 0]);
    octa([0, 0.6, -0.5], [0, 0.62, -0.26], [0, 0.76, -0.38], [0, 0.42, -0.34], [-0.1, 0.6, -0.38], [0.1, 0.6, -0.38], ACCENT, ACCENT);
    tri([0, 0.6, -0.5], [-0.06, 0.56, -0.5], [0, 0.55, -0.68], FIXED, BEAK); // bill
    tri([0, 0.6, -0.5], [0, 0.55, -0.68], [0.06, 0.56, -0.5], FIXED, BEAK);
    tri([-0.095, 0.65, -0.44], [-0.1, 0.68, -0.4], [-0.1, 0.63, -0.38], FIXED, DARK); // eyes
    tri([0.095, 0.65, -0.44], [0.1, 0.63, -0.38], [0.1, 0.68, -0.4], FIXED, DARK);
    tri([0, 0.24, 0.36], [-0.08, 0.36, 0.56], [0.08, 0.36, 0.56], ACCENT); // tail, tipped up
    tri([-0.2, 0.3, -0.12], [-0.2, 0.3, 0.26], [-0.6, 0.34, 0.12], ACCENT, [1, 1, 1], 1); // wings (fold along its back)
    tri([0.2, 0.3, -0.12], [0.6, 0.34, 0.12], [0.2, 0.3, 0.26], ACCENT, [1, 1, 1], 1);
  } else if (kind === "duckling") {
    // A ball of fluff with a big round head (the accent: its face and belly), a stub of a bill, no tail to speak of.
    octa([0, 0.2, -0.36], [0, 0.22, 0.36], [0, 0.44, 0.02], [0, -0.02, 0], [-0.24, 0.2, 0], [0.24, 0.2, 0], ACCENT);
    octa([0, 0.6, -0.48], [0, 0.62, -0.12], [0, 0.82, -0.3], [0, 0.4, -0.28], [-0.16, 0.6, -0.3], [0.16, 0.6, -0.3], ACCENT);
    tri([0, 0.6, -0.48], [-0.05, 0.56, -0.47], [0, 0.56, -0.6], FIXED, BEAK); // bill
    tri([0, 0.6, -0.48], [0, 0.56, -0.6], [0.05, 0.56, -0.47], FIXED, BEAK);
    tri([-0.14, 0.66, -0.4], [-0.16, 0.7, -0.34], [-0.16, 0.63, -0.32], FIXED, DARK); // eyes
    tri([0.14, 0.66, -0.4], [0.16, 0.63, -0.32], [0.16, 0.7, -0.34], FIXED, DARK);
  } else if (kind === "spawn") {
    // A clump of frog spawn: two lumps of jelly floating together, a black dot for each egg on top.
    octa([0, 0.08, -0.5], [0, 0.08, 0.45], [0, 0.22, 0], [0, -0.06, 0], [-0.5, 0.08, 0], [0.5, 0.08, 0], BODY, FIXED, JELLY);
    octa([0.25, 0.07, -0.1], [0.25, 0.07, 0.6], [0.3, 0.19, 0.25], [0.25, -0.05, 0.25], [-0.08, 0.07, 0.25], [0.6, 0.07, 0.25], BODY, FIXED, JELLY);
    for (const [x, z] of [[-0.12, -0.1], [0.1, -0.2], [0.02, 0.12], [-0.22, 0.1], [0.3, 0.3], [0.38, 0.14]]) {
      const y = (x > 0.2 ? 0.19 - 0.24 * Math.hypot(x - 0.3, z - 0.25) : 0.22 - 0.28 * Math.hypot(x, z)) + 0.02;
      tri([x - 0.04, y, z + 0.03], [x + 0.04, y, z + 0.03], [x, y, z - 0.045], FIXED, DARK);
    }
  } else if (kind === "tadpole") {
    // A round head and body in one, and a tail fin (the whole of it wriggles).
    octa([0, 0.1, -0.5], [0, 0.1, 0], [0, 0.22, -0.22], [0, -0.01, -0.22], [-0.2, 0.1, -0.22], [0.2, 0.1, -0.22], ACCENT);
    tri([0, 0.17, -0.05], [0, 0.03, -0.05], [0, 0.12, 0.3]);
    tri([0, 0.17, 0.25], [0, 0.12, 0.3], [0, 0.04, 0.28]);
    tri([0, 0.12, 0.3], [0, 0.03, -0.05], [0, 0.04, 0.28]);
    tri([0, 0.12, 0.3], [0, 0.14, 0.55], [0, 0.09, 0.55]);
  } else {
    octa([0, 0.36, -0.26], [0, 0.4, 0.22], [0, 0.52, -0.04], [0, 0.18, 0], [-0.14, 0.36, -0.02], [0.14, 0.36, -0.02], ACCENT);
    tri([0, 0.39, -0.25], [-0.03, 0.36, -0.25], [0, 0.35, -0.38], FIXED, BEAK); // beak
    tri([0, 0.39, -0.25], [0, 0.35, -0.38], [0.03, 0.36, -0.25], FIXED, BEAK);
    tri([0, 0.42, 0.18], [-0.09, 0.45, 0.44], [0.09, 0.45, 0.44], BODY); // tail
    tri([-0.1, 0.44, -0.1], [-0.1, 0.44, 0.14], [-0.46, 0.47, 0.1], BODY, [1, 1, 1], 1); // wings (they flap)
    tri([0.1, 0.44, -0.1], [0.46, 0.47, 0.1], [0.1, 0.44, 0.14], BODY, [1, 1, 1], 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

/** One kind's instanced mesh and its per-creature attributes (exported for previews). */
export function critterMesh(kind) { return mesh(kind); }
function mesh(kind) {
  const max = kind === "duckling" ? DUCKLINGS_MAX : kind === "spawn" ? SPAWN_MAX : kind === "tadpole" ? TADPOLES_MAX : kind === "froglet" ? FROGLETS_MAX : KINDS[kind].max, geo = shape(kind);
  const colA = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), colB = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), flap = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute("aColA", colA);
  geo.setAttribute("aColB", colB);
  geo.setAttribute("aFlap", flap);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aPart; attribute float aWing; attribute vec3 aColA; attribute vec3 aColB; attribute float aFlap;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (aWing > 0.5) {
          float fold = step(aFlap, -0.99), a = mix(aFlap, -0.35, fold); // folded: tucked along its back
          float px = sign(transformed.x) * 0.1, dx = (transformed.x - px) * mix(1.0, 0.28, fold);
          transformed.x = px + dx * cos(a); transformed.y += abs(dx) * sin(a) + 0.04 * fold; transformed.z += 0.12 * fold;
        }`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        if (aPart < 0.5) vColor.rgb = aColA; else if (aPart < 1.5) vColor.rgb = aColB;`);
  };
  curved(mat, `-critter-${kind}`);
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.count = 0;
  m.frustumCulled = false;
  return { m, colA, colB, flap };
}

/** How fast each goes home when it stops following you (m/s): a bird flies, a bunny bounds, a frog leaps, a duck flies. */
const homeSpeed = (kind) => (kind === "bunny" ? 10 : kind === "frog" ? 7 : 14);

/** plants: for perches (a bird may fly up into a tree); terrain: heights and relief. */
export function buildCritters(frame, terrain, plants, waterAt = () => null) {
  const group = new THREE.Group();
  const meshes = Object.fromEntries(Object.keys(KINDS).map((k) => [k, mesh(k)]));
  for (const k of Object.keys(meshes)) group.add(meshes[k].m);
  const ducklings = mesh("duckling"); // the broods behind their mothers, in the season (12-01)
  group.add(ducklings.m);
  const jelly = mesh("spawn"), tadpoles = mesh("tadpole"); // frog spawn and tadpoles in the shallows, in the season (12-02)
  const froglets = mesh("froglet"); // and froglets climbing out onto the bank at the end of it (12-03)
  group.add(jelly.m, tadpoles.m, froglets.m);
  let ponds = []; // [{ key, frog, sp, site, w (the water's top), clumps, c0, t0, centre, ring, scatterAt, gatherUntil, still }]
  let along = null; // a froglet hopping after you (12-18): { pd, f (frogletAlongStart's), now: { x, y, z, swim } }
  const local = new Map(); // key -> { startle: { t0, from, away } | null, back: { t0, from } | null, calmUntil, touchAt }
  let residents = []; // buildings' residents, in world metres (set by setResidents)
  let centre = null, all = [], frameT = 0, lastT = null, followKey = null; // followKey: the little bird, bunny, frog or duck following you, if any
  // Where a frog may go (11-28): "water" (a river or a lake), "bank" (dry ground by one), "dry" or "no" (the sea).
  const frogWhere = (x, z) => terrain.heightAt(x, z) <= 0.5 && !terrain.wet?.(x, z) ? "no" : terrain.wet?.(x, z) ? "water" : terrain.nearWet?.(x, z, LEAP_ALONG.bank) ? "bank" : "dry";
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();

  // waterAt(x, z): a river's or lake's surface there, or null. Near water: any of four points 30 m round is wet.
  const at = (c) => {
    const p = frame.toLocal(c.lat, c.lon), h = terrain.heightAt(p.x, p.z);
    if (h < 3) return null;
    if (terrain.frozen?.(p.x, p.z)) return null; // nobody lives on the ice (12-29): the ducks have gone to find open water
    const wet = !!terrain.wet?.(p.x, p.z), k = koppenAt(c.lat, c.lon), relief = terrain.reliefAt(p.x, p.z);
    const byWater = !wet && !!terrain.wet && [[30, 0], [-30, 0], [0, 30], [0, -30]].some(([dx, dz]) => terrain.wet(p.x + dx, p.z + dz));
    return { p: { x: p.x, z: p.z }, h, wet, byWater, waterY: wet ? waterAt(p.x, p.z) ?? h + 1.2 : null, biomeId: biomeFor(k, relief, c.lat, h), cold: !stirring(usualTemp(k, c.lat, Date.now() / 1000, relief, h)).frogs };
  };
  function settle(x, z) {
    const ll = frame.toLatLon(x, z);
    all = Object.keys(KINDS).flatMap((k) => critterHomes(k, ll.lat, ll.lon, at));
    // And the residents of buildings near you (livedin.js): bunnies in their commons, birds in their courtyards.
    for (const r of residents) {
      if (Math.hypot(r.x - x, r.z - z) > KINDS[r.kind].radius) continue;
      const s = at(frame.toLatLon(r.x, r.z));
      all.push(residentHome({ ...r, h: s?.h ?? Math.max(0, terrain.heightAt(r.x, r.z)) }, s?.biomeId ?? "oceanic"));
    }
    // In the season, about half the mothers have a brood. Her trail starts as where her day took her these last 20 s
    // (the shared clock, so everyone's line starts the same); from then on it's wherever she goes.
    let di = 0;
    for (const c of all) {
      const b = c.kind === "duck" ? broodOf(c, ll.lat, frameT) : null;
      if (!b || di + b.n > DUCKLINGS_MAX) continue;
      c.brood = { ...b, i0: di, huddle: 0 };
      c.trail = [];
      for (let k = 0; k <= 80; k++) {
        const p = idleAt(c, frameT - k * 0.25), last = c.trail[c.trail.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 0.15) c.trail.push({ x: p.x, z: p.z });
      }
      for (let i = 0; i < b.n; i++) {
        ducklings.colA.setXYZ(di + i, ...col.setHSL(...b.body).toArray());
        ducklings.colB.setXYZ(di + i, ...col.setHSL(...b.accent).toArray());
      }
      di += b.n;
    }
    ducklings.m.count = di;
    // By about two in three frogs that live by the water, in their season: spawn, then tadpoles, in the nearest shallows.
    ponds = [];
    along = null; // its bank is gone from round you
    let ci = 0, ti = 0, fi = 0;
    for (const c of all) {
      const sp = c.kind === "frog" && terrain.wet ? spawnOf(c, ll.lat, frameT) : null;
      if (!sp || ci + sp.clumps > SPAWN_MAX || ti + sp.n > TADPOLES_MAX || fi + sp.froglets.length > FROGLETS_MAX) continue;
      const site = shallowsNear(c.x, c.z, terrain.wet);
      if (!site) continue;
      const w = waterAt(site.x, site.z) ?? Math.max(0, terrain.heightAt(site.x, site.z));
      const pond = { key: `spawn${c.key}`, frog: c, sp, site, w, clumps: clumpsAt(site, sp.clumps, c.seed), c0: ci, t0: ti, centre: { ...site }, ring: SPAWN.ring, scatterAt: -99, gatherUntil: -99, still: 0, cameTo: false, f0: fi, plopAt: -99, pull: 0, fnow: [] };
      for (let i = 0; i < sp.n; i++) {
        tadpoles.colA.setXYZ(ti + i, ...col.setHSL(sp.toad ? 0.07 : 0.1, 0.3, 0.1).toArray());
        tadpoles.colB.setXYZ(ti + i, ...col.setHSL(0.11, 0.35, sp.legs ? 0.38 : 0.28).toArray());
      }
      for (let i = 0; i < sp.froglets.length; i++) { // their parent's colours, a little darker and duller
        froglets.colA.setXYZ(fi + i, ...col.setHSL(c.body[0], c.body[1] * 0.8, c.body[2] * 0.8).toArray());
        froglets.colB.setXYZ(fi + i, ...col.setHSL(c.accent[0], c.accent[1] * 0.8, c.accent[2] * 0.9).toArray());
      }
      ci += sp.clumps; ti += sp.n; fi += sp.froglets.length;
      ponds.push(pond);
    }
    jelly.m.count = ci; tadpoles.m.count = ti; froglets.m.count = fi;
    tadpoles.colA.needsUpdate = tadpoles.colB.needsUpdate = true;
    froglets.colA.needsUpdate = froglets.colB.needsUpdate = true;
    ducklings.colA.needsUpdate = ducklings.colB.needsUpdate = true;
    for (const k of Object.keys(meshes)) {
      const M = meshes[k], list = all.filter((c) => c.kind === k);
      list.forEach((c, i) => {
        c.i = i;
        M.colA.setXYZ(i, ...col.setHSL(...c.body).toArray());
        M.colB.setXYZ(i, ...col.setHSL(...c.accent).toArray());
      });
      M.m.count = list.length;
      M.colA.needsUpdate = M.colB.needsUpdate = true;
    }
    centre = { x, z };
  }
  // A bird's tree: the tallest plant within 30 m of home, its top a little above the crown. Plants load in as you
  // arrive, so this is looked at again and again, a few birds a frame (each look scans the plants nearby).
  let perchNext = 0;
  function findPerches(n) {
    const birds = all.filter((c) => c.kind === "bird");
    for (let i = 0; i < Math.min(n, birds.length); i++) {
      const c = birds[perchNext++ % birds.length];
      let best = null;
      for (const r of plants.near(c.x, c.z, 30)) if (!best || r.height > best.height) best = r;
      c.perch = best && best.height > 2 ? { x: best.x, z: best.z, y: best.height + 0.3 } : null;
    }
  }

  /** Where a small creature is now, on this phone: its day, or running from you, or coming back. */
  function placeOf(c, t) {
    const s = local.get(c.key);
    const idle = idleAt(c, t, c.perch);
    if (!s) return idle;
    if (s.startle) {
      const run = startledAt(c, s.startle.from, s.startle.away, t - s.startle.t0, t);
      if (run) return run;
      s.back = { t0: t, from: { ...(s.last || s.startle.from) } }; // from where the run ended, back to its day
      s.startle = null;
    }
    if (s.back) {
      const u = (t - s.back.t0) / (s.back.d || RETURN_S);
      if (u >= 1) s.back = null;
      else {
        const k = u * u * (3 - 2 * u), f = s.back.from, home = s.back.d ? 1 : 0; // home: a long way back, flown (a bunny bounds)
        if (home && c.kind === "frog") { // leaps home, a leap every 5 m or so
          const D = Math.hypot(idle.x - f.x, idle.z - f.z), hp = (k * Math.max(1, Math.round(D / 5))) % 1;
          return { ...idle, x: f.x + (idle.x - f.x) * k, z: f.z + (idle.z - f.z) * k, lift: Math.sin(Math.PI * hp) * 1.1 * c.size, yaw: Math.atan2(-(idle.x - f.x), -(idle.z - f.z)), squash: 1.15 - 0.15 * hp, pitch: -0.35 * Math.cos(Math.PI * hp), moving: true, flying: false };
        }
        if (home && c.kind === "bunny") {
          const D = Math.hypot(idle.x - f.x, idle.z - f.z), hp = (k * Math.max(1, Math.round(D / HOP_ALONG.bound))) % 1;
          return { ...idle, x: f.x + (idle.x - f.x) * k, z: f.z + (idle.z - f.z) * k, lift: Math.sin(Math.PI * hp) * 0.7 * c.size, yaw: Math.atan2(-(idle.x - f.x), -(idle.z - f.z)), squash: 1 + 0.25 * Math.sin(Math.PI * hp), pitch: -0.25 * Math.sin(Math.PI * hp), moving: true, flying: false };
        }
        const arc = home * Math.sin(Math.PI * u) * Math.min(18, 3 + s.back.d * 2);
        const yaw = home ? Math.atan2(-(idle.x - f.x), -(idle.z - f.z)) : idle.yaw;
        return { ...idle, x: f.x + (idle.x - f.x) * k, z: f.z + (idle.z - f.z) * k, lift: (f.lift || 0) + (idle.lift - (f.lift || 0)) * k + arc, yaw, pitch: home ? -0.15 : idle.pitch, moving: true, flying: home ? u < 0.97 : c.kind === "bird" && (f.lift || 0) > 0.5, flap: home ? Math.sin(t * 40 + c.seed * 97) : idle.flap };
      }
    }
    return idle;
  }

  /** A mother's ducklings, in a line along her trail; bunched up close behind her while something big rushes near. */
  function placeBrood(c, now, ground, flat, me, dt, t) {
    const b = c.brood, tr = c.trail;
    if (!now.flying && (!tr.length || Math.hypot(now.x - tr[0].x, now.z - tr[0].z) > 0.15)) tr.unshift({ x: now.x, z: now.z });
    const keep = c.size * (BROOD.lead + BROOD.gap * b.n) + 6;
    for (let i = 1, L = 0; i < tr.length; i++) { L += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z); if (L > keep) { tr.length = i + 1; break; } }
    const scare = c.leadPose ? (c.leadPose.moving ? 0.6 : 1) : flat < 18 && me.speed > 6 && me.y - me.ground < 30 ? 1 : 0; // leading them off: a tight line
    b.huddle += (scare - b.huddle) * Math.min(1, dt * (scare ? 4 : 0.6));
    ducklingsAt({ x: now.x, z: now.z, yaw: now.yaw, size: c.size }, tr, b, t, b.huddle).forEach((d, i) => {
      const y = (waterAt(d.x, d.z) ?? ground) + d.lift;
      e.set(-d.pitch, d.yaw, 0);
      q.setFromEuler(e);
      const br = 1 + Math.sin(t * BREATH_RATE.duckling + i * 2.3) * BREATH_AMP.duckling * BREATH.animal;
      sc.set(b.size / Math.sqrt(br), b.size * br, b.size / Math.sqrt(br));
      ducklings.m.setMatrixAt(b.i0 + i, m4.compose(p3.set(d.x, y, d.z), q, sc));
    });
  }

  /** The water's surface near a pond's spot (its spot's, where there's none). */
  const pondTop = (pd, x, z) => waterAt(x, z) ?? pd.w;
  /** Where tadpoles come to you: toward you from their spot, but kept in the water. */
  function gatherPoint(pd, me) {
    const dx = me.x - pd.site.x, dz = me.z - pd.site.z, L = Math.hypot(dx, dz) || 1;
    for (let k = Math.min(L - 1, 4); k > 0.3; k *= 0.5) {
      const x = pd.site.x + (dx / L) * k, z = pd.site.z + (dz / L) * k;
      if (terrain.wet(x, z)) return { x, z };
    }
    return { ...pd.site };
  }
  /** A pond's spawn and tadpoles: a rush near sends them darting off; keep still by them (or look) and they come to you. */
  function placePond(pd, me, dt, t, events) {
    const sp = pd.sp, fl = sp.froglets.length, above = me.y - pd.w;
    const mid = fl && pd.fnow.length ? pondOut(pd) : pd.site, flat = Math.min(Math.hypot(me.x - pd.site.x, me.z - pd.site.z), Math.hypot(me.x - mid.x, me.z - mid.z));
    if (sp.n || fl) {
      if (flat < SPAWN.scatter && me.speed > 6 && above < 8 && t - pd.scatterAt > 4) { // tadpoles dart off; froglets plop back in
        pd.scatterAt = t; pd.gatherUntil = -99; pd.still = 0;
        if (fl) { pd.plopAt = t; pd.pull = 0; }
        events.push({ c: pondOut(pd), what: fl ? "plop" : "scatter" });
      }
      if (flat < 8 && me.speed < 0.6 && above < 8) pd.still += dt; else { pd.still = 0; pd.cameTo = false; }
      if (pd.still > SPAWN.still && !pd.cameTo && t - pd.scatterAt > 4) { pd.cameTo = true; pd.gatherUntil = t + GATHER_S; events.push({ c: pondOut(pd), what: "nibble" }); }
      if (pd.cameTo && pd.still > SPAWN.still) pd.gatherUntil = Math.max(pd.gatherUntil, t + 1); // they stay while you keep still
    }
    if (fl) placeFroglets(pd, me, dt, t, events);
    if (sp.n) {
      const scattered = t - pd.scatterAt < 2.5, gathering = t < pd.gatherUntil;
      const want = gathering ? gatherPoint(pd, me) : pd.site, wantRing = scattered ? SPAWN.ring * 2.6 : gathering ? 1.4 : SPAWN.ring;
      const k = Math.min(1, dt * (scattered ? 6 : 1.2));
      pd.centre.x += (want.x - pd.centre.x) * k; pd.centre.z += (want.z - pd.centre.z) * k; pd.ring += (wantRing - pd.ring) * k;
      tadpolesAt(pd.centre, pd.ring, sp.n, pd.frog.seed, t * (scattered ? 1.8 : 1)).forEach((d, i) => {
        e.set(0, d.yaw + d.wag, 0);
        q.setFromEuler(e);
        sc.set(sp.size, sp.size, sp.size);
        tadpoles.m.setMatrixAt(pd.t0 + i, m4.compose(p3.set(d.x, pondTop(pd, d.x, d.z) - 0.12 * sp.size, d.z), q, sc));
      });
    }
    pd.clumps.forEach((cl, i) => { // floating, a slow wobble
      const wob = 1 + 0.05 * Math.sin(t * 1.3 + i * 2 + pd.frog.seed * 30) * BREATH.animal, s = 1.35 * (1 + 0.15 * sp.egg);
      e.set(0, cl.yaw, 0);
      q.setFromEuler(e);
      sc.set(s * wob, s / wob, s * wob);
      jelly.m.setMatrixAt(pd.c0 + i, m4.compose(p3.set(cl.x, pondTop(pd, cl.x, cl.z) - 0.02, cl.z), q, sc));
    });
  }
  /**
   * A brood's froglets on the bank: hopping about their places; plopping back into the water after a rush and climbing
   * out again; hopping over to you (on dry ground) while you keep still or after you look at them.
   */
  function placeFroglets(pd, me, dt, t, events) {
    const sp = pd.sp, list = frogletsAt(pd.site, pd.frog, sp.froglets, pd.frog.seed, t, terrain.wet);
    const want = t < pd.gatherUntil && t - pd.plopAt > FROGLET.plopS + FROGLET.underS + FROGLET.backS ? 1 : 0;
    pd.pull += (want - pd.pull) * Math.min(1, dt * (want ? 0.8 : 0.5));
    // Come to sit by you, then you move off gently: the boldest hops after you (12-18).
    const air = me.y - me.ground;
    if (!along && pd.fnow.length && t - (pd.alongEnd ?? -99) > FROGLET_ALONG.again && frogletGoesAlong(pd.pull, me.speed, air, !!followKey)) {
      const i = boldestFroglet(pd.fnow, me);
      if (i >= 0 && list[i]) {
        const from = pd.fnow[i];
        along = { pd, f: frogletAlongStart(pd.frog.seed, i, { x: from.x, z: from.z }, list[i].base, t, !!terrain.wet(from.x, from.z)) };
        events.push({ c: frogletOut(pd, from), what: "start" });
      }
    }
    pd.fnow = list.map((f, i) => {
      let x = f.x, z = f.z, lift = f.lift, under = 0, yaw = f.yaw, hopping = f.hopping, swim = 0, mine = false;
      const back = pd.back && pd.back.i === i ? hopBackAt(pd.back.from, f, (t - pd.back.t0) / pd.back.d) : null;
      if (back && !back.hopping) pd.back = null;
      const pl = !(along && along.pd === pd && along.f.i === i) && !back && plopAt(f, pd.site, t - pd.plopAt - i * 0.07); // one after another, plip, plop, plop
      if (along && along.pd === pd && along.f.i === i) { // hopping after you, a little frog's leaps
        const step = frogletAlongStep(along.f, { x: me.x, z: me.z, air, speed: me.speed }, frogWhere, dt, t), p = step.pose;
        x = p.x; z = p.z; lift = p.lift / FROGLET.size; yaw = p.yaw; hopping = p.moving; swim = p.swim; mine = true;
        if (step.song) events.push({ c: frogletOut(pd, p), what: "song" });
        if (step.plop) events.push({ c: frogletOut(pd, p), what: "plop" });
        if (step.done) { // back to its place on the bank with the others
          along = null; pd.alongEnd = t;
          pd.back = { i, t0: t, from: { x, z }, d: Math.max(1.5, Math.hypot(f.x - x, f.z - z) / 4) };
          events.push({ c: frogletOut(pd, p), what: step.done });
        }
      } else if (back) { x = back.x; z = back.z; lift = back.lift; yaw = back.yaw; hopping = true; }
      else if (pl) { x = pl.x; z = pl.z; lift = pl.lift; under = pl.under; yaw = Math.atan2(-(pd.site.x - f.x), -(pd.site.z - f.z)); }
      else if (pd.pull > 0.01) { // toward you, to sit 2.5 to 4 m off, but only onto dry ground
        const dx = me.x - f.base.x, dz = me.z - f.base.z, L = Math.hypot(dx, dz) || 1, k = Math.max(0, L - 2.5 - 1.5 * ((i * 0.37) % 1)) * pd.pull;
        const tx = x + (dx / L) * k, tz = z + (dz / L) * k;
        if (!terrain.wet(tx, tz)) { x = tx; z = tz; if (!f.hopping) yaw = Math.atan2(-dx, -dz); }
      }
      const gy = Math.max(0, terrain.heightAt(x, z)), wy = waterAt(x, z);
      // A follower swims at the surface of whatever water it's in (it may have gone a long way from this one's).
      const y = under ? pondTop(pd, x, z) - 1.2 : mine ? gy + ((wy ?? gy) - 0.05 - gy) * swim : terrain.wet(x, z) ? pondTop(pd, x, z) - 0.05 : gy;
      const s = FROGLET.size * (under ? 0.001 : 1), br = 1 + Math.sin(t * BREATH_RATE.frog * 1.4 + i * 1.9) * BREATH_AMP.frog * BREATH.animal;
      e.set(hopping ? -0.3 : 0, yaw, 0);
      q.setFromEuler(e);
      sc.set(s / Math.sqrt(br), s * br, s / Math.sqrt(br));
      froglets.m.setMatrixAt(pd.f0 + i, m4.compose(p3.set(x, y + lift * FROGLET.size, z), q, sc));
      if (mine && along) along.now = { x, y: y + lift * FROGLET.size, z, swim, waiting: along.f.waiting }; // (gone home this frame: along is null)
      return { x, y, z, under: !!under, along: mine };
    });
  }
  /** A froglet hopping after you, for the news: { key, kind: "froglet", name ("froglet" or "toadlet"), x, z, size }. */
  const frogletOut = (pd, p) => ({ key: `${pd.key}f`, kind: "froglet", name: pd.sp.toad ? "toadlet" : "froglet", x: p.x, z: p.z, size: FROGLET.size });
  /** Sends the froglet following you back to its place on the bank, quietly (something else came along). */
  function frogletHome(t) {
    if (!along) return;
    const { pd, f, now } = along;
    along = null; pd.alongEnd = t;
    if (now) pd.back = { i: f.i, t0: t, from: { x: now.x, z: now.z }, d: 3 };
  }
  /** A pond as something to look at: { key, kind: "spawn", name, x, y, z, size, ... }. */
  function pondOut(pd) {
    const out = pd.sp.froglets.length && pd.fnow.filter((f) => !f.under && !f.along);
    let at = pd.sp.n ? pd.centre : pd.site, y = null;
    if (out && out.length) { at = { x: out.reduce((a, f) => a + f.x, 0) / out.length, z: out.reduce((a, f) => a + f.z, 0) / out.length }; y = out.reduce((a, f) => a + f.y, 0) / out.length; }
    return { key: pd.key, kind: "spawn", name: pd.sp.name, x: at.x, y: y ?? pondTop(pd, at.x, at.z), z: at.z, size: 1, n: pd.sp.n, clumps: pd.sp.clumps, egg: pd.sp.egg, legs: pd.sp.legs, froglets: pd.sp.froglets.length, off: pd.sp.froglets.some((f) => f.age > 8), brood: 0 };
  }

  return {
    group,
    /** The residents of buildings (buildings.js residents()): they join the creatures round you from the next look. */
    setResidents(list) {
      const key = list.map((r) => r.key).join("|");
      if (key === residents.key) return;
      residents = list;
      residents.key = key;
      centre = null; // look again
    },
    /**
     * Each frame. clock: the shared clock (s); sunAltitude in degrees; me: { x, y, z, speed, ground, target (a
     * critter key a trip is heading to, or null) }; canSit(x, z): ground a bird may land on (not water). Returns what
     * happened: [{ c, what: "startled" | "song" | "plop" | "dabble" | "tired" | "home" | "lost" | "shore" | "stay" }] (song: a follower's song, sniff, croak or quack; plop: a following frog leapt into the water; dabble: you dived under a following duck;
     * with binky for a bunny's happy jump; the rest: a follower goes home).
     */
    update(t, clock, sunAltitude, me, canSit = () => true) {
      frameT = clock;
      const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      if (!centre || Math.hypot(me.x - centre.x, me.z - centre.z) > REGROW_M) settle(me.x, me.z);
      findPerches(3); // three birds a frame: every bird looks again about three times a second
      const birdsOut = sunAltitude > -4; // little birds roost at night
      meshes.bird.m.visible = birdsOut;
      const events = [];
      for (const c of all) {
        if (c.kind === "bird" && !birdsOut) { // gone to roost; one that was following you goes home with the rest
          const r = local.get(c.key);
          if (r && r.follow) { r.follow = null; if (followKey === c.key) followKey = null; }
          continue;
        }
        const M = meshes[c.kind];
        let s = local.get(c.key), followPose = null;
        if (s && s.follow) { // following you: its own way, on this phone's clock, until it turns for home
          const you = { x: me.x, z: me.z, air: me.y - me.ground, speed: me.speed };
          if (c.kind === "duck") { // on the water with it (at a river's or lake's surface, or under it), or dived under
            const w = waterAt(me.x, me.z);
            you.onWater = w != null && me.y < w + 3; you.under = w != null && me.y < w - 2.6; // you float 1.5 m under a lake's top
          }
          const step = c.kind === "bunny" ? hopAlongStep(c, s.follow, you, canSit, dt, t) : c.kind === "frog" ? leapAlongStep(c, s.follow, you, frogWhere, dt, t) : c.kind === "duck" ? paddleAlongStep(c, s.follow, you, (x, z) => !!terrain.wet?.(x, z), dt, t) : followStep(c, s.follow, you, canSit, dt, t);
          const why = step.done;
          if (why) {
            const p = step.pose, idle = idleAt(c, clock, c.perch);
            s.follow = null;
            if (followKey === c.key) followKey = null;
            s.back = { t0: clock, from: { x: p.x, z: p.z, lift: Math.max(0, p.lift) }, d: Math.max(RETURN_S, Math.hypot(idle.x - p.x, idle.z - p.z) / homeSpeed(c.kind)) };
            events.push({ c, what: why });
          } else {
            followPose = step.pose;
            if (step.song) events.push({ c, what: "song", binky: !!step.binky });
            if (step.plop) events.push({ c, what: "plop" });
            if (step.dabble) events.push({ c, what: "dabble" });
          }
        }
        // A mother with her brood (12-09): come near (or rush at them) and she leads them off across the water, then
        // brings them back once you've stayed away; unless you're walking up to her, or she trusts you now.
        if (c.brood && !followPose) {
          const air = me.y - me.ground;
          if (!(s && s.lead) && me.target !== c.key && !(s && s.calmUntil > t)) {
            const p0 = placeOf(c, clock);
            if (leadAwayWanted(Math.hypot(p0.x - me.x, p0.z - me.z), me.speed, air)) {
              if (!s) { s = { startle: null, back: null, calmUntil: 0, touchAt: -10 }; local.set(c.key, s); }
              s.lead = leadAwayStart(c, p0, t);
              s.back = null;
              events.push({ c, what: "lead" });
            }
          }
          if (s && s.lead) {
            const step = leadAwayStep(c, s.lead, { x: me.x, z: me.z, speed: me.speed, air, calm: s.calmUntil > t }, (x, z) => !!terrain.wet?.(x, z), idleAt(c, clock), dt, t);
            if (step.done) s.lead = null;
            c.leadPose = step.pose;
          } else c.leadPose = null;
        }
        // Rushed at, it runs (unless it's what you're walking up to, or it trusts you now, or it's following you).
        const now = followPose ?? c.leadPose ?? placeOf(c, clock);
        let ground = c.kind === "duck" ? waterAt(now.x, now.z) ?? c.h : Math.max(0, terrain.heightAt(now.x, now.z));
        if (followPose && followPose.swim > 0) { // a frog in the water floats at its surface (the last surface it saw, while it leaps in or out)
          const w = waterAt(now.x, now.z);
          if (w != null) s.waterY = w;
          ground += ((s.waterY ?? ground) - ground) * followPose.swim;
        }
        const y = ground + now.lift;
        const dx = now.x - me.x, dz = now.z - me.z, flat = Math.hypot(dx, dz);
        const close = c.kind === "bird" ? Math.hypot(flat, y - me.y) < KINDS.bird.startle : flat < KINDS[c.kind].startle && me.y - me.ground < 30;
        if (close && !followPose && !c.brood && me.speed > 10 && me.target !== c.key && !(s && (s.startle || s.calmUntil > t))) {
          if (!s) { s = { startle: null, back: null, calmUntil: 0, touchAt: -10 }; local.set(c.key, s); }
          const L = flat || 1;
          s.startle = { t0: clock, from: { x: now.x, z: now.z, lift: now.lift }, away: { x: dx / L, z: dz / L } };
          s.back = null;
          events.push({ c, what: "startled" });
        }
        if (s) s.last = now;
        // A touch: a bunny's binky (a twisting jump), a frog's puffed throat, a bird's flutter.
        let lift = 0, twist = 0, puff = 1, flap = now.flap;
        const age = s ? t - s.touchAt : 99;
        if (age < TOUCH_S) {
          const u = age / TOUCH_S, arc = Math.sin(Math.PI * u);
          if (c.kind === "bunny") { lift = arc * 1.6 * c.size; twist = Math.PI * 2 * u * u * (3 - 2 * u); }
          else if (c.kind === "frog") { puff = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 2)); lift = Math.max(0, Math.sin(Math.PI * (u - 0.5) * 2)) * 0.6 * c.size; }
          else if (c.kind === "duck") { flap = Math.sin(t * 30) * 0.8; lift = arc * 0.5 * c.size; } // rises up and flaps: a stretch
          else { flap = Math.sin(t * 50) * 0.9; lift = arc * 0.8 * c.size; }
        }
        e.set(-(now.pitch || 0), now.yaw + twist, 0);
        q.setFromEuler(e);
        // They breathe, small and quick: a bunny's flanks, a frog's whole body, a bird's puffed chest.
        const br = Math.sin(t * BREATH_RATE[c.kind] + c.seed * 40) * BREATH_AMP[c.kind] * BREATH.animal;
        const sq = now.squash * puff * (1 + br);
        sc.set(c.size / Math.sqrt(sq), c.size * sq, c.size / Math.sqrt(sq));
        p3.set(now.x, y + lift, now.z);
        M.m.setMatrixAt(c.i, m4.compose(p3, q, sc));
        M.flap.setX(c.i, c.kind === "bird" || c.kind === "duck" ? (now.flying || age < TOUCH_S ? flap : -1) : 0); // -1: wings folded
        c.now = { x: now.x, y: y + lift, z: now.z, moving: now.moving, flying: now.flying, startled: !!(s && s.startle), following: !!followPose };
        if (c.brood) placeBrood(c, now, ground, flat, me, dt, t);
      }
      for (const pd of ponds) placePond(pd, me, dt, t, events);
      jelly.m.instanceMatrix.needsUpdate = tadpoles.m.instanceMatrix.needsUpdate = froglets.m.instanceMatrix.needsUpdate = true;
      ducklings.m.instanceMatrix.needsUpdate = true;
      for (const k of Object.keys(meshes)) { meshes[k].m.instanceMatrix.needsUpdate = true; meshes[k].flap.needsUpdate = true; }
      return events;
    },
    /** Small creatures within r of (x, z), where they are now, not running from you: [{ key, kind, name, x, y, z, size }]. */
    near(x, z, r) {
      const out = [];
      for (const c of all) {
        if (!c.now || c.now.startled || c.now.following || (c.kind === "bird" && !meshes.bird.m.visible)) continue; // a follower is beside you: not something to walk up to
        if (Math.hypot(c.now.x - x, c.now.z - z) < r) out.push({ key: c.key, kind: c.kind, name: c.name, x: c.now.x, y: c.now.y, z: c.now.z, size: c.size, brood: c.brood ? c.brood.n : 0 });
      }
      for (const pd of ponds) { const o = pondOut(pd); if (Math.hypot(o.x - x, o.z - z) < r) out.push(o); }
      return out;
    },
    /** All of them, for a tap to find one: [{ key, kind, name, x, y, z, size }]. */
    all() { return this.near(0, 0, Infinity); },
    /** Touched gently: it answers, and trusts you for a while. Returns it, or null if it's gone. */
    touch(key, t) {
      const pd = ponds.find((q) => q.key === key);
      if (pd) { // looked at: tadpoles come wriggling up to you, froglets hop over (spawn just floats)
        if (pd.sp.n || pd.sp.froglets.length) { pd.gatherUntil = t + GATHER_S; pd.scatterAt = -99; pd.plopAt = -99; }
        return { ...pondOut(pd), following: false };
      }
      const c = all.find((q) => q.key === key);
      if (!c || !c.now) return null;
      let s = local.get(key);
      if (!s) { s = { startle: null, back: null, calmUntil: 0, touchAt: -10 }; local.set(key, s); }
      s.touchAt = t;
      s.calmUntil = t + CALM_S;
      // A little bird you whistle to, or a bunny you pet, comes along a little way (one at a time: another sends the
      // first one home).
      let following = false;
      // A frog comes along only from a bank (11-28: "a frog that hops along by the water").
      const where = c.kind === "frog" ? frogWhere(c.now.x, c.now.z) : null;
      // A duck comes along and paddles after you when you swim (11-30).
      // A mother with a brood keeps to it (12-01): she quacks back, but doesn't come along.
      if (c.kind === "bird" || c.kind === "bunny" || (c.kind === "duck" && !c.brood) || (c.kind === "frog" && frogMayGo(where))) {
        frogletHome(t); // a froglet following you hops back to its bank
        const old = followKey && followKey !== key ? local.get(followKey) : null, oc = old && all.find((q) => q.key === followKey);
        if (old && old.follow) { // the one following you before flies home, quietly
          const f = old.follow, idle = oc ? idleAt(oc, frameT, oc.perch) : f;
          old.follow = null;
          old.back = { t0: frameT, from: { x: f.x, z: f.z, lift: f.lift || 0 }, d: Math.max(RETURN_S, Math.hypot(idle.x - f.x, idle.z - f.z) / homeSpeed(oc?.kind)) };
        }
        s.startle = null; s.back = null;
        s.follow = c.kind === "bunny" ? hopAlongStart(c, { x: c.now.x, z: c.now.z }, t)
          : c.kind === "frog" ? leapAlongStart(c, { x: c.now.x, z: c.now.z }, t, where === "water")
          : c.kind === "duck" ? paddleAlongStart(c, { x: c.now.x, z: c.now.z }, t)
          : followStart(c, { x: c.now.x, z: c.now.z, lift: Math.max(0, c.now.y - Math.max(0, terrain.heightAt(c.now.x, c.now.z))) }, t);
        followKey = key;
        following = true;
      }
      if (c.brood) c.brood.huddle = 1; // her ducklings paddle in close
      if (c.brood && s.lead && s.lead.phase === "lead") { s.lead.phase = "wait"; s.lead.off = 0; } // quacked at, she stops and watches you
      return { key, kind: c.kind, name: c.name, x: c.now.x, y: c.now.y, z: c.now.z, size: c.size, following, brood: c.brood ? c.brood.n : 0 };
    },
    /** The little bird, bunny, frog or duck following you now: { key, kind, name, x, y, z, flying, waiting, swimming } or null. */
    get follower() {
      if (along && along.now) { const n = along.now, o = frogletOut(along.pd, n); return { key: o.key, kind: "froglet", name: o.name, x: n.x, y: n.y, z: n.z, flying: false, waiting: !!n.waiting, swimming: n.swim > 0.5 }; }
      const c = followKey && all.find((q) => q.key === followKey);
      const f = c && local.get(c.key)?.follow;
      return c && c.now && c.now.following ? { key: c.key, kind: c.kind, name: c.name, x: c.now.x, y: c.now.y, z: c.now.z, flying: c.now.flying, waiting: !!(f && f.waiting), swimming: c.kind === "duck" || !!(f && f.swim > 0.5) } : null;
    },
    get counts() { return { ...Object.fromEntries(Object.keys(meshes).map((k) => [k, meshes[k].m.count])), duckling: ducklings.m.count, spawn: jelly.m.count, tadpole: tadpoles.m.count, froglet: froglets.m.count }; },
    /** The spawn and tadpoles round you, for checks: [{ key, name, n, clumps, x, y, z, frog, tadpoles: [{ x, y, z }] }]. */
    ponds() {
      const m = new THREE.Matrix4(), v = new THREE.Vector3();
      return ponds.map((pd) => ({ ...pondOut(pd), day: Math.round(pd.sp.day), frog: pd.frog.name, site: { ...pd.site },
        tadpoles: Array.from({ length: pd.sp.n }, (_, i) => { tadpoles.m.getMatrixAt(pd.t0 + i, m); v.setFromMatrixPosition(m); return { x: v.x, y: v.y, z: v.z }; }),
        froglets: pd.fnow.map((f) => ({ ...f })) }));
    },
    /** The broods round you, for checks: [{ key, name, n, size, x, z, ducklings: [{ x, z }] }]. */
    broods() {
      const m = new THREE.Matrix4(), v = new THREE.Vector3();
      return all.filter((c) => c.brood && c.now).map((c) => ({ key: c.key, name: c.name, n: c.brood.n, lead: local.get(c.key)?.lead?.phase ?? null, size: Math.round(c.brood.size * 100) / 100, x: c.now.x, y: c.now.y, z: c.now.z,
        ducklings: Array.from({ length: c.brood.n }, (_, i) => { ducklings.m.getMatrixAt(c.brood.i0 + i, m); v.setFromMatrixPosition(m); return { x: v.x, y: v.y, z: v.z }; }) }));
    },
    get clock() { return frameT; },
  };
}

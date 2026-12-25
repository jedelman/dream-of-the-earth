// Life under the sea, drawn: shoals of little fish (a dozen triangles each, one instanced mesh) and kelp (one instanced
// mesh, swaying in the shader and leaning out of your way). Where they are comes from fishlife.js; what they do about
// you is decided here, on this phone only: rush through a shoal and it scatters, touch it gently and it swirls round you.
import * as THREE from "three";
import { SHOAL, KELP, REEF, CORAL_FORMS, shoalHomes, kelpHomes, coralHomes, fishAt, shoalAt, burstAt, swirlAt, BURST_S, REEF_FISH, ANEMONE, reefFishOf, reefFishAt, hideStep, trailStep, trailFishAt, defends, defendStep, defendFishAt, anemoneHomes, anemoneFishAt, visitAt, ANEMONEFISH, shoalFollowStart, shoalFollowStep, shoalHomeS, shoalHomeAt, CLEANER, cleanerOf, cleanerAt, cleanStep, RIVER_FISH, riverFishHomes, leapAt, ringsAt, leapTimes, leapHere, RUN, runStrength } from "./fishlife.js";
import { curved } from "./curvature.js";

const REGROW_M = 100;
const MAX_FISH = SHOAL.max * SHOAL.fish[1];
const MAX_STATIONS = 40;
const MAX_REEF_FISH = REEF_FISH.max + ANEMONE.max * ANEMONE.fish + MAX_STATIONS * CLEANER.n[1];
const BODY = 0, ACCENT = 1, FIXED = 2;
const DARK = [0.04, 0.04, 0.07];
const RUSH = 7; // m/s: faster than this through a shoal and it bursts
const LAKE_CLEAR = 45; // m: a lake shoal's home has open water this far all round (its loop reaches 32, its fish 4 more)

// ---- Shapes ----
// A fish: forward is -z, about a metre long, a lozenge body, a forked tail that wags (aTail), a fin on top, two eyes.
function fishShape() {
  const pos = [], part = [], col = [], tail = [];
  const tri = (a, b, c, p = BODY, colour = [1, 1, 1], w = 0) => { for (const v of [a, b, c]) { pos.push(...v); part.push(p); col.push(...colour); tail.push(w); } };
  const nose = [0, 0, -0.5], back = [0, 0, 0.3], top = [0, 0.2, -0.08], bot = [0, -0.17, -0.06], l = [-0.12, 0, -0.08], r = [0.12, 0, -0.08];
  for (const [a, b] of [[nose, l], [l, back], [back, r], [r, nose]]) { tri(top, b, a); tri(bot, a, b, ACCENT); }
  tri([0, 0, 0.26], [0, 0.18, 0.56], [0, 0.02, 0.44], ACCENT, [1, 1, 1], 1); // the tail, forked
  tri([0, 0, 0.26], [0, -0.02, 0.44], [0, -0.16, 0.56], ACCENT, [1, 1, 1], 1);
  tri([0, 0.17, -0.12], [0, 0.29, 0.08], [0, 0.13, 0.12], ACCENT); // a fin on top
  tri([-0.09, 0.05, -0.3], [-0.085, 0.09, -0.24], [-0.09, 0.02, -0.22], FIXED, DARK); // eyes
  tri([0.09, 0.05, -0.3], [0.09, 0.02, -0.22], [0.085, 0.09, -0.24], FIXED, DARK);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute("aTail", new THREE.Float32BufferAttribute(tail, 1));
  return g;
}

// Kelp: a stipe from the seabed (y = 0) to its tip (y = 1), blades along it on alternating sides, a float at each.
// The instance scales y by its height; x and z stay in metres.
function kelpShape() {
  const pos = [], col = [];
  const stem = [0.32, 0.27, 0.1], blade = [0.5, 0.42, 0.12], tip = [0.62, 0.55, 0.18];
  const tri = (a, b, c, colour) => { for (const v of [a, b, c]) { pos.push(...v); col.push(...colour); } };
  const SEG = 5, w = 0.24;
  for (let k = 0; k < SEG; k++) {
    const y0 = k / SEG, y1 = (k + 1) / SEG, t = k / (SEG - 1);
    tri([-w, y0, 0], [w, y0, 0], [w * 0.8, y1, 0], stem);
    tri([-w, y0, 0], [w * 0.8, y1, 0], [-w * 0.8, y1, 0], stem);
    // A blade, on the side this segment faces, long and narrow, rising.
    const sd = k % 2 ? 1 : -1, a = (k * 2.4) % (Math.PI * 2), cx = Math.cos(a) * sd, cz = Math.sin(a) * sd;
    const base = [0, y0 + 0.4 / SEG, 0], len = 1.6 + 0.6 * (1 - t);
    const end = [cx * len, y1 + 0.25 / SEG, cz * len], side = [-cz * 0.6, 0, cx * 0.6];
    const mid = [cx * len * 0.5, (base[1] + end[1]) / 2, cz * len * 0.5];
    tri(base, [mid[0] + side[0], mid[1], mid[2] + side[2]], end, k === SEG - 1 ? tip : blade);
    tri(base, end, [mid[0] - side[0], mid[1], mid[2] - side[2]], k === SEG - 1 ? tip : blade);
  }
  tri([-0.5, 1, 0], [0.5, 1, 0.3], [0, 1.04, -0.5], tip); // a frond lying at the top
  tri([0.4, 1, -0.4], [-0.3, 1.02, 0.5], [0, 1, 0.6], tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// Coral: four forms, each about a metre across at size 1, standing on y = 0. aSway: how much a vertex sways (sea fans).
function coralShape(form) {
  const pos = [], sway = [];
  const tri = (a, b, c, s = [0, 0, 0]) => { pos.push(...a, ...b, ...c); sway.push(...s); };
  if (form === "brain") {
    // A lumpy dome: a ring of six round a top, and a skirt to the seabed.
    const top = [0, 0.62, 0], ring = [], foot = [];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, r = 0.42 + 0.06 * Math.sin(k * 2.3); ring.push([Math.cos(a) * r, 0.42 + 0.05 * Math.cos(k * 1.7), Math.sin(a) * r]); foot.push([Math.cos(a + 0.5) * 0.55, 0, Math.sin(a + 0.5) * 0.55]); }
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; tri(top, ring[n], ring[k]); tri(ring[k], ring[n], foot[k]); tri(ring[n], foot[n], foot[k]); }
  } else if (form === "staghorn") {
    // Five branches, each a thin three-sided spike leaning out from the middle.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.4, lean = 0.25 + 0.12 * (k % 2), h = 0.75 + 0.2 * ((k * 7) % 3) / 2;
      const tip = [Math.cos(a) * lean * 1.6, h, Math.sin(a) * lean * 1.6], b = [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08];
      const w = 0.07, p1 = [b[0] + w, 0, b[2]], p2 = [b[0] - w * 0.5, 0, b[2] + w], p3 = [b[0] - w * 0.5, 0, b[2] - w];
      tri(p1, p2, tip); tri(p2, p3, tip); tri(p3, p1, tip);
      const fork = [tip[0] * 0.55 + Math.cos(a + 1.2) * 0.25, h * 0.75, tip[2] * 0.55 + Math.sin(a + 1.2) * 0.25], m = [tip[0] * 0.5, h * 0.5, tip[2] * 0.5];
      tri([m[0] + 0.05, m[1], m[2]], [m[0] - 0.05, m[1], m[2]], fork);
    }
  } else if (form === "table") {
    // A plate on a short stalk.
    const st = [[0.1, 0, 0], [-0.05, 0, 0.09], [-0.05, 0, -0.09]], y = 0.42;
    for (let k = 0; k < 3; k++) { const a = st[k], b = st[(k + 1) % 3]; tri(a, b, [b[0] * 0.6, y, b[2] * 0.6]); tri(a, [b[0] * 0.6, y, b[2] * 0.6], [a[0] * 0.6, y, a[2] * 0.6]); }
    const rim = [];
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, r = 0.55 + 0.08 * Math.sin(k * 3.1); rim.push([Math.cos(a) * r, y + 0.04 * Math.cos(k * 2), Math.sin(a) * r]); }
    for (let k = 0; k < 7; k++) { const n = (k + 1) % 7; tri([0, y + 0.06, 0], rim[n], rim[k]); tri([0, y - 0.03, 0], rim[k], rim[n]); }
  } else {
    // A sea fan: a flat lace of triangles in one plane, fanning up from a short stem; the top sways.
    const base = [0, 0.08, 0];
    tri([-0.03, 0, 0], [0.03, 0, 0], base);
    for (let k = 0; k < 6; k++) {
      const a0 = -1.1 + (k / 6) * 2.2, a1 = -1.1 + ((k + 1) / 6) * 2.2, r = 0.95;
      const p0 = [Math.sin(a0) * r * 0.7, 0.08 + Math.cos(a0) * r, 0], p1 = [Math.sin(a1) * r * 0.7, 0.08 + Math.cos(a1) * r, 0];
      tri(base, p0, p1, [0, 1, 1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aSway", new THREE.Float32BufferAttribute(sway, 1));
  return g;
}
const coralUniforms = { uCoralT: { value: 0 } };
function coralMesh(form) {
  const geo = coralShape(form), max = REEF.max;
  const colA = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), ph = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute("aCol", colA);
  geo.setAttribute("aGlow", glow);
  geo.setAttribute("aPh", ph);
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCoralT = coralUniforms.uCoralT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aCol; attribute float aGlow; attribute float aPh; attribute float aSway; uniform float uCoralT; varying float vGlow;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.z += aSway * 0.12 * sin(uCoralT * 0.8 + aPh); // a sea fan rocks in the swell`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        vColor.rgb = aCol * (1.0 + 0.6 * aGlow); vGlow = aGlow;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 0.7 * vGlow;");
  };
  // vertexColors needs a colour attribute on the geometry: white, tinted per instance in the shader.
  geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  curved(mat, `-coral-${form}`);
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.count = 0;
  m.frustumCulled = false;
  return { m, colA, glow, ph };
}

// An anemone: a short column (y = 0 to 0.35) and a crown of twelve tentacles, each a thin blade reaching up and out from
// its rim. aTip: 0 at a tentacle's root, 1 at its tip; the tips sway and, when it's touched (aClose), curl in.
function anemoneShape() {
  const pos = [], tip = [], col = [];
  const tri = (a, b, c, w = [0, 0, 0], shade = [0.9, 0.9, 0.9]) => { pos.push(...a, ...b, ...c); tip.push(...w); for (let k = 0; k < 3; k++) col.push(...shade); };
  const foot = [], rim = [];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; foot.push([Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22]); rim.push([Math.cos(a + 0.5) * 0.3, 0.35, Math.sin(a + 0.5) * 0.3]); }
  for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; tri(foot[k], foot[n], rim[k]); tri(foot[n], rim[n], rim[k]); }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, out = 0.28 + 0.06 * (k % 2), up = 0.75 + 0.15 * ((k * 5) % 3) / 2;
    const b0 = [Math.cos(a - 0.22) * 0.26, 0.35, Math.sin(a - 0.22) * 0.26], b1 = [Math.cos(a + 0.22) * 0.26, 0.35, Math.sin(a + 0.22) * 0.26];
    const t = [Math.cos(a) * (0.26 + out), up, Math.sin(a) * (0.26 + out)];
    tri(b0, b1, t, [0, 0, 1], [1, 1, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTip", new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function anemoneMesh() {
  const geo = anemoneShape(), max = ANEMONE.max;
  const colA = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), close = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), ph = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute("aCol", colA);
  geo.setAttribute("aClose", close);
  geo.setAttribute("aPh", ph);
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCoralT = coralUniforms.uCoralT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aCol; attribute float aClose; attribute float aPh; attribute float aTip; uniform float uCoralT;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        // The tips wave in the swell and, touched, curl in towards the middle.
        transformed.x += aTip * 0.1 * sin(uCoralT * 1.1 + aPh + position.z * 6.0);
        transformed.z += aTip * 0.1 * cos(uCoralT * 0.9 + aPh + position.x * 6.0);
        transformed.xz *= 1.0 - 0.75 * aTip * aClose;
        transformed.y -= 0.3 * aTip * aClose;`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        vColor.rgb *= aCol;`);
  };
  curved(mat, "-anemone");
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.count = 0;
  m.frustumCulled = false;
  return { m, colA, close, ph };
}

function fishMesh(MAX = MAX_FISH, tag = "-fish") {
  const geo = fishShape();
  const colA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), colB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), wag = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  geo.setAttribute("aColA", colA);
  geo.setAttribute("aColB", colB);
  geo.setAttribute("aWag", wag);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aPart; attribute float aTail; attribute vec3 aColA; attribute vec3 aColB; attribute float aWag;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float bendT = max(0.0, transformed.z + 0.05); // the back half swings, the tail most
        transformed.x += sin(aWag) * (0.22 * bendT + 0.16 * aTail * (transformed.z - 0.2));`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        if (aPart < 0.5) vColor.rgb = aColA; else if (aPart < 1.5) vColor.rgb = aColB;`);
  };
  curved(mat, tag);
  const m = new THREE.InstancedMesh(geo, mat, MAX);
  m.count = 0;
  m.frustumCulled = false;
  return { m, colA, colB, wag };
}

const kelpUniforms = { uKelpT: { value: 0 }, uKelpMe: { value: new THREE.Vector3(0, 1e6, 0) } };
function kelpMesh() {
  const geo = kelpShape();
  const ph = new THREE.InstancedBufferAttribute(new Float32Array(KELP.max), 1), hh = new THREE.InstancedBufferAttribute(new Float32Array(KELP.max), 1);
  geo.setAttribute("aPh", ph);
  geo.setAttribute("aH", hh);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uKelpT = kelpUniforms.uKelpT;
    shader.uniforms.uKelpMe = kelpUniforms.uKelpMe;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aPh; attribute float aH; uniform float uKelpT; uniform vec3 uKelpMe;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        // The swell rocks it, more towards the tip, a wave running up the stipe.
        float yy = position.y, bend = pow(yy, 1.4) * (0.6 + 0.09 * aH);
        transformed.x += bend * (sin(uKelpT * 0.55 + aPh - yy * 2.2) + 0.3 * sin(uKelpT * 1.3 + aPh * 2.0));
        transformed.z += bend * 0.6 * cos(uKelpT * 0.47 + aPh * 1.7 - yy * 1.8);
        #ifdef USE_INSTANCING
          // Leaning out of the way of someone swimming through.
          vec3 baseK = instanceMatrix[3].xyz;
          vec2 awayK = baseK.xz - uKelpMe.xz;
          float dK = length(awayK), hK = abs(uKelpMe.y - (baseK.y + yy * aH));
          float pushK = smoothstep(7.0, 1.5, dK) * smoothstep(7.0, 2.0, hK) * smoothstep(0.0, 0.5, yy);
          vec2 pK = normalize(awayK + vec2(0.001)) * pushK * 3.5; // in the world; into the kelp's own turn:
          transformed.x += dot(instanceMatrix[0].xz, pK);
          transformed.z += dot(instanceMatrix[2].xz, pK);
        #endif`);
  };
  curved(mat, "-kelp");
  const m = new THREE.InstancedMesh(geo, mat, KELP.max);
  m.count = 0;
  m.frustumCulled = false;
  return { m, ph, hh };
}

// The rings a leaping river fish leaves: a thin flat ring, drawn additively, its colour faded to black as it spreads.
function ringMesh(MAX) {
  const geo = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  curved(mat, "-ripple");
  const m = new THREE.InstancedMesh(geo, mat, MAX);
  m.setColorAt(0, new THREE.Color(0, 0, 0));
  m.count = 0;
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}

/**
 * terrain: heights. lake(x, z) -> { name, top (its surface), floor (its dream bed) } or null: lake fish live there.
 * river(x, z, margin) -> { name, width, top, across, flow } or null (inlandwater's riverNear): river fish live there.
 * toSea({ lat, lon }): whether the rivers there run to the open sea; the salmon run comes only up those (12-25).
 * Returns { group, update(t, clock, me), near, all, touch, counts }.
 */
export function buildFish(frame, terrain, warmth = () => null, lake = () => null, river = () => null, toSea = () => true) {
  const group = new THREE.Group();
  const F = fishMesh(), K = kelpMesh(), C = Object.fromEntries(CORAL_FORMS.map((f) => [f, coralMesh(f)]));
  const R = fishMesh(MAX_REEF_FISH, "-reeffish"), A = anemoneMesh();
  const RIVER_MAX = Math.max(RIVER_FISH.max, RUN.max); // the salmon run (12-08) brings more
  const W = fishMesh(RIVER_MAX + 1, "-riverfish"), Q = ringMesh((RIVER_MAX + 1) * 2);
  group.add(F.m, K.m, R.m, A.m, W.m, Q, ...Object.values(C).map((c) => c.m));
  let leapers = [], here = null, stillBy = 0, restUntil = -1; const airborne = new Set(); // here: a leap just for you, once you've kept still by a river
  let corals = [], homes = [], anemones = [], stations = []; // homes: coral heads with fish of their own; stations: cleaning stations
  const cleaning = new Map(); // station key -> { come, picked, rest }, this phone only
  const stationSeen = new Set();
  const hidden = new Map(); // coral key -> how hidden its fish are (0..1), this phone only
  const trailing = new Map(); // coral key -> its fish trailing you { on, k, told, rest }, this phone only
  const defending = new Map(); // coral key -> its damselfish defending their patch { on, k, linger }, this phone only
  const nipped = new Map(); // coral key -> each damselfish's last nip (its beat), so a nip is told once
  const visited = new Map(); // anemone key -> when it was visited (this phone's clock)
  let lastMe = null, still = 0, hidLogged = new Set();
  const glowing = new Map(); // coral key -> when it was touched (this phone's clock)
  const local = new Map(); // shoal key -> { burstAt, swirlAt, then (follow once the swirl is over), follow, home }
  let centre = null, shoals = [], kelp = [], followKey = null; // followKey: the shoal following you, if any
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();

  const at = (c) => {
    const p = frame.toLocal(c.lat, c.lon), L = lake(p.x, p.z);
    if (L) {
      // A lake shoal's loop must stay in the lake: open water all round its home.
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; if (!lake(p.x + Math.cos(a) * LAKE_CLEAR, p.z + Math.sin(a) * LAKE_CLEAR)) return null; }
      return { p: { x: p.x, z: p.z }, floor: L.floor, top: L.top, lake: L.name };
    }
    const floor = terrain.heightAt(p.x, p.z);
    return floor < 0 ? { p: { x: p.x, z: p.z }, floor } : null;
  };
  function settle(x, z, clock = 0) {
    const ll = frame.toLatLon(x, z);
    shoals = shoalHomes(ll.lat, ll.lon, at, warmth);
    let i = 0;
    for (const s of shoals) {
      s.i0 = i;
      for (let k = 0; k < s.n; k++, i++) {
        F.colA.setXYZ(i, ...col.setHSL(...s.body).toArray());
        F.colB.setXYZ(i, ...col.setHSL(...s.accent).toArray());
      }
    }
    F.m.count = i;
    F.colA.needsUpdate = F.colB.needsUpdate = true;
    kelp = kelpHomes(ll.lat, ll.lon, at, warmth);
    kelp.forEach((k, j) => {
      e.set(0, k.seed * Math.PI * 2, 0);
      q.setFromEuler(e);
      K.m.setMatrixAt(j, m4.compose(p3.set(k.x, k.floor, k.z), q, sc.set(1, k.height, 1)));
      K.ph.setX(j, k.seed * 40);
      K.hh.setX(j, k.height);
    });
    K.m.count = kelp.length;
    K.m.instanceMatrix.needsUpdate = K.ph.needsUpdate = K.hh.needsUpdate = true;
    corals = coralHomes(ll.lat, ll.lon, at, warmth);
    const n = Object.fromEntries(CORAL_FORMS.map((f) => [f, 0]));
    for (const c of corals) {
      const M = C[c.form], i = (c.i = n[c.form]++);
      e.set(0, c.yaw, 0);
      q.setFromEuler(e);
      M.m.setMatrixAt(i, m4.compose(p3.set(c.x, c.floor - 0.1, c.z), q, sc.setScalar(c.size)));
      M.colA.setXYZ(i, ...col.setHSL(...c.hsl).toArray());
      M.glow.setX(i, 0);
      M.ph.setX(i, c.seed * 40);
    }
    for (const f of CORAL_FORMS) { const M = C[f]; M.m.count = n[f]; M.m.instanceMatrix.needsUpdate = M.colA.needsUpdate = M.glow.needsUpdate = M.ph.needsUpdate = true; }
    // The coral heads' own fish, then each anemone's two.
    let r = 0;
    homes = [];
    for (const c of corals) {
      const rf = reefFishOf(c);
      if (!rf || r + rf.n > REEF_FISH.max) continue;
      homes.push({ c, rf, i0: r, defends: defends(rf) });
      for (let k = 0; k < rf.n; k++, r++) { R.colA.setXYZ(r, ...col.setHSL(...rf.body).toArray()); R.colB.setXYZ(r, ...col.setHSL(...rf.accent).toArray()); }
    }
    // Cleaning stations: their cleaners.
    stations = [];
    for (const c of corals) {
      const cl = cleanerOf(c);
      if (!cl || stations.length >= MAX_STATIONS) continue;
      stations.push({ c, cl, i0: r });
      for (let k = 0; k < cl.n; k++, r++) { R.colA.setXYZ(r, ...col.setHSL(...cl.body).toArray()); R.colB.setXYZ(r, ...col.setHSL(...cl.accent).toArray()); }
    }
    anemones = anemoneHomes(ll.lat, ll.lon, at, warmth);
    anemones.forEach((a, j) => {
      e.set(0, a.seed * Math.PI * 2, 0);
      q.setFromEuler(e);
      A.m.setMatrixAt(j, m4.compose(p3.set(a.x, a.floor - 0.05, a.z), q, sc.setScalar(a.size)));
      A.colA.setXYZ(j, ...col.setHSL(...a.hsl).toArray());
      A.close.setX(j, 0);
      A.ph.setX(j, a.seed * 40);
      a.j = j;
      a.i0 = r;
      for (let k = 0; k < ANEMONE.fish; k++, r++) { R.colA.setXYZ(r, ...col.setHSL(...ANEMONEFISH.body).toArray()); R.colB.setXYZ(r, ...col.setHSL(...ANEMONEFISH.accent).toArray()); }
    });
    A.m.count = anemones.length;
    A.m.instanceMatrix.needsUpdate = A.colA.needsUpdate = A.close.needsUpdate = A.ph.needsUpdate = true;
    R.m.count = r;
    R.colA.needsUpdate = R.colB.needsUpdate = true;
    settleRiver(ll, clock);
    centre = { x, z };
  }
  // River fish: homes well inside a river's water (not a lake's, not where it meets the sea), clear of its banks; in the
  // salmon run's season (12-08), more of them, and most of them salmon.
  let riverAt = null, runNow = 0;
  const runAt = (ll, clock) => { const k = runStrength(ll.lat, clock); return k > 0 && !toSea(ll) ? 0 : k; };
  function settleRiver(ll, clock) {
    riverAt = ll;
    runNow = runAt(ll, clock);
    leapers = riverFishHomes(ll.lat, ll.lon, (c) => {
      const p = frame.toLocal(c.lat, c.lon);
      if (lake(p.x, p.z) || terrain.heightAt(p.x, p.z) <= 1) return null;
      const r = river(p.x, p.z, 0);
      if (!r || Math.abs(r.across) > r.width / 2 - RIVER_FISH.edge - RIVER_FISH.size[1] * 1.5) return null;
      return { p: { x: p.x, z: p.z }, top: r.top, flow: r.flow, river: r.name };
    }, runNow);
  }
  // Where a shoal can swim: the bed's height, or null where there's no water for it (ashore, or out of its own lake).
  const floorOf = (s) => (x, z) => {
    if (s.lake) { const L = lake(x, z); return L && L.name === s.lake ? L.floor : null; }
    const h = terrain.heightAt(x, z);
    return h < -1.5 ? h : null;
  };
  function sendHome(st, s, from, clock, t) {
    st.follow = null;
    st.home = { from: { x: from.x, y: from.y, z: from.z }, at0: t, dur: shoalHomeS(s, from, clock) };
  }
  // One at a time: greeting another sends the first home, quietly.
  function dropFollower(key, clock, t) {
    if (!followKey || followKey === key) return;
    const st = local.get(followKey), s = shoals.find((q2) => q2.key === followKey);
    if (st && st.follow) { if (s) sendHome(st, s, st.follow, clock, t); else st.follow = null; }
    followKey = null;
  }

  return {
    group,
    /**
     * Each frame. t: this phone's clock (s); clock: the shared clock (s); me: { x, y, z, speed, target (a shoal key a
     * trip is heading to, or null), swimming }. Returns what happened: [{ s, what: "scattered" | "following" | "bubble" |
     * "tired" | "home" | "lost" | "shore" }] (the last four: a follower swims home), and for river fish { s, what: "leap" |
     * "splash" (out of the water and back in), x, y, z, here (a leap just for you) } and { s, what: "called" } (you've
     * kept still by a river long enough: one is about to leap beside you).
     */
    update(t, clock, me) {
      if (!centre || Math.hypot(me.x - centre.x, me.z - centre.z) > REGROW_M) settle(me.x, me.z, clock);
      else if (riverAt && Math.abs(runAt(riverAt, clock) - runNow) > 0.08) settleRiver(riverAt, clock); // the run comes and goes with the days
      kelpUniforms.uKelpT.value = clock % 10000;
      kelpUniforms.uKelpMe.value.set(me.x, me.y, me.z);
      coralUniforms.uCoralT.value = clock % 10000;
      // A brushed coral glows, and fades over three seconds.
      for (const [key, at0] of glowing) {
        const c = corals.find((x) => x.key === key), age = t - at0;
        if (!c || age > 3) { if (c) { C[c.form].glow.setX(c.i, 0); C[c.form].glow.needsUpdate = true; } glowing.delete(key); continue; }
        C[c.form].glow.setX(c.i, Math.sin(Math.PI * Math.min(1, age / 3)) * (age < 0.3 ? age / 0.3 : 1));
        C[c.form].glow.needsUpdate = true;
      }
      const events = [];
      // Reef fish over their coral heads, ducking in when you come close, out again when you keep still.
      const dt = lastMe ? Math.min(0.25, Math.max(0, t - lastMe.t)) : 0;
      still = me.speed < 0.6 ? still + dt : 0;
      lastMe = { t };
      const myR = me.r ?? 1.6;
      for (const h of homes) {
        const { c, rf, i0 } = h, d = Math.hypot(c.x - me.x, c.floor + c.size * 0.6 - me.y, c.z - me.z);
        if (h.defends) { // Damselfish (12-11): they don't hide or take to you; they nip you off their patch.
          const df0 = defending.get(c.key);
          let df = null;
          if (df0 || Math.hypot(c.x - me.x, c.z - me.z) < c.size + 12) {
            df = defendStep(df0, dt, c, { x: me.x, y: me.y, z: me.z, r: myR, swimming: me.swimming }, me.speed);
            if (df.what) events.push({ coral: c, rf, what: df.what });
            if (df.on || df.k > 0 || df.linger > 0) defending.set(c.key, df); else { defending.delete(c.key); nipped.delete(c.key); }
          }
          const dk = df ? df.k : 0, beats = nipped.get(c.key) ?? [];
          for (let k = 0; k < rf.n; k++) {
            const f = defendFishAt(reefFishAt(c, rf, k, clock, 0), c, rf, k, clock, dk, me);
            if (f.bite && beats[k] !== f.beat) { beats[k] = f.beat; nipped.set(c.key, beats); events.push({ coral: c, rf, what: "bite", x: f.x, y: f.y, z: f.z }); }
            e.set(0, f.yaw, 0);
            q.setFromEuler(e);
            R.m.setMatrixAt(i0 + k, m4.compose(p3.set(f.x, f.y, f.z), q, sc.setScalar(rf.size * f.scale)));
            R.wag.setX(i0 + k, f.wag);
          }
          continue;
        }
        const was = hidden.get(c.key) ?? 0;
        // Trailing you (12-10): once they've come out to you, they come along a little way off their coral.
        const tr0 = trailing.get(c.key);
        let tr = null;
        if (tr0 || (d < REEF_FISH.hideR + c.size + myR && was === 0)) {
          tr = trailStep(tr0, dt, c, { x: me.x, y: me.y, z: me.z, r: myR, swimming: me.swimming }, still, me.speed, was, t);
          if (tr.what) events.push({ coral: c, rf, what: tr.what });
          if (tr.on || tr.k > 0 || t < tr.rest) trailing.set(c.key, tr); else trailing.delete(c.key);
        }
        const now = tr && tr.on ? 0 : d > 60 && was === 0 ? 0 : hideStep(was, dt, d, c.size, still);
        if (now > 0) hidden.set(c.key, now); else hidden.delete(c.key);
        if (was === 0 && now > 0 && !hidLogged.has(c.key)) { hidLogged.add(c.key); events.push({ coral: c, rf, what: "hid" }); }
        const tk = tr ? tr.k : 0;
        for (let k = 0; k < rf.n; k++) {
          const f = trailFishAt(reefFishAt(c, rf, k, clock, now), c, rf, k, clock, tk, me);
          e.set(0, f.yaw, 0);
          q.setFromEuler(e);
          R.m.setMatrixAt(i0 + k, m4.compose(p3.set(f.x, f.y, f.z), q, sc.setScalar(rf.size * f.scale)));
          R.wag.setX(i0 + k, f.wag);
        }
      }
      // Anemones: their fish at home, or out round you when visited; the tentacles curl in and open again.
      for (const a of anemones) {
        const v0 = visited.get(a.key), visit = v0 === undefined ? null : visitAt(t - v0);
        if (v0 !== undefined && visit === null) visited.delete(a.key);
        const close = visit === null ? 0 : Math.sin(Math.PI * Math.min(1, visit * 1.3));
        if (A.close.getX(a.j) !== close) { A.close.setX(a.j, close); A.close.needsUpdate = true; }
        for (let k = 0; k < ANEMONE.fish; k++) {
          const f = anemoneFishAt(a, k, clock, visit ?? 0, me);
          e.set(0, f.yaw, 0);
          q.setFromEuler(e);
          R.m.setMatrixAt(a.i0 + k, m4.compose(p3.set(f.x, f.y, f.z), q, sc.setScalar(ANEMONE.fishSize)));
          R.wag.setX(a.i0 + k, f.wag);
        }
      }
      // Cleaning stations: their cleaners dance over the coral, and come out to pick you over if you keep still beside it.
      for (const h of stations) {
        const { c, cl, i0 } = h, d = Math.hypot(c.x - me.x, c.floor + c.size * 0.6 - me.y, c.z - me.z);
        const was = cleaning.get(c.key);
        if (me.swimming && d < CLEANER.seen + myR && !stationSeen.has(c.key)) { stationSeen.add(c.key); events.push({ coral: c, cl, what: "station" }); }
        let come = 0;
        if (was || (me.swimming && d < CLEANER.reach + myR)) {
          const st = cleanStep(was, dt, me.swimming ? d : Infinity, myR, still, t);
          if (st.what) events.push({ coral: c, cl, what: st.what });
          if (st.come > 0 || st.picked > 0 || t < st.rest) cleaning.set(c.key, st); else cleaning.delete(c.key);
          come = st.come;
        }
        for (let k = 0; k < cl.n; k++) {
          const f = cleanerAt(c, cl, k, clock, come, { x: me.x, y: me.y, z: me.z, r: myR });
          e.set(0, f.yaw, 0);
          q.setFromEuler(e);
          R.m.setMatrixAt(i0 + k, m4.compose(p3.set(f.x, f.y, f.z), q, sc.setScalar(cl.size)));
          R.wag.setX(i0 + k, f.wag);
        }
      }
      R.m.instanceMatrix.needsUpdate = R.wag.needsUpdate = true;
      if (followKey && !shoals.some((x) => x.key === followKey)) { const st = local.get(followKey); if (st) st.follow = null; followKey = null; } // out of the world's reach
      for (const s of shoals) {
        let st = local.get(s.key), at = null;
        if (st && st.then && swirlAt(t - st.swirlAt) === null) { // the swirl's over: it falls in behind you
          st.then = false;
          if (me.swimming) {
            dropFollower(s.key, clock, t);
            st.follow = shoalFollowStart(s, shoalAt(s, clock), t);
            st.home = null;
            followKey = s.key;
            events.push({ s, what: "following" });
          }
        }
        if (st && st.follow) {
          const step = shoalFollowStep(s, st.follow, me, floorOf(s), dt, t);
          if (step.bubble) events.push({ s, what: "bubble" });
          if (step.done) {
            sendHome(st, s, step.at, clock, t);
            if (followKey === s.key) followKey = null;
            events.push({ s, what: step.done });
          } else at = step.at;
        }
        if (!at && st && st.home) {
          at = shoalHomeAt(s, st.home.from, t - st.home.at0, st.home.dur, clock);
          if (!at) st.home = null;
        }
        const mid = at ?? shoalAt(s, clock);
        const near = Math.hypot(mid.x - me.x, mid.y - me.y, mid.z - me.z) < 8 + s.size * 3;
        if (near && !(st && st.follow) && me.speed > RUSH && me.target !== s.key && !(st && (t - st.burstAt < BURST_S || swirlAt(t - st.swirlAt) !== null))) {
          if (!st) { st = { burstAt: -99, swirlAt: -99 }; local.set(s.key, st); }
          st.burstAt = t;
          events.push({ s, what: "scattered" });
        }
        const burst = st ? burstAt(t - st.burstAt) : 0, swirl = st ? swirlAt(t - st.swirlAt) ?? 0 : 0;
        for (let k = 0; k < s.n; k++) {
          const f = fishAt(s, k, clock, burst, swirl, me, at);
          const floor = s.lake ? s.floor : terrain.heightAt(f.x, f.z);
          e.set(-f.pitch, f.yaw, 0);
          q.setFromEuler(e);
          p3.set(f.x, Math.max(f.y, floor + s.size * 0.4), f.z);
          F.m.setMatrixAt(s.i0 + k, m4.compose(p3, q, sc.setScalar(s.size)));
          F.wag.setX(s.i0 + k, f.wag);
        }
        s.now = { x: mid.x, y: mid.y, z: mid.z, following: !!(st && st.follow) };
      }
      F.m.instanceMatrix.needsUpdate = F.wag.needsUpdate = true;
      // River fish leap on the shared clock; keep still by a river a while and one leaps close beside you.
      const by = river(me.x, me.z, 12);
      stillBy = by && !lake(me.x, me.z) && me.speed < 0.6 ? stillBy + dt : 0;
      if (here && clock > -here.off + here.air + RIVER_FISH.ring) here = null;
      if (stillBy >= RIVER_FISH.still && t >= restUntil && !here) {
        let best = null, bd = 90;
        for (const h of leapers) { const d = Math.hypot(h.x - me.x, h.z - me.z); if (d < bd && (!by.name || h.river === by.name)) { best = h; bd = d; } }
        if (best) {
          // Just inside the water, a few metres downstream of you (or ahead, if you're in it), clear of the bank.
          const half = by.width / 2, keep = Math.max(0, half - RIVER_FISH.edge - best.len / 2);
          const across = Math.max(-keep, Math.min(keep, by.across)), fl = by.flow ?? { x: by.nz, z: -by.nx };
          const px = by.cx + by.nx * across + fl.x * 6, pz = by.cz + by.nz * across + fl.z * 6, r2 = river(px, pz, 0);
          if (r2) {
            here = leapHere(best, px, pz, r2.top, clock + 0.4);
            if (r2.flow) here.yaw = Math.atan2(r2.flow.x, r2.flow.z);
            restUntil = t + RIVER_FISH.rest;
            events.push({ s: here, what: "called" });
          }
        }
        stillBy = 0;
      }
      let w = 0, g = 0;
      for (const h of here ? [...leapers, here] : leapers) {
        const f = leapAt(h, clock), was = airborne.has(h.key);
        if (f && !was) { airborne.add(h.key); events.push({ s: h, what: "leap", x: f.x, y: h.top, z: f.z, here: !!h.here }); }
        if (!f && was) { airborne.delete(h.key); const r = ringsAt(h, clock)[1]; if (r) events.push({ s: h, what: "splash", x: r.x, y: h.top, z: r.z, here: !!h.here }); }
        if (f) {
          e.set(-f.pitch, f.yaw, 0);
          q.setFromEuler(e);
          W.m.setMatrixAt(w, m4.compose(p3.set(f.x, f.y, f.z), q, sc.setScalar(h.size)));
          W.colA.setXYZ(w, ...col.setHSL(h.body[0], h.body[1], Math.min(0.92, h.body[2] + 0.18 * Math.sin(Math.PI * f.u))).toArray()); // a flash of light off its flank at the top
          W.colB.setXYZ(w, ...col.setHSL(...h.accent).toArray());
          W.wag.setX(w++, f.wag);
        }
        for (const r of ringsAt(h, clock)) {
          const u = r.age / RIVER_FISH.ring;
          Q.setMatrixAt(g, m4.compose(p3.set(r.x, r.top + 0.06, r.z), q.identity(), sc.setScalar((0.5 + 3.4 * Math.sqrt(u)) * h.size * 0.6)));
          Q.setColorAt(g++, col.setRGB(1, 1, 1).multiplyScalar(0.85 * (1 - u) ** 1.5));
        }
      }
      W.m.count = w;
      Q.count = g;
      W.m.instanceMatrix.needsUpdate = W.colA.needsUpdate = W.colB.needsUpdate = W.wag.needsUpdate = Q.instanceMatrix.needsUpdate = true;
      if (Q.instanceColor) Q.instanceColor.needsUpdate = true;
      return events;
    },
    /** Shoals whose middle is within r of (x, y, z): [{ key, name, x, y, z, size }]. Not the one following you: it's beside
     * you, not something to swim up to. */
    near(x, y, z, r) {
      const out = [];
      for (const s of shoals) if (s.now && !s.now.following && Math.hypot(s.now.x - x, s.now.y - y, s.now.z - z) < r) out.push({ key: s.key, name: s.name, x: s.now.x, y: s.now.y, z: s.now.z, size: s.size, lake: s.lake, top: s.top });
      return out;
    },
    /** All of them, for a tap to find one. */
    all() { return this.near(0, 0, 0, Infinity); },
    /** Touched gently: it swirls round you and, if you're swimming, then follows you a little way. Returns it (with
     * following: whether it will), or null if it's gone. */
    touch(key, t, swimming = false) {
      const s = shoals.find((q2) => q2.key === key);
      if (!s || !s.now) return null;
      let st = local.get(key);
      if (!st) { st = { burstAt: -99, swirlAt: -99 }; local.set(key, st); }
      if (st.home) return { key, name: s.name, x: s.now.x, y: s.now.y, z: s.now.z, size: s.size, following: false }; // on its way home: a greeting, no more
      st.swirlAt = t;
      st.burstAt = -99;
      st.then = swimming;
      return { key, name: s.name, x: s.now.x, y: s.now.y, z: s.now.z, size: s.size, following: swimming };
    },
    /** The shoal following you now: { key, name, x, y, z, n } or null. */
    get follower() {
      const s = followKey && shoals.find((q2) => q2.key === followKey);
      return s && s.now && s.now.following ? { key: s.key, name: s.name, x: s.now.x, y: s.now.y, z: s.now.z, n: s.n } : null;
    },
    /** Coral within r of (x, y, z): [{ key, name, form, x, y, z, size }]. */
    corals(x, y, z, r) {
      const out = [];
      for (const c of corals) { const cy = c.floor + c.size * 0.4; if (Math.hypot(c.x - x, cy - y, c.z - z) < r) out.push({ key: c.key, name: c.name, form: c.form, x: c.x, y: cy, z: c.z, size: c.size, seed: c.seed }); }
      return out;
    },
    /** Brushed gently: it glows. Returns it, or null. */
    touchCoral(key, t) {
      const c = corals.find((x) => x.key === key);
      if (!c) return null;
      glowing.set(key, t);
      return { key, name: c.name, x: c.x, y: c.floor + c.size * 0.4, z: c.z, seed: c.seed };
    },
    /** Anemones within r of (x, y, z): [{ key, name, x, y, z, size, seed }]. */
    anemones(x, y, z, r) {
      const out = [];
      for (const a of anemones) { const ay = a.floor + a.size * 0.5; if (Math.hypot(a.x - x, ay - y, a.z - z) < r) out.push({ key: a.key, name: "anemone", x: a.x, y: ay, z: a.z, size: a.size, seed: a.seed }); }
      return out;
    },
    /** Visited: its fish come out round you. Returns it, or null. */
    visitAnemone(key, t) {
      const a = anemones.find((x) => x.key === key);
      if (!a) return null;
      visited.set(key, t);
      return { key, x: a.x, y: a.floor + a.size * 0.5, z: a.z, seed: a.seed };
    },
    /** Cleaning stations within r of (x, y, z), with how they're getting on with you (t: this phone's clock), for checks:
     * [{ key, name, x, y, z, n, come, picked, resting, fish: [{ x, y, z }] }]. */
    stations(x, y, z, r, t = 0) {
      const out = [];
      for (const { c, cl, i0 } of stations) {
        const cy = c.floor + c.size * 0.6;
        if (Math.hypot(c.x - x, cy - y, c.z - z) >= r) continue;
        const st = cleaning.get(c.key), fish = [];
        for (let k = 0; k < cl.n; k++) { R.m.getMatrixAt(i0 + k, m4); p3.setFromMatrixPosition(m4); fish.push({ x: p3.x, y: p3.y, z: p3.z }); }
        out.push({ key: c.key, name: c.name, x: c.x, y: cy, z: c.z, n: cl.n, come: st?.come ?? 0, picked: st?.picked ?? 0, resting: !!st && t < st.rest, fish });
      }
      return out;
    },
    /** River fish within r of (x, z), for checks: [{ key, name, river, x, z, top, d, next (s to its next leap), up }]. */
    riverFish(x, z, r, clock) {
      const out = [];
      for (const h of here ? [...leapers, here] : leapers) {
        const d = Math.hypot(h.x - x, h.z - z);
        if (d < r) out.push({ key: h.key, name: h.name, river: h.river, x: h.x, z: h.z, top: h.top, d: Math.round(d), next: Math.round((leapTimes(h, clock).next - clock) * 10) / 10, up: !!leapAt(h, clock), here: !!h.here, run: !!h.run });
      }
      return out.sort((a, b) => a.d - b.d);
    },
    /** Coral heads with fish of their own within r of (x, y, z), for checks: [{ key, coral, name, n, x, y, z, hide, trail
     * (0..1), on, fish: [{ x, y, z }] }]. */
    reefHomes(x, y, z, r) {
      const out = [];
      for (const h of homes) {
        const { c, rf, i0 } = h, cy = c.floor + c.size * 0.6;
        if (Math.hypot(c.x - x, cy - y, c.z - z) >= r) continue;
        const tr = trailing.get(c.key), fish = [];
        for (let k = 0; k < rf.n; k++) { R.m.getMatrixAt(i0 + k, m4); p3.setFromMatrixPosition(m4); fish.push({ x: p3.x, y: p3.y, z: p3.z }); }
        out.push({ key: c.key, coral: c.name, name: rf.name, n: rf.n, x: c.x, y: cy, z: c.z, size: c.size, hide: hidden.get(c.key) ?? 0, trail: tr?.k ?? 0, on: !!tr?.on, defends: !!h.defends, defend: defending.get(c.key)?.k ?? 0, nipping: !!defending.get(c.key)?.on, fish });
      }
      return out;
    },
    /** How hidden a coral head's fish are (0..1), for checks. */
    hiddenAt(key) { return hidden.get(key) ?? 0; },
    get counts() { return { shoals: shoals.length, lakeShoals: shoals.filter((s) => s.lake).length, fish: F.m.count, kelp: kelp.length, coral: corals.length, reefFish: R.m.count - anemones.length * ANEMONE.fish - stations.reduce((n, h) => n + h.cl.n, 0), anemones: anemones.length, stations: stations.length, cleaning: [...cleaning.values()].filter((s) => s.come > 0).length, hiding: hidden.size, trailing: [...trailing.values()].filter((v) => v.on).length, defending: [...defending.values()].filter((v) => v.on).length, following: followKey, riverFish: leapers.length, salmon: leapers.filter((h) => h.run).length, run: Math.round(runNow * 100) / 100, leaping: W.m.count }; },
  };
}

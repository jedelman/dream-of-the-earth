// The public buildings page (Jason, 12-15: "create a page (html/js) of public buildings"). It finds every record on a
// public site through the backlink index (atproto.js discoverPublicBuilds), works out what stands (builds.js), regrows
// each building from its moves in street-smarts' engine (plan.js), and draws it with the game's own mesher
// (buildings.js). Nothing is stored: reload and it's read again. #<site key> opens the page at one building.
import * as THREE from "three";
import { discoverPublicBuilds } from "./atproto.js";
import { whatStands, chainKeys, SITE, isMod } from "./builds.js";
import { planner, M_PER_DEG } from "./plan.js";
import { siteTriangles, geometryOf, hullObject, turnHull, growthTriangles, riseEase } from "./buildings.js";
import { hullWords } from "./modulators.js";

const $ = (id) => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v != null && v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DAY = 86400;

let found = null, sites = [], P = null, current = null, showSketch = true;
let heavens = 0, spinning = false; // days from now that the Hulls of the Heavens are turned to; a year a minute when spinning
let growing = null; // watching a building grow: { s, k (the step shown), from (when it began, ms), frame (the finished view) }
const STEP_MS = 1150, RISE_MS = 800;
const skyTime = () => Date.now() / 1000 + heavens * DAY;
const touched = new Map(); // site key -> when anyone last made or tended something there (seconds)

// ---- Words ----
const deg = (v, pos, neg) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;
const centre = (root) => {
  const lat = root.latE6 / 1e6 + root.side / 2 / M_PER_DEG;
  const lon = root.lonE6 / 1e6 + root.side / 2 / (M_PER_DEG * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return { lat, lon };
};
const whereOf = (root) => { const c = centre(root); return `${deg(c.lat, "N", "S")}, ${deg(c.lon, "E", "W")}`; };
const handle = (did) => found.names.get(did);
const who = (did) => {
  const n = handle(did);
  return n ? h("a", { href: `https://bsky.app/profile/${n}`, target: "_blank", rel: "noopener" }, `@${n}`) : "someone";
};
const whoText = (did) => (handle(did) ? `@${handle(did)}` : "someone");
const list = (dids) => dids.flatMap((d, i) => (i ? [", ", who(d)] : [who(d)]));
const ago = (s) => { const d = Math.floor((Date.now() / 1000 - s) / DAY); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };
const titleOf = (op) => (op === SITE ? "Staked the site" : P?.info(op)?.title ?? op);
const kind = (s) => (s.built.length > 1 ? "A building" : s.built.length ? "A building site" : "A staked site");
const patterns = (s) => s.built.filter((e) => e.op !== SITE && !isMod(e.op)).length;
const weird = (s) => s.built.filter((e) => isMod(e.op)).length;
const headline = (s) => `${kind(s)}${patterns(s) ? ` · ${patterns(s)} pattern${patterns(s) === 1 ? "" : "s"}` : ""}${weird(s) ? ` · ${weird(s)} impossible thing${weird(s) === 1 ? "" : "s"}` : ""}`;

// ---- Drawing ----
const COLORS = { ground: 0x4f6b37, lot: 0x6f6a4e };
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false, emissive: new THREE.Color(0.16, 0.12, 0.3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const crystalMat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.74, depthWrite: false, shininess: 140, specular: new THREE.Color(1, 1, 1), emissive: new THREE.Color(0.2, 0.13, 0.36) });
const edgeMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
const ghostEdgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.8, 0.76, 1), transparent: true, opacity: 0.5, depthWrite: false });
const SHARED = new Set([solidMat, ghostMat, crystalMat, edgeMat, ghostEdgeMat]);

/** The stage a site stands on: sky light, a sun that casts shadows, the ground and the lot. */
function stageFor(s) {
  const scene = new THREE.Scene(), side = s.root.side;
  scene.add(new THREE.HemisphereLight(0xdcd6ff, 0x4a3b2a, 1.35));
  const sun = new THREE.DirectionalLight(0xfff0d6, 1.6);
  sun.position.set(side * 0.3, side * 1.2, side * (s.root.latE6 < 0 ? -0.8 : 0.8)); // from the equator's side
  sun.target.position.set(side / 2, 0, -side / 2);
  // Shadows: what shows a floating building is floating.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -side * 1.3, right: side * 1.3, top: side * 1.3, bottom: -side * 1.3, near: 1, far: side * 5 });
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = side / 120; // flat ribbons a hand above the ground otherwise stripe with their own shadow
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(side * 1.15, 48), new THREE.MeshLambertMaterial({ color: COLORS.ground }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(side / 2, -0.2, -side / 2);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(side, side), new THREE.MeshLambertMaterial({ color: COLORS.lot }));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(side / 2, -0.1, -side / 2);
  ground.receiveShadow = true;
  lot.receiveShadow = true;
  scene.add(ground, lot);
  return scene;
}
/** Triangles as a mesh on parent (lifted down by `lift`, for a riser anchored at the ground), growing box. */
function addTris(parent, tris, mat, order, box, lift = 0) {
  if (!tris?.pos.length) return null;
  const geo = geometryOf(tris);
  if (lift) geo.translate(0, -lift, 0);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = order;
  m.castShadow = mat !== ghostMat;
  m.receiveShadow = mat === solidMat;
  parent.add(m);
  if (box) { geo.computeBoundingBox(); box.union(geo.boundingBox.clone().translate(new THREE.Vector3(0, lift, 0))); }
  return m;
}
/** Hulls of the Heavens on parent, turned to the sky at t (centres lifted down by `lift`), growing box. */
function addHulls(parent, list, t, mat, lm, box, hulls, lift = 0) {
  for (const a0 of list) {
    const a = lift ? { ...a0, centre: [a0.centre[0], a0.centre[1] - lift, a0.centre[2]] } : a0;
    const m = hullObject(a, t, mat, lm);
    m.castShadow = mat === crystalMat;
    parent.add(m);
    hulls.push(m);
    const r = a0.size / 2 + 1;
    if (box) box.union(new THREE.Box3(new THREE.Vector3(a0.centre[0] - r, a0.centre[1] - r, a0.centre[2] - r), new THREE.Vector3(a0.centre[0] + r, a0.centre[1] + r, a0.centre[2] + r)));
  }
}
const isAloft = (mods) => mods.some((m) => m.op === "m_levitate" || m.op === "m_hang");

/**
 * A scene for one site: ground, what stands, and (if asked) the newest sketch as a ghost, with any Hulls of the
 * Heavens turned to the sky at time t. Returns { scene, centre, radius, hulls, tilt }.
 */
function sceneFor(s, withSketch, t = skyTime()) {
  const builtKeys = s.built.map((e) => e.key);
  const built = s.built.length ? P.grow(s.built, builtKeys) : null;
  const sk = withSketch ? s.sketches[0] : null;
  const over = sk ? P.grow(sk.chain, sk.keys) : null;
  const { solid, ghost, crystal, astral, ghostAstral } = siteTriangles({ root: s.root, stands: built?.plan ?? null, sketch: over?.plan ?? null, standsMods: built?.mods ?? [], sketchMods: over?.mods ?? [] }, () => 0);
  const scene = stageFor(s), side = s.root.side, hulls = [];
  const box = new THREE.Box3(new THREE.Vector3(0, 0, -side), new THREE.Vector3(side, 6, 0));
  addTris(scene, solid, solidMat, 0, box);
  addTris(scene, crystal, crystalMat, 3, box);
  addTris(scene, ghost, ghostMat, 4, box);
  addHulls(scene, astral, t, crystalMat, edgeMat, box, hulls);
  addHulls(scene, ghostAstral, t, ghostMat, ghostEdgeMat, box, hulls);
  const c = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  // Look from lower down at a building that floats or hangs, so the air under it shows.
  return { scene, centre: c, radius, hulls, tilt: isAloft([...(built?.mods ?? []), ...(over?.mods ?? [])]) ? 0.3 : 0.62 };
}

/**
 * Step k of watching a building grow (k = 0: the site staked): what stood after step k - 1, still, and what step k
 * made, rising. Framed like the finished building (frame: its view), so the camera holds still. Returns a view with
 * `riser`, the group to scale up from the ground.
 */
function growFor(s, k, frame, t = skyTime()) {
  const keys = s.built.map((e) => e.key);
  const after = P.grow(s.built.slice(0, k + 1), keys.slice(0, k + 1));
  const before = k ? P.grow(s.built.slice(0, k), keys.slice(0, k)) : null;
  const g = growthTriangles(s.root, before && { plan: before.plan, mods: before.mods }, { plan: after.plan, mods: after.mods }, () => 0);
  const scene = stageFor(s), hulls = [], riser = new THREE.Group(), grower = new THREE.Group();
  riser.position.y = g.floor;
  riser.scale.y = 0.001;
  grower.position.y = g.floor;
  grower.scale.y = g.grow.from;
  addTris(scene, g.base.solid, solidMat, 0);
  addTris(scene, g.base.crystal, crystalMat, 3);
  addHulls(scene, g.base.astral, t, crystalMat, edgeMat, null, hulls);
  addTris(riser, g.rise.solid, solidMat, 0, null, g.floor);
  addTris(riser, g.rise.crystal, crystalMat, 3, null, g.floor);
  addHulls(riser, g.rise.astral, t, crystalMat, edgeMat, null, hulls, g.floor);
  addTris(grower, g.grow.solid, solidMat, 0, null, g.floor);
  addTris(grower, g.grow.crystal, crystalMat, 3, null, g.floor);
  scene.add(riser, grower);
  return { scene, centre: frame.centre, radius: frame.radius, tilt: frame.tilt, hulls, riser, grower, growFrom: g.grow.from };
}
/** Turn a scene's Hulls of the Heavens to the sky at time t. */
function turnHulls(v, t) {
  for (const m of v.hulls) turnHull(m, t);
}
function dispose(scene) {
  scene.traverse((o) => { if (o.isMesh || o.isLineSegments) { o.geometry.dispose(); if (!SHARED.has(o.material)) o.material.dispose(); } });
}
function aim(camera, view, angle) {
  const dist = (view.radius / Math.sin((camera.fov * Math.PI) / 360)) * 0.92;
  const tilt = view.tilt ?? 0.62; // radians above the horizon
  camera.position.set(view.centre.x + dist * Math.cos(tilt) * Math.sin(angle), view.centre.y + dist * Math.sin(tilt), view.centre.z + dist * Math.cos(tilt) * Math.cos(angle));
  camera.near = Math.max(0.5, dist / 50); camera.far = dist * 6;
  camera.updateProjectionMatrix();
  camera.lookAt(view.centre.x, view.centre.y * 0.6, view.centre.z);
}

// The live view: one renderer, the chosen building turning slowly; drag to turn it yourself.
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(32, 4 / 3, 1, 4000);
let view = null, angle = 0.7, dragging = null, last = performance.now();
function resize() {
  const r = canvas.getBoundingClientRect();
  if (!r.width) return;
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
}
new ResizeObserver(resize).observe(canvas);
canvas.addEventListener("pointerdown", (e) => { dragging = { x: e.clientX, a: angle }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (dragging) angle = dragging.a - (e.clientX - dragging.x) * 0.01; });
canvas.addEventListener("pointerup", () => { dragging = null; });
canvas.addEventListener("pointercancel", () => { dragging = null; });
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (view && !dragging && !still && !document.hidden) angle += dt * 0.12;
  if (view && spinning && !document.hidden) {
    heavens += (dt * 365) / 60;
    if (heavens > 365) heavens -= 730;
    turnHulls(view, skyTime());
    sayWhen();
  }
  if (view && !still) for (const m of view.hulls) m.position.y = m.userData.hull.centre[1] + Math.sin(t / 1000 * 0.6 + (m.userData.hull.seed % 100)) * 0.8;
  if (growing && view?.riser) {
    const f = still ? 1 : riseEase((t - growing.from) / RISE_MS);
    view.riser.scale.y = Math.max(0.001, f);
    view.grower.scale.y = view.growFrom + (1 - view.growFrom) * f;
    if (t - growing.from > (still ? STEP_MS * 1.6 : STEP_MS)) {
      if (growing.k + 1 >= growing.s.built.length) stopGrowing();
      else showStep(growing.k + 1, t);
    }
  }
  if (view) { aim(camera, view, angle); renderer.render(view.scene, camera); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Watching it grow: the building's moves replayed from the staking up, each one's new parts rising from the ground,
// with its name and who made it, and a soft note for each (a different one for an impossible thing).
let audio = null;
function pluck(k, weird) {
  if (!audio) return;
  try {
    const scale = [0, 2, 4, 7, 9], n = Math.min(36, scale[k % 5] + 12 * Math.floor(k / 5)), at = audio.currentTime;
    for (const [mult, type] of weird ? [[1, "sine"], [1.5, "sine"], [2.01, "sine"]] : [[1, "triangle"]]) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type;
      o.frequency.value = 196 * 2 ** (n / 12) * mult;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(weird ? 0.025 : 0.05, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + (weird ? 1.1 : 0.55));
      o.connect(g).connect(audio.destination);
      o.start(at);
      o.stop(at + 1.2);
    }
  } catch { /* no sound is fine */ }
}
function showStep(k, t = performance.now()) {
  const s = growing.s, e = s.built[k];
  if (view) dispose(view.scene);
  view = growFor(s, k, growing.frame);
  growing.k = k;
  growing.from = t;
  const cap = $("stepcap");
  cap.hidden = false;
  cap.replaceChildren(h("span", { class: "n" }, `${k + 1} of ${s.built.length}`), " ", h("span", { class: "t" }, titleOf(e.op)),
    h("span", { class: "w" }, k ? `by ${whoText(e.did)}` : `${e.side} m across, by ${whoText(e.did)}`));
  for (const [i, li] of [...$("stands").children].entries()) li.classList.toggle("now", i === k);
  const li = $("stands").children[k], list = $("stands");
  if (li) list.scrollTop = li.offsetTop - list.offsetTop - list.clientHeight / 3;
  pluck(k, isMod(e.op));
}
function startGrowing() {
  if (!current || current.built.length < 2) return;
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { audio = null; }
  spinning = false;
  showSketch = false;
  paint(); // the finished building, for its framing
  growing = { s: current, k: 0, from: 0, frame: { centre: view.centre, radius: view.radius, tilt: view.tilt } };
  $("grow").textContent = "■ Stop";
  showStep(0);
}
function stopGrowing() {
  if (!growing) return;
  growing = null;
  $("stepcap").hidden = true;
  $("grow").textContent = "▶ Watch it grow";
  paint();
}

// Thumbnails: a second, small renderer whose pictures become images.
let thumbs = null;
function thumbnail(s) {
  thumbs ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  thumbs.shadowMap.enabled = true;
  thumbs.setPixelRatio(1);
  thumbs.setSize(360, 240, false);
  thumbs.setClearColor(0x1d1538, 1);
  const v = sceneFor(s, !s.built.length), cam = new THREE.PerspectiveCamera(32, 1.5, 1, 4000);
  aim(cam, v, 0.7);
  thumbs.render(v.scene, cam);
  const url = thumbs.domElement.toDataURL("image/jpeg", 0.86);
  dispose(v.scene);
  return url;
}

// ---- The page ----
const lastTouched = (s) => touched.get(s.root.key) ?? 0;
function makers(s) {
  const out = new Set();
  for (const e of s.built) out.add(e.did);
  for (const x of s.sketches) for (const e of x.chain) out.add(e.did);
  return [...out];
}

function select(s, { scroll = false } = {}) {
  if (growing) { growing = null; $("stepcap").hidden = true; $("grow").textContent = "▶ Watch it grow"; }
  current = s;
  showSketch = !s.built.length; // what stands first; a sketch on its own when nothing stands yet
  history.replaceState(null, "", `#${s.root.key}`);
  for (const b of document.querySelectorAll(".card")) b.setAttribute("aria-current", String(b.dataset.key === s.root.key));
  $("focus").hidden = false;
  resize();
  paint();
  if (scroll) $("focus").scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
}

function paint() {
  const s = current;
  if (view) dispose(view.scene);
  view = sceneFor(s, showSketch);
  const c = centre(s.root), ppl = makers(s);
  $("ftitle").textContent = headline(s);
  $("fmeta").replaceChildren(`${whereOf(s.root)} · ${s.root.side} m across · staked by `, who(s.root.did),
    ` · ${ppl.length} ${ppl.length === 1 ? "maker" : "makers"} · last tended ${ago(lastTouched(s))}`);
  canvas.setAttribute("aria-label", `${headline(s)}, at ${whereOf(s.root)}, turning slowly${showSketch && s.sketches.length ? ", with a sketch over it in lavender" : ""}`);
  $("visit").href = `/?lat=${c.lat.toFixed(5)}&lon=${c.lon.toFixed(5)}&alt=60`;
  $("grow").hidden = s.built.length < 2;
  for (const li of $("stands").children) li.classList.remove("now");
  const g = $("ghost");
  g.hidden = !s.sketches.length || !s.built.length;
  g.textContent = showSketch ? "Only what stands" : "Show the sketch";
  const grown = s.built.length ? P.grow(s.built, s.built.map((e) => e.key)) : null;
  $("stands").replaceChildren(...(s.built.length ? s.built.map((e, i) => h("li", {},
    h("span", { class: "n" }, i ? `${i}.` : "·"),
    linkedTitle(e.op),
    h("span", { class: "w" }, ...(i ? ["by ", who(e.did), " · ratified by ", ...list(e.ratifiedBy)] : [`${e.side} m across, by `, who(e.did), " · ratified by ", ...list(e.ratifiedBy)]),
      grown?.steps[i]?.ok === false ? " · had nothing to work on" : ""))) : [h("li", {}, "Nothing yet: nobody but its maker has ratified the site.")]));
  $("sketchesH").hidden = !s.sketches.length;
  $("sketches").replaceChildren(...s.sketches.map((x) => {
    const what = x.ghosts.map((e) => titleOf(e.op));
    return h("li", { class: "sketch" },
      h("span", { class: "t" }, what.at(-1)),
      h("span", { class: "w" }, "sketched by ", who(x.did), what.length > 1 ? ` · on top of ${what.slice(0, -1).join(", ")}` : "", ` · ${ago(x.since)}`));
  }));
  $("msg").textContent = "";
  // The Hulls of the Heavens: what each is, and a dial to turn the sky that turns them.
  const hulls = view.hulls.map((m) => m.userData.hull);
  $("heavens").hidden = !hulls.length;
  $("hullwords").replaceChildren(...hulls.map((a) => h("span", { class: "hw" }, hullWords(a.seed, skyTime()))));
  sayWhen();
}
function sayWhen() {
  const d = Math.round(heavens);
  $("when").value = String(d);
  $("whenText").textContent = d === 0 ? "The sky now." : `The sky on ${new Date(skyTime() * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.`;
  $("spin").textContent = spinning ? "❚❚ Stop" : "▶ A year in a minute";
}
function linkedTitle(op) {
  const src = op === SITE ? null : P.info(op)?.source;
  return src?.url ? h("a", { class: "t", href: src.url, target: "_blank", rel: "noopener" }, titleOf(op)) : h("span", { class: "t" }, titleOf(op));
}

$("ghost").addEventListener("click", () => { if (growing) { growing = null; $("stepcap").hidden = true; $("grow").textContent = "▶ Watch it grow"; } showSketch = !showSketch; paint(); });
$("grow").addEventListener("click", () => (growing ? stopGrowing() : startGrowing()));
$("when").addEventListener("input", () => {
  heavens = Number($("when").value);
  spinning = false;
  if (view) { turnHulls(view, skyTime()); $("hullwords").replaceChildren(...view.hulls.map((m) => h("span", { class: "hw" }, hullWords(m.userData.hull.seed, skyTime())))); }
  sayWhen();
});
$("spin").addEventListener("click", () => { spinning = !spinning; sayWhen(); });
$("now").addEventListener("click", () => {
  heavens = 0; spinning = false;
  if (view) { turnHulls(view, skyTime()); $("hullwords").replaceChildren(...view.hulls.map((m) => h("span", { class: "hw" }, hullWords(m.userData.hull.seed, skyTime())))); }
  sayWhen();
});
$("copy").addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname}#${current.root.key}`;
  try { await navigator.clipboard.writeText(url); $("msg").textContent = "Link copied."; } catch { $("msg").textContent = url; }
});

function cards() {
  $("list").replaceChildren(...sites.map((s) => {
    const img = h("img", { alt: "", width: "360", height: "240", loading: "lazy" });
    const ppl = makers(s);
    const b = h("button", { class: "card", type: "button", "data-key": s.root.key, "aria-current": "false", onclick: () => select(s, { scroll: true }) },
      img,
      h("span", { class: "t" }, headline(s)),
      h("span", { class: "m" }, `${whereOf(s.root)} · ${whoText(s.root.did)}${ppl.length > 1 ? ` and ${ppl.length - 1} more` : ""} · ${ago(lastTouched(s))}${s.sketches.length ? ` · ${s.sketches.length} sketch${s.sketches.length === 1 ? "" : "es"}` : ""}`));
    b.setAttribute("aria-label", `${headline(s)} at ${whereOf(s.root)}`);
    return h("li", {}, b);
  }));
  // Pictures one at a time, so the page answers while they're drawn.
  const imgs = [...document.querySelectorAll(".card img")];
  let k = 0;
  const next = () => { if (k >= sites.length) return; try { imgs[k].src = thumbnail(sites[k]); } catch (e) { console.warn("thumbnail:", e); } k++; setTimeout(next, 0); };
  next();
}

async function load() {
  const status = $("status");
  status.textContent = "Looking for buildings…";
  try {
    const [got, planned] = await Promise.all([discoverPublicBuilds(), planner()]);
    found = got; P = planned;
    const nowS = Date.now() / 1000;
    touched.clear();
    for (const m of [...found.moves, ...found.ratifies]) {
      const k = chainKeys(m.chain.slice(0, 1))[0];
      touched.set(k, Math.max(touched.get(k) ?? 0, m.since));
    }
    sites = whatStands({ moves: found.moves, ratifies: found.ratifies, nowS }).filter((s) => s.root.public)
      .sort((a, b) => lastTouched(b) - lastTouched(a) || (a.root.key < b.root.key ? -1 : 1));
  } catch (e) {
    status.replaceChildren(`Couldn't reach the network (${e.message || e}).`, h("button", { type: "button", onclick: load }, "Try again"));
    return;
  }
  if (!sites.length) {
    status.textContent = "";
    $("list").replaceChildren(h("li", { class: "empty" },
      "Nobody has shared a building yet. To share one, sign in to the game with Bluesky, open the menu under your @handle, choose Build here, and under Who sees it, choose Everyone. ",
      h("a", { href: "/" }, "Go to the Earth.")));
    return;
  }
  status.textContent = `${sites.length} public building${sites.length === 1 ? "" : "s"}, most recently tended first.`;
  cards();
  const want = decodeURIComponent(location.hash.slice(1));
  const hit = want && sites.find((s) => s.root.key === want);
  if (want && !hit) status.textContent = `That building isn't here: it may have faded, or its makers took it back. ${status.textContent}`;
  select(hit || sites[0]);
}
addEventListener("hashchange", () => {
  const want = decodeURIComponent(location.hash.slice(1)), s = sites.find((x) => x.root.key === want);
  if (s) { if (s !== current) select(s, { scroll: true }); return; }
  if (want && sites.length) $("msg").textContent = "That building isn't here: it may have faded, or its makers took it back.";
});
load();

// The public buildings page (Jason, 12-15: "create a page (html/js) of public buildings"). It finds every record on a
// public site through the backlink index (atproto.js discoverPublicBuilds), works out what stands (builds.js), regrows
// each building from its moves in street-smarts' engine (plan.js), and draws it with the game's own mesher
// (buildings.js). Nothing is stored: reload and it's read again. #<site key> opens the page at one building.
import * as THREE from "three";
import { discoverPublicBuilds } from "./atproto.js";
import { whatStands, chainKeys, SITE } from "./builds.js";
import { planner, M_PER_DEG } from "./plan.js";
import { siteTriangles } from "./buildings.js";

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
const patterns = (s) => Math.max(0, s.built.length - 1);
const headline = (s) => `${kind(s)}${patterns(s) ? ` · ${patterns(s)} pattern${patterns(s) === 1 ? "" : "s"}` : ""}`;

// ---- Drawing ----
const COLORS = { ground: 0x4f6b37, lot: 0x6f6a4e };
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false, emissive: new THREE.Color(0.16, 0.12, 0.3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

/** A scene for one site: ground, what stands, and (if asked) the newest sketch as a ghost. Returns { scene, centre, radius }. */
function sceneFor(s, withSketch) {
  const builtKeys = s.built.map((e) => e.key);
  const stands = s.built.length ? P.grow(s.built, builtKeys).plan : null;
  const sk = withSketch ? s.sketches[0] : null;
  const sketch = sk ? P.grow(sk.chain, sk.keys).plan : null;
  const { solid, ghost } = siteTriangles({ root: s.root, stands, sketch }, () => 0);
  const scene = new THREE.Scene(), side = s.root.side;
  scene.add(new THREE.HemisphereLight(0xdcd6ff, 0x4a3b2a, 1.35));
  const sun = new THREE.DirectionalLight(0xfff0d6, 1.6);
  sun.position.set(side * 0.3, side * 1.2, side * (s.root.latE6 < 0 ? -0.8 : 0.8)); // from the equator's side
  sun.target.position.set(side / 2, 0, -side / 2);
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(side * 1.15, 48), new THREE.MeshLambertMaterial({ color: COLORS.ground }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(side / 2, -0.2, -side / 2);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(side, side), new THREE.MeshLambertMaterial({ color: COLORS.lot }));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(side / 2, -0.1, -side / 2);
  scene.add(ground, lot);
  const box = new THREE.Box3(new THREE.Vector3(0, 0, -side), new THREE.Vector3(side, 6, 0));
  for (const [tris, mat, order] of [[solid, solidMat, 0], [ghost, ghostMat, 4]]) {
    if (!tris || tris.empty) continue;
    const m = new THREE.Mesh(tris.geometry(), mat);
    m.renderOrder = order;
    scene.add(m);
    box.union(m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox));
  }
  const c = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  return { scene, centre: c, radius };
}
function dispose(scene) {
  scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== solidMat && o.material !== ghostMat) o.material.dispose(); } });
}
function aim(camera, view, angle) {
  const dist = (view.radius / Math.sin((camera.fov * Math.PI) / 360)) * 0.92;
  const tilt = 0.62; // radians above the horizon
  camera.position.set(view.centre.x + dist * Math.cos(tilt) * Math.sin(angle), view.centre.y + dist * Math.sin(tilt), view.centre.z + dist * Math.cos(tilt) * Math.cos(angle));
  camera.near = Math.max(0.5, dist / 50); camera.far = dist * 6;
  camera.updateProjectionMatrix();
  camera.lookAt(view.centre.x, view.centre.y * 0.6, view.centre.z);
}

// The live view: one renderer, the chosen building turning slowly; drag to turn it yourself.
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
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
  if (view) { aim(camera, view, angle); renderer.render(view.scene, camera); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Thumbnails: a second, small renderer whose pictures become images.
let thumbs = null;
function thumbnail(s) {
  thumbs ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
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
}
function linkedTitle(op) {
  const src = op === SITE ? null : P.info(op)?.source;
  return src?.url ? h("a", { class: "t", href: src.url, target: "_blank", rel: "noopener" }, titleOf(op)) : h("span", { class: "t" }, titleOf(op));
}

$("ghost").addEventListener("click", () => { showSketch = !showSketch; paint(); });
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

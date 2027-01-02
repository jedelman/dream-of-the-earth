// Dream of the Earth, single-player: a low-poly piece of the real Earth near a
// ley node, its real sun, the golden highways you can ride, and one creature.
import * as THREE from "three";
import { seasonAt, seasonLine, valleyWind, valleyLine, VALLEY_RISE, seaBreeze, lakeBreezeHere, lakeBreezeLine, weatherAt } from "./weather.js";
import { makeBolts } from "./boltfx.js";
import { buildFogSheet, updateFogSheet } from "./fogsheet.js";
import { fogAmount, fogGrow, fogTopAt, fogBelow, fogHere, fogLine, fogNight } from "./valleyfog.js";
import { moonOnWater, moonOnLand, moonGlobeLine, moonTint, MOONLIGHT, NIGHT_SKY, moonThrough, moonHidden, moonLine, moonLandLine, moonWay } from "./moonlight.js";
import { setMoonWater } from "./moonglsl.js";
import { auroraAt, auroraKind, auroraLine, auroraLook, auroraNight, auroraGlow, auroraMirror, ringLine } from "./aurora.js";
import { setAuroraMirror } from "./auroraglsl.js";
import { iceVeil, haloAt, cloudIn, haloLine } from "./halo.js";
import { lightningLine, crawlerLine } from "./lightning.js";
import { makeFrame, offset, vecToLatLon } from "./geo.js";
import { network, nearestNode, CLASSES } from "./ley.js";
import { sunPosition, sunDirection } from "./sun.js";
import { mulberry32, hashString } from "./rng.js";
import { generateCreature, parseGenes, sizeOf } from "./creature-graph.js";
import { breathUniforms } from "./breath.js";
import { buildCreature } from "./creature.js";
import { buildTerrain, snowColor } from "./terrain.js";
import { buildSea } from "./water.js";
import { buildGlobe } from "./globe.js";
import { buildHighways } from "./highways.js";
import { buildRideFx, LEY_ALT } from "./ridefx.js";
import { ahead, metersTo, chooseTurn, turnOnto, rideOn, interchangeHud, turnedLine, noTurnLine } from "./interchange.js";
import { chooseCapture, startRide, rideLatLon, remainingMeters, tangentEN, highwayAltitude, captureRadius, lineAt, lineCount, linesNear, lanesAt, laneFacing } from "./ride.js";
import { buildStones, CIRCLE_R } from "./stones.js";
import { buildDoors } from "./doors.js";
import { buildWaymarks } from "./waymarks.js";
import { ensureWater, buildInland, updateInland } from "./inlandwater.js";
import { bearingOf, wadeLine, lakeWarmth, currentOf, currentLine } from "./inland.js";
import { ensureQuests, questOf, allQuests, wayKey, springAwake, target as questTarget, clueLine, landing, stretch, densify, songOf, stoneOf, metres as questMetres, bearing as questBearing, compassWords, arrow, kmText } from "./quests.js";
import { placeOfNode } from "./nodenames.js";
import { pillarHit, pillarWalk, pillarLine, pillarArriveLine } from "./pillars.js";
import { next as nextMode, travelOf, can as modeAllows, viewOf as cameraRegion } from "./modes.js";
import { readPad, firstPad, stepFocusSpatial, startAction } from "./gamepad.js";
import { createInput, KEYS, routeOf } from "./actions.js";
import { screenTilt, tiltSteer, shakeDetector } from "./tilt.js";
import { buildSkyShader, skyColors, layerTransparent, TRANSPARENT_LAYER } from "./skyshader.js";
import { curveUniform, curved, TWO_R } from "./curvature.js";
import { planPath } from "./pathfind.js";
import { RANGE, critterLine, broodLine, leadLine, spawnLine, frogletLine, fledLine, followLine, treeLine, butterflyLine, fireflyLine, seaLine, drinkLine, waterAsks, beingLine, selfLine, highwayLine, creatureName, promptFor, chooseFocus, glinting, cairnLine, ago } from "./interactions.js";
import { buildGlints } from "./glints.js";
import { buildCairns } from "./cairns.js";
import { buildBuildings } from "./buildings.js";
import { makeBuilder } from "./builder.js";
import { bookTally } from "./barn.js";
import { OPS, MODS } from "./builds.js";
import { discover, discoverWorld, didOf, handlesOf, getRecord, currentIntents, visibleAmong, setMuted, isBot, pigeonsFor } from "./atproto.js";
import { PIGEON_NSID, makePigeon, parsePigeon, arrivalOf, flownOff } from "./pigeons.js";
import { buildPigeonFx } from "./pigeonfx.js";
import { realmLayout, floorAt, lowest, REALMS, GATHER_M, REALM_ALT, TURN } from "./realm.js";
import { buildRealmFx, FOG as REALM_FOG } from "./realmfx.js";
import { rhizomeOf, viewOf, canSlot, canUnslot, effectsOf, cleanFilled, POWERS, GEM_OF as GEM_OF_COLOUR } from "./rhizome.js";
import { buildRhizomeView, effectsWords } from "./rhizomeview.js";
import { spotUrl, defaultText, makeShotPost, postWebUrl, IMAGE_MAX_BYTES } from "./share.js";
import { buildShareSheet } from "./sharesheet.js";
import { makeIntent, parseIntent, driftOf, whereAt, fresh, INTENT_NSID, HEARTBEAT_S, STALE_S, MOMENT_S } from "./intents.js";
import { listen } from "./presence.js";
import { buildFlock } from "./flock.js";
import { makeCairn, parseArtifact, renew, fadeOf, MOON_S, cairnForm, byDistance, metresBetween, distanceText, NSID as ARTIFACT_NSID } from "./artifacts.js";
import { account, isReturning, takeReturn } from "./account.js";
import { buildMaker, h } from "./maker.js";
import { buildEditor } from "./editor.js";
import { buildBag } from "./bag.js";
import { makeAtlasRecord, parseAtlasRecord, mergeAtlas, mergeBeen, mergeSeen, atlasKey } from "./atlas-record.js";
import { cellOf, cleared } from "./fog.js";
import { BORN, ASLEEP, WAKER, bornOf, asleep, effective, bornStats, maxDepth, spawnAround } from "./birth.js";
import { buildFinds, FIND_COLOUR } from "./finds.js";
import { ensureKoppen, ensureKoppenAll, koppenAt, koppenLoaded } from "./koppen.js";
import { buildAtlas } from "./atlas.js";
import { tideNow, tideLine, seaRise } from "./tides.js";
import { ensureBasins, ensureAllBasins, basinAt, basinTotal, basinByKey, knowLine, areaText, endsText, toOpenSea, basinOfId, basinIdAt, gridId, basinRows, idOfKey } from "./basins.js";
import { drainField, makeDivides, crossLine, sightLine, partLine } from "./divides.js";
import { buildDivides } from "./dividefx.js";
import { basinOutline, basinBoxes, basinTint, stemRuns } from "./basinmap.js";
import { firstInventory, moonseedFor, spend, refund, countOf, makeInventoryRecord, parseInventoryRecord, reconcileInventory, nextSeedAt, kitUp, wornOf, wearing, wear, takeOff, ITEMS, WORN_MAX, boostsOf, take, tookHere, receive, hadPigeon, slotGem, unslotGem, portalFor, nextPortalAt } from "./inventory.js";
import { whenText, lunationOf } from "./moon.js";
import { oncePer, hadIn } from "./once.js";
import { buildShrines } from "./shrines.js";
import { zoomReach, zoomStep, ZOOM_REACH, FEATHER_S, LIFT_TO } from "./zoomreach.js";
import { SPELLS, SPELL_S, EASE_S, KIND_COLOUR, spellWeight, shapeOf, sunAhead, turnOf, WAKES, skyState, wokeAt, spellOver } from "./shrinelore.js";
import { buildWorldview } from "./worldview.js";
import { skyClock, horizontal, zodiac, PLANETS, GLYPH, moonEcliptic, planetEcliptic, sunLongitude } from "./astro.js";
import { landSeason, landKind, landLine, usualTemp } from "./seasons.js";
import { snowing, snowSight, snowVeil, SEA_MILD, newSettle, settleStep, flakeOf, flakeLine, snowLine, shakeLine } from "./snowfall.js";
import { buildSnow } from "./snowfx.js";
import { windSign } from "./cloudfield.js";
import { raining, showerAt, dampness, rainVeil, newWet, wetStep, shakeRoll, bowAt, bowLine, rainLine, shakeDryLine } from "./rainfall.js"; // rain near you, and the rainbow (1-1)
import { buildRain } from "./rainfx.js";
import { bears, iceGrip, slideStep, iceLine, knockLine, iceOutDays, thickText, SINGS, BEARS_CM } from "./ice.js"; // the lakes and rivers frozen over (12-29)
import { ontoLine, seaKnockLine, UNDER } from "./seaice.js"; // and the sea (1-2)
import { ensureSeaIce, buildSeaIce } from "./seaicefx.js";
import { pictureSize, tallLens } from "./camerawork.js";
import { figures as allFigures, skyTurn, toLocal, figureAt, finest, standing, passing, figureLine, starsLine } from "./stars.js";
import { SLOT, TRAIN, MOST, meteorsIn, seenFrom, falling, busiest, soon, showerLine, soonLine, firstLine, wishLine, wishedOn } from "./meteors.js";
import { makeCreatureRecord, parseCreatureRecord, reconcile } from "./creature-record.js";
import { sound } from "./sound.js";
import { logLine } from "./eventlog.js";
import { buildBursts } from "./bursts.js";
import { buildDirector, squeakShot, treeShot, butterflyShot, beingShot, arriveShot, boardShot, cairnShot, portraitShot, portraitAngle, portraitDistance } from "./director.js";
import { buildSkyBeings } from "./skybeings.js";
import { randomStats, parseStats, speeds, STATS, MAX, TYPICAL_SCALE, statsList, sightOf, SEE_BEINGS, JUMP_G } from "./stats.js";
import { biomeFor, koppenCode, BIOMES, KOPPEN } from "./biome.js";
import { buildPlants } from "./plants.js";
import { buildInsects } from "./insects.js";
import { buildCritters } from "./critters.js";
import { buildFish } from "./fish.js";
import { shoalLine, SCATTER_LINE, coralLine, anemoneLine, HIDE_LINE, trailLine, defendLine, shoalFollowLine, cleanerLine, leapLine, runLine, RUN } from "./fishlife.js";
import { riverAt, nearestOnStem, advance as alongRiver, pointAt, rideLine } from "./riverride.js";
import { LANDMARKS, landmarkQuery } from "./landmarks.js";
import { governDetail, median, DETAIL_MIN, DETAIL_MAX } from "./detail.js";
import { createKept } from "./kept.js";

// ---- Who and where (URL params make any spawn reproducible) ----
const params = new URLSearchParams(location.search);
// Back from signing in with Bluesky: the page reloaded at its bare address, so put back where you were.
if (isReturning()) { const back = takeReturn(); if (back) for (const [k, v] of new URLSearchParams(back)) params.set(k, v); }
// Your creature is yours: kept on this device (seed, genes, stats), made in the editor, and (signed in) in your repo
// so it follows you to any device. A ?seed in the URL shows that creature instead (with your changes, if it's yours).
const CREATURE_KEY = "dream.creature";
/** { seed, genes, stats, at (ms, when you last changed it), chosen (false: one you only happened to meet) } or null. */
function keptCreature() {
  try {
    const v = JSON.parse(localStorage.getItem(CREATURE_KEY) || "null");
    if (!v || !Number.isInteger(v.seed) || v.seed < 0 || v.seed > 0xffffffff) return null;
    const stats = Array.isArray(v.stats) ? parseStats(v.stats.join(",")) : null;
    return { seed: v.seed, genes: parseGenes(v.genes), stats, born: BORN.includes(v.born) ? v.born : null, at: Number.isFinite(v.at) ? v.at : 0, chosen: v.chosen !== false };
  } catch { return null; }
}
const kept = keptCreature();
const seedParam = params.get("seed");
const urlSeed = seedParam ? (/^\d+$/.test(seedParam) ? Number(seedParam) >>> 0 : hashString(seedParam)) : null;
const yours = urlSeed === null || urlSeed === kept?.seed ? kept : null;
let seed = urlSeed ?? yours?.seed ?? (Math.random() * 2 ** 32) >>> 0;
let genes = yours?.genes ?? null;
let stats = parseStats(params.get("stats")) || yours?.stats || randomStats(mulberry32(hashString(`stats:${seed}`)));
// Born of land or sea (birth.js): chosen on your first visit; a creature from before (or from a link) leans where its stats do.
let born = bornOf(stats, BORN.includes(params.get("born")) ? params.get("born") : yours?.born);
const newcomer = !kept && urlSeed === null && !params.get("born"); // asked where they were born, before they wake
let sp = speeds(stats);
let showingMine = yours !== null || urlSeed === null; // the creature on screen is the one you keep
function keepCreature(at = Date.now(), chosen = true) {
  showingMine = true;
  try { localStorage.setItem(CREATURE_KEY, JSON.stringify({ seed, genes, stats: STATS.map((k) => stats[k]), born, at, chosen })); } catch { /* private mode */ }
}
if (!kept && urlSeed === null && !newcomer) keepCreature(0, false); // the first creature you meet is yours (until you choose another)
// ---- What you carry (inventory.js): kept on this device and, signed in, in your repo ----
const INVENTORY_KEY = "dream.inventory";
/** { items, lunation, at (ms, when it last changed here), changed (false: a pouch this device only started) } */
function keptInventory() {
  try {
    const v = JSON.parse(localStorage.getItem(INVENTORY_KEY) || "null");
    if (!v) return null;
    const p = parseInventoryRecord({ items: v.items, worn: v.worn, kit: v.kit, lunation: v.lunation, portalMoon: v.portalMoon, took: v.took, got: v.got, rhizome: v.rhizome });
    return p && { items: p.items, worn: p.worn, kit: p.kit, lunation: p.lunation, portalMoon: p.portalMoon, took: p.took, got: p.got, rhizome: p.rhizome, at: Number.isFinite(v.at) ? v.at : 0, changed: !!v.changed };
  } catch { return null; }
}
let inv = keptInventory() || { ...firstInventory(Date.now() / 1000), at: 0, changed: false }; // a moonseed and a prism to begin with
inv = { ...kitUp(inv), at: inv.at, changed: inv.changed }; // a pouch from before the prism is given one
let invAt = -Infinity; // when it last changed (s), so your repo gets it once things settle
let bagView = null;
function keepInventory(next, { changed = true, at = Date.now() } = {}) {
  const wasWorn = `${wornOf(inv).join(",")}|${inv.rhizome ? [...rhiz().fx.looks].join(",") : ""}`;
  next = kitUp(next);
  // Your rhizome's seed, set once (from your creature's, the first time), so it stays yours whatever creature you become.
  if (next.rhizome?.seed == null) next = { ...next, rhizome: { seed: hashString(`rhizome:${seed}`) >>> 0, slots: next.rhizome?.slots ?? {} } };
  inv = { items: next.items, worn: wornOf(next), kit: next.kit, lunation: next.lunation, portalMoon: next.portalMoon ?? -1, took: next.took ?? { lunation: -1, keys: [] }, got: next.got ?? [], rhizome: next.rhizome, at, changed };
  invAt = Date.now() / 1000;
  try { localStorage.setItem(INVENTORY_KEY, JSON.stringify(inv)); } catch { /* private mode */ }
  bagView?.refresh(); // the BAG button, once it exists
  if (`${wornOf(inv).join(",")}|${[...rhiz().fx.looks].join(",")}` !== wasWorn) wornChanged?.();
  rhizomeChanged?.();
}
let wornChanged = null; // set once the creature exists: what you wear shows on it
let rhizomeChanged = null; // set once the rhizome's view exists
// ---- Your rhizome (rhizome.js): grown from your own seed; the gems you've set wake what lies between them ----
let rz = { key: "", R: null, filled: {}, fx: { boosts: {}, ceilings: {}, powers: new Set(), deeper: new Set(), looks: new Set() } };
function rhiz() {
  const r = inv?.rhizome;
  if (!r || r.seed == null) return rz;
  const key = `${r.seed}:${JSON.stringify(r.slots)}`;
  if (rz.key !== key) {
    const R = rz.R && rz.R.seed === r.seed ? rz.R : rhizomeOf(r.seed), filled = cleanFilled(R, r.slots);
    rz = { key, R, filled, fx: effectsOf(R, filled) };
  }
  return rz;
}
const hasPower = (p) => rhiz().fx.powers.has(p);
keepInventory(inv, { changed: inv.changed, at: inv.at });
// Separate streams, so choosing your stats doesn't move your spawn. A creature named in the URL lands where its
// seed says, so any spawn is reproducible; your own lands somewhere new each visit.
const spawnRand = mulberry32(hashString(`spawn:${urlSeed ?? (Math.random() * 2 ** 32) >>> 0}`));
// The clock: the real one, or from ?t= (or a landmark) onward. Sun, clouds and sky beings all follow it.
// The clock is the real one, always (Jason, 11-09: "pin to actual clock time so we can use an astrological clock for the
// game"); no ?t= any more, so the sun, the Moon, the planets and everything keyed to them are where they really are.
const clock = { base: Date.now() / 1000, at: 0 };
const unixAt = (sessionSeconds) => clock.base + (sessionSeconds - clock.at);

let spawn; // where you wake: provisional here, settled by birth at boot (wakePlace)
const spawnFixed = !!(params.get("lat") && params.get("lon"));
if (spawnFixed) {
  spawn = { lat: Number(params.get("lat")), lon: Number(params.get("lon")) };
} else {
  // Map tiles stop near ±85° latitude, so polar nodes (two gravity-wells nodes sit
  // on the poles) aren't spawn points until there's polar ground data.
  const nodes = network().nodes.filter((n) => Math.abs(n.lat) <= 80);
  const node = nodes[Math.floor(spawnRand() * nodes.length)];
  spawn = offset(node.lat, node.lon, spawnRand() * 360, 2000 + spawnRand() * 3000);
}

// ---- Renderer: a small internal picture, scaled up with hard pixels ----
const canvas = document.getElementById("view");
// Logarithmic depth: the scene runs from a creature a few metres away to land
// hundreds of kilometres off at the horizon.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power", logarithmicDepthBuffer: true });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xff9ec7, 2500, 22000);
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 1500000);
function resize() {
  const { W, H } = pictureSize(innerWidth, innerHeight); // square pixels, whatever the screen
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const hemi = new THREE.HemisphereLight(0xb9a8ff, 0x3a2a55, 1.2);
const sunLight = new THREE.DirectionalLight(0xfff0d0, 2.2);
const moonLight = new THREE.DirectionalLight(0xffffff, 0); // on dark nights, from the real Moon (moonTick)
scene.add(hemi, sunLight, sunLight.target, moonLight, moonLight.target);
// Lit things that fade (cairns) draw in the transparent pass, after the sky, so the light reaches there too.
for (const l of [hemi, sunLight, moonLight]) l.layers.enable(TRANSPARENT_LAYER);
// The sky and its clouds are one shader pass over the opaque world (skyshader.js).
const skyPass = buildSkyShader();
const sea = buildSea(); // rings around the camera, out past the horizon
scene.add(sea.mesh);
layerTransparent(sea.mesh);
// A sparkle on you, for when the camera is far away.
const markerGeo = new THREE.BufferGeometry();
markerGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
const marker = new THREE.Points(markerGeo, new THREE.PointsMaterial({ color: 0xfff3b0, size: 6, sizeAttenuation: false, depthTest: false, transparent: true, fog: false }));
marker.renderOrder = 10;
marker.frustumCulled = false;
scene.add(marker);
layerTransparent(marker);
const rideFx = buildRideFx();
rideFx.group.visible = false;
scene.add(rideFx.group);
layerTransparent(rideFx.group);

// ---- The creature ----
let graph = generateCreature(seed, genes);
let creature = buildCreature(graph, stats, wornOf(inv), [...rhiz().fx.looks]);
// Where it looks from: just in front of its eyes (or its head, or the front of its body), in its own units.
function eyeOf(graph) {
  const eyes = graph.parts.filter((p) => p.kind === "eye"), heads = graph.parts.filter((p) => p.kind === "head");
  const src = eyes.length ? eyes : heads;
  if (!src.length) { const b = graph.parts.find((p) => p.kind === "body"); return new THREE.Vector3(0, (b?.size[1] ?? 3) * 0.4, -(b?.size[2] ?? 5) * 0.6 - 0.5); }
  const avg = (k) => src.reduce((n, p) => n + p.pos[k], 0) / src.length;
  return new THREE.Vector3(avg(0), avg(1) + 0.2, Math.min(...src.map((p) => p.pos[2] - (p.size?.[2] ?? 1))) - 0.6);
}
let eyeLocal = eyeOf(graph);
/** How see-through the creature is (1 = solid). Translucent, it draws after the sky, or the sky pass would paint over it. */
let creatureOpacity = 1, footLift = 0;
let editing = false; // the creature editor is open: the camera looks at it, not through it
/** The stat your wings run on: climb, until the dream quest gives flight its own (Jason, 11-09). */
const wings = () => body().fly; // 0 until the rhizome's Wings wake (then the fly stat, from the same twelve points)
/** Perception 3 and up sees the sky beings. */
/**
 * The stats your body uses now: the one your birth put to sleep counts as nothing until you wear what wakes it, and
 * what you wear adds (the owl's eye: perception).
 */
const body = () => {
  const fx = rhiz().fx, boosts = { ...boostsOf(inv) };
  for (const [k, n] of Object.entries(fx.boosts)) boosts[k] = (boosts[k] ?? 0) + n;
  return effective(stats, born, wornOf(inv), { boosts, ceilings: fx.ceilings, wings: fx.powers.has("wings") });
};
/** The most a stat can hold now: six, and one more for each of the rhizome's raises (nine at most). */
const ceilingOf = (k) => Math.min(9, MAX + (rhiz().fx.ceilings[k] ?? 0));
const seesBeings = () => body().perception >= SEE_BEINGS;
/** The ley lines (the highways) show, and carry you, only while you wear a prism (Jason, 11-09: "ley lines are invisible without the correct item"). */
const seesLey = () => wearing(inv, "prism") || hasPower("leysight");
/** The HUD's stats, on two lines: as your body has them (a sleeping stat says so; one your worn things lift shows +). */
const statsLines = () => {
  const b = body();
  const one = (k) => k === "fly" && !hasPower("wings") ? "FLY · NO WINGS" : asleep(k, born, wornOf(inv)) ? `${k.toUpperCase()} ASLEEP (${ITEMS[WAKER[born]].name.toUpperCase()})` : `${k.toUpperCase()} ${bar(b[k], ceilingOf(k))}${b[k] > stats[k] ? "+" : ""}`;
  return [STATS.slice(0, 3), STATS.slice(3)].map((ks) => ks.map(one).join("  ")).join("\n");
};
let steepAt = -Infinity, deepAt = -Infinity;
/** Diving past your depth: said once in a while. */
function tooDeep() {
  if (simT - deepAt < 20) return;
  deepAt = simT;
  const m = Math.round(maxDepth(body().swim));
  logLine(asleep("swim", born, wornOf(inv)) ? `${myName}'s swim sleeps: born on land, it can only duck under. A tidefin would wake it.` : `Too deep for ${myName}: ${m} m is as far down as it can go. More swim would take it deeper.`, "note");
}
/** Walking into a slope too steep for you: said once in a while. */
function tooSteep() {
  if (simT - steepAt < 20) return;
  steepAt = simT;
  logLine(`Too steep for ${myName}. More climb would do it, or another way round.`, "note");
}
// Shrines' spells (shrinelore.js): a minute of another shape, another camera, another world. Each { id, t0, endAt }.
const spells = { shape: null, camera: null, world: null };
let spellZoom = 1, spellLegs = 1, masks = 0, shrineTickAt = -Infinity;
function fadeCreature(o) {
  if (Math.abs(o - creatureOpacity) < 0.004) return;
  const was = creatureOpacity < 1, now = o < 0.999;
  creatureOpacity = now ? o : 1;
  creature.group.traverse((m) => {
    if (m.isPoints) m.visible = creatureOpacity > 0.5; // its gleam sparkles: from inside its head they'd fill the view
    if (!m.isMesh) return;
    if (was !== now) { m.material.transparent = now; m.material.depthWrite = !now; m.material.needsUpdate = true; m.layers.set(now ? TRANSPARENT_LAYER : 0); }
    m.material.opacity = creatureOpacity;
  });
}
scene.add(creature.group);
layerTransparent(creature.group);
/** Your creature as it is: { seed, genes, stats }, and a key that changes when its look does. */
const myCreature = () => ({ seed, genes, stats, born });
const keyOf = (c) => `${c.seed}:${STATS.map((k) => c.stats[k]).join(",")}:${JSON.stringify(parseGenes(c.genes))}:${bornOf(c.stats, c.born)}`;
const lookKey = () => keyOf(myCreature());
/** What mutuals see of you: your look and what you wear. */
const shownKey = () => `${lookKey()}:${wornOf(inv).join(",")}:${[...rhiz().fx.looks].join(",")}`;
let lookAt = -Infinity; // when the look last changed (real seconds), so mutuals get it once you've settled
/** A new look (from the editor, or your repo): regrow the creature where it stands, keep it, and tell mutuals once you've settled. */
/** Swap the body on screen for one grown from g (your own, or a shrine's mask), where it stands. */
function swapBody(g) {
  const was = creature;
  graph = g;
  creature = buildCreature(graph, stats, wornOf(inv), [...rhiz().fx.looks]);
  creature.group.position.copy(was.group.position);
  creature.group.rotation.copy(was.group.rotation);
  scene.remove(was.group);
  was.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  scene.add(creature.group);
  layerTransparent(creature.group);
  const o = creatureOpacity; // translucent (looking through its eyes) stays translucent
  creatureOpacity = 1;
  fadeCreature(o);
  eyeLocal = eyeOf(graph);
}
function setCreature(next, at = Date.now()) {
  if (spells.shape?.id === "mask") spells.shape = null; // a new look takes the mask off
  seed = next.seed >>> 0;
  genes = parseGenes(next.genes);
  stats = next.stats;
  born = bornOf(stats, next.born);
  swapBody(generateCreature(seed, genes));
  sp = speeds(body(), graph.scale / TYPICAL_SCALE);
  myName = creatureName(seed);
  keepCreature(at);
  lookAt = realNow();
  // A URL that names a creature keeps naming this one.
  if (params.has("seed")) {
    const q = new URLSearchParams(location.search);
    q.set("seed", String(seed));
    q.set("stats", statsList(stats).join(","));
    history.replaceState(null, "", `?${q}`);
  }
  Object.assign(window.__dream, { seed, stats, genes, triangles: creature.triangles });
}
// The camera is run by a director (director.js): framing by what you're doing, and shots for what happens.
const director = buildDirector(camera);
const worldview = buildWorldview(); // the full-screen pass a world spell (or the fisheye) draws through

/** How a spell of this kind holds now: { id, age, w (its strength, eased), fade (1, falling once you end it) }. */
function spellNow(kind) {
  const s = spells[kind], none = { id: null, age: 0, w: 0, fade: 0 };
  if (!s) return none;
  const age = simT - s.t0, f = s.endAt === null ? 1 : Math.max(0, 1 - (simT - s.endAt) / EASE_S), fade = f * f * (3 - 2 * f);
  if (spellOver(s, simT)) return none; // spellsTick ends it this frame; reading never does
  return { id: s.id, age, w: spellWeight(age) * fade, fade };
}
/** Once a frame, as soon as the clock moves: spells that have run their course end (and say so). */
function spellsTick() {
  for (const k of Object.keys(spells)) if (spells[k] && spellOver(spells[k], simT)) endSpell(k);
}
const LIFTED = { shape: "You're yourself again.", camera: "The view settles.", world: "The world comes back to itself." };
function endSpell(kind, quiet = false) {
  const s = spells[kind];
  if (!s) return;
  spells[kind] = null;
  if (s.id === "mask") swapBody(generateCreature(seed, genes));
  if (kind === "world" && s.id === "days") lastSun = -Infinity; // the sun comes straight back to now
  if (!quiet && s.endAt === null) logLine(LIFTED[kind], "shrine"); // ended by you, it was already said
}
/** A shrine touched: its spell takes you (the same again renews it; another of its kind replaces it). */
// ---- The shrines keep the astrological clock (shrinelore.js): asleep, awake, or resting for you ----
const SHRINES_KEY = "dream.shrines";
/** When you last took each shrine's gift (s), on this device; forgotten after two moons. */
const shrineUsed = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(SHRINES_KEY) || "{}") || {}, old = Date.now() / 1000 - 60 * 86400;
    for (const k of Object.keys(v)) if (!(v[k] > old)) delete v[k];
    return v;
  } catch { return {}; }
})();
const shrineSky = (ll) => ({
  moonLon: (t) => moonEcliptic(t).lon, sunLon: sunLongitude, mercuryLon: (t) => planetEcliptic("mercury", t).lon,
  moonAlt: (t) => horizontal(moonEcliptic(t), t, ll.lat, ll.lon).altitude, sunAlt: (t) => sunPosition(new Date(t * 1000), ll.lat, ll.lon).altitude,
});
let shrineClock = { t: 0, sky: null, state: null };
const wokeCache = {}; // spell -> { woke (s), until (s) }: when its present waking began, worked out at most every 10 minutes
function shrineStateOf(home) {
  if (!shrineClock.state || home.key === "test") return "awake";
  if (!WAKES[home.spell].test(shrineClock.state)) { delete wokeCache[home.spell]; return "asleep"; }
  if (shrineUsed[home.key] == null) return "awake";
  return hadIn(shrineUsed, wakingOf(home), home.key) ? "resting" : "awake";
}
/** When this shrine's present waking began (s): the period its gift and its dream are each had once in. */
function wakingOf(home) {
  let c = wokeCache[home.spell];
  if (!c || c.until < shrineClock.t) c = wokeCache[home.spell] = { woke: wokeAt(home.spell, shrineClock.t, shrineClock.sky) ?? Infinity, until: shrineClock.t + 600 };
  return c.woke;
}
// The rhizome's shrine waking: a sleeping shrine wakes for you when you touch it, once a moon each.
const WOKEN_KEY = "dream.woken";
const shrineWoken = (() => { try { return JSON.parse(localStorage.getItem(WOKEN_KEY) || "{}") || {}; } catch { return {}; } })();
const canWake = (home) => hasPower("shrinewake") && home.key !== "test" && !hadIn(shrineWoken, lunationOf(realNow()), home.key);
/** Every few seconds: the sky where you are, and every shrine around shown asleep, awake or resting. */
function shrineTick() {
  if (!world) return;
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z), sky = shrineSky(ll), t = realNow();
  shrineClock = { t, sky, state: skyState(t, sky) };
  world.shrines.setStates(shrineStateOf);
}
const capital = (s) => s[0].toUpperCase() + s.slice(1);
// ---- Your atlas: shrines you've found, to travel back to (11-09). Kept on the device and, signed in, in your repo
// (Jason: "I'm okay with publishing the atlas to the repo!"), so it follows you. ----
const ATLAS_KEY = "dream.atlas";
const atlasStored = (() => { try { const v = JSON.parse(localStorage.getItem(ATLAS_KEY) || "{}") || {}; return parseAtlasRecord(makeAtlasRecord(v.shrines || {}, 0, { nodes: v.nodes || {}, marks: v.marks || {}, basins: v.basins || {}, seen: v.seen || [], ways: v.ways || {}, springs: v.springs || {}, patterns: v.patterns || {} })); } catch { return { shrines: {}, nodes: {}, marks: {}, basins: {}, seen: new Set(), ways: {}, springs: {}, patterns: {} }; } })();
const found = atlasStored.shrines;
/** The ley nodes (by index) and landmarks (by name) you've been to, and the basins you know (by key), with when you first
 *  were (s). */
const been = { nodes: atlasStored.nodes, marks: atlasStored.marks, basins: atlasStored.basins, seen: atlasStored.seen, ways: atlasStored.ways, springs: atlasStored.springs, patterns: atlasStored.patterns };
const placesFound = () => Object.keys(found).length + Object.keys(been.nodes).length + Object.keys(been.marks).length;
function keepAtlas() {
  try { localStorage.setItem(ATLAS_KEY, JSON.stringify({ shrines: found, nodes: been.nodes, marks: been.marks, basins: been.basins, seen: [...been.seen], ways: been.ways, springs: been.springs, patterns: been.patterns })); } catch { /* private mode */ }
  atlasView?.refresh(placesFound());
  globe.setShrines(foundList());
}
const NODE_REACH_M = 2000, MARK_REACH_M = 3000;
/** Being near a ley node or a landmark puts it in your atlas (checked every few seconds). */
function discoverPlaces() {
  if (!world || state.realm) return;
  const ll = state.ride ? rideLatLon(state.ride) : world.frame.toLatLon(state.pos.x, state.pos.z), now = Math.round(realNow());
  let added = false;
  const { node, meters } = nearestNode(ll.lat, ll.lon), i = network().nodes.indexOf(node);
  if (!state.ride && meters < NODE_REACH_M && i >= 0 && been.nodes[i] == null) {
    been.nodes[i] = now; added = true;
    logLine(`This ley node, ${nodeName(ll)}, is in your atlas now: you can travel back to it.`, "highway");
  }
  for (const l of LANDMARKS) {
    if (been.marks[l.name] != null || metresBetween(ll.lat, ll.lon, l.lat, l.lon) > MARK_REACH_M) continue;
    been.marks[l.name] = now; added = true;
    logLine(`You've been to ${l.name}. It's in your atlas.`, "note");
  }
  // Where you stand, for the map's clouds to clear (not on a highway: ley-space shows nothing of the ground).
  if (!state.ride) { const c = cellOf(ll.lat, ll.lon); if (!been.seen.has(c)) { been.seen.add(c); added = true; } }
  if (added) keepAtlas();
  knowBasin(ll);
  wade();
  if (!state.ride) { seasonHere(ll); landHere(ll); valleyHere(ll); lakeBreezeNear(ll); valleyFogNear(ll); }
}
// Valley fog (12-17): on a clear, still night the cold air drains into the valleys and fills them with fog by dawn; it
// burns off once the sun is up. The sheet shows it (fogsheet.js); the first morning you're in it, or above it looking down
// on it, in a stretch of country (~220 km), the log says so, once a night.
const vfog = { at: -Infinity, grow: 0, amount: 0, on: true, said: "", mist: 0 };
function valleyFogTick(t, unix) {
  window.__dream.fogOn = (on) => { vfog.on = !!on; vfog.at = -Infinity; };
  if (!world || !vfog.on || state.ride || state.realm || view.underwater) { vfog.amount = 0; vfog.mist = 0; updateFogSheet(world?.fogSheet, { grow: 0, amount: 0 }); return 0; }
  if (t - vfog.at > 2) {
    vfog.at = t;
    const ll = world.frame.toLatLon(state.pos.x, state.pos.z), w = weatherHere(ll.lat, ll.lon, unix), k = KOPPEN[koppenAt(ll.lat, ll.lon)];
    vfog.grow = fogGrow(ll.lat, ll.lon, unix);
    vfog.amount = fogAmount(ll.lat, ll.lon, unix, w.cover, w.storm, k ? k[1] : "wet");
    vfog.cover = w.cover; vfog.storm = w.storm;
  }
  // Inside it: how far under its top the eye is.
  const top = vfog.amount > 0 ? fogTopAt(world.fogSheet.field, camera.position.x, camera.position.z, vfog.grow) : null;
  const k = top == null ? 0 : vfog.amount * Math.min(1, Math.max(0, (top - camera.position.y + 3) / 12));
  vfog.mist = k * k * (3 - 2 * k);
  window.__dream.valleyFog = { ...window.__dream.valleyFog, grow: vfog.grow, amount: vfog.amount, cover: vfog.cover, storm: vfog.storm, mist: vfog.mist, eyeTop: top };
  return vfog.mist;
}
// Falling snow (12-31; snowfall.js, snowfx.js): under a thick enough cloud, wherever the seasons say it's cold enough.
// Worked out every 2 s from the sky's own weather, and eased. Keep still and it settles on you, and now and then a flake
// lands on your nose and shows its shape; move off, or squeak, and you shake it off.
const snowy = { at: -Infinity, on: true, want: 0, amount: 0, storm: 0, t: 0, base: 0, veil: 0, said: null, settle: newSettle(), n: 0 };
const SNOW_LIGHT = new THREE.Color(0xe8e4ff), snowLight = new THREE.Color(), snowShade = new THREE.Color(), snowAt = new THREE.Vector3(), SNOW_PUFF = [new THREE.Color(0xffffff), new THREE.Color(0xdfe4ff)];
function snowTick(t, dt, unix, day, underwater, lat) {
  const off = !world || !snowy.on || state.realm || state.ride || underwater;
  if (off) { snowy.at = -Infinity; snowy.want = snowy.amount = 0; }
  else if (t - snowy.at > 2) {
    const first = snowy.at === -Infinity, p = state.pos, ll = world.frame.toLatLon(p.x, p.z), h = world.terrain.heightAt(p.x, p.z), k = koppenAt(ll.lat, ll.lon), w = weatherHere(ll.lat, ll.lon, unix);
    snowy.at = t;
    snowy.t = usualTemp(k, ll.lat, unix, world.terrain.reliefAt(p.x, p.z), h) + (h < 3 && !k && !(world.seaIce?.cmAt(p.x, p.z) > 0) ? SEA_MILD : 0);
    snowy.want = snowing(snowy.t, w.cover, w.storm, k); snowy.storm = w.storm; snowy.base = w.base;
    if (first) snowy.amount = snowy.want;
    if (snowy.want > 0.08 && p.y < w.base - 200 && zoom < 2000 && !rebuilding) {
      const was = snowy.said;
      if (!was || unix - was.at > 21600 || metresBetween(ll.lat, ll.lon, was.lat, was.lon) > 150000) { snowy.said = { ...ll, at: unix }; logLine(snowLine(snowy.want, w.storm, Math.round(ll.lat * 5 + ll.lon * 3)), "sky"); }
    }
    window.__dream.snow = { settled: () => snowy.settle.k, falling: () => snowy.amount, want: snowy.want, t: snowy.t, cover: w.cover, storm: w.storm, k, base: w.base };
    window.__dream.snowOn = (on) => { snowy.on = !!on; }; // for side-by-side checks
  }
  snowy.amount += (snowy.want - snowy.amount) * Math.min(1, dt * 0.4);
  if (snowy.amount < 0.005 && !snowy.want) snowy.amount = 0;
  const here = snowy.amount * (1 - THREE.MathUtils.smoothstep(camera.position.y, snowy.base - 500, snowy.base + 200)); // none above the clouds
  snowy.veil = snowVeil(here);

  const s = (snowy.settle = settleStep(snowy.settle, { amount: snowy.amount, speed: Math.abs(state.speed), grounded: state.mode === "ground" && !state.ride && !state.realm, wet: state.mode === "water", squeaked: t - hopAt < 0.3, dt }));
  creature.setSnow(s.k);
  if (s.event === "shake") {
    bursts.emit({ at: state.pos.clone().add(new THREE.Vector3(0, 3 * creature.size, 0)), colors: SNOW_PUFF, n: 46, spread: 4 * creature.size, up: 3, fall: 2.2, life: 2.2 });
    if (snowy.n < 3) logLine(shakeLine(myName), "creature");
  }
  if (s.event === "flake") {
    if (editing || sheetOpen() || zoom > 700) snowy.settle.rest = 5; // not while you're busy, or too far off to see it
    else {
      const f = flakeOf(snowy.t, hashString(`flake:${Math.floor(unix / 60)}:${Math.round(state.pos.x)}:${Math.round(state.pos.z)}:${snowy.n}`));
      snowFx.land(f, t);
      logLine(flakeLine(f, myName, snowy.n++ === 0), "sky");
      if (zoom > 14 && !director.shot) director.play("squeak", simT, squeakShot(state.heading, creature.size, Math.min(zoom, 40)), { dur: 7, blendIn: 1.4, blendOut: 1.4 });
    }
  }
  const lit = 0.5 + 0.5 * day + 0.2 * (moonlit.on ? moonlit.land : 0) * (1 - day);
  snowLight.setRGB(1, 1, 1).multiplyScalar(lit); snowShade.setRGB(0.6, 0.62, 0.86).multiplyScalar(lit);
  const n = snowFx.landing(t) ? snowAt.copy(eyeLocal).multiplyScalar(creature.size).applyAxisAngle(UP_AXIS, state.heading).add(creature.group.position) : null, r = 1.5 * creature.size / 0.4;
  if (n) n.y += r * 1.5;
  snowFx.update({ amount: here, camera, t, dt, wind: { x: windSign(lat) * (1.5 + 4 * snowy.amount), z: 0.6 }, light: snowLight, shade: snowShade, lines: renderer.domElement.height, at: n, size: r });
}
// Rain (1-1; rainfall.js, rainfx.js): where the showers ride the wind under a thick enough cloud, and it's too warm to snow.
// Looked at every 2 s, and eased. Stand in it and you get wet; stop, and you shake yourself dry. And the bow: with the Sun
// (or a bright Moon) low behind you in a gap of the cloud, and rain on the other side.
const rainy = { at: -Infinity, on: true, want: 0, amount: 0, veil: 0, base: 0, open: 0, shafts: 0, said: null, wet: newWet(), shook: -10, n: 0, bow: { by: null, k: 0, second: 0, top: 0 }, bowK: 0, bowBy: null, bowDir: new THREE.Vector3(0, 1, 0), bowSaid: "", bowSince: Infinity };
const rainLight = new THREE.Color(), DROPS = [new THREE.Color(0xdfeaff), new THREE.Color(0xa9c6ff), new THREE.Color(0xffffff)];
function rainTick(t, dt, unix, day, underwater, lat) {
  if (!world || !rainy.on || state.realm || state.ride) { rainy.at = -Infinity; rainy.want = rainy.amount = rainy.bowK = 0; rainy.bow = { by: null, k: 0, second: 0, top: 0 }; }
  else if (t - rainy.at > 2) {
    const first = rainy.at === -Infinity, p = state.pos, ll = world.frame.toLatLon(p.x, p.z), h = world.terrain.heightAt(p.x, p.z), k = koppenAt(ll.lat, ll.lon);
    rainy.at = t;
    const warmth = usualTemp(k, ll.lat, unix, world.terrain.reliefAt(p.x, p.z), h) + (h < 3 && !k && !(world.seaIce?.cmAt(p.x, p.z) > 0) ? SEA_MILD : 0), damp = dampness(k, ll.lat, unix);
    const rainAt = (la, lo) => { const w = weatherHere(la, lo, unix); return { w, r: raining(warmth, w.cover, w.storm, showerAt(la, lo, unix), damp) }; };
    const here = rainAt(ll.lat, ll.lon);
    rainy.want = here.r; rainy.base = here.w.base; rainy.shafts = raining(warmth, 1, 0, 1, damp);
    // The bow's light: the Sun's, or on a dark night the Moon's; through the cloud toward it, onto the rain the other way.
    const light = sunState.altitude > -1 ? sunInfo.dir : skyCache?.moon, sunAlt = sunState.altitude;
    let cover = 1;
    rainy.bow = { by: null, k: 0, second: 0, top: 0 };
    if (light && light.y > -0.02 && light.y < 0.67) {
      const q = moonThrough(light), through = world.frame.toLatLon(p.x + q.x, p.z + q.z), flat = Math.hypot(light.x, light.z);
      cover = weatherHere(through.lat, through.lon, unix).cover;
      const drops = Math.max(here.r, ...[2500, 6000].map((m) => { const a = world.frame.toLatLon(p.x - (light.x / flat) * m, p.z - (light.z / flat) * m); return rainAt(a.lat, a.lon).r; }));
      rainy.bow = bowAt({ sunAlt, moonY: light.y, lit: skyCache?.clock.moonLit ?? 0, cover, drops });
      rainy.bow.k *= 1 - vfog.mist;
      if (rainy.bow.by) { rainy.bowBy = rainy.bow.by; }
    }
    rainy.open = sunAlt > 0 ? 1 - THREE.MathUtils.smoothstep(cover, 0.45, 0.8) : 0; // the Sun shining through the rain
    if (first) { rainy.amount = rainy.want; rainy.bowK = rainy.bow.k; }
    if (!underwater && rainy.want > 0.08 && p.y < rainy.base - 200 && zoom < 2000 && !rebuilding) {
      const was = rainy.said;
      if (!was || unix - was.at > 21600 || metresBetween(ll.lat, ll.lon, was.lat, was.lon) > 150000) { rainy.said = { ...ll, at: unix }; logLine(rainLine(rainy.want, ll.lat * 5 + ll.lon * 3, h < 0), "sky"); }
    }
    rainy.bowSince = rainy.bow.k > 0.3 && !underwater && p.y < rainy.base ? Math.min(rainy.bowSince, t) : Infinity;
    if (t - rainy.bowSince > 5) {
      const key = `${rainy.bow.by}:${Math.floor((unix + (ll.lon / 15) * 3600) / 43200)}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key !== rainy.bowSaid) { rainy.bowSaid = key; logLine(bowLine({ ...rainy.bow, dir: light, who: myName }), "sky"); }
    }
    window.__dream.rain = { want: rainy.want, falling: () => rainy.amount, wet: () => rainy.wet.k, warmth, cover: here.w.cover, storm: here.w.storm, toLight: cover, k, bow: rainy.bow, open: rainy.open };
    window.__dream.rainOn = (on) => { rainy.on = !!on; }; // for side-by-side checks
    window.__dream.lookBow = lookAtBow;
  }
  const ease = Math.min(1, dt * 0.4);
  rainy.amount += (rainy.want - rainy.amount) * ease;
  if (rainy.amount < 0.005 && !rainy.want) rainy.amount = 0;
  rainy.bowK += (rainy.bow.k - rainy.bowK) * ease;
  const light = rainy.bowBy === "moon" ? skyCache?.moon : sunInfo.dir;
  if (light) rainy.bowDir.copy(light);
  const here = underwater ? 0 : rainy.amount * (1 - THREE.MathUtils.smoothstep(camera.position.y, rainy.base - 500, rainy.base + 200)); // none above the clouds
  rainy.veil = rainVeil(here);

  rainy.wet = wetStep(rainy.wet, { amount: rainy.amount, speed: Math.abs(state.speed), grounded: state.mode === "ground" && !state.ride && !state.realm, swimming: state.mode === "water", dt });
  if (rainy.wet.event === "shake") {
    rainy.shook = t;
    sound.flutter();
    bursts.emit({ at: state.pos.clone().add(new THREE.Vector3(0, 3 * creature.size, 0)), colors: DROPS, n: 60, spread: 6 * creature.size, up: 4, fall: 7, life: 1.1 });
    if (rainy.n++ < 3) logLine(shakeDryLine(myName, rainy.amount > 0.1), "creature");
  }
  rainLight.setRGB(0.8, 0.86, 1).multiplyScalar(0.16 + 0.72 * day + 0.2 * moonlit.land * (1 - day) + 0.25 * rainy.open * day);
  rainFx.update({ amount: here, camera, t, dt, wind: { x: windSign(lat) * (1 + 4 * rainy.amount), z: 0.8 }, light: rainLight, about: state.pos, landsOn: rainLands });
  sound.rain(here * (zoom < 2000 ? 1 : 0));
}
/** Where a drop comes down: { y, on (0 land, 1 a lake, 2 the sea) }. */
function rainLands(x, z) {
  const h = world.terrain.heightAt(x, z), w = waterTop(x, z);
  return w.top > h || w.lake ? { y: Math.max(h, w.top), on: w.lake ? 1 : 2 } : { y: h, on: 0 };
}
/** The camera looks past you at the bow, wide enough to hold it. */
function lookAtBow() {
  if (rainy.bow.k < 0.12) return false;
  const d = rainy.bowDir, flat = Math.hypot(d.x, d.z) || 1, e = (Math.max(4, rainy.bow.top * 0.45) * Math.PI) / 180;
  const shot = beingShot(state.pos.clone(), state.pos.clone().add(new THREE.Vector3((-d.x / flat) * Math.cos(e), Math.sin(e), (-d.z / flat) * Math.cos(e)).multiplyScalar(4000)));
  director.play("bow", simT, (ctx, age) => ({ ...shot(ctx, age), fov: 88 }), { dur: 8, blendIn: 1.2, blendOut: 1.5 });
  return true;
}
// The Moon on the water (12-22): the real Moon lays a road of glitter on the sea, lakes and rivers, and lights them a
// little; none behind cloud or a hill, or under water. Looked at every 2 s, and eased. Once a night the log says so.
// And on the land (12-23): a directional light from where the Moon is, and the clouds lit by it (skyshader.js).
const moonlit = { at: -Infinity, on: true, road: 0, night: 0, land: 0, aloft: 0, want: { road: 0, night: 0, land: 0, aloft: 0 }, said: "", saidLand: "" };
/** Point the Moon's light at p, as strong as it is tonight. */
function moonLightTick(p) {
  const dir = skyCache?.moon, on = moonlit.on && dir ? moonlit.land : 0;
  moonLight.intensity = MOONLIGHT.land * on;
  if (!on) return;
  moonLight.position.set(p.x + dir.x * 10000, p.y + dir.y * 10000, p.z + dir.z * 10000);
  moonLight.target.position.copy(p);
  moonLight.color.setRGB(...moonTint(dir.y, MOONLIGHT.blue));
}
function moonTick(t, dt, unix, sunAlt, ll, underwater) {
  const dir = skyCache?.moon;
  if (!world || !dir || state.realm || state.ride || underwater) { moonlit.at = -Infinity; moonlit.road = moonlit.night = moonlit.land = moonlit.aloft = 0; setMoonWater(null, 0, 0, t); return; }
  if (t - moonlit.at > 2) {
    const first = moonlit.at === -Infinity, p = state.pos, c = skyCache.clock;
    moonlit.at = t;
    const q = moonThrough(dir), through = world.frame.toLatLon(p.x + q.x, p.z + q.z);
    const cover = weatherHere(through.lat, through.lon, unix).cover, hidden = dir.y > -0.02 ? moonHidden(world.terrain.heightAt, { x: p.x, y: p.y + 2, z: p.z }, dir) : 1;
    moonlit.want = { ...moonOnWater({ y: dir.y, lit: c.moonLit, sunAlt, cover, hidden }), ...moonOnLand({ y: dir.y, lit: c.moonLit, sunAlt, cover }) };
    if (first) Object.assign(moonlit, moonlit.want);
    window.__dream.moonlight = { ...moonlit.want, y: dir.y, way: moonWay(dir), lit: c.moonLit, cover, hidden };
    window.__dream.moonlightOn = (on) => { moonlit.on = !!on; }; // for side-by-side checks: the land and clouds only
    const wh = waterHere(), w = wh && !bears(wh.ice) ? wh : null; // ice is land to the Moon
    if (!w && moonlit.want.land > 0.35 && dir.y > 0.08 && cover < 0.6) {
      const key = `${auroraNight(ll.lon, realNow())}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key !== moonlit.saidLand) { moonlit.saidLand = key; logLine(moonLandLine({ lit: c.moonLit, waxing: c.waxing, dir, cover }), "sky"); }
    }
    if (w && w.water !== "river" && moonlit.want.road > 0.35 && dir.y > 0.03) {
      const key = `${auroraNight(ll.lon, realNow())}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key !== moonlit.said) { moonlit.said = key; logLine(moonLine({ lit: c.moonLit, waxing: c.waxing, dir, water: w.water === "sea" ? "the sea" : w.name || (w.reservoir ? "the reservoir" : "the lake"), who: myName }), "sky"); }
    }
  }
  const k = Math.min(1, dt * 0.7);
  for (const f of ["road", "night", "land", "aloft"]) moonlit[f] += (moonlit.want[f] - moonlit[f]) * k;
  setMoonWater(dir, moonlit.road, moonlit.night, t);
}
// Rings round the Moon and the Sun (12-24): thin ice high up, ahead of the weather (halo.js). Looked at every 2 s, and
// eased; the first time one stands in a stretch of country, the log says so, and how long the weather behind it will be.
const ringed = { at: -Infinity, on: true, by: null, ring: 0, dogs: 0, want: { by: null, ring: 0, dogs: 0, seen: 0 }, said: "", since: Infinity };
function haloTick(t, dt, unix, sunAlt, sunDir, ll, underwater) {
  const moon = skyCache?.moon;
  if (!world || !moon || state.realm || state.ride) { ringed.at = -Infinity; ringed.ring = ringed.dogs = 0; ringed.want = { by: null, ring: 0, dogs: 0, seen: 0 }; return null; }
  if (t - ringed.at > 2) {
    const first = ringed.at === -Infinity;
    ringed.at = t;
    const veil = iceVeil(ll.lat, ll.lon, unix), cover = weatherHere(ll.lat, ll.lon, unix).cover;
    const w = (ringed.want = haloAt({ veil, sunAlt, moonY: moon.y, lit: skyCache.clock.moonLit, cover }));
    w.seen *= 1 - vfog.mist; // nor from down in the valley fog
    if (first) Object.assign(ringed, { ring: w.ring, dogs: w.dogs });
    window.__dream.halo = { ...w, veil, cover };
    window.__dream.haloOn = (on) => { ringed.on = !!on; }; // for side-by-side checks
    window.__dream.lookHalo = lookAtHalo;
    if (!(w.seen > 0.35) || underwater) ringed.since = Infinity;
    else ringed.since = Math.min(ringed.since, t);
    if (t - ringed.since > 5) { // in view a few seconds: waking, you may still be dropping into a valley's fog
      const key = `${w.by}:${w.by === "sun" ? Math.floor((unix + (ll.lon / 15) * 3600) / 86400) : auroraNight(ll.lon, unix)}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key !== ringed.said) {
        ringed.said = key;
        logLine(haloLine({ by: w.by, dogs: w.dogs, dir: w.by === "sun" ? sunDir : moon, hours: cloudIn((u) => weatherHere(ll.lat, ll.lon, u).cover, unix), who: myName }), "sky");
      }
    }
  }
  if (ringed.want.by) ringed.by = ringed.want.by; // the last one fades where it stood; the Sun's is long gone before the Moon's comes
  const k = Math.min(1, dt * 0.7);
  for (const f of ["ring", "dogs"]) ringed[f] += (ringed.want[f] - ringed[f]) * k;
  return ringed.on ? ringed : null;
}
/** The camera looks up past you at the ring for a few seconds, wide enough to hold it (a phone's narrow view more so). */
function lookAtHalo() {
  const dir = ringed.want.by === "sun" ? sunInfo.dir : skyCache?.moon;
  if (ringed.want.seen < 0.15 || !dir) return false;
  const at = state.pos.clone().addScaledVector(new THREE.Vector3(dir.x, dir.y, dir.z), 4000), shot = beingShot(state.pos.clone(), at);
  const fov = Math.min(100, Math.max(66, (2 * Math.atan(0.52 / camera.aspect / tallLens(camera.aspect)) * 180) / Math.PI));
  director.play("halo", simT, (ctx, age) => ({ ...shot(ctx, age), fov }), { dur: 7, blendIn: 1.2, blendOut: 1.5 });
  return true;
}
/** A tap on the open sky (d: which way): the constellation there; or else a ring round the Moon or the Sun, the aurora, and
 *  whichever constellation stands out most, taking turns when more than one is up. */
let skyTurnNo = -1;
function lookUp(d = null) {
  if (d && wish(d)) return;
  if (d && rainy.bow.k > 0.12 && -d.dot(rainy.bowDir) > 0.6) return lookAtBow(); // on the bow, or inside it
  const light = ringed.want.by === "sun" ? sunInfo.dir : skyCache?.moon, ring = ringed.want.seen >= 0.15 && !!light;
  const byRing = ring && d && d.x * light.x + d.y * light.y + d.z * light.z > 0.9; // within 26 degrees of it
  const hit = !byRing && d && starsShow() ? figureAt(d, skyCache.turn) : null;
  if (hit) return drawFigure(hit);
  if (byRing) return lookAtHalo();
  const up = [rainy.bow.k > 0.12 && lookAtBow, ring && lookAtHalo, auroraShows() && lookAtAurora, starsShow() && (() => { const f = finest(skyCache.turn, starred.f); return !!f && drawFigure(f); }), starsShow() && fell.now && lookAtShower];
  for (let i = 1; i <= up.length; i++) { const k = (skyTurnNo + i) % up.length; if (up[k]) { skyTurnNo = k; return up[k](); } }
}
// The real stars (12-28): the sky shader draws them (stars.js says where they are). Tap a constellation and it draws
// itself, line by line, holds a while and fades. Once a night, when they're out, the log says so and names the finest.
const starred = { f: null, at: -Infinity, said: "", since: Infinity, looked: -Infinity, cover: 1 };
const FIGURE_S = 11, LINES_A_S = 5;
const figureLabel = document.createElement("div");
figureLabel.className = "skyglyph";
figureLabel.hidden = true;
document.getElementById("whos").append(figureLabel);
const starsKey = () => `${auroraNight(skyCache.lon, realNow())}:${Math.round(skyCache.lat / 4)}:${Math.round(skyCache.lon / 8)}`;
/** Whether you could pick out a constellation: dark, not overcast, and out in the open. */
const starsShow = () => !!world && !!skyCache?.turn && !state.realm && !state.ride && sunState?.altitude < -8 && starred.cover < 0.75 && vfog.mist < 0.5;
function drawFigure(f) {
  starred.f = f; starred.at = simT; starred.said = starsKey(); // you've found them: no need to be told
  const bodies = [{ name: "The Moon", dir: skyCache.moon }, ...PLANETS.map((p, i) => ({ name: p[0].toUpperCase() + p.slice(1), dir: skyCache.planets[i] }))];
  logLine(figureLine(f, skyCache.turn, passing(f, skyCache.turn, bodies)), "sky");
  const m = toLocal(skyCache.turn, f.mid), flat = Math.hypot(m.x, m.z) || 1, y = Math.min(m.y, 0.94), k = Math.sqrt(1 - y * y) / flat; // not quite straight up
  const shot = beingShot(state.pos.clone(), state.pos.clone().add(new THREE.Vector3(m.x * k, y, m.z * k).multiplyScalar(4000)));
  const half = Math.tan(((f.reach + 5 + (m.y > y ? 12 : 0)) * Math.PI) / 180), fov = Math.min(100, Math.max(50, (2 * Math.atan(half / Math.min(1, camera.aspect) / tallLens(camera.aspect)) * 180) / Math.PI));
  director.play("stars", simT, (ctx, age) => ({ ...shot(ctx, age), fov }), { dur: 8, blendIn: 1.2, blendOut: 1.5 });
  return true;
}
/** What the sky shader needs of the constellation being drawn, or null. */
function starsTick(t, unix, ll, underwater) {
  if (t - starred.looked > 2) {
    starred.looked = t;
    starred.cover = world ? weatherHere(ll.lat, ll.lon, unix).cover : 1;
    const out = starsShow() && !underwater && starred.cover < 0.5;
    starred.since = out ? Math.min(starred.since, t) : Infinity;
    const best = out ? finest(skyCache.turn) : null, key = best && starsKey(); // (the first frame has no sky yet)
    if (best && t - starred.since > 9 && key !== starred.said) { starred.said = key; logLine(starsLine(best, skyCache.turn, myName), "sky"); }
    window.__dream.stars = { out, cover: starred.cover, finest: best?.name ?? null, up: skyCache?.turn ? () => figuresUp() : null, draw: (name) => { const f = figuresUp().find((o) => o.name === name); return !!f && drawFigure(f.f); } };
  }
  const age = t - starred.at, f = starred.f;
  if (!f || age > FIGURE_S || underwater || state.realm || state.ride) { figureLabel.hidden = true; return null; }
  const k = Math.min(1, age / 0.4, (FIGURE_S - age) / 1.8), m = toLocal(skyCache.turn, f.mid);
  const v = new THREE.Vector3(m.x, m.y, m.z).multiplyScalar(1e5).add(camera.position).project(camera), r = canvas.getBoundingClientRect();
  v.y -= Math.tan(((f.reach + 1.5) * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360); // under it
  figureLabel.hidden = v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95;
  figureLabel.textContent = f.name;
  figureLabel.style.transform = `translate(${((v.x + 1) / 2) * r.width + r.left}px, ${((1 - v.y) / 2) * r.height + r.top}px) translate(-50%, 0)`;
  figureLabel.style.opacity = String(k);
  return { f, drawn: age * LINES_A_S, k };
}
// Shooting stars (12-30): meteors.js works out which fall over the country round here, and the sky shader draws them. Tap one
// (or where it just was) and you wish on it. On a shower's night the log says so, and a few nights before.
const fell = { slots: new Map(), at: "", lately: [], now: null, looked: -Infinity, since: Infinity, said: "", saidFirst: "" };
/** What the sky shader needs of the ones falling now, the brightest first. unix: the real clock itself, so a star that lasts a
 *  second falls at the same moment for everyone. */
function meteorTick(t, unix, ll, underwater) {
  if (underwater || state.realm || state.ride || !skyCache?.turn || sunState.altitude > -4) { fell.lately.length = 0; fell.now = null; fell.since = Infinity; return []; }
  const here = `${Math.round(ll.lat * 2)}:${Math.round(ll.lon * 2)}`, slot = Math.floor(unix / SLOT);
  if (here !== fell.at) { fell.at = here; fell.slots.clear(); }
  for (const k of fell.slots.keys()) if (k < slot - 4 || k > slot) fell.slots.delete(k);
  for (let k = slot - 4; k <= slot; k++) if (!fell.slots.has(k)) fell.slots.set(k, meteorsIn(k, ll.lat, ll.lon));
  // (skyCache's turn is up to a second or 5 km old: nothing to the stars, a jump for something 100 km off)
  const out = [], turn = skyTurn(unix, ll.lat, ll.lon), high = Math.max(0, camera.position.y / 1000), eye = new THREE.Vector3();
  for (const ms of fell.slots.values()) for (const m of ms) {
    const f = falling(m, unix);
    if (!f) continue;
    const s = seenFrom(m, turn, high);
    if (!s || s.light < 0.08) continue;
    out.push({ ...s, ...f, km: m.km });
    if (!m.seen) eye.copy(s.b).multiplyScalar(1e5).add(camera.position).project(camera); // is it on the screen?
    if (!m.seen && eye.z < 1 && Math.abs(eye.x) < 0.95 && Math.abs(eye.y) < 0.95) { m.seen = true; fell.lately.push({ m, a: s.a, b: s.b, light: s.light, t }); }
  }
  while (fell.lately.length && t - fell.lately[0].t > TRAIN + 3) fell.lately.shift();
  if (t - fell.looked > 2) {
    fell.looked = t;
    fell.now = busiest(unix, turn);
    const out1 = starsShow() && starred.cover < 0.5, next = soon(unix, ll.lat);
    fell.since = out1 ? Math.min(fell.since, t) : Infinity;
    if (t - fell.since > 20) { // after the stars' own line
      const key = `${fell.now ? "now" : "soon"}:${(fell.now ?? next)?.s.key}:${starsKey()}`;
      if ((fell.now || next) && key !== fell.said) { fell.said = key; logLine(fell.now ? showerLine(fell.now, toLocal(turn, fell.now.s.v), myName, unix) : soonLine(next), "sky"); }
    }
  }
  const first = fell.lately.find((o) => o.light > 0.45);
  if (first && starsShow() && starred.cover < 0.5 && !fell.now && fell.saidFirst !== starsKey()) { fell.saidFirst = starsKey(); logLine(firstLine(first.b), "sky"); }
  window.__dream.meteors = { falling: out.length, list: out, lately: fell.lately, shower: fell.now && { name: fell.now.s.name, rate: fell.now.rate }, soon: soon(unix, ll.lat)?.s.name ?? null, look: lookAtShower };
  return out.sort((p, q) => q.light - p.light).slice(0, MOST);
}
/** A tap toward d on one that has just fallen: a wish. */
function wish(d) {
  const o = starsShow() ? wishedOn(d, fell.lately) : null;
  if (!o) return false;
  fell.lately.splice(fell.lately.indexOf(o), 1);
  sound.glow();
  bursts.emit({ at: state.pos.clone().add(new THREE.Vector3(0, 4 * creature.size, 0)), colors: [new THREE.Color(0xfff3b0), new THREE.Color(0x9ff0d0), new THREE.Color(0xffffff)], n: 18, spread: 2, up: 3, fall: 0.8, life: 2 });
  logLine(wishLine(o.m, myName), "sky");
  return true;
}
/** The camera looks up at a shower a while, wide, a little to one side of where it comes from (there the streaks are longer). */
function lookAtShower() {
  if (!fell.now) return false;
  const d = toLocal(skyCache.turn, fell.now.s.v), b = Math.atan2(d.x, -d.z) + 0.6, e = Math.min(0.95, Math.max(0.6, Math.asin(d.y)));
  const shot = beingShot(state.pos.clone(), state.pos.clone().add(new THREE.Vector3(Math.sin(b) * Math.cos(e), Math.sin(e), -Math.cos(b) * Math.cos(e)).multiplyScalar(4000)));
  director.play("shower", simT, (ctx, age) => ({ ...shot(ctx, age), fov: 85 }), { dur: 14, blendIn: 1.2, blendOut: 1.5 });
  return true;
}
/** For checks: the constellations wholly up here now, the finest first, with where each is. */
const figuresUp = () => allFigures.map((f) => ({ f, name: f.name, ...standing(f, skyCache.turn) })).filter((o) => o.low > 0).sort((a, b) => b.show - a.show);
// The aurora (12-19): near the magnetic poles on dark nights, curtains of light (aurora.js works out where the oval is
// and how busy the night; the sky shader draws it behind the clouds). The first night you see it in a stretch of
// country, under a sky clear enough, the log says which way to look, once a night.
const aur = { at: -Infinity, now: null, said: "", look: 0, glow: 0, cover: 0, mirror: 0, ringSaid: "" };
const AUR_SKY = new THREE.Color(0xb9a8ff), AUR_GREEN = new THREE.Color(0x5dffa0);
function auroraTick(t, unix, sunAlt, ll, underwater) {
  window.__dream.lookAurora = lookAtAurora;
  window.__dream.lookAt = lookToward;
  if (state.realm || state.ride) { aur.now = null; aur.glow = 0; aur.mirror = 0; setAuroraMirror(null, 0, unix); return null; }
  // A shot already playing (say, arriving) finishes first; then the look, if it's still soon.
  if (aur.look && !director.shot) { if (t - aur.look < 30) lookAtAurora(); aur.look = 0; }
  if (t - aur.at > 2) {
    aur.at = t;
    const a = auroraAt(ll.lat, ll.lon, unix, sunAlt);
    aur.now = a;
    const cover = world ? weatherHere(ll.lat, ll.lon, unix).cover : 0;
    aur.cover = cover;
    aur.glow = underwater ? 0 : auroraGlow(a, cover) * a.dark;
    // Water mirrors it (12-20): the sea, lakes and rivers reflect the same curtains, unless cloud hides them.
    aur.mirror = underwater ? 0 : auroraMirror(a, sunAlt, cover);
    window.__dream.aurora = { ...a, cover, kind: auroraKind(a), glow: aur.glow, mirror: aur.mirror };
    if (world && a.strength > 0.18 && cover < 0.6 && !underwater) {
      const key = `${auroraNight(ll.lon, realNow())}:${Math.round(ll.lat / 4)}:${Math.round(ll.lon / 8)}`;
      if (key !== aur.said) { aur.said = key; logLine(auroraLine(auroraKind(a), a, Math.round(ll.lat * 7 + ll.lon * 3)), "sky"); aur.look = t; }
    }
  }
  setAuroraMirror(aur.now, aur.mirror, unix);
  return aur.now;
}
/** From orbit (12-20): the first time on a day you see the oval as a ring from the globe, the log says what it is. */
function auroraRingTick(unix) {
  const r = globe.aurora();
  window.__dream.auroraRing = r;
  const n = r.north > 0.2, s = r.south > 0.2;
  if (!n && !s) return;
  const key = `${Math.floor(unix / 86400)}`;
  if (key === aur.ringSaid) return;
  aur.ringSaid = key;
  logLine(ringLine(s && !n, r.kp, n && s), "sky");
}
/** From orbit (12-25): the first time in a night the Moon lights the dark side you're looking at, the log says where it stands. */
let moonGlobeSaid = "";
function moonGlobeTick(unix, ll) {
  const m = globe.moon();
  window.__dream.moonGlobe = m;
  window.__dream.moonGlobeOn = globe.moonOn; // for side-by-side checks
  if (!m.ready || m.light < 0.35) return;
  const key = `${auroraNight(ll.lon, unix)}`;
  if (key === moonGlobeSaid) return;
  moonGlobeSaid = key;
  logLine(moonGlobeLine(m), "sky");
}
/** Whether the lights are up where you are: dark, near enough, and not hidden by cloud. */
const auroraShows = () => !!aur.now && aur.now.strength > 0.12 && aur.cover < 0.75;
/** The camera looks up past you toward the lights for a few seconds, the way it looks up at a sky being. */
// For checks: the same look-up shot toward any bearing (degrees from north) and elevation (degrees), for `dur` seconds.
function lookToward(bearingDeg, elevationDeg, dur = 7) {
  const b = (bearingDeg * Math.PI) / 180;
  const at = state.pos.clone().add(new THREE.Vector3(Math.sin(b) * 100, 100 * Math.tan((elevationDeg * Math.PI) / 180), -Math.cos(b) * 100));
  director.play("look", simT, beingShot(state.pos.clone(), at), { dur, blendIn: 0.3, blendOut: 0.5 });
}
function lookAtAurora() {
  if (!aur.now) return false;
  const { bearing, elevation } = auroraLook(aur.now), b = (bearing * Math.PI) / 180;
  const at = state.pos.clone().add(new THREE.Vector3(Math.sin(b) * 100, 100 * Math.tan((elevation * Math.PI) / 180), -Math.cos(b) * 100));
  director.play("aurora", simT, beingShot(state.pos.clone(), at), { dur: 7, blendIn: 1.2, blendOut: 1.5 });
  return true;
}
function valleyFogNear(ll) {
  if (state.realm || !world) return;
  const f = world.fogSheet.field, top = fogTopAt(f, state.pos.x, state.pos.z, vfog.grow);
  const below = vfog.amount > 0 ? fogBelow(f, state.pos.x, state.pos.z, state.pos.y, vfog.grow) : 0, kind = fogHere(top, state.pos.y, below, vfog.amount);
  window.__dream.valleyFog = { ...window.__dream.valleyFog, top, below, kind, triangles: world.fogSheet.triangles };
  if (!kind) return;
  const key = `${fogNight(ll.lon, realNow())}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
  if (key === vfog.said) return;
  vfog.said = key;
  logLine(fogLine(kind, Math.round(ll.lat * 7 + ll.lon * 3)), "sky");
}
// Lake breezes (12-14): a big lake breathes a breeze as the sea does. The sky shows it; on a summer afternoon by its shore
// (or a night out on it), the log names it, once a day (or night) for each stretch of country (~220 km).
let lakeBreezeSaid = "";
function lakeBreezeNear(ll) {
  if (state.realm || !world) return;
  const now = realNow(), b = seaBreeze(ll.lat, ll.lon, now);
  const shore = skyPass.shoreAt(state.pos.x, state.pos.z), coast = skyPass.coastAt(state.pos.x, state.pos.z), kind = lakeBreezeHere(shore, coast, b, ll.lat);
  window.__dream.lakeBreeze = { kind, shore, coast, day: b.day, night: b.night };
  if (!kind) return;
  const day = Math.floor((now + (ll.lon / 15) * 3600 + (kind === "day" ? 0 : 43200)) / 86400);
  const key = `${kind}:${day}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
  if (key === lakeBreezeSaid) return;
  lakeBreezeSaid = key;
  const lake = world.inland.nearestBigLake(state.pos.x, state.pos.z, kind === "day" ? 40000 : 150000); // out on the water, the lake's own shore can be far
  logLine(lakeBreezeLine(kind, lake?.name, Math.round(ll.lat * 7 + ll.lon * 3)), "sky");
}
// Valley winds (12-13): on a summer afternoon among mountains the air climbs the slopes and every summit wears a cap of
// cumulus. The sky shows it; on the first such afternoon in a stretch of country (~220 km), the log names it, once a day.
let valleySaid = "";
function valleyHere(ll) {
  if (state.realm) return;
  let ridge = 0; // the most any land within ~8 km stands above its broad surroundings (m)
  for (let dz = -8000; dz <= 8000; dz += 4000) for (let dx = -8000; dx <= 8000; dx += 4000) {
    const r = skyPass.reliefAt(state.pos.x + dx, state.pos.z + dz);
    if (r) ridge = Math.max(ridge, r.height - r.broad);
  }
  const now = realNow(), v = valleyWind(ll.lat, ll.lon, now), on = v.day * v.grow > 0.6 && ridge >= VALLEY_RISE[1];
  window.__dream.valley = { ...v, ridge, on };
  if (!on) return;
  const key = `${Math.floor((now + (ll.lon / 15) * 3600) / 86400)}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
  if (key === valleySaid) return;
  valleySaid = key;
  logLine(valleyLine(Math.round(ll.lat * 7 + ll.lon * 3)), "sky");
}
// Monsoons (12-06): where the year has a wet season and a dry one, you're told which it is when you come there (once for
// each stretch of country, about 220 km, and again if the season has turned). The sky shows it; this names it.
let seasonSaid = "";
function seasonHere(ll) {
  const s = seasonAt(ll.lat, realNow(), skyPass.coastAt(state.pos.x, state.pos.z), ll.lon);
  const key = s ? `${s.kind}${s.west ? "w" : ""}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}` : "";
  window.__dream.season = s;
  if (key === seasonSaid) return;
  seasonSaid = key;
  if (s) logLine(seasonLine(s), "sky");
}
// The land's own seasons (12-28; seasons.js): what the year has done to the country you've come to, said once a stretch.
let landSaid = "";
function landHere(ll) {
  if (!world || state.mode === "water") return;
  const p = state.pos, h = world.terrain.heightAt(p.x, p.z);
  if (h < 3) return;
  const k = koppenAt(ll.lat, ll.lon), relief = world.terrain.reliefAt(p.x, p.z), biome = biomeFor(k, relief, ll.lat, h), s = landSeason(k, ll.lat, realNow(), relief, h), kind = landKind(biome, s);
  window.__dream.land = { ...s, biome, kind };
  const key = kind ? `${kind}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}` : "";
  if (!key || key === landSaid) return;
  landSaid = key;
  logLine(landLine(kind, Math.round(ll.lat * 5 + ll.lon * 3)), "tree");
}
// Inland water (11-14): rivers and lakes are water now, not land. Walking into one, you're told which (once, until you've
// been out of it for a while), so a river has a name where you meet it.
const wading = { key: "", since: 0 }, onIce = { at: -Infinity, under: -Infinity };
function wade() {
  if (!world || state.ride || state.realm || (state.mode !== "ground" && state.mode !== "water")) return;
  const lk = state.mode === "water" ? world.inland.lakeAt(state.pos.x, state.pos.z) : null;
  const now0 = realNow(), floe = lk ? null : state.mode === "ground" ? seaIceAt(state.pos.x, state.pos.z) : null;
  if (floe?.bears) {
    if (now0 - onIce.at > 300) logLine(ontoLine(floe.cm, floe.fast, myName), "note"); // once, until you've been off it a while
    onIce.at = now0;
    return;
  }
  if (state.mode === "water" && !lk) { // the sea says nothing as you swim it, but for its ice overhead
    if (underSeaIce()) { if (now0 - onIce.under > 300) logLine(UNDER, "note"); onIce.under = onIce.at = now0; }
    return;
  }
  const w = lk ? { kind: "lake", name: lk.name, reservoir: lk.reservoir, level: lk.level, swim: true, ice: lk.ice } : world.inland.wadingAt(state.pos.x, state.pos.z, state.pos.y), now = realNow();
  if (w?.kind === "lake") { const ll = world.frame.toLatLon(state.pos.x, state.pos.z); w.warmth = lakeWarmth(ll.lat, w.level, now); }
  if (!w) { if (wading.key && now - wading.since > 60) wading.key = ""; return; }
  const key = `${w.kind}:${w.name}`;
  wading.since = now;
  if (key === wading.key) return;
  wading.key = key;
  logLine(w.ice > 0 ? iceLine(w) : wadeLine(w), "note");
}
// Ice under you: a frozen lake sings now and then as the cold tightens it. The first time, the log says what that was.
const singing = { at: 0, said: false, n: 0 };
function iceSings(t) {
  const f = state.mode === "ground" && !state.realm && !state.ride && world ? world.inland.frozenAt(state.pos.x, state.pos.z) : null;
  if (!f?.lake || f.lake.area < 1) { singing.at = 0; return; }
  if (!singing.at) singing.at = t + 9;
  if (t < singing.at) return;
  singing.at = t + 25 + ((singing.n++ * 17) % 40);
  sound.ice(true);
  if (!singing.said) { singing.said = true; logLine(SINGS, "note"); }
}
// The current carries a wader who stands still (Jason, 11-19: "Yes, fun!"); walking, even upstream, it leaves you be.
const drift = { still: 0, said: "" };
function riverDrift(thrust, dt) {
  const w = state.mode === "ground" && !state.realm && !state.ride && !state.target && thrust === 0 && Math.abs(state.speed) < 0.5 ? world?.inland.wadingAt(state.pos.x, state.pos.z, state.pos.y) : null;
  if (!w || !w.flow) { drift.still = 0; return; }
  drift.still += dt;
  const v = currentOf(w.flow, drift.still);
  if (!v) return;
  state.pos.x += v.x * dt;
  state.pos.z += v.z * dt;
  if (drift.still > 2 && drift.said !== wading.key) { drift.said = wading.key; logLine(currentLine(w.name), "note"); }
}
// ---- Riding a river (the watersheds' "enter" stage; Jason, 11-19: "Riding a river should have speed based on depth and
// flow volume") ----
// Face downstream in a flowing river and E: the river takes you, as fast as its depth (from how much water it carries,
// riverride.js) says. Steer across it; it flows on from piece to piece of the river's line as the world regrows round
// you; Shift, ▼ or E steps you out onto the bank; at the sea it lets you go.
/** How much water the river carries here, from your basin's main stem if this is it, else from its rank. */
function riverHere(r, x, z) {
  const ll = world.frame.toLatLon(x, z), b = basinHere.b, q = b && b.kind === "river" ? questOf(b.key) : null;
  const near = q ? nearestOnStem(q.line, ll.lat, ll.lon) : null;
  const bare = (n) => (n || "").toLowerCase().replace(/\b(river|rio|río|rivière|fleuve)\b/g, "").trim();
  const onStem = near && (near.km < 6 || (near.km < 25 && bare(r.name) && bare(r.name) === bare(b.river)));
  return riverAt(onStem ? { basinKm2: b.area, lenKm: q.len, sFromSeaKm: near.s } : { rank: r.rank });
}
function startFloat(at) {
  if (!go("float")) return;
  clearTarget();
  const info = riverHere(at.r, state.pos.x, state.pos.z);
  state.float = { r: at.r, k: at.k, t: at.t, off: 0, v: Math.max(2, Math.abs(state.speed)), info, world, since: simT, name: at.r.name };
  state.speed = 0; state.vy = 0; state.mode = "water";
  sound.splash();
  logLine(rideLine(at.r.name, info), "note");
  scanAt = 0;
}
function endFloat(how) {
  const f = state.float;
  if (!f || !go("ashore")) return;
  state.float = null;
  const p = state.pos, h = world.terrain.heightAt(p.x, p.z);
  if (how === "sea" || h < 0) { state.mode = "water"; logLine(`${f.name ? `The ${f.name}` : "The river"} gives you to the sea.`, "note"); }
  else {
    // Out onto the bank on the side you're nearer.
    const here = pointAt(f.r.line, f.k, f.t), side = f.off >= 0 ? 1 : -1, nx = -here.dz * side, nz = here.dx * side;
    p.x = here.x + nx * (f.r.width / 2 + 6); p.z = here.z + nz * (f.r.width / 2 + 6);
    p.y = Math.max(0, world.terrain.heightAt(p.x, p.z)); state.mode = "ground";
    if (how === "end") logLine(`${f.name ? `The ${f.name}` : "The river"} slows, and sets you down on the bank.`, "note");
    if (how === "ice") logLine(`${f.name ? `The ${f.name}` : "The river"} goes in under the ice here, and leaves you on the bank.`, "note");
  }
  state.speed = 0; state.vy = 0; scanAt = 0;
}
function floatStep(dt) {
  const f = state.float, manual = input();
  if (acts.letGo.pressed && simT - f.since > 0.6) return endFloat("ashore"); // Shift, S, ▼, B, as off a highway
  if (f.world !== world) {
    // The world regrew round you: find the river again where you are.
    const again = world.inland.rideFrom(state.pos.x, state.pos.z, 400);
    if (!again) return endFloat("end");
    Object.assign(f, { r: again.r, k: again.k, t: again.t, world, off: Math.max(-again.r.width / 2, Math.min(again.r.width / 2, f.off)) });
  }
  f.v += (f.info.speed - f.v) * Math.min(1, dt * 0.6); // the river's own pace, picked up over a few seconds
  let n = alongRiver(f.r.line, f.k, f.t, f.v * dt);
  if (n.end) {
    const end = f.r.line[f.r.line.length - 1], on = world.inland.riverOnFrom(end[0], end[1], f.r.name, f.r);
    if (on && world.inland.frozenAt(on.line[0][0], on.line[0][1])) return endFloat("ice");
    if (on) { f.r = on; n = alongRiver(on.line, 0, 0, n.over); if (n.end) n = { k: 0, t: 0 }; f.info = riverHere(on, end[0], end[1]); if (on.name && on.name !== f.name) { f.name = on.name; logLine(rideLine(on.name, f.info), "note"); } }
    else { const p = state.pos; p.x = end[0]; p.z = end[1]; return endFloat(world.terrain.heightAt(end[0], end[1]) < 2 ? "sea" : "end"); }
  }
  f.k = n.k; f.t = n.t;
  const here = pointAt(f.r.line, f.k, f.t), half = Math.max(0, f.r.width / 2 - 3);
  f.off = Math.max(-half, Math.min(half, f.off - manual.turn * 12 * dt)); // steer across it
  const p = state.pos, nx = -here.dz, nz = here.dx;
  p.x = here.x + nx * f.off; p.z = here.z + nz * f.off;
  const ground = world.terrain.heightAt(p.x, p.z);
  if (ground < -2) return endFloat("sea");
  if (world.inland.frozenAt(p.x, p.z)) return endFloat("ice");
  p.y = Math.max(ground, 0) + 0.6;
  const want2 = Math.atan2(-here.dx, -here.dz);
  state.heading += Math.atan2(Math.sin(want2 - state.heading), Math.cos(want2 - state.heading)) * Math.min(1, dt * 3);
  state.mode = "water";
  if (Math.hypot(p.x, p.z) > 15000 && allows("regrowFar") && !rebuilding) {
    const ll = world.frame.toLatLon(p.x, p.z);
    regrow(ll.lat, ll.lon, (w) => { swapWorld(w); setStatus(""); });
  }
}
// Watersheds, the first stage (Jason, 11-10: "All 3, in stages"; know, see, enter): the first time you're in a basin you
// know it. Its name, where its rain goes, and that it begins somewhere upstream (the clues come later); into your atlas.
const basinHere = { b: null };
function knowBasin(ll) {
  ensureBasins(ll.lat, ll.lon).then(() => {
    const b = basinNow(ll);
    basinHere.b = b;
    if (!b || been.basins[b.key] != null) return;
    been.basins[b.key] = Math.round(realNow());
    keepAtlas();
    sound.chime();
    logLine(knowLine(b), "note");
    if (b.kind === "river" || b.kind === "lake") ensureQuests().then(() => {
      const q = questOf(b.key);
      if (!q) return;
      const t = questTarget(q, been.ways, been.springs, [ll.lat, ll.lon]);
      if (!t) return;
      const w = q.ways[t.i], d = questMetres([ll.lat, ll.lon], t.at), dir = compassWords(questBearing([ll.lat, ll.lon], t.at));
      logLine(`Its waymarks stand by the water, from near the sea up to near its source: the nearest, ${kmText(d)} ${dir}${w?.town ? ` (${w.townKm <= 15 ? "by" : "near"} ${w.town})` : ""}. ${wearing(inv, "rivercompass") ? "Your river compass points the way." : "A river compass, worn, would point the way."}`, "note");
    });
  });
}
/** The basin a place drains to: by the ridges of the land you're in, where they've been worked out, else by the tiles. */
function basinNow(ll) {
  const p = world?.divides && world.frame.toLocal(ll.lat, ll.lon), id = p ? world.divides.sideAt(p.x, p.z) : null;
  return id === null ? basinAt(ll.lat, ll.lon) : basinOfId(id);
}
// The divides in the world (12-27; divides.js, dividefx.js), the last of the watersheds' "see": the ridges where the rain
// parts, as blue light, while you wear the river compass. Compass or not, stepping over one is said (once in five minutes
// for a pair of basins), and on the line itself you can let a drop of water fall, and see it part.
const parting = { world: null, x: 0, z: 0, side: null, said: new Map(), seen: new Set(), at: 0 };
/** A basin, and how far and which way its rain has to go from here, for the words. */
const rainFrom = (id, here) => { const b = basinOfId(id); return { b, away: b && (b.kind === "river" || b.kind === "lake") ? `${kmText(questMetres(here, b.mouth))} ${compassWords(questBearing(here, b.mouth))}` : "" }; };
const pairOf = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
function divideTick(t) {
  const D = world?.divides, p = state.pos;
  const shown = !!D && wearing(inv, "rivercompass") && !state.realm && !state.ride;
  if (world) world.divideFx.group.visible = shown && zoom < 120000;
  if (!D || state.realm || state.ride || !allows("reach")) { parting.world = null; return; }
  if (t - parting.at < 0.2) return;
  parting.at = t;
  const moved = Math.hypot(p.x - parting.x, p.z - parting.z), side = D.sideAt(p.x, p.z), was = parting.world === world && moved < 400 ? parting.side : null;
  Object.assign(parting, { world, x: p.x, z: p.z, side });
  if (side === null) return;
  const ll = world.frame.toLatLon(p.x, p.z), here = [ll.lat, ll.lon];
  if (was !== null && was !== side) {
    const pair = pairOf(was, side);
    if (t - (parting.said.get(pair) ?? -Infinity) > 300) {
      parting.said.set(pair, t);
      const line = crossLine(rainFrom(was, here), rainFrom(side, here));
      if (line) logLine(line, "note");
    }
    return;
  }
  // The first time the compass shows you one near by, what it is.
  if (parting.since?.world !== world || parting.since.side !== side) parting.since = { world, side, t }; // after the basin itself has been named
  const n = shown && t - parting.since.t > 12 ? D.nearest(p.x, p.z, 3000) : null;
  if (!n || n.d < 150) return;
  const { left, right } = D.sidesOf(n), other = left === side ? right : left;
  if (left === null || right === null || left === right || (left !== side && right !== side) || parting.seen.has(pairOf(left, right))) return;
  parting.seen.add(pairOf(left, right));
  logLine(sightLine(basinOfId(side), basinOfId(other), kmText(n.d), compassWords(bearingOf(n.x - p.x, n.z - p.z))), "note");
}
/** Letting a drop fall on the divide: half of it runs off each way, and the log says how far each has to go. */
function partWater(n) {
  const { left, right } = world.divides.sidesOf(n), ll = world.frame.toLatLon(n.x, n.z), here = [ll.lat, ll.lon];
  const half = (id, s) => ({ ...rainFrom(id, here), way: compassWords(bearingOf(n.uz * s, -n.ux * s)) });
  const a = half(left, 1), b = half(right, -1), y = Math.max(0, world.terrain.heightAt(n.x, n.z));
  sound.bubble(3);
  world.divideFx.pulse(simT);
  for (const s of [1, -1]) for (let k = 0; k < 7; k++) { // two trails of drops, down either side
    const x = n.x + n.uz * s * (0.8 + k * 1.7), z = n.z - n.ux * s * (0.8 + k * 1.7), g = Math.max(0, world.terrain.heightAt(x, z));
    bursts.emit({ at: new THREE.Vector3(x, g + 1.6 - k * 0.1, z), colors: [new THREE.Color(0xffffff), new THREE.Color(0x6fd8ff)], n: 3, spread: 0.5, up: 1.5, fall: 5, life: 1.4 + k * 0.25, ground: Math.min(y, g) + 0.3 });
  }
  const apart = a.b?.kind === "river" && b.b?.kind === "river" ? kmText(questMetres(a.b.mouth, b.b.mouth)) : "";
  logLine(partLine(a, b, apart), "note");
}
// ---- River quests (quests.js, waymarks.js; Jason, 11-10: "Rivers way, but in reverse; you get the quest when you reach
// the basin, then clues point you to the headwaters. The headwaters have a special shrine and unique unlock") ----
/** The waymarks (and woken springs) to build: all of them; each world keeps those within reach. */
function waymarkItems() {
  const out = [];
  for (const q of allQuests()) {
    q.ways.forEach((w, i) => out.push({ key: `way:${q.key}:${i}`, kind: "way", quest: q.key, i, lat: w.at[0], lon: w.at[1], read: been.ways[wayKey(q, i)] != null }));
    if (springAwake(q, been.ways, been.springs)) out.push({ key: `spring:${q.key}`, kind: "spring", quest: q.key, i: q.ways.length, lat: q.source.at[0], lon: q.source.at[1], done: been.springs[q.key] != null });
  }
  return out;
}
const refreshWaymarks = () => { if (world) world.waymarks.set(waymarkItems()); };
ensureQuests().then(refreshWaymarks);
const riverWords = (q) => { const b = basinByKey(q.key); return { label: b?.label ?? q.key, river: b?.river ?? null }; };
/** The clouds clear along a stretch of a river (the water carried you along it), from s0 to s1 km from the sea. */
function clearAlong(q, s0, s1) {
  for (const [la, lo] of densify(stretch(q, s0, s1), 0.1)) been.seen.add(cellOf(la, lo));
}
/** Reading a waymark: what it says, into your atlas; read already, the water carries you up to the next. */
function touchWaymark(w) {
  const q = questOf(w.quest);
  if (!q) return;
  const key = wayKey(q, w.i);
  if (been.ways[key] == null) {
    been.ways[key] = Math.round(realNow());
    keepAtlas();
    refreshWaymarks();
    sound.chime();
    bursts.emit({ at: new THREE.Vector3(w.x, w.y + 3, w.z), colors: [new THREE.Color(0x6fd8ff), new THREE.Color(0xffffff)], n: 16, spread: 3, up: 2, fall: 0.8, life: 1.6 });
    logLine(clueLine(q, w.i, riverWords(q)), "note");
    return;
  }
  const next = w.i < q.ways.length - 1 ? { kind: "way", i: w.i + 1, at: q.ways[w.i + 1].at } : { kind: "spring", at: q.source.at };
  followRiver(q, q.ways[w.i].s, next);
}
/** The water carries you up (or down) a river to a little below a waymark or the spring: free, and the map draws it. */
function followRiver(q, fromS, t, down = false) {
  if (!allows("travel")) return;
  const toS = t.kind === "spring" ? q.len : q.ways[t.i].s, km = Math.abs(toS - fromS);
  clearAlong(q, Math.min(fromS, toS), Math.max(fromS, toS));
  keepAtlas();
  const w = t.kind === "way" ? q.ways[t.i] : q.source, at = w.town ? `, ${w.townKm <= 15 ? "by" : "near"} ${w.town}` : "";
  const l = down ? { lat: t.at[0] - 40 / 111320, lon: t.at[1], heading: 0 } : landing(q, t);
  sound.whoosh();
  // Set down in an estuary or a lake? Step onto the nearest dry ground on the way to it (a creature that can't swim
  // would be a long time crossing 1.5 km of water).
  const after = (wd) => {
    if (wd.terrain.heightAt(state.pos.x, state.pos.z) > 0.5) return;
    const g = wd.frame.toLocal(t.at[0], t.at[1]), dx = g.x - state.pos.x, dz = g.z - state.pos.z, L = Math.hypot(dx, dz) || 1;
    for (let r = 50; r <= L + 300; r += 50) {
      const x = state.pos.x + (dx / L) * r, z = state.pos.z + (dz / L) * r, h = wd.terrain.heightAt(x, z);
      if (h > 0.5) { state.pos.set(x, h + 2, z); return; }
    }
  };
  teleport({ name: t.kind === "spring" ? `the spring of the ${riverWords(q).river ?? riverWords(q).label}` : `waymark ${t.i + 1}`, lat: l.lat, lon: l.lon, alt: 2, heading: l.heading, zoom: ZOOM_HOME, after,
    say: down ? `The water carries you ${Math.round(km).toLocaleString("en")} km down to the sea${at}.` : `The water carries you ${Math.round(km).toLocaleString("en")} km upstream${at}. ${t.kind === "spring" ? "The spring is just ahead, by the water." : "The waymark is just ahead, by the water."}`,
    status: down ? "the water carries you down…" : "the water carries you upstream…" });
}
/** The spring at a river's source: its stone, its song, the whole river on your map; after, the water carries you down. */
function touchSpring(w) {
  const q = questOf(w.quest);
  if (!q) return;
  if (been.springs[q.key] != null) { followRiver(q, q.len, { kind: "way", i: 0, at: q.ways[0].at }, true); return; }
  been.springs[q.key] = Math.round(realNow());
  clearAlong(q, 0, q.len);
  keepAtlas();
  refreshWaymarks();
  sound.river(songOf(q));
  const st = stoneOf(q), c = new THREE.Color().setHSL(st.hue, 0.8, 0.65);
  bursts.emit({ at: new THREE.Vector3(w.x, w.y + 2, w.z), colors: [c, new THREE.Color(0x7fffe0), new THREE.Color(0xffffff)], n: 40, spread: 5, up: 4, fall: 0.6, life: 3 });
  const { river, label } = riverWords(q);
  logLine(`You drink from the spring of the ${river ?? label}, ${Math.round(q.len).toLocaleString("en")} km from the sea. A spring stone rises from the water, the river's own: it hums its river, from here down to the sea. The whole river shines on your map now, and the water will carry you back down it.`, "shrine");
}
/** Where the river compass points now (the basin you're in), or null: { t, q, d (m), rel (degrees off your heading) }. */
function compassNow() {
  if (!wearing(inv, "rivercompass") || !world || state.realm || state.ride || !basinHere.b) return null;
  const q = questOf(basinHere.b.key);
  if (!q) return null;
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z), here = [ll.lat, ll.lon], t = questTarget(q, been.ways, been.springs, here);
  if (!t) return null;
  const facing = (-state.heading * 180) / Math.PI;
  return { t, q, d: questMetres(here, t.at), rel: questBearing(here, t.at) - facing };
}
/** Walking up to a shrine puts it in your atlas. */
function discoverShrines() {
  if (!world) return;
  for (const s of world.shrines.near(state.pos.x, state.pos.z, RANGE.shrine + 6)) {
    if (found[s.key]) continue;
    found[s.key] = { lat: s.lat, lon: s.lon, spell: s.spell, at: Math.round(realNow()) };
    keepAtlas();
    logLine(`You've found ${SPELLS[s.spell].name}. You can travel back to it from your atlas.`, "shrine");
  }
}
const foundList = () => [
  ...Object.entries(found).filter(([, f]) => SPELLS[f.spell]).map(([key, f]) => ({ key, ...f, colour: KIND_COLOUR[SPELLS[f.spell].kind] })),
  ...Object.keys(been.nodes).map((i) => { const n = network().nodes[i]; return n && { key: `node${i}`, lat: n.lat, lon: n.lon, colour: 0xffe9a8 }; }).filter(Boolean),
  ...LANDMARKS.filter((l) => been.marks[l.name] != null).map((l) => ({ key: `mark:${l.name}`, lat: l.lat, lon: l.lon, colour: 0xb9f0ff })),
];
/** Off to a place in your atlas: a shrine (22 m south of it, facing it), a ley node, or a landmark you've been to. */
function travelToShrine(key) {
  if (key.startsWith("way:") || key.startsWith("spring:")) { // 25 m south of it, facing it
    const [kind, qk, i] = key.split(":"), q = questOf(qk);
    const at = !q ? null : kind === "spring" ? (been.springs[qk] != null ? q.source.at : null) : been.ways[`${qk}:${i}`] != null ? q.ways[Number(i)]?.at : null;
    if (at) teleport({ name: kind === "spring" ? `the spring of the ${riverWords(q).river ?? riverWords(q).label}` : `waymark ${Number(i) + 1} of the ${riverWords(q).river ?? riverWords(q).label}`, lat: at[0] - 25 / 111320, lon: at[1], alt: 2, heading: 0, zoom: ZOOM_HOME });
    return;
  }
  if (key.startsWith("node")) {
    const i = Number(key.slice(4)), n = network().nodes[i];
    if (n && been.nodes[i] != null) teleport({ name: nodeTitle(n), lat: n.lat - 30 / 111320, lon: n.lon, alt: 2, heading: 0, zoom: ZOOM_HOME * 1.5 }); // before its stones, facing them
    return;
  }
  if (key.startsWith("mark:")) {
    const l = LANDMARKS.find((q) => q.name === key.slice(5));
    if (l && been.marks[l.name] != null) teleport(l);
    return;
  }
  const f = found[key];
  if (!f) return;
  teleport({ name: SPELLS[f.spell].name, lat: f.lat - 22 / 111320, lon: f.lon, alt: 2, heading: 0, zoom: ZOOM_HOME });
}
let atlasView = null;
function castSpell(sh) {
  const def = SPELLS[sh.spell], cur = spells[def.kind];
  // Asleep, it does nothing; resting, it has given you its gift this waking.
  const st = shrineStateOf(sh);
  if (st === "asleep" && canWake(sh)) { // the rhizome's shrine waking: it wakes for you, once a moon
    Object.assign(shrineWoken, oncePer(shrineWoken, lunationOf(realNow()), sh.key).next);
    try { localStorage.setItem(WOKEN_KEY, JSON.stringify(shrineWoken)); } catch { /* private mode */ }
    logLine(`${capital(def.name)} wakes for you.`, "shrine");
  } else if (st === "asleep") { logLine(`${capital(def.name)} sleeps. It wakes ${WAKES[sh.spell].when}.${hasPower("shrinewake") ? " (You've woken it once this moon.)" : ""}`, "shrine"); return; }
  if (st === "resting") { logLine(`${capital(def.name)} rests: it has given you its gift this waking. It wakes again ${WAKES[sh.spell].when}.`, "shrine"); return; }
  if (sh.key !== "test") {
    Object.assign(shrineUsed, oncePer(shrineUsed, wakingOf(sh), sh.key, realNow()).next);
    try { localStorage.setItem(SHRINES_KEY, JSON.stringify(shrineUsed)); } catch { /* private mode */ }
    if (world) world.shrines.setStates(shrineStateOf);
  }
  if (cur && cur.id === sh.spell && cur.endAt === null) {
    if (sh.spell !== "turning" && sh.spell !== "days") cur.t0 = Math.max(cur.t0, simT - EASE_S); // another minute, at full strength
    cur.key = sh.key;
  } else {
    if (cur) endSpell(def.kind, true);
    spells[def.kind] = { id: sh.spell, t0: simT, endAt: null, key: sh.key };
    if (sh.spell === "mask") swapBody(generateCreature(hashString(`${sh.key}:${masks++}`))); // the same masks, in the same order, for everyone
  }
  if (sh.spell === "soaring") zoomGoal = LIFT_TO.soaring; // up, and up, to the whole Earth
  sound.shrine(def.kind);
  bursts.emit({ at: new THREE.Vector3(sh.x, sh.y, sh.z), colors: [new THREE.Color(KIND_COLOUR[def.kind]), new THREE.Color(0xffffff)], n: 26, spread: 2.5, up: 3, fall: 0.5, life: 2.2 });
  logLine(def.line, "shrine");
  if (sh.key !== "test" && !dreamtNow(sh)) logLine("Its dream is open while the spell holds: touch the shrine again to go in.", "shrine");
}
/** Escape: every spell eases off. */
function endSpells() {
  let any = false;
  for (const k of Object.keys(spells)) if (spells[k] && spells[k].endAt === null) { spells[k].endAt = simT; any = true; }
  return any;
}
/** After the director has placed the camera: the upturned sky, the slow turning, the fisheye's wide eye. */
function cameraSpell() {
  const c = spellNow("camera");
  if (c.id === "upturned") camera.rotateZ(Math.PI * c.w);
  else if (c.id === "turning") camera.rotateZ(turnOf(c.age) * c.fade);
  else if (c.id === "fisheye") { camera.fov += (118 - camera.fov) * c.w; camera.updateProjectionMatrix(); }
}
/** What the full-screen pass does this frame. */
function worldSpell() {
  const w = spellNow("world"), c = spells.camera?.id === "fisheye" ? spellNow("camera") : null;
  worldview.uniforms.uHue.value = w.id === "colours" ? w.w : 0;
  worldview.uniforms.uKaleido.value = w.id === "kaleido" ? w.w : 0;
  worldview.uniforms.uMelt.value = w.id === "melt" ? w.w : 0;
  worldview.uniforms.uBarrel.value = c ? c.w * 0.8 : 0;
}
// ---- The astrological clock (astro.js): the Moon and the planets where they really are ----
let skyCache = null;
/** Directions to the Moon and the planets from here, at time t (unix s), refreshed once a second (or every frame while
 * the spinning days race the whole sky). { moon, planets: [8], clock } in the local frame. */
function skyNow(t, ll, simTime) {
  if (skyCache && Math.abs(t - skyCache.t) < 1 && Math.abs(ll.lat - skyCache.lat) < 0.05 && Math.abs(ll.lon - skyCache.lon) < 0.05) return skyCache;
  const clockNow = skyClock(t), dir = (b) => sunDirection(horizontal(b, t, ll.lat, ll.lon));
  const by = Object.fromEntries(clockNow.bodies.map((b) => [b.body, b]));
  skyCache = { t, lat: ll.lat, lon: ll.lon, clock: clockNow, turn: skyTurn(t, ll.lat, ll.lon), moon: dir(by.moon), planets: PLANETS.map((p) => dir(by[p])) };
  return skyCache;
}
/** "☉♏17 ☽♏19 ☿♏6℞ …": where each body is in the tropical zodiac, ℞ when it's retrograde. */
/** U+FE0E after a symbol asks for its text form: ♏ as a glyph, not a purple emoji tile (Windows draws those). */
const TEXT = "\uFE0E";
function clockLine() {
  if (!skyCache) return "";
  const c = skyCache.clock, phase = c.moonLit < 0.03 ? "NEW MOON" : c.moonLit > 0.97 ? "FULL MOON" : `MOON ${Math.round(c.moonLit * 100)}% ${c.waxing ? "WAXING" : "WANING"}`;
  return `${c.bodies.map((b) => { const z = zodiac(b.lon); return `${b.glyph}${TEXT}${z.glyph}${TEXT}${Math.floor(z.deg)}${b.retro ? "℞" : ""}`; }).join(" ")}  ·  ${phase}`;
}
// Small glyphs under the Moon and each planet when they're up and on screen.
const skyLabels = Object.fromEntries(["moon", ...PLANETS].map((b) => {
  const el = document.createElement("div");
  el.className = "skyglyph";
  el.textContent = GLYPH[b] + TEXT;
  el.hidden = true;
  document.getElementById("whos").append(el);
  return [b, el];
}));
function placeSkyLabels(day) {
  const r = canvas.getBoundingClientRect(), v = new THREE.Vector3();
  const show = (el, d, below) => {
    if (!d || d.y < 0.02 || zoom > GLOBE_AT) { el.hidden = true; return; }
    v.set(d.x, d.y - below, d.z).multiplyScalar(1e5).add(camera.position).project(camera);
    el.hidden = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
    if (!el.hidden) { el.style.transform = `translate(${((v.x + 1) / 2) * r.width + r.left}px, ${((1 - v.y) / 2) * r.height + r.top}px) translate(-50%, 0)`; el.style.opacity = String(0.45 + 0.55 * (1 - day)); }
  };
  if (!skyCache) return;
  show(skyLabels.moon, skyCache.moon, 0.08);
  PLANETS.forEach((p, i) => show(skyLabels[p], skyCache.planets[i], 0.05));
}
/** The HUD's line for spells in force: "GIANT 42 S · TURNING 12 S". */
function spellsLine() {
  const out = Object.values(spells).filter(Boolean).map((s) => `${SPELLS[s.id].short} ${Math.max(0, Math.ceil(SPELL_S - (simT - s.t0)))} S`);
  const f = Math.ceil(featherLeft());
  if (f > 0) out.push(`FAR FEATHER ${Math.floor(f / 60)}:${String(f % 60).padStart(2, "0")}`);
  return out.join("  ·  ");
}
// Escape lifts the spells, unless it's closing a sheet or the say box (those listeners run after this one).
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !document.getElementById("sheet").hidden || !document.getElementById("sayform").hidden) return;
  if (state.realm) { logLine("You wake before the dream is done. It stays open while the shrine is awake.", "shrine"); exitDream(); return; }
  if (endSpells()) logLine("You shake off the spells.", "shrine");
}, { capture: true });
let sunInfo = { dir: null, gold: 0 };
const establishing = () => director.play("arrive", simT, arriveShot(state.heading, cameraRig(), 3.5), { dur: 3.5, blendIn: 0, blendOut: 1.4, start: true });
// ?heading= (degrees clockwise from north) and ?alt= (metres above the ground
// or sea) make a view reproducible.
const headingParam = params.get("heading"), altParam = params.get("alt");
const state = { pos: new THREE.Vector3(), heading: headingParam !== null ? (-Number(headingParam) * Math.PI) / 180 : spawnRand() * Math.PI * 2, speed: 0, vy: 0, mode: "air", ride: null, captureCooldown: 0 };

// ---- The world around us (rebuilt as we travel) ----
// Only the newest request may swap in, so a slow regrow can't land after a
// newer one (say, after a ride).
let world = null, rebuilding = false, worldToken = 0;
async function buildWorld(lat, lon) {
  const frame = makeFrame(lat, lon);
  const water = ensureWater(lat, lon); // the rivers and lakes, fetched while the terrain loads
  const icy = ensureSeaIce(lat, lon); // the climate of the coasts round a cold sea, for its ice
  // Where rivers end (salmon come only from the open sea) and where the divides run: the basin tiles under it, and the waymarks.
  const drains = Promise.all([[0.3, 0.3], [0.3, -0.3], [-0.3, 0.3], [-0.3, -0.3]].map(([a, o]) => ensureBasins(lat + a, lon + o / Math.cos((lat * Math.PI) / 180))).concat(ensureQuests())).catch(() => {});
  const terrain = await buildTerrain(frame, lat, lon);
  await water;
  await drains;
  const inland = buildInland(frame, terrain);
  await icy;
  const seaIce = buildSeaIce(frame, terrain.heightAt);
  terrain.wet = inland.wet; terrain.nearWet = inland.nearWet; // plants, critters and insects keep out of the water
  terrain.lakeAt = inland.lakeAt; terrain.frozen = inland.frozenAt;
  const divides = makeDivides(drainField(frame, terrain.heightAt, (la, lo) => basinIdAt(la, lo), { rivers: inland.lines, marks: allQuests().flatMap((q) => [...q.ways, q.source].map((w) => ({ lat: w.at[0], lon: w.at[1], id: q.id }))) }));
  const divideFx = buildDivides(divides, terrain.heightAt);
  const fogSheet = buildFogSheet((x, z) => { const l = inland.lakeAt(x, z); return l ? lakeTop(l) : terrain.heightAt(x, z); }); // where the night's cold air pools
  const highways = buildHighways(frame, terrain.heightAt);
  const stones = buildStones(highways.pillars, terrain.heightAt);
  const beings = buildSkyBeings(frame, terrain.heightAt);
  const plants = buildPlants(frame, terrain);
  const insects = buildInsects(frame, terrain);
  const critters = buildCritters(frame, terrain, plants, (x, z) => { const l = inland.lakeAt(x, z); return l ? lakeTop(l) : inland.wet(x, z) ? terrain.heightAt(x, z) + 1.2 : null; });
  const fish = buildFish(frame, terrain, undefined, (x, z) => { const l = inland.lakeAt(x, z); return l && !bears(l.ice) ? { name: l.name || "lake", top: lakeTop(l), floor: l.level - LAKE_DEPTH } : null; }, (x, z, m) => { const r = inland.riverNear(x, z, m); return r && !inland.frozenAt(r.cx, r.cz) ? r : null; }, // under the ice they're out of sight
    (ll) => toOpenSea(basinAt(ll.lat, ll.lon)));
  const shrines = buildShrines(frame, terrain);
  const finds = buildFinds(frame, terrain);
  finds.setTaken((f) => tookHere(inv, f.key, realNow())); // one you've had this moon isn't there for you
  const doors = buildDoors(frame, terrain);
  const waymarks = buildWaymarks(frame, terrain);
  waymarks.set(waymarkItems());
  const group = new THREE.Group();
  group.add(terrain.mesh, inland.group, fogSheet.mesh, highways.group, stones.group, beings.group, plants.group, insects.group, critters.group, fish.group, shrines.group, finds.group, doors.group, waymarks.group, divideFx.group);
  if (seaIce) group.add(seaIce.mesh);
  layerTransparent(group); // glows, sparkles and fireflies draw after the sky
  return { frame, terrain, inland, seaIce, fogSheet, highways, stones, beings, plants, insects, critters, fish, shrines, finds, doors, waymarks, divides, divideFx, group };
}
function swapWorld(next, place) {
  if (place) {
    const p = next.frame.toLocal(place.lat, place.lon);
    state.pos.set(p.x, place.y, p.z);
  } else if (world) {
    const ll = world.frame.toLatLon(state.pos.x, state.pos.z);
    const p = next.frame.toLocal(ll.lat, ll.lon);
    state.pos.x = p.x; state.pos.z = p.z;
  }
  if (world) {
    scene.remove(world.group);
    world.seaIce?.dispose();
    // Plant shapes are shared between worlds; only their instance buffers go.
    world.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (!o.userData.sharedGeometry) o.geometry?.dispose();
    });
  }
  world = next;
  scene.add(world.group);
  sea.setIce(world.seaIce);
  skyPass.setWorld(world.terrain, world.inland.bigLakeAt); // the land the clouds ride over, and the lakes big enough to breathe a breeze
}
/** A new world round (lat, lon); onReady(world) when it's built, onFail() if it can't be (only for the newest regrow). */
function regrow(lat, lon, onReady, onFail = null) {
  const token = ++worldToken;
  rebuilding = true;
  return buildWorld(lat, lon)
    .then((w) => { if (token === worldToken) onReady(w); })
    .catch((e) => { setStatus(`the dream couldn't regrow here: ${e.message}`); console.error(e); if (token === worldToken) onFail?.(); })
    .finally(() => { if (token === worldToken) rebuilding = false; });
}

// ---- Detail: how far forests reach, found per device (or pinned with ?detail=) ----
const detailParam = params.get("detail");
const detail = { scale: detailParam ? Math.min(DETAIL_MAX, Math.max(DETAIL_MIN, Number(detailParam))) : DETAIL_MAX, pinned: !!detailParam, times: [], since: 0, fps: 0 };
function meterFrame(dtMs, t, governing) {
  detail.times.push(dtMs);
  if (t - detail.since < 1.5) return;
  const m = median(detail.times);
  detail.fps = Math.round(1000 / Math.max(1, m));
  if (governing && !detail.pinned) detail.scale = governDetail(detail.scale, m);
  detail.times = [];
  detail.since = t;
}

// ---- Zoom: from just behind you out to the whole planet ----
// Below GLOBE_AT the camera orbits in the world; beyond it, the globe.
// The camera scales with the creature (CREATURE_M): close and low behind a creature now about 5 m long.
const ZOOM_MIN = 6, GLOBE_AT = 400000, ZOOM_HOME = 34;
// How far back your eye goes (zoomreach.js): about 500 m, unless a far feather or a shrine of the soaring eye lifts it
// for a while, or the rhizome's high view for good. A boost carries the eye up by itself (zoomGoal); ended, it sinks home.
const FEATHER_KEY = "dream.feather";
let featherUntil = 0; // when your far feather's lift ends (real seconds); kept on this device, so a reload keeps it
try { featherUntil = Number(localStorage.getItem(FEATHER_KEY)) || 0; } catch { /* private mode */ }
const featherLeft = () => (featherUntil > 0 ? featherUntil - realNow() : 0);
const soaringNow = () => { const c = spellNow("camera"); return c.id === "soaring" ? c.w : 0; };
const zoomMax = () => zoomReach({ highview: hasPower("highview"), soaring: soaringNow(), feather: featherLeft() });
// (realNow isn't set up yet here, so a zoom in the address is held to the plain reach, or the high view's.)
let zoom = params.get("zoom") ? Math.min(zoomReach({ highview: hasPower("highview") }), Math.max(ZOOM_MIN, Number(params.get("zoom")))) : ZOOM_HOME;
let zoomGoal = null, capSaidAt = -Infinity;
const zoomBy = (factor) => {
  const max = zoomMax();
  zoomGoal = null; // you have the camera now
  if (factor > 1 && zoom * factor > max && zoom >= max * 0.98 && simT - capSaidAt > 45) {
    capSaidAt = simT;
    logLine(max >= GLOBE_AT ? "This is as far as the eye goes." : max > ZOOM_REACH ? "Your eye is as high as the feather lifts it." : "This is as far back as your eye goes. A far feather, or a shrine of the soaring eye, lifts it higher for a while.", "note");
  }
  // Sinking back after a boost, you can come in faster, but not go out.
  zoom = factor > 1 ? Math.min(Math.max(max, zoom), zoom * factor) : Math.max(ZOOM_MIN, zoom * factor);
};
/** The whole Earth, while the soaring eye holds you (or with the high view). */
function toGlobe(words) {
  if (zoomMax() < GLOBE_AT) { logLine("The whole Earth is the soaring eye's: a shrine of it lifts you there for a minute (the high view, a power in your rhizome, for good). Your atlas lists what you've found.", "note"); return; }
  zoom = 16e6; zoomGoal = null;
  logLine(words, "note");
}
/** Holding up a far feather: your eye's reach is 60 km for three minutes (more, if one is already lifting you). */
function holdFeather() {
  const next = spend(inv, "farfeather");
  if (!next) return;
  keepInventory(next);
  featherUntil = Math.max(realNow(), featherUntil) + FEATHER_S;
  try { localStorage.setItem(FEATHER_KEY, String(Math.round(featherUntil))); } catch { /* private mode */ }
  if (zoom < LIFT_TO.feather) zoomGoal = LIFT_TO.feather;
  sound.chime();
  logLine(`You hold up the far feather, and your eye goes up with it: ${Math.round(featherLeft() / 60)} minutes of seeing far (${countOf(next, "farfeather")} left).`, "shrine");
}
/** Each frame: a feather that's run out lets go; the eye rises to a boost's height or sinks back home. */
function zoomTick(dt) {
  if (featherUntil > 0 && featherLeft() <= 0) {
    featherUntil = 0;
    try { localStorage.removeItem(FEATHER_KEY); } catch { /* private mode */ }
    logLine("The far feather's lift is spent. Your eye sinks back to you.", "note");
  }
  ({ zoom, goal: zoomGoal } = zoomStep(zoom, zoomGoal, zoomMax(), dt));
}
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0018)); }, { passive: false });
const globe = buildGlobe();

// ---- Input: keyboard, plus a touch stick and up/down buttons, tilt and a gamepad, all through actions.js ----
// Events press and release controls; once a frame, frame() turns them (and the sticks) into routed actions, latched so a
// tap shorter than a frame still counts (issue #58). `acts` is this frame's.
const inputs = createInput();
let acts = inputs.frame();
const typing = (e) => e.target instanceof Element && e.target.closest("input, textarea");
addEventListener("keydown", (e) => {
  if (typing(e)) return; // writing a note, not flying
  inputs.press(KEYS[e.code], e.code);
  sound.unlock();
  if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  if (e.code === "KeyM" && !e.repeat) logLine(sound.toggle() ? "Sound off." : "Sound on.", "note");
  if (e.code === "KeyI" && !e.repeat) toggleHud();
  if ((e.key === "?" || e.code === "KeyH") && !e.repeat) openHelp();
  if ((e.code === "Enter" || e.code === "NumpadEnter") && !e.repeat && document.activeElement?.tagName !== "BUTTON" && document.activeElement?.tagName !== "SELECT" && !document.activeElement?.closest?.("#sheet, [role=button]")) { e.preventDefault(); openSay(); }
});
addEventListener("keyup", (e) => inputs.release(KEYS[e.code], e.code));
addEventListener("blur", () => inputs.releaseAll()); // its keyups will never come
const touch = { turn: 0, thrust: 0, id: null, x: 0, y: 0 };

// ---- Gamepads (gamepad.js; Jason, 11-09: "Then let's build in gamepad support.") ----
// Polled each frame and handed to actions.js with the keys and the touch stick. While a menu has the pad's focus, the
// D-pad walks the menus along the bottom and whatever a menu holds: A presses, B closes. Elsewhere it moves.
const pad = { last: null, held: new Set(), using: false, said: false, refocus: null };
const sheetEl = document.getElementById("sheet"), cornerEl = document.getElementById("corner");
const sheetOpen = () => !sheetEl.hidden;
const PAD_FOCUSABLE = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), summary, textarea, [tabindex]:not([tabindex='-1'])";
/** What the D-pad can reach: in an open menu, what it holds; otherwise the menus along the bottom. */
function padTargets() {
  const open = sheetOpen(), root = open ? sheetEl : cornerEl;
  return [...root.querySelectorAll(PAD_FOCUSABLE)].filter((el) => !el.hidden && el.offsetParent !== null && !el.hasAttribute("data-nopad") && (open || el.parentElement === cornerEl));
}
const padFocused = () => { const a = document.activeElement; return a && a !== document.body && (sheetEl.contains(a) || cornerEl.contains(a)) ? a : null; };
const clearPadFocus = () => document.querySelectorAll(".padfocus").forEach((e) => e.classList.remove("padfocus"));
function padFocus(dir) {
  // By where things are on screen, not their order in the page: a menu's rows, the bar, the rhizome's map.
  const list = padTargets(), rects = list.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const el = list[stepFocusSpatial(rects, list.indexOf(document.activeElement), dir)];
  if (!el) return;
  clearPadFocus();
  el.classList.add("padfocus");
  el.focus();
  el.scrollIntoView?.({ block: "nearest" });
}
/** Press a thing, button or not: SVG (the rhizome's slots) has no click(), so send it one. */
function press(el) {
  if (typeof el.click === "function") el.click();
  else el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}
/** After a press redraws a menu (the rhizome does, on every choice), put the focus back on what was pressed. */
function padRefocus() {
  const key = pad.refocus;
  pad.refocus = null;
  if (!key || !sheetOpen()) return;
  const a = document.activeElement;
  if (a && a !== document.body && sheetEl.contains(a)) return; // the menu chose a focus itself (its main button)
  const el = sheetEl.querySelector(`[data-pad="${CSS.escape(key)}"]`);
  if (el) { clearPadFocus(); el.classList.add("padfocus"); el.focus(); }
}
/** Escape, as if from the keyboard: closes a menu, shakes off spells, wakes you from a dream. */
function padEscape() {
  const at = document.activeElement || document.body;
  at.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  at.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", code: "Escape", bubbles: true }));
}
/** The glyph on the touch prompt: the key or button that presses it. */
function setActGlyph() { actBtn.querySelector(".key").textContent = pad.using ? "X" : matchMedia("(hover: hover) and (pointer: fine)").matches ? "E" : "✦"; }
// A key or a touch takes over from the pad (and its words) until the pad is used again.
for (const ev of ["keydown", "pointerdown"]) addEventListener(ev, (e) => { if (e.isTrusted && pad.using) { pad.using = false; clearPadFocus(); setActGlyph(); } }, { capture: true });
/** Read the pad (null if there's none); its buttons and sticks become actions in frame(). */
function pollPad() {
  const gp = navigator.getGamepads ? firstPad(navigator.getGamepads()) : null;
  if (!gp) { pad.last = null; pad.held = new Set(); return null; }
  const r = readPad(gp, pad.held);
  pad.held = r.held; pad.last = r;
  if (pad.refocus) padRefocus();
  if (r.active && !pad.using) { pad.using = true; setActGlyph(); }
  if (r.active && !pad.said) { pad.said = true; logLine("A controller: the left stick (or the D-pad) moves, A jumps, X touches what glints, Y takes a picture. Start for the menus.", "note"); }
  // On the bar with no menu open, a stick steps you back into the world.
  if (!sheetOpen() && padFocused() && (r.turn || r.thrust || r.look)) { document.activeElement?.blur(); clearPadFocus(); }
  return r;
}
/** Whether a menu has the pad's focus (only while the pad is what's in use: a clicked button keeps the keyboard's). */
const padInMenu = () => pad.using && (sheetOpen() || !!padFocused());
/** The actions that aren't movement: touch, picture, zoom, and the pad's menus. */
function actTick(a, r, dt) {
  if (a.route === "menu") {
    for (const [n, dir] of [["navUp", "up"], ["navDown", "down"], ["navLeft", "left"], ["navRight", "right"]]) {
      if (!a[n].pressed) continue;
      const el = document.activeElement;
      if (el?.matches?.("input[type=range]") && (dir === "left" || dir === "right")) {
        if (dir === "left") el.stepDown(); else el.stepUp();
        el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
      } else padFocus(dir);
    }
    if (r && maker.open === "atlas") atlasView.pad(r.turn || r.look, r.thrust, r.zoom, dt);
    if (a.go.pressed) { const el = padFocused(); if (el) { pad.refocus = el.getAttribute("data-pad") || null; press(el); } }
    if (a.letGo.pressed) { if (sheetOpen()) padEscape(); else { document.activeElement?.blur(); clearPadFocus(); } }
  }
  if (a.touch.pressed) interact();
  if (a.picture.pressed) takePicture();
  if (a.zoom.value) zoomBy(Math.exp(a.zoom.value * 2.4 * dt));
  if (a.menus.pressed) {
    const act = startAction({ sheet: sheetOpen(), onBar: !!padFocused() });
    if (act === "close") padEscape();
    else if (act === "leave") { document.activeElement?.blur(); clearPadFocus(); }
    else padFocus("right"); // onto the first menu
  }
  if (a.escape.pressed) padEscape();
}
// Two fingers pinch to zoom; one finger steers.
const pointers = new Map();
let pinchFrom = 0;
const pinchDistance = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
// A quick tap (or click) that doesn't drag: go there.
let tapStart = null;
canvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  tapStart = pointers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
  if (pointers.size === 2) { pinchFrom = pinchDistance(); touch.id = null; touch.turn = touch.thrust = 0; return; }
  touch.id = e.pointerId; touch.x = e.clientX; touch.y = e.clientY;
});
canvas.addEventListener("pointermove", (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const d = pinchDistance();
    if (pinchFrom > 0 && d > 0) zoomBy(Math.pow(pinchFrom / d, 1.6));
    pinchFrom = d;
    return;
  }
  if (e.pointerId !== touch.id) return;
  if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 12) tapStart = null;
  if (tapStart) return; // not steering until it's a drag
  touch.turn = Math.max(-1, Math.min(1, (e.clientX - touch.x) / 70));
  touch.thrust = Math.max(-1, Math.min(1, -(e.clientY - touch.y) / 70));
});
const endTouch = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchFrom = 0;
  if (e.pointerId === touch.id) { touch.id = null; touch.turn = touch.thrust = 0; }
};
canvas.addEventListener("pointerup", (e) => {
  const tap = tapStart && tapStart.id === e.pointerId && performance.now() - tapStart.t < 400;
  tapStart = null;
  endTouch(e);
  if (tap) onTap(e.clientX, e.clientY);
});
canvas.addEventListener("pointercancel", endTouch);
for (const [id, v] of [["up", 1], ["down", -1]]) {
  const b = document.getElementById(id);
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); inputs.press(id, "touch"); }); // a tap shorter than a frame still counts
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => inputs.release(id, "touch"));
}

// ---- Touch screens: a minimal HUD that follows what you're doing (Jason, 11-09: "Let's give the mobile HUD a makeover
// as well. Minimalist and context driven. Maybe we can use the accelerometer?") ----
const COARSE = matchMedia("(pointer: coarse)").matches;
// One ☰ holds the menus; a dot on it says something new came (a find, a pigeon, an atlas place) while it was shut.
const menuBtn = document.getElementById("menubtn");
menuBtn.hidden = false; // the stylesheet shows it only on a touch screen
function setMenu(open) {
  cornerEl.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  if (open) menuBtn.classList.remove("news");
}
menuBtn.addEventListener("click", () => setMenu(!cornerEl.classList.contains("open")));
cornerEl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b !== menuBtn && b.parentElement === cornerEl && b.id !== "tiltbtn") setMenu(false); });
canvas.addEventListener("pointerdown", () => setMenu(false));
addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
let newsSig = null;
function menuNews() {
  if (!COARSE) return;
  const sig = ["bag", "atlas", "cairns", "saybtn", "me"].map((id) => { const b = document.getElementById(id); return b ? `${b.hidden ? "-" : ""}${b.textContent}` : ""; }).join("|");
  if (newsSig !== null && sig !== newsSig && simT > 12 && !cornerEl.classList.contains("open")) menuBtn.classList.add("news"); // not the start-up syncs
  newsSig = sig;
}
// ▲ and ▼ show only when they'd do something, and say what: jump, fly, climb, rise; crouch (near small creatures), down,
// dive, step off, let go. Each lingers a moment after it's no longer needed, so a hop doesn't make it blink.
const ctxBtn = { up: { el: document.getElementById("up"), v: 1, word: null, until: -1 }, down: { el: document.getElementById("down"), v: -1, word: null, until: -1 } };
function contextButtons() {
  if (!COARSE) return;
  let up = null, down = null;
  const m = modeSnap();
  if (!m.ready || m.overlay === "editor" || m.travel === "travelling") { /* nothing to do */ }
  else if (m.travel === "ring") down = state.gate.phase === "sink" ? null : "LET GO";
  else if (m.travel === "ride") down = "STEP OFF";
  else if (state.mode === "ground") {
    up = wings() > 0 ? "FLY" : "JUMP";
    if (!state.realm && world.critters.near(state.pos.x, state.pos.z, 45).length) down = "CROUCH";
  } else if (state.mode === "water") { up = wings() > 0 ? "FLY" : state.pos.y < waterTop(state.pos.x, state.pos.z).top - 2.5 ? "RISE" : null; down = "DIVE"; }
  else if (wings() > 0) { up = "CLIMB"; down = "DOWN"; }
  for (const [key, word] of [["up", up], ["down", down]]) {
    const c = ctxBtn[key];
    if (word) { c.word = word; c.until = simT + 0.8; }
    const on = simT < c.until;
    c.el.classList.toggle("off", !on);
    c.el.querySelector(".w").textContent = c.word ?? "";
    c.el.setAttribute("aria-label", on && c.word ? c.word.toLowerCase() : key);
    if (!on) inputs.release(key, "touch"); // a button that's gone can't be held
  }
}

// Tilt to steer (tilt.js), from ☰: tip the phone to turn, away to go, toward you to slow, from however you held it when
// you switched it on; a shake squeaks. Off by default; the phone's motion stays on the phone.
const tilt = { on: false, turn: 0, thrust: 0, neutral: null, angle: 0, listening: false };
const tiltBtn = document.getElementById("tiltbtn");
const shook = shakeDetector();
const tiltNow = (k) => (tilt.on && sheetEl.hidden ? tilt[k] : 0); // not while a menu is open
const screenAngle = () => screen.orientation?.angle ?? (typeof window.orientation === "number" ? window.orientation : 0);
function onOrient(e) {
  if (!tilt.on || e.beta == null || e.gamma == null) return;
  const angle = screenAngle(), now = screenTilt(e.beta, e.gamma, angle);
  if (!tilt.neutral || angle !== tilt.angle) { tilt.neutral = now; tilt.angle = angle; } // level is how you held it
  const s = tiltSteer(now, tilt.neutral);
  tilt.turn += (s.turn - tilt.turn) * 0.35;
  tilt.thrust += (s.thrust - tilt.thrust) * 0.35;
  if (Math.abs(tilt.turn) < 0.02) tilt.turn = 0;
  if (Math.abs(tilt.thrust) < 0.02) tilt.thrust = 0;
}
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!tilt.on || !a || a.x == null) return;
  if (shook(Math.hypot(a.x, a.y, a.z), performance.now() / 1000) && world && !rebuilding) squeak();
}
async function setTilt(on, quiet = false) {
  // iOS asks first, and only from a tap.
  if (on && typeof DeviceOrientationEvent.requestPermission === "function") {
    let ok = false;
    try { ok = (await DeviceOrientationEvent.requestPermission()) === "granted"; } catch { ok = false; }
    try { await DeviceMotionEvent?.requestPermission?.(); } catch { /* the shake is a nicety */ }
    if (!ok) { if (!quiet) logLine("Tilting needs the phone's motion: allow it when asked (or in this site's settings).", "note"); on = false; }
  }
  tilt.on = on; tilt.neutral = null; tilt.turn = tilt.thrust = 0;
  if (on && !tilt.listening) { addEventListener("deviceorientation", onOrient); addEventListener("devicemotion", onMotion); tilt.listening = true; }
  try { localStorage.setItem("dream.tilt", on ? "on" : "off"); } catch { /* private mode */ }
  tiltBtn.textContent = `TILT TO STEER · ${on ? "ON" : "OFF"}`;
  tiltBtn.setAttribute("aria-pressed", String(on));
  if (!quiet) logLine(on ? "Tilt to steer: tip the phone to turn, away to go, toward you to slow. However you're holding it now is level. A shake squeaks." : "Tilt to steer is off.", "note");
}
if (COARSE && typeof DeviceOrientationEvent !== "undefined") {
  tiltBtn.hidden = false;
  tiltBtn.addEventListener("click", () => setTilt(!tilt.on));
  let wanted = false;
  try { wanted = localStorage.getItem("dream.tilt") === "on"; } catch { /* private mode */ }
  if (wanted) {
    if (typeof DeviceOrientationEvent.requestPermission === "function") addEventListener("touchend", () => setTilt(true, true), { once: true }); // iOS: ask on the first tap
    else setTilt(true, true);
  }
}
/** This frame's movement, from the actions: turn and thrust (−1 to 1), up 1 (Space, ▲, A) or −1 (Shift, ▼, B). */
function input() {
  return { turn: acts.turn.value, thrust: acts.thrust.value, up: acts.up.value - acts.down.value };
}

// ---- Modes (modes.js): what the creature is doing, made explicit (11-10) ----
// Each state keeps its own data here (state.ride, state.gate, state.realm, state.target, state.travelling); modes.js holds
// the one table of states, the events between them, and what each allows. Every change of state asks first (go), and
// every "may I?" asks the table (allows) instead of checking its own handful of flags.
const modes = { refused: [], conflicts: 0, warned: false };
const travelNow = () => travelOf(state).state;
/** Whether an event may happen now; a refused one is noted (and changes nothing). */
function go(event) {
  const from = travelNow();
  if (nextMode(from, event)) return true;
  modes.refused.push(`${event} in ${from}`);
  if (modes.refused.length > 20) modes.refused.shift();
  console.warn(`dream: ${event} isn't allowed while ${from}`);
  return false;
}
/** Everything the table needs to answer: the travel state, what's over the world, how far the camera is, the world's readiness. */
function modeSnap() {
  return { travel: travelNow(), overlay: editing ? "editor" : sheetEl.hidden ? "none" : "sheet", view: cameraRegion(zoom, REACH_ZOOM, GLOBE_AT), ready: !!world && !rebuilding };
}
const allows = (what) => modeAllows(modeSnap(), what);
/** Once a frame: the data should describe exactly one state. A clash is counted (and said once), never silently kept. */
function modeCheck() {
  const t = travelOf(state);
  if (!t.conflict) return;
  modes.conflicts++;
  if (!modes.warned) { modes.warned = true; console.error(`dream: in two states at once: ${t.conflict.join(" + ")}`); }
}

// ---- Dreams (realm.js): behind an awake shrine, while its spell holds; gather three lights for a gem ----
/** The floor under (x, z): the land, or in a dream its islands and bridges (no higher than a small step over y). */
function floorUnder(x, z, y = Infinity) {
  const r = state.realm;
  if (!r) { const h = world.terrain.heightAt(x, z), i = iceTop(x, z, y), l = world.inland.lakeAt(x, z); return i !== null ? Math.max(h, i) : l && !bears(l.ice) ? Math.min(h, l.level - LAKE_DEPTH) : h; }
  const f = floorAt(r.L, x - r.anchor.x, z - r.anchor.z, y - r.anchor.y, simT - r.t0);
  return f === -Infinity ? -Infinity : r.anchor.y + f;
}
const DREAMS_KEY = "dream.dreams";
/** When you last finished each shrine's dream (s), on this device; forgotten after two moons. */
const dreamt = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(DREAMS_KEY) || "{}") || {}, old = Date.now() / 1000 - 60 * 86400;
    for (const k of Object.keys(v)) if (!(v[k] > old)) delete v[k];
    return v;
  } catch { return {}; }
})();
/** Whether you've had this shrine's dream in its present waking. */
function dreamtNow(home) {
  if (dreamt[home.key] == null || !shrineClock.state) return false;
  return hadIn(dreamt, wakingOf(home), home.key);
}
/** Its dream is open while its spell holds, once a waking. */
function canDream(home) {
  const s = spells[SPELLS[home.spell].kind];
  return !!s && s.key === home.key && s.endAt === null && home.key !== "test" && !state.realm && !dreamtNow(home);
}
let realmFx = null;
const COLOUR_OF_KIND = { shape: "rose", camera: "cyan", world: "gold" };
function enterDream(sh) {
  if (!go("dream")) return;
  const kind = SPELLS[sh.spell].kind, deep = rhiz().fx.deeper.has(COLOUR_OF_KIND[kind]);
  const L = realmLayout(sh.key, kind, realNow(), deep ? 2 : 1); // the rhizome's deeper dreams: bigger, more lights, two gems
  endSpells(); // the spell becomes the dream
  clearTarget();
  const anchor = new THREE.Vector3(sh.x, REALM_ALT, sh.z);
  state.realm = { L, anchor, shrine: sh, kind, t0: simT, got: new Set(), gemOut: false, woke: null };
  realmFx = buildRealmFx(L, anchor);
  scene.add(realmFx.group);
  state.pos.set(anchor.x, anchor.y + L.islands[0].y + 0.5, anchor.z);
  state.vy = 0; state.speed = 0;
  world.group.visible = false;
  sound.shrine(kind);
  establishing();
  logLine(`You step into ${deep ? "the depths of " : ""}${REALMS[kind].name}. ${L.lights.length} lights are hidden on its far islands.`, "shrine");
}
/** Out of the dream, back at the shrine (with the gem, or without: Escape wakes you). */
function exitDream() {
  const r = state.realm;
  if (!r || !go("wake")) return;
  state.realm = null;
  scene.remove(realmFx.group);
  realmFx.dispose();
  realmFx = null;
  world.group.visible = true;
  const sh = r.shrine;
  state.pos.set(sh.x, world.terrain.heightAt(sh.x, sh.z - 22) + 1, sh.z - 22);
  state.heading = Math.PI; // facing the shrine (it's to the south... of where you stand, so look back at it)
  state.vy = 0; state.speed = 0;
  establishing();
  setStatus("");
}
/** Each frame in a dream: gather lights by walking into them, then the gem; fall too far and you're back at the heart. */
function realmTick() {
  const r = state.realm;
  if (!r || r.woke) return;
  const t = simT - r.t0, here = state.pos.clone().sub(r.anchor);
  if (state.pos.y < r.anchor.y + lowest(r.L) - 40) {
    state.pos.set(r.anchor.x, r.anchor.y + r.L.islands[0].y + 4, r.anchor.z);
    state.vy = 0; state.speed = 0;
    logLine("You fall, and fall, and land back on the heart of the dream.", "note");
  }
  r.L.lights.forEach((_, k) => {
    if (r.got.has(k) || realmFx.lightAt(k, t).distanceTo(here) > GATHER_M) return;
    r.got.add(k);
    sound.chime();
    bursts.emit({ at: realmFx.lightAt(k, t).add(r.anchor), colors: [new THREE.Color(REALM_FOG[r.kind]), new THREE.Color(0xffffff)], n: 22, spread: 2, up: 3, fall: 0.5, life: 1.6 });
    logLine(r.got.size < r.L.lights.length ? `A light (${r.got.size} of ${r.L.lights.length}).` : "The last light. Something waits at the heart of the dream.", "shrine");
  });
  if (!r.gemOut && r.got.size >= r.L.lights.length) r.gemOut = true;
  if (r.gemOut && realmFx.gemAt(t).distanceTo(here) < GATHER_M) {
    const kind = REALMS[r.kind].gem, n = countOf(inv, kind), gain = r.L.tier >= 2 ? 2 : 1;
    if (n < ITEMS[kind].max) keepInventory({ ...inv, items: { ...inv.items, [kind]: Math.min(ITEMS[kind].max, n + gain) } });
    Object.assign(dreamt, oncePer(dreamt, wakingOf(r.shrine), r.shrine.key, realNow()).next);
    try { localStorage.setItem(DREAMS_KEY, JSON.stringify(dreamt)); } catch { /* private mode */ }
    sound.shrine(r.kind);
    bursts.emit({ at: realmFx.gemAt(t).add(r.anchor), colors: [new THREE.Color(REALM_FOG[r.kind]), new THREE.Color(0xffffff)], n: 40, spread: 3, up: 4, fall: 0.4, life: 2.2 });
    logLine(n < ITEMS[kind].max ? `You take ${gain > 1 ? `two ${ITEMS[kind].plural}` : `the ${ITEMS[kind].name}`}. The dream lets you go.` : `Your pouch holds no more ${ITEMS[kind].plural}. The dream lets you go.`, "shrine");
    r.woke = simT;
    setTimeout(exitDream, 1800);
  }
  setStatus(r.woke ? "waking…" : `dreaming · ${r.got.size} of ${r.L.lights.length} lights${r.gemOut ? " · the gem waits at the heart" : ""} · Esc wakes you`);
}

/** How far the ground can fall away under you in a frame and still be followed (m): a step, more at speed. */
const groundStick = () => 0.8 + Math.abs(state.speed) * 0.05;
/** The sea rises and falls with the real Moon and Sun (Jason, 11-19: "Absolutely! And large enough lakes should have tides!"). */
const tide = { at: -99, want: 0, y: 0 };
const iceSnow = new THREE.Color(), iceSun = new THREE.Color(), iceRay = new THREE.Color();
const seaY = () => (state.realm ? 0 : tide.y);
// Swimming in lakes (Jason, 11-19: "Definitely!"). The terrain under a lake is flat at its surface, so there's no real
// depth to dive: a lake is LAKE_DEPTH metres deep everywhere, a dream depth, and its surface is where it's drawn (with
// its share of the tide).
const LAKE_DEPTH = 8;
const lakeTop = (l) => l.level + 1.2 + tide.y * (l.share ?? 0);
// The sea's ice (1-2; seaice.js): floes that bear you, leads of open water between them, and the sea going on underneath.
/** This far under the sea's top (m) you're under the ice, not at its edge: swim up to a floe nearer the top than this and you haul out onto it. */
const UNDER_ICE_M = 3;
/** The sea's ice at (x, z), or null on land, in a dream, or where the sea's open: { cm, fast, ice, bears, ridge }. */
const seaIceAt = (x, z) => (world?.seaIce && !state.realm && world.terrain.heightAt(x, z) < 0 ? world.seaIce.at(x, z) : null);
/** Swimming deep enough that the ice is over you, a floe or a lead between floes. */
const underSeaIce = () => !!world?.seaIce && !state.realm && state.mode === "water" && state.pos.y < seaY() - UNDER_ICE_M && world.terrain.heightAt(state.pos.x, state.pos.z) < 0 && world.seaIce.cmAt(state.pos.x, state.pos.z) >= BEARS_CM && !world.inland.lakeAt(state.pos.x, state.pos.z);
/** What a walker's way is worked out over: the land, and ice that would bear it. */
const walkOver = (x, z) => { const h = world.terrain.heightAt(x, z); return h < 0 && iceTop(x, z) !== null ? 1 : h; };
/** The top of the ice that would bear you at (x, z) (a frozen lake's or river's, or a floe on the sea, unless y is under it), or null (12-29). */
function iceTop(x, z, y = Infinity) {
  const f = !state.realm && world ? world.inland.frozenAt(x, z) : null;
  if (!f) return y > seaY() - UNDER_ICE_M && seaIceAt(x, z)?.bears ? Math.max(0.02, seaY() + 0.1) : null;
  const top = f.lake ? lakeTop(f.lake) : f.top;
  return world.terrain.heightAt(x, z) > top + 0.3 ? null : top; // a hill standing up out of it is land
}
/** What the camera keeps above: the land, or the ice over it (a great lake's ground can lie far under its ice). */
const landOrIce = (x, z) => { const h = world.terrain.heightAt(x, z), i = iceTop(x, z); return i === null ? h : Math.max(h, i); };
/** Your way over the ground (m/s): on ice it follows your feet late, so you slide. */
const slide = { x: 0, z: 0, on: false };
/** The water's surface at (x, z) and the lake there, if any: { top, lake }. Out of a lake, the sea's. */
function waterTop(x, z) {
  const l = !state.realm && world ? world.inland.lakeAt(x, z) : null;
  return l ? { top: lakeTop(l), lake: l } : { top: seaY(), lake: null };
}
/** The land's or the water's top at (x, z) in a world, whichever is higher: what to set something down on. A great
 *  lake's terrain can lie well under its water (Great Slave Lake's, by 30 m), so the ground alone won't do (12-22). */
function topOf(w, x, z) {
  const l = w.inland.lakeAt(x, z);
  return Math.max(0, w.terrain.heightAt(x, z), l ? lakeTop(l) : 0);
}
/** How far under a water's top you float (m): the step holds you there at the surface. */
const FLOAT_M = 1.5;
/** Swimming under a lake's surface: the camera follows you down, under the ground drawn there at the lake's level.
 *  Half a metre under where you float, not under the top itself (until 11-30 floating counted as diving, so the camera
 *  stayed under the water and the ducks seemed to hang in the air). */
const underLake = () => !state.realm && state.mode === "water" && !!world?.inland.lakeAt(state.pos.x, state.pos.z) && state.pos.y < waterTop(state.pos.x, state.pos.z).top - FLOAT_M - 0.5;
/** How high the camera may go under a lake: under the ground drawn there (the lake's level, or lower where the
 *  terrain under a great lake lies below it), but over its dream bed. */
function lakeCeil(x, z) {
  const l = world.inland.lakeAt(x, z), h = world.terrain.heightAt(x, z);
  return Math.max(floorUnder(x, z) + 1, Math.min(l.level, h) - 1);
}
/** The fastest a crouch goes (m/s): slow enough that small creatures don't start (they start at 10). */
const CROUCH_PACE = 5;
/** The fastest anything runs in a dream (m/s): the islands are small, and dreams are slow. */
const DREAM_PACE = 9;
// ---- Movement: fly, run, swim; the stats set the numbers ----
const GRAVITY = JUMP_G; // the same as a jump assumes, so it lands where it should
function step(dt) {
  // Speeds from your stats, and your legs: your body's scale, and any shape spell's (a giant strides, a tiny thing patters).
  sp = speeds(body(), (graph.scale / TYPICAL_SCALE) * spellLegs);
  if (state.realm) sp.run = Math.min(sp.run, DREAM_PACE); // in a dream you move as in a dream: no faster than a trot
  if (state.gate) return gateStep(dt);
  if (state.float) return floatStep(dt);
  const manual = input();
  if (manual.turn || manual.thrust || manual.up) { director.input(simT); if (state.target) clearTarget(); } // your hands back on the controls
  const { turn, thrust, up } = (!manual.turn && !manual.thrust && !manual.up && autopilot()) || manual;
  const ground = floorUnder(state.pos.x, state.pos.z, state.pos.y);
  const p = state.pos;
  state.heading -= turn * 1.7 * dt;

  // Pinned to the ground (Jason, 11-09: "pin state to running unless they explicitly take off"): once on the ground you
  // stay on it, following it over bumps and down slopes, until you jump or take off (Space) or walk off a real drop.
  const pressed = acts.up.pressed;
  const wasGround = state.mode === "ground", lidded = underSeaIce();
  const wt = waterTop(p.x, p.z);
  if (p.y <= wt.top && (ground < 0 || (wt.lake && ground < wt.top - 1))) state.mode = "water";
  else if (ground >= 0 && state.vy <= 0 && (p.y <= ground + 0.3 || (wasGround && p.y - ground < groundStick()))) { state.mode = "ground"; p.y = ground; }
  else state.mode = "air";
  state.airT = state.mode === "air" ? (state.airT ?? 0) + dt : 0;
  // Shift (or ▼) on the ground: a crouch, slow and low (slow enough that small creatures don't start).
  state.crouch = state.mode === "ground" && up < 0;

  const max = state.mode === "air" ? sp.fly : state.mode === "water" ? sp.swim : state.crouch ? Math.min(0.3 * sp.run, CROUCH_PACE) : sp.run;
  let target = thrust > 0 ? max * thrust : thrust < 0 ? -0.3 * max : 0;
  // Without wings you don't glide: a jump or a fall keeps the speed it left with.
  if (state.mode === "air" && wings() === 0) target = state.speed;
  state.speed += (target - state.speed) * Math.min(1, dt * (state.crouch ? 4 : 1.8));

  if (state.mode !== "air" || up !== 0) state.clear = null;
  if (state.mode === "air") {
    if (wings() > 0) {
      let vyTarget = up > 0 ? sp.climb : up < 0 ? -sp.climb * 1.6 : 0;
      if (up === 0) {
        // Hands off the climb: keep the clearance you let go at (4 to 30 m) over the land ahead,
        // so rising ground lifts you instead of landing you. Higher up, you keep your altitude.
        const hx = -Math.sin(state.heading), hz = -Math.cos(state.heading), look = Math.max(0, state.speed) * 1.2;
        const ahead = Math.max(0, ground, floorUnder(p.x + hx * look * 0.5, p.z + hz * look * 0.5, p.y + 3), floorUnder(p.x + hx * look, p.z + hz * look, p.y + 3));
        if (state.clear == null) state.clear = Math.min(30, Math.max(4, p.y - Math.max(0, ground)));
        const short = ahead + state.clear - p.y;
        if (short > 0) vyTarget = Math.min(sp.climb + 0.3 * Math.max(0, state.speed), short * 1.5);
      }
      state.vy += (vyTarget - state.vy) * Math.min(1, dt * 3);
    } else {
      state.vy = Math.max(state.vy - GRAVITY * dt, -sp.glideSink); // zero fly: glide down
    }
  } else if (state.mode === "ground") {
    // Space: with wings, take off (hold it to climb); without, a jump (one each press).
    if (up > 0 && wings() > 0) { state.vy = sp.climb; state.mode = "air"; state.clear = null; }
    else if (pressed && wings() === 0) { state.vy = Math.max(sp.jump, 2); state.mode = "air"; state.airT = 0; }
    else state.vy = 0;
  } else {
    const vyTarget = up > 0 ? sp.swim : up < 0 ? -sp.dive : 0.4;
    state.vy += (vyTarget - state.vy) * Math.min(1, dt * 3);
  }

  const fx = -Math.sin(state.heading), fz = -Math.cos(state.heading);
  // On foot, a slope steeper than your climb stops you, and near your limit you slow; downhill is always fine.
  let stride = 1;
  if (state.mode === "ground" && Math.abs(state.speed) > 0.1) {
    const dir = Math.sign(state.speed), d = 3;
    const rise = (floorUnder(p.x + fx * d * dir, p.z + fz * d * dir, p.y + 2) - Math.max(0, ground)) / d;
    if (rise > 0 && !(!slide.on && iceTop(p.x + fx * d * dir, p.z + fz * d * dir) !== null)) { // the lip of the ice is no cliff
      const k = rise / sp.maxSlope;
      if (k >= 1) { stride = 0; state.speed *= 0.5; tooSteep(); }
      else stride = 1 - 0.6 * k * k;
    }
  }
  // On ice you slide: let go and you glide on, turn and you drift. Crouch, and your claws bite.
  const feet = { x: fx * state.speed * stride, z: fz * state.speed * stride };
  slide.on = state.mode === "ground" && ground >= 0 && iceTop(p.x, p.z) !== null && !(seaIceAt(p.x, p.z)?.cm > 30); // thick sea ice is under snow, and you walk on it as on land
  Object.assign(slide, slide.on && stride > 0 ? slideStep(slide, feet, iceGrip(state.crouch, !!state.target), dt) : feet);
  p.x += slide.x * dt;
  p.z += slide.z * dt;
  riverDrift(thrust, dt);
  p.y += state.vy * dt;
  if (lidded && p.y > seaY() - UNDER_ICE_M - 0.2 && seaIceAt(p.x, p.z)?.bears) { p.y = seaY() - UNDER_ICE_M - 0.2; state.vy = Math.min(0, state.vy); } // up against the ice

  const g2 = floorUnder(p.x, p.z, p.y);
  // The gold dream turns like a clock, and carries you round with it while you stand on it.
  if (state.realm && REALMS[state.realm.L.kind].twist === "turn" && state.mode === "ground") {
    const a = TURN * dt, c = Math.cos(a), sn = Math.sin(a), ax = state.realm.anchor.x, az = state.realm.anchor.z;
    const x = p.x - ax, z = p.z - az;
    p.x = ax + x * c - z * sn; p.z = az + x * sn + z * c;
    state.heading -= a;
  }
  if (state.mode === "water") {
    const top = waterTop(p.x, p.z).top;
    if (p.y > top - FLOAT_M && !(up > 0 && wings() > 0)) { p.y = top - FLOAT_M; state.vy = Math.min(state.vy, 0); } // float at the surface, as the tide has it
    if (p.y < g2 + 2) p.y = g2 + 2;
    // Dive depth is the sea's gate (Jason, 11-09: "Oceans gate by being large - dive depth is the unlock").
    const deepest = top - 1.5 - maxDepth(body().swim);
    if (p.y < deepest) { p.y = deepest; state.vy = Math.max(0, state.vy); if (up < 0) tooDeep(); }
  }
  // Land only on purpose: a flyer not heading down skims a slope too steep to climb, still flying.
  if (g2 >= 0 && p.y < g2) { p.y = state.mode === "air" && wings() > 0 && up >= 0 ? g2 + 0.5 : g2; state.vy = Math.max(0, state.vy); }
  // On the ground and not jumping: follow it down (a slope, a bump), unless it falls away further than a stride can step.
  if (state.mode === "ground" && state.vy <= 0 && g2 >= 0 && p.y > g2 && p.y - g2 < groundStick()) p.y = g2;
  if (g2 < 0 && p.y < g2 + 2) p.y = g2 + 2;

  // (The pillars of light at the nodes used to lift anything that wandered in; now you step into their stones: gateStep.)

  // Fly along a highway, inside its ribbon, and it takes you.
  state.captureCooldown -= dt;
  if (state.captureCooldown <= 0 && state.speed > 5 && seesLey() && allows("capture")) { // walking the world: not on a trip you tapped for (a highway you cross shouldn't take you), nor in a dream
    const ll = world.frame.toLatLon(p.x, p.z);
    const c = chooseCapture(ll.lat, ll.lon, { e: fx, n: -fz });
    if (c && Math.abs(p.y - highwayAltitude(world.terrain.heightAt(p.x, p.z))) < captureRadius(c.line.cls.rank)) boardRide(c);
  }

  // Travel far enough and the world is regrown around us.
  if (Math.hypot(p.x, p.z) > 15000 && allows("regrowFar")) {
    const ll = world.frame.toLatLon(p.x, p.z);
    setStatus("the dream shifts…");
    regrow(ll.lat, ll.lon, (w) => { swapWorld(w); setStatus(""); });
  }
}

// ---- The stones at the nodes (Jason, 11-09: "rework the portal UX ... it doesn't work very well for non-fliers! Maybe
// pin position and switch to a lane selector, space or shift to cancel; have a shrine or a circle of standing stones
// that you can interact with before the pillar of light pulls you up") ----
// Step into a node's stones and touch them (E): the pillar's light lifts you to the ring overhead, held there, wings or
// not, facing the lane nearest your heading. A/D (or the stick) chooses another, E or W sets off along it, Space or
// Shift lets go (back down to the stones; a flyer just lets go). Arriving at a node off a highway, you're held in the
// ring the same way, so you can go straight on. Pure lane geometry is in ride.js (lanesAt).
const RISE_S = 3.2, SINK_S = 1.6;
const laneMarks = (() => {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat.clone()); m.scale.set(1.4, 0.5, 1.4); g.add(m); }
  g.visible = false;
  scene.add(g);
  layerTransparent(g); // light, drawn after the sky
  return g;
})();
/** The gate's controls in words, for keys or for a touch screen. */
const GATE_KEYS_FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
const gateKeys = () => (pad.using ? { pick: "the left stick", pickHud: "STICK ◀ ▶", go: "A", off: "B" }
  : GATE_KEYS_FINE ? { pick: "A/D", pickHud: "A/D", go: "E or W", off: "Space or Shift" }
  : { pick: "a drag left or right", pickHud: "DRAG ◀ ▶", go: "✦", off: "▼" });
const bearingOfHeading = (h) => ((((-h * 180) / Math.PI) % 360) + 360) % 360;
/** Into the stones: the light takes you up. */
function enterStones(st) {
  if (!seesLey()) { logLine("The stones hum, but you can't see what they hum to. (Something worn that splits the light would show you.)", "highway"); return; }
  const lanes = lanesAt(st.node);
  if (!lanes.length || !go("enterStones")) return;
  clearTarget();
  state.gate = { st, lanes, pick: laneFacing(lanes, bearingOfHeading(state.heading)), phase: "rise", t0: simT, from: state.pos.clone(), turnAt: 0 };
  state.speed = 0; state.vy = 0; state.mode = "air";
  sound.chime();
  logLine(`You step into the stones (${nodeName(st.node)}). The light takes hold of you and lifts.`, "highway");
}
/** Held in the ring at the top, choosing (straight off a highway, too). arrivedAlong: the bearing you came in on. */
function holdInRing(st, arrivedAlong) {
  const lanes = lanesAt(st.node);
  if (!lanes.length || !go("holdInRing")) return false;
  state.travelling = null; // the regrow ends here, in the ring
  state.gate = { st, lanes, pick: laneFacing(lanes, arrivedAlong), phase: "choose", t0: simT, from: state.pos.clone(), turnAt: 0 };
  state.pos.set(st.x, st.top, st.z);
  state.speed = 0; state.vy = 0; state.mode = "air";
  return true;
}
/** Let go of the light: down to the stones, or, with wings, just off into the air. */
function leaveGate(words = "You step back out of the light.") {
  const g = state.gate;
  laneMarks.visible = false;
  if (wings() > 0) { if (go("letGo")) { state.gate = null; state.mode = "air"; state.captureCooldown = 3; logLine("You let go of the light and fly.", "highway"); } return; }
  // Over open sea with a sleeping swim, letting go would strand you: say so once, and let a second press mean it.
  if (g.st.sea && body().swim === 0 && simT - (g.warnedAt ?? -Infinity) > 5) {
    g.warnedAt = simT;
    logLine(`Below is open sea, and your swim sleeps: you'd be adrift. Choose a lane on, or let go again (${gateKeys().off}) to drop anyway.`, "highway");
    return;
  }
  g.phase = "sink"; g.t0 = simT; g.from = state.pos.clone();
  logLine(words, "highway");
}
/** Another lane: d = 1 clockwise, -1 back. */
function gatePick(d) {
  const g = state.gate;
  g.pick = (g.pick + d + g.lanes.length) % g.lanes.length;
  g.turnAt = simT;
}
/** Off along the chosen lane. */
function takeLane() {
  const g = state.gate, l = g.lanes[g.pick];
  if (!go("takeLane")) return;
  state.gate = null;
  laneMarks.visible = false;
  boardRide({ line: l.line, t: l.t, dir: l.dir }, true);
}
function gateStep(dt) {
  const g = state.gate, p = state.pos, age = simT - g.t0;
  // Edges only (actions.js): a key still held from before (W walking in, Space from a jump) does nothing until it's let
  // go, and a tap shorter than a frame still counts. A stick must mean it (intent(): forward clearly more than sideways
  // sets off, sideways at least as much as forward chooses).
  state.speed = 0; state.vy = 0;
  if (g.phase !== "sink" && acts.letGo.pressed) return leaveGate();
  const lane = g.lanes[g.pick], want = (-lane.bearing * Math.PI) / 180;
  const turnTo = (rate) => { const d = Math.atan2(Math.sin(want - state.heading), Math.cos(want - state.heading)); state.heading += d * Math.min(1, dt * rate); };
  if (g.phase === "rise") {
    const k = Math.min(1, age / RISE_S), e = k * k * (3 - 2 * k), c = Math.min(1, e * 2.5);
    p.set(g.from.x + (g.st.x - g.from.x) * c, g.from.y + (g.st.top - g.from.y) * e, g.from.z + (g.st.z - g.from.z) * c);
    turnTo(2);
    state.mode = "air";
    if (k >= 1) { g.phase = "choose"; g.t0 = simT; sound.whoosh(); logLine(`${g.lanes.length} lanes leave here. ${capital(gateKeys().pick)} chooses; ${gateKeys().go} sets off; ${gateKeys().off} lets go.`, "highway"); }
    return;
  }
  if (g.phase === "choose") {
    p.set(g.st.x, g.st.top + Math.sin(simT * 1.6) * 0.4, g.st.z);
    state.mode = "air";
    // A tap moves one lane; held, it keeps going.
    if (acts.turn.pressed || (acts.turn.held && simT - g.turnAt > 0.32)) gatePick(acts.turn.value);
    turnTo(6);
    if (acts.go.pressed) takeLane();
    return;
  }
  // Sinking back down to the stones.
  const k = Math.min(1, age / SINK_S), e = k * k * (3 - 2 * k), ground = Math.max(world.terrain.heightAt(g.st.x, g.st.z), g.st.sea ? -1.5 : -Infinity);
  p.set(g.st.x, g.from.y + (ground - g.from.y) * e, g.st.z);
  if (k >= 1 && go("letGo")) { state.gate = null; state.mode = g.st.sea ? "water" : "ground"; state.captureCooldown = 3; } // a Space still held doesn't jump: it isn't pressed
}
/** The chosen lane, shown: diamonds of light running out along it from you. */
function laneMarksTick(t) {
  const g = state.gate;
  laneMarks.visible = !!g && g.phase === "choose" && !!world && !state.ride;
  if (!laneMarks.visible) return;
  const b = (g.lanes[g.pick].bearing * Math.PI) / 180, ex = Math.sin(b), ez = -Math.cos(b);
  laneMarks.children.forEach((m, k) => {
    const d = 9 + k * 7;
    m.position.set(state.pos.x + ex * d, state.pos.y + 0.5, state.pos.z + ez * d);
    m.rotation.y = t * 2 + k;
    m.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 - k * 0.8));
  });
}
/** A node's name, kept to one class and a count on a touch screen ("Gravity wells, major +2"). */
function shortNode(n) {
  const names = CLASSES.filter((c) => n.classes.has(c.id)).map((c) => c.name);
  return COARSE && names.length > 1 ? `${names[0]} +${names.length - 1}` : names.join(" + ");
}
/** The HUD's lines while held in the ring. */
function gateLines() {
  const g = state.gate, l = g.lanes[g.pick], to = l.far, i = to ? network().nodes.indexOf(to) : -1;
  const dir = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(l.bearing / 45) % 8];
  if (g.phase === "rise") return [`STONES · ${nodeName(g.st.node).toUpperCase()} · RISING`, `${gateKeys().off.toUpperCase()}: LET GO`];
  if (g.phase === "sink") return [`STONES · ${nodeName(g.st.node).toUpperCase()}`, ""];
  return [`LANE ${g.pick + 1} OF ${g.lanes.length} · ${l.line.cls.name.toUpperCase()} · ${dir} ${Math.round(l.bearing) % 360}°`,
    `${Math.round(l.km).toLocaleString("en")} KM TO ${to ? (placeOfNode(to) ?? shortNode(to)).toUpperCase() : "A NODE"}${i >= 0 && been.nodes[i] != null ? " (BEEN)" : ""}`,
    `${gateKeys().pickHud}: ANOTHER LANE · ${gateKeys().go.toUpperCase()}: GO · ${gateKeys().off.toUpperCase()}: LET GO`];
}

// ---- Riding the highways (ley-space) ----
/** Onto a highway: by flying along it with wings ("board"), or from a ring's lane (checked: already allowed). Never from the
 *  ground: the stones at its node are the way on (Jason, 11-10). */
function boardRide(c, checked = false) {
  if (!checked && !go("board")) return;
  clearTarget();
  state.ride = startRide(c);
  director.play("board", simT, boardShot(), { dur: 1.2, blendIn: 0.15, blendOut: 0.9 });
  sound.whoosh();
  logLine(highwayLine(c.line.cls.name, remainingMeters(state.ride) / 1000), "highway");
  state.turnFresh = false; // a key still held from choosing the lane isn't a turn
  world.group.visible = false;
  rideFx.group.visible = true;
  setStatus("");
}
/** The node a ride is bound for: { lat, lon }. */
const endOf = (r) => vecToLatLon(r.dir > 0 ? r.line.b : r.line.a);
function rideStep(dt) {
  const r = state.ride;
  if (r.leaving) return;
  if (acts.letGo.pressed && r.age > 0.6) { // Shift, S, ▼, B or a stick pulled back: a tap shorter than a frame counts
    // Over open sea, with no swim and no wings, stepping off strands you (there's no getting back on from below): say so
    // once, and let a second press mean it.
    const ll = rideLatLon(r);
    ensureKoppen(ll.lat, ll.lon, 1);
    if (!r.warned && wings() === 0 && body().swim === 0 && koppenLoaded(ll.lat, ll.lon) && koppenAt(ll.lat, ll.lon) === 0) {
      r.warned = true;
      logLine(`Below is open sea, and your swim sleeps: you'd be adrift, and a highway takes you only from a ley node. Ride on to the node, or step off again (${pad.using ? "B" : COARSE ? "▼" : "Shift"}) to drop anyway.`, "highway");
      return;
    }
    return leaveRide(false);
  }
  // Which way you'll turn at the next interchange: A/D (or the stick) chooses a side, the other side changes your mind,
  // the same side again goes on to the interchange after. Each counts once, until the key or stick is let go.
  const { turn } = input(), side = Math.abs(turn) > 0.25 ? Math.sign(turn) : 0, was = r.take;
  if (!side) state.turnFresh = true;
  else if (state.turnFresh || (was && was.turn !== side)) {
    state.turnFresh = false;
    if (chooseTurn(r, side, !!was && was.turn === side)) sound.glow();
    else if (!was) logLine(noTurnLine(nodeName(endOf(r))), "highway");
  }
  const next = rideOn(r, dt);
  if (next && go("hop")) {
    next.from = state.heading; // the turn itself is eased in rideView
    state.ride = next;
    director.play("board", simT, boardShot(), { dur: 1, blendIn: 0.15, blendOut: 0.8 });
    sound.whoosh();
    logLine(turnedLine(r.take.turn, next.line.cls.name, nodeName(endOf(next)), remainingMeters(next) / 1000), "highway");
    return;
  }
  if (r.done) leaveRide(true);
}
function leaveRide(arrived) {
  const r = state.ride;
  if (!go("leave")) return;
  r.leaving = true;
  state.travelling = { to: arrived ? "a node" : "where you stepped off" };
  r.speed = 0;
  const ll = rideLatLon(r);
  const tg = tangentEN(r.line, r.t, r.dir);
  setStatus(arrived ? "a node · the dream regrows…" : "the dream regrows…");
  regrow(ll.lat, ll.lon, (w) => {
    // Off the highway: a flyer at its height; anything without wings set down near the ground, not left to glide a minute.
    swapWorld(w, { lat: ll.lat, lon: ll.lon, y: wings() > 0 ? highwayAltitude(w.terrain.heightAt(0, 0)) : topOf(w, 0, 0) + 20 });
    state.ride = null; // still travelling until it lands: on the ground, or held in the node's ring
    state.heading = Math.atan2(-tg.e, tg.n);
    state.speed = 0;
    state.vy = 0;
    state.captureCooldown = 3; // don't get snatched straight back onto the line
    world.group.visible = true;
    rideFx.group.visible = false;
    establishing();
    setStatus(arrived ? `you're at ${nodeTitle(ll)}` : "");
    if (arrived) { const { node } = nearestNode(ll.lat, ll.lon), i = network().nodes.indexOf(node); if (i >= 0 && been.nodes[i] == null) { been.nodes[i] = Math.round(realNow()); keepAtlas(); } }
    // Arriving, you're held in the node's ring, so you can go straight on along another lane, or let go.
    const st = arrived && w.stones.near(0, 0, 600)[0];
    if (st && holdInRing(st, (Math.atan2(tg.e, tg.n) * 180) / Math.PI)) { logLine(`You arrive at ${nodeTitle(ll)}. The light holds you in its ring: choose a lane on (${gateKeys().pick}, then ${gateKeys().go}), or let go (${gateKeys().off}).`, "highway"); setTimeout(() => setStatus(""), 4000); return; }
    if (go("land")) state.travelling = null;
    logLine(arrived ? `You arrive at ${nodeTitle(ll)}.` : "You step off the highway.", "highway");
    // Down over open sea with a sleeping swim and no wings: say how to get out (the line is still overhead).
    if (!arrived && w.terrain.heightAt(0, 0) < -20 && wings() === 0 && body().swim === 0) {
      logLine("Open sea, and your swim sleeps. Your atlas carries you back to anywhere you've been, free.", "highway");
    }
    if (arrived) setTimeout(() => setStatus(""), 4000);
  }, () => landBack("the highway"));
}
/** A regrow that failed: back in the world you left, where you were, rather than stuck between. */
function landBack(from) {
  state.ride = null; state.travelling = null;
  rideFx.group.visible = false;
  if (world) world.group.visible = true;
  state.speed = 0; state.vy = 0; state.captureCooldown = 3;
  logLine(`The way ahead wouldn't open, so ${from} sets you back where you were.`, "note");
}
// ---- Landmarks: the HUD's menu carries you anywhere in the list ----
// The landmarks are in the atlas now (11-09), to travel back to once you've been (the menu that went anywhere is gone).
function teleport(l) {
  if (!go("travel")) return;
  if (state.realm) { exitDream(); logLine("You wake from the dream to travel.", "shrine"); } // the dream ends when you go
  clearTarget();
  state.gate = null; // out of any ring of light
  laneMarks.visible = false;
  if (state.ride) { state.ride = null; rideFx.group.visible = false; if (world) world.group.visible = true; }
  state.travelling = { to: l.name };
  zoom = Math.min(zoomMax(), l.zoom ?? ZOOM_HOME);
  if (l.heading !== undefined) state.heading = (-l.heading * Math.PI) / 180;
  state.speed = 0; state.vy = 0; state.captureCooldown = 3;
  setStatus(l.status ?? `the dream carries you to ${l.name.split(" · ")[0]}…`);
  logLine(l.say ?? `The dream carries you to ${l.name.split(" · ")[0]}.`, "note");
  regrow(l.lat, l.lon, (w) => {
    const p = w.frame.toLocal(l.lat, l.lon);
    swapWorld(w, { lat: l.lat, lon: l.lon, y: topOf(w, p.x, p.z) + (l.alt ?? 350) });
    l.after?.(w);
    establishing();
    history.replaceState(null, "", `?${landmarkQuery(l, location.search)}`);
    setStatus("");
    if (go("land")) state.travelling = null;
  }, () => landBack("the dream"));
}

/** The networks that meet at a node ("Becker-Hagens", "Gravity wells, major + Gravity wells, basic"). */
const nodeNets = (node) => CLASSES.filter((c) => node.classes.has(c.id)).map((c) => c.name).join(" + ");
/**
 * Where the node nearest a point is, in words (nodenames.js; Jason, 11-10: "we need to name these nodes!! I'm so lost"):
 * "Bordeaux, France", "off Nassau, the Bahamas", "the open Pacific, 0° 112°W". Its networks if it somehow has no name.
 */
function nodeName(ll) {
  const { node } = nearestNode(ll.lat, ll.lon);
  return placeOfNode(node) ?? nodeNets(node);
}
/** The same as a noun, to say "at" or "to": "Bordeaux, France", "the Gulf of Mexico", "the node off Nassau, the Bahamas". */
function nodeTitle(ll) {
  const n = nodeName(ll);
  return /^(off |[NSEW]{1,3} of )/.test(n) ? `the node ${n}` : n;
}

// ---- Tap to move and to touch things: find what's under a tap, go there, and when you're
// close enough it answers: trees shake, creatures squeak, sky beings hum, highways take you ----
const tapRay = new THREE.Raycaster();
let myName = creatureName(seed);
const bursts = buildBursts(scene);
const snowFx = buildSnow(scene), rainFx = buildRain(scene);
let simT = 0, hopAt = -10, squeaks = 0, hums = 0, shareTickAt = 0;
const shaken = new Map(); // how often each tree's been shaken, so it can say something new
function aimTap(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  tapRay.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
  return r;
}
/** The ground (or sea surface) along the tap ray, on the curved Earth: { x, z, h, t } or null. */
function groundAt() {
  const o = tapRay.ray.origin, d = tapRay.ray.direction;
  // The surface as drawn: real height, dropped by d²/2R from the eye.
  const below = (t) => {
    const x = o.x + d.x * t, z = o.z + d.z * t, dx = x - camera.position.x, dz = z - camera.position.z;
    return o.y + d.y * t <= Math.max(0, world.terrain.heightAt(x, z)) - (dx * dx + dz * dz) / TWO_R;
  };
  let t0 = 0, t = 2;
  for (let i = 0; i < 600 && t < 60000; i++) {
    if (below(t)) {
      for (let k = 0; k < 12; k++) { const m = (t0 + t) / 2; if (below(m)) t = m; else t0 = m; }
      const x = o.x + d.x * t, z = o.z + d.z * t;
      return { x, z, h: world.terrain.heightAt(x, z), t };
    }
    t0 = t;
    t += Math.max(3, t * 0.02);
  }
  return null;
}
/** A highway glowing along the tap ray (before it reaches the ground): { t, x, z, alt, line } or null. */
function highwayAt() {
  if (!seesLey()) return null; // without a prism there's nothing there to tap
  const o = tapRay.ray.origin, d = tapRay.ray.direction;
  for (let t = 20, i = 0; i < 500 && t < 40000; i++, t += Math.max(10, t * 0.015)) {
    const x = o.x + d.x * t, z = o.z + d.z * t, dx = x - camera.position.x, dz = z - camera.position.z;
    const alt = o.y + d.y * t + (dx * dx + dz * dz) / TWO_R, ground = world.terrain.heightAt(x, z);
    if (alt < Math.max(0, ground)) return null; // the land came first
    const hAlt = highwayAltitude(ground);
    if (Math.abs(alt - hAlt) > 140) continue;
    const ll = world.frame.toLatLon(x, z);
    const near = linesNear(ll.lat, ll.lon, -60); // inside the glow, not just the capture zone
    if (near.length) return { t, x, z, alt: hAlt, line: near[0].line };
  }
  return null;
}
/**
 * A ley node's pillar of light along the tap ray, from far off (pillars.js): { t, pillar, dist } or null. Whatever
 * stands in front of it (a hill, a tree) is nearer along the ray and wins in pick().
 */
function pillarAt() {
  if (!seesLey()) return null; // without a prism there's no light there to tap
  const foot = (pl) => world.terrain.heightAt(pl.x, pl.z);
  return pillarHit(tapRay.ray.origin, tapRay.ray.direction, world.highways.pillars, { footAt: foot, twoR: TWO_R });
}
/** What a tap touched, nearest first: your creature, a butterfly, a sky being, a tree, a door, a pillar, a highway, or the ground. */
function pick(clientX, clientY) {
  const r = aimTap(clientX, clientY), found = [], v = new THREE.Vector3();
  const me = tapRay.intersectObject(creature.group, true)[0];
  if (me) found.push({ kind: "self", d: me.distance });
  for (const b of world.insects.butterflies()) {
    v.set(b.x, b.y, b.z);
    const d = v.distanceTo(camera.position);
    v.project(camera);
    if (v.z > 1) continue;
    if (Math.hypot(((v.x + 1) / 2) * r.width - (clientX - r.left), ((1 - v.y) / 2) * r.height - (clientY - r.top)) < 24) found.push({ kind: "butterfly", d, b });
  }
  for (const f of world.insects.fireflies(state.pos.x, state.pos.z, RANGE.firefly * 2.5)) {
    v.set(f.x, f.y, f.z);
    const d = v.distanceTo(camera.position);
    v.project(camera);
    if (v.z > 1) continue;
    if (Math.hypot(((v.x + 1) / 2) * r.width - (clientX - r.left), ((1 - v.y) / 2) * r.height - (clientY - r.top)) < 20) found.push({ kind: "firefly", d, f });
  }
  for (const c of world.critters.all()) {
    v.set(c.x, c.y + 0.4 * c.size, c.z);
    const d = v.distanceTo(camera.position);
    v.project(camera);
    if (v.z > 1) continue;
    if (Math.hypot(((v.x + 1) / 2) * r.width - (clientX - r.left), ((1 - v.y) / 2) * r.height - (clientY - r.top)) < 24) found.push({ kind: "critter", d, c });
  }
  for (const s of world.fish.all()) {
    v.set(s.x, s.y, s.z);
    const d = v.distanceTo(camera.position);
    if (d > 400) continue; // the sea hides them past that
    if (s.lake && camera.position.y > s.top) continue; // a lake's fish show only once your eye is under
    v.project(camera);
    if (v.z > 1) continue;
    if (Math.hypot(((v.x + 1) / 2) * r.width - (clientX - r.left), ((1 - v.y) / 2) * r.height - (clientY - r.top)) < 36) found.push({ kind: "shoal", d, s });
  }
  const bh = seesBeings() ? tapRay.intersectObject(world.beings.group, true)[0] : null;
  if (bh) { let o = bh.object; while (o && !o.userData.being) o = o.parent; if (o) found.push({ kind: "being", d: bh.distance, being: o.userData.being, obj: o }); }
  const fh = tapRay.intersectObjects(world.finds.pickables(), true)[0], fe = fh && world.finds.entryOf(fh.object);
  if (fe) found.push({ kind: "find", d: fh.distance, f: fe });
  const sh = tapRay.intersectObjects(world.shrines.pickables(), true)[0], se = sh && world.shrines.entryOf(sh.object);
  if (se) found.push({ kind: "shrine", d: sh.distance, s: se });
  const wh = tapRay.intersectObjects(world.waymarks.pickables(), true)[0], we = wh && world.waymarks.entryOf(wh.object);
  if (we) found.push({ kind: "waymark", d: wh.distance, w: we });
  const dh = tapRay.intersectObjects(world.doors.pickables(), true)[0], de = dh && world.doors.entryOf(dh.object);
  if (de) found.push({ kind: "door", d: dh.distance, door: de });
  const bhit = tapRay.intersectObject(buildings.group, true)[0], bsite = bhit && buildings.siteOf(bhit.object);
  if (bsite && bsite !== "stake-preview") found.push({ kind: "building", d: bhit.distance, site: bsite });
  const ch = tapRay.intersectObject(cairns.group, true)[0], ce = ch && cairns.entryOf(ch.object);
  if (ce) found.push({ kind: "artifact", d: ch.distance, entry: ce });
  const tree = world.plants.pick(tapRay);
  if (tree) found.push({ kind: "tree", d: tree.distance, rec: tree.rec });
  const pl = pillarAt();
  if (pl) found.push({ kind: "pillar", d: pl.t, pillar: pl.pillar, dist: pl.dist });
  const hw = highwayAt();
  if (hw) found.push({ kind: "highway", d: hw.t, ...hw });
  const g = groundAt();
  if (g) found.push({ kind: "ground", d: g.t, ...g });
  found.sort((a, b) => a.d - b.d);
  return found[0] || null;
}
function onTap(clientX, clientY) {
  if (state.realm) { logLine("In a dream there's no going by taps: walk (W A S D, or drag) to the lights.", "note"); return; }
  if (allows("globeTap")) {
    // The globe is a map: tap a cairn's dot to go there.
    const r = canvas.getBoundingClientRect(), hit = globe.pick(clientX - r.left, clientY - r.top, r.width, r.height);
    if (hit?.cairn) travelTo(hit.cairn);
    else if (hit?.mutual) travelToMutual(hit.mutual.did);
    else if (hit?.shrine) travelToShrine(hit.shrine.key);
    return;
  }
  if (!allows("tap")) return; // not held in a ring (its lanes are chosen, not tapped), riding, travelling, or at the globe
  director.input(simT);
  const hit = pick(clientX, clientY);
  if (!hit) return lookUp(tapRay.ray.direction.clone()); // open sky
  const p = state.pos, flat = (x, z) => Math.hypot(x - p.x, z - p.z), v = new THREE.Vector3();
  if (hit.kind === "self") return squeak();
  if (hit.kind === "tree") {
    const reach = RANGE.tree + hit.rec.height * 0.4, act = () => shakeTree(hit.rec);
    return flat(hit.rec.x, hit.rec.z) < reach ? act() : moveTo({ x: hit.rec.x, z: hit.rec.z, h: hit.rec.y + hit.rec.height * 0.9 }, { range: reach * 0.8, act });
  }
  if (hit.kind === "butterfly") {
    const b = hit.b, act = () => chirp(hit.b.k);
    return Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < RANGE.butterfly ? act() : moveTo({ x: b.x, z: b.z, h: b.y }, { range: RANGE.butterfly * 0.6, act });
  }
  if (hit.kind === "firefly") {
    const f = hit.f, act = () => touchFirefly(f.x, f.y, f.z, f.seed);
    return Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) < RANGE.firefly ? act() : moveTo({ x: f.x, z: f.z, h: f.y }, { range: RANGE.firefly * 0.6, act });
  }
  if (hit.kind === "find") {
    const f = hit.f, act = () => pickUp(f);
    return flat(f.x, f.z) < RANGE.find ? act() : moveTo({ x: f.x, z: f.z, h: Math.max(f.y, world.terrain.heightAt(f.x, f.z)) }, { range: RANGE.find * 0.6, act });
  }
  if (hit.kind === "shrine") {
    const s = hit.s, act = () => (canDream(s) ? enterDream(s) : castSpell(s));
    return flat(s.x, s.z) < RANGE.shrine ? act() : moveTo({ x: s.x, z: s.z, h: world.terrain.heightAt(s.x, s.z) }, { range: RANGE.shrine * 0.6, act });
  }
  if (hit.kind === "waymark") {
    const w = hit.w, act = () => (w.kind === "spring" ? touchSpring(w) : touchWaymark(w));
    return flat(w.x, w.z) < RANGE.waymark ? act() : moveTo({ x: w.x, z: w.z, h: w.y }, { range: RANGE.waymark * 0.6, act });
  }
  if (hit.kind === "door") {
    // In reach, this tap opens it; from farther, you walk up, and there the prompt does (a tab opens only from a tap or key).
    const dr = hit.door, act = () => openDoor(dr);
    return flat(dr.x, dr.z) < RANGE.door ? act() : moveTo({ x: dr.x, z: dr.z, h: world.terrain.heightAt(dr.x, dr.z) }, { range: RANGE.door * 0.6, act });
  }
  if (hit.kind === "critter") {
    // Walking up to it, it doesn't run (others on the way might).
    const c = hit.c, act = () => touchCritter(c.key);
    return flat(c.x, c.z) < RANGE.critter ? act() : moveTo({ x: c.x, z: c.z, h: c.y }, { range: RANGE.critter * 0.6, act, critter: c.key });
  }
  if (hit.kind === "shoal") {
    // Swimming up to it, it doesn't scatter.
    const sh = hit.s, act = () => touchShoal(sh.key);
    return Math.hypot(sh.x - p.x, sh.y - p.y, sh.z - p.z) < RANGE.shoal ? act() : moveTo({ x: sh.x, z: sh.z, h: sh.y }, { range: RANGE.shoal * 0.6, act, critter: sh.key });
  }
  if (hit.kind === "being") {
    hit.obj.getWorldPosition(v);
    const seed = hit.being.seed, act = () => hum(hit.being, beingObj(seed) || hit.obj);
    if (v.distanceTo(p) < RANGE.being) return act();
    logLine("The sky being is too far off to hear you. You set off after it.", "sky");
    // Sky beings drift along their lines (25 m/s), so the trip follows the being, not the spot it was in.
    const follow = () => { const o = beingObj(seed); if (!o) return null; o.getWorldPosition(v); return { x: v.x, z: v.z, h: world.terrain.heightAt(v.x, v.z), alt: v.y - 400 }; };
    return moveTo({ x: v.x, z: v.z, h: world.terrain.heightAt(v.x, v.z) }, { range: RANGE.being * 0.5, act, alt: v.y - 400, follow });
  }
  if (hit.kind === "building") return builder.open(hit.site);
  if (hit.kind === "artifact") {
    const e = hit.entry, act = () => touchCairn(e);
    return flat(e.x, e.z) < RANGE.artifact ? act() : moveTo({ x: e.x, z: e.z, h: e.y }, { range: RANGE.artifact * 0.6, act });
  }
  if (hit.kind === "pillar") return touchPillar(hit.pillar);
  if (hit.kind === "highway") { // seen, but not boarded from here (Jason, 11-10: "only from the ley node")
    logLine(wings() > 0 ? "A highway takes you from a ley node's stones, where it starts, or if you fly along it inside its glow." : "A highway takes you only from a ley node's stones, where it starts: follow it to its node.", "highway");
    return;
  }
  moveTo(hit);
}
/**
 * Touch a ley node's pillar of light from afar (the "more things to touch" list's last: fireflies, the sea, ley
 * pillars). It flares and chimes, the log says which node it stands over and how far which way, and, if that's
 * within a walk (pillars.js: 30 km), you set off for the stones at its foot. Stepping in is still yours to do.
 * This phone's alone: nothing stored or sent.
 */
let pillarTouches = 0;
function touchPillar(pl) {
  const here = world.frame.toLatLon(state.pos.x, state.pos.z), at = [pl.node.lat, pl.node.lon];
  const dist = questMetres([here.lat, here.lon], at), walk = pillarWalk(dist), title = nodeTitle(pl.node);
  const st = world.stones.circles.find((c) => c.node === pl.node), sea = !!st?.sea;
  world.highways.flare(pl, simT);
  sound.chime();
  logLine(pillarLine(title, kmText(dist), compassWords(questBearing([here.lat, here.lon], at)), { sea, walk, n: pillarTouches++ }), "highway");
  if (!walk || !st) return;
  moveTo({ x: st.x, z: st.z, h: st.y }, { range: RANGE.stones * 0.6, act: () => logLine(pillarArriveLine(title, sea), "highway") });
}
/** The sky being with this seed in the current world (they're rebuilt when the world regrows), or null. */
function beingObj(seed) {
  for (const o of world.beings.group.children) if (o.userData.being?.seed === seed) return o;
  return null;
}
/**
 * Set off for a point. Anything with wings flies straight; the rest find a way on foot and by water.
 * follow: () => { x, z, h, alt } | null, for a goal that moves (a sky being): flyers steer for where it is now;
 * walkers who arrive and find it gone set off again.
 */
function moveTo(hit, { range, act, alt, follow, critter = null } = {}) {
  if (!go("trip")) return;
  const p = state.pos, fly = wings() > 0;
  const pts = fly ? [{ x: hit.x, z: hit.z }] : planPath({ x: p.x, z: p.z }, hit, walkOver, sp);
  if (!pts) { logLine("There's no way there on foot.", "note"); return; }
  state.target = { fly, ground: Math.max(0, hit.h ?? 0), range, act, alt, follow, critter, pts: pts.map((q) => world.frame.toLatLon(q.x, q.z)), idx: 0 };
  routeDots.visible = true;
}
function clearTarget() { if (state.target) state.target = null; routeDots.visible = false; } // arrive, or cancel: always allowed
/** Steering toward the next waypoint, as if from the controls: { turn, thrust, up } or null. */
function autopilot() {
  const tg = state.target;
  if (!tg || !world) return null;
  const p = state.pos, last = tg.idx === tg.pts.length - 1;
  if (tg.follow && tg.fly) {
    const f = tg.follow(); // where it is now (null when it's out of the world's reach: keep the last sighting)
    if (f) { tg.pts[tg.pts.length - 1] = world.frame.toLatLon(f.x, f.z); tg.ground = Math.max(0, f.h); if (f.alt !== undefined) tg.alt = f.alt; }
  }
  const wp = world.frame.toLocal(tg.pts[tg.idx].lat, tg.pts[tg.idx].lon);
  const dx = wp.x - p.x, dz = wp.z - p.z, dist = Math.hypot(dx, dz);
  if (!last && dist < 18) { tg.idx++; return autopilot(); }
  if (last && tg.act && dist < tg.range) {
    const f = tg.follow && !tg.fly ? tg.follow() : null;
    if (f && Math.hypot(f.x - p.x, f.z - p.z) > tg.range) { moveTo(f, { range: tg.range, act: tg.act, alt: tg.alt, follow: tg.follow }); return null; } // it moved on
    const act = tg.act; clearTarget(); act(); return null;
  }
  if (last && dist < 6) {
    // There. A flyer settles all the way down onto it (or gives up after 6 s, say over a pillar of light that holds
    // it up); then the controls are yours again.
    tg.settling ??= simT;
    if (!tg.fly || state.mode !== "air" || simT - tg.settling > 6) { clearTarget(); return null; }
    return { turn: 0, thrust: 0, up: -1 };
  }
  let diff = Math.atan2(-dx, -dz) - state.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const turn = Math.max(-1, Math.min(1, -diff * 2.5));
  const thrust = Math.abs(diff) > 1.3 ? 0.15 : Math.min(1, Math.max(0.25, (last ? dist : 300) / 60));
  let up = 0;
  if (tg.fly) {
    const fx = -Math.sin(state.heading), fz = -Math.cos(state.heading);
    const ahead = Math.max(0, world.terrain.heightAt(p.x, p.z), world.terrain.heightAt(p.x + fx * 120, p.z + fz * 120));
    const cruise = tg.alt !== undefined ? Math.max(tg.alt, ahead + 70) : last && dist < 220 ? tg.ground + 2 : Math.max(ahead + 70, Math.min(p.y, ahead + 400));
    up = Math.max(-1, Math.min(1, (cruise - p.y) / 25));
  }
  return { turn, thrust, up };
}

// ---- What things do when you reach them ----
function squeak() {
  if (canSpeak()) { share.act = { kind: "squeak", at: realNow() }; share.force = true; } // mutuals nearby hear it too
  sound.squeak(1.25 / graph.scale);
  hopAt = simT;
  director.play("squeak", simT, squeakShot(state.heading, creature.size, zoom), { dur: 2.4, blendIn: 0.4, blendOut: 0.8 });
  const at = state.pos.clone();
  at.y += 4 * creature.size;
  bursts.emit({ at, colors: [new THREE.Color(0xff9ec7), new THREE.Color(0xfff3b0)], n: 14, spread: 2.5, up: 4, fall: 2, life: 1.2 });
  logLine(selfLine(myName, squeaks++), "creature");
}
function shakeTree(rec) {
  const n = shaken.get(rec.seed) || 0;
  shaken.set(rec.seed, n + 1);
  world.plants.shake(rec, simT, rec.species === "sequoiadendron" ? 0.008 : rec.species === "carnegiea" ? 0 : 0.06);
  director.play("tree", simT, treeShot(state.pos.clone(), rec), { dur: 4, blendIn: 0.7, blendOut: 1.1 });
  logLine(treeLine(rec.species, rec.seed, rec.blossom, n, rec), "tree");
  if (rec.species === "carnegiea") { sound.squeak(1.7); return; } // ouch
  sound.rustle();
  const crown = new THREE.Vector3(rec.x, rec.y + rec.height * 0.75, rec.z), leaf = new THREE.Color(...rec.c);
  const fluff = rec.species === "ceiba" && !rec.blossom;
  const colors = fluff || rec.snowy ? [new THREE.Color(0xfffaf0), new THREE.Color(0xf3ecff)] : rec.bare ? [new THREE.Color(0xb06a3a)] : [leaf, leaf.clone().offsetHSL(0.03, 0, 0.12)];
  bursts.emit({ at: crown, colors, n: fluff ? 30 : rec.bare && !rec.snowy ? 2 : 22, spread: Math.max(2, rec.height * 0.3), up: 0.5, fall: fluff ? 0.5 : 1.4, life: fluff ? 7 : 5, ground: rec.y });
  if (rec.species === "cocos" || rec.species === "picea" || rec.species === "quercus") {
    sound.thud();
    bursts.emit({ at: crown, colors: [new THREE.Color(0x7a4a2a)], n: rec.species === "cocos" ? 1 : 4, spread: 2, up: 0, fall: 14, life: 4, ground: rec.y });
  }
}
function chirp(k) {
  const b = world.insects.butterflies().find((q) => q.k === k);
  if (!b) return;
  sound.chirp();
  director.play("butterfly", simT, butterflyShot(state.pos.clone(), b), { dur: 2.6, blendIn: 0.5, blendOut: 0.9 });
  bursts.emit({ at: new THREE.Vector3(b.x, b.y, b.z), colors: [new THREE.Color().setHSL(b.hue, 0.95, 0.65), new THREE.Color(0xffffff)], n: 12, spread: 1.5, up: 2, fall: 0.8, life: 1.6 });
  logLine(butterflyLine(b.hue, Math.round(b.seed * 1e6), squeaks++), "creature");
}
/** Cup a firefly: the ones nearby flare together, in light the colour of their blink. */
let fireflyTouches = 0;
function touchFirefly(x, y, z, seed) {
  sound.glow();
  const at = new THREE.Vector3(x, y, z);
  director.play("butterfly", simT, butterflyShot(state.pos.clone(), at), { dur: 2.6, blendIn: 0.5, blendOut: 0.9 });
  bursts.emit({ at, colors: [new THREE.Color(0xd9ff66), new THREE.Color(0xffffff)], n: 16, spread: 2.5, up: 1.2, fall: 0.15, life: 2.2 });
  for (const f of world.insects.fireflies(x, z, 18).slice(0, 4))
    bursts.emit({ at: new THREE.Vector3(f.x, f.y, f.z), colors: [new THREE.Color(0xd9ff66)], n: 5, spread: 0.6, up: 0.4, fall: 0.1, life: 1.6 });
  logLine(fireflyLine(Math.round(seed * 1e6), fireflyTouches++), "creature");
}
// ---- Touching water (11-15, from the "more things to touch" list: fireflies, the sea, ley pillars) ----
/**
 * The water in reach, or null: the sea you're afloat on (or standing at the edge of), the river or lake you're wading
 * in. { water: "sea" | "river" | "lake", name?, reservoir?, level?, x, y, z }, the place being where a splash goes.
 */
function waterHere() {
  if (!world || state.realm || state.ride) return null;
  const p = state.pos, fx = -Math.sin(state.heading), fz = -Math.cos(state.heading);
  if (state.mode === "water") {
    const wt = waterTop(p.x, p.z);
    if (p.y < wt.top - 6) return null; // nothing lifts a swimmer back to the surface, so one who dropped in rests a few metres under: still in reach of it
    const over = !wt.lake && underSeaIce() ? seaIceAt(p.x, p.z) : null; // up against the ice from beneath
    if (over?.bears) return { water: "sea", ice: over.cm, x: p.x + fx * 3, y: wt.top - 1, z: p.z + fz * 3 };
    return wt.lake ? { water: "lake", name: wt.lake.name, reservoir: wt.lake.reservoir, level: wt.lake.level, x: p.x + fx * 4, y: wt.top, z: p.z + fz * 4 } : { water: "sea", x: p.x + fx * 4, y: wt.top, z: p.z + fz * 4 };
  }
  if (state.mode !== "ground") return null;
  const w = world.inland.wadingAt(p.x, p.z, p.y);
  if (w) return { water: w.kind, name: w.name, reservoir: w.reservoir, level: w.level, ice: w.ice, iceOf: w.iceOf, x: p.x + fx * 4, y: p.y + (bears(w.ice) ? 0.2 : 1.2), z: p.z + fz * 4 };
  const floe = seaIceAt(p.x, p.z);
  if (floe?.bears) return { water: "sea", ice: floe.cm, x: p.x + fx * 4, y: p.y + 0.2, z: p.z + fz * 4 };
  if (p.y > 2.5) return null;
  // On a beach: the sea within thirty metres, ahead of you first, then to either side and behind.
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
    const c = Math.cos(turn), s = Math.sin(turn), dx = fx * c - fz * s, dz = fx * s + fz * c;
    for (const far of [12, 30]) if (world.terrain.heightAt(p.x + dx * far, p.z + dz * far) < 0) return { water: "sea", ice: seaIceAt(p.x + dx * far, p.z + dz * far)?.cm ?? 0, x: p.x + dx * (far - 2), y: 0, z: p.z + dz * (far - 2) };
  }
  return null;
}
/**
 * Splash the sea, and it tells you its tide (from where the Moon and the Sun really are, tides.js); drink from a river
 * or a lake, and it tells you where that water is going (the basin you're in, basins.js). Nothing is changed or kept.
 */
let splashes = 0;
function touchWater(c) {
  if (bears(c.ice)) {
    sound.ice();
    bursts.emit({ at: new THREE.Vector3(c.x, c.y, c.z), colors: [new THREE.Color(0xffffff), new THREE.Color(0xd8f0ff)], n: 14, spread: 1.4, up: 3, fall: 12, life: 0.9, ground: c.y - 0.2 });
    if (c.water === "sea") { logLine(seaKnockLine(c.ice, world.seaIce.opens(c.x, c.z), Math.max(0, -world.terrain.heightAt(c.x, c.z))), "note"); return; }
    const o = c.iceOf, now = realNow();
    logLine(knockLine({ kind: c.water, name: c.name, reservoir: c.reservoir, ice: c.ice }, iceOutDays(o.k, o.lat, now, o.w, c.ice, o.h), now), "note");
    return;
  }
  sound.splash();
  bursts.emit({ at: new THREE.Vector3(c.x, c.y, c.z), colors: [new THREE.Color(0xffffff), new THREE.Color(0xbfeaff), new THREE.Color(0x7fd6e8)], n: 28, spread: 2.2, up: 6, fall: 12, life: 1.4, ground: c.y - 0.5 });
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z), here = [ll.lat, ll.lon];
  if (c.water === "sea") { logLine(seaLine(tideLine(tideNow(realNow(), ll.lat, ll.lon)), splashes++), "note"); return; }
  ensureBasins(ll.lat, ll.lon).catch(() => {}).then(() => {
    const b = basinNow(ll), to = b && (b.kind === "river" || b.kind === "lake") ? b.mouth : null;
    logLine(drinkLine(c, b, to ? `${kmText(questMetres(here, to))} ${compassWords(questBearing(here, to))}` : ""), "note");
  });
}
/** What the small creatures did this frame (ran from you), and now and then a croak or a song from nearby. */
let fledAt = -10, fledEver = false, chorusAt = 0, binkyAt = -30, plopAt = -60, dabbleAt = -60, leadAt = -60, leads = 0;
let pondNewsAt = -60, pondNews = 0;
function critterNews(events, t, sunAltitude) {
  for (const ev of events) {
    if (ev.c.kind === "froglet") { // a froglet hopping after you (12-18): a tiny croak now and then, and when it goes back
      if (ev.what === "song") { sound.croak(2.6, true); continue; }
      if (ev.what === "plop") { sound.bubble(1); if (t - plopAt > 30) { logLine(`Plip: the ${ev.c.name} hops into the water after you.`, "creature"); plopAt = t; } continue; }
      if (ev.what === "start") sound.croak(2.6, true);
      logLine(followLine(ev.what, ev.c.name, "froglet"), "creature");
      continue;
    }
    if (ev.c.kind === "spawn") { // tadpoles scattered by a rush, or come to you as you keep still (12-02)
      const fl = ev.c.froglets > 0; // froglets on the bank (12-03): plop back into the water, or hop over as you keep still
      if (ev.what === "nibble") { if (fl) sound.croak(2.6, true); else sound.bubble(3); }
      if (ev.what === "plop") sound.bubble(5);
      const what = ev.what === "nibble" ? "still" : ev.what;
      if (t - pondNewsAt > (ev.what === "nibble" ? 30 : 60)) { logLine(fl ? frogletLine(ev.c, myName, hashString(ev.c.key), pondNews++, what) : spawnLine(ev.c, myName, hashString(ev.c.key), pondNews++, what), "creature"); pondNewsAt = t; }
      continue;
    }
    if (ev.what === "lead") { // a mother leads her brood away from you across the water (12-09)
      sound.quack(2 / ev.c.size, true); sound.peep(ev.c.brood.n);
      if (t - leadAt > 30) { logLine(leadLine(ev.c.name, ev.c.brood.n, hashString(ev.c.key), leads++), "creature"); leadAt = t; }
      continue;
    }
    if (ev.what === "song") { // a little bird following you sings now and then; a bunny sniffs, and sometimes does a binky
      if (ev.c.kind === "bunny") { sound.sniff(); if (ev.binky && t - binkyAt > 25) { logLine(`The ${ev.c.name} does a binky beside you.`, "creature"); binkyAt = t; } }
      else if (ev.c.kind === "frog") sound.croak(1.2 / ev.c.size, true);
      else if (ev.c.kind === "duck") sound.quack(2 / ev.c.size, true);
      else sound.song(Math.floor(t), true);
      continue;
    }
    if (ev.what === "plop") { // a frog following you leaps into the water after you
      sound.bubble(2);
      if (t - plopAt > 30) { logLine(`Plop: the ${ev.c.name} leaps into the water after you.`, "creature"); plopAt = t; }
      continue;
    }
    if (ev.what === "dabble") { // you dived under a duck following you: it dabbles over you, looking
      if (t - dabbleAt > 30) { logLine(`Above you, the ${ev.c.name} upends, tail in the air, looking for you.`, "creature"); dabbleAt = t; }
      continue;
    }
    if (ev.what !== "startled") { if (ev.c.kind === "bird" || ev.c.kind === "duck") sound.flutter(); if (ev.c.kind === "duck") sound.quack(2 / ev.c.size); logLine(followLine(ev.what, ev.c.name, ev.c.kind), "creature"); continue; } // it goes home
    if (ev.c.kind === "bird" || ev.c.kind === "duck") sound.flutter();
    if (ev.c.kind === "duck") sound.quack(2 / ev.c.size);
    if (t - fledAt > 6) { logLine(fledLine(ev.c.kind, ev.c.name, !fledEver), "creature"); fledAt = t; fledEver = true; }
  }
  if (t < chorusAt) return;
  chorusAt = t + 2.5 + ((hashString(String(Math.floor(t))) % 100) / 100) * 4; // every few seconds, irregularly
  const p = state.pos, near = world.critters.near(p.x, p.z, 70);
  const frogs = near.filter((c) => c.kind === "frog"), birds = near.filter((c) => c.kind === "bird"), ducks = near.filter((c) => c.kind === "duck");
  if ((sunAltitude < 3 || rainy.amount > 0.1) && frogs.length) sound.croak(1.2 / frogs[0].size, true); // frogs sing at dusk, through the night, and in the rain
  else if (ducks.length && Math.floor(t) % 3 === 0) sound.quack(2 / ducks[0].size, true);
  else if (sunAltitude > 0 && birds.length) sound.song(Math.floor(t), true);
}
/** A small creature, touched gently: it answers, and trusts you for a while. */
let critterTouches = 0;
function touchCritter(key) {
  const c = world.critters.touch(key, simT);
  if (!c) return squeak();
  if (c.kind === "spawn" && c.froglets) { // froglets on the bank (12-03): a tiny croak, and they hop over to you
    sound.croak(2.6);
    logLine(frogletLine(c, myName, hashString(key), critterTouches++), "creature");
    return;
  }
  if (c.kind === "spawn") { // frog spawn and tadpoles (12-02): a look, a few bubbles, and the tadpoles come wriggling up
    sound.bubble(c.n ? 4 : 2);
    bursts.emit({ at: new THREE.Vector3(c.x, c.y + 0.3, c.z), colors: [new THREE.Color(0xd8f0ff), new THREE.Color(0xffffff)], n: 6, spread: 0.6, up: 0.8, fall: 0.5, life: 1 });
    logLine(spawnLine(c, myName, hashString(key), critterTouches++), "creature");
    return;
  }
  if (c.kind === "bunny") sound.sniff();
  else if (c.kind === "frog") sound.croak(1.2 / c.size);
  else if (c.kind === "duck") { sound.quack(2 / c.size); if (c.brood) sound.peep(c.brood); }
  else sound.song(critterTouches);
  const at = new THREE.Vector3(c.x, c.y + c.size, c.z);
  director.play("butterfly", simT, butterflyShot(state.pos.clone(), at), { dur: 2.6, blendIn: 0.5, blendOut: 0.9 });
  bursts.emit({ at, colors: [new THREE.Color(0xffb8de), new THREE.Color(0xffffff)], n: 8, spread: 0.8, up: 1.6, fall: 0.6, life: 1.2 });
  logLine(c.brood ? broodLine(c.name, c.brood, myName, hashString(key), critterTouches++) : critterLine(c.kind, c.name, myName, hashString(key), critterTouches++) + (c.following ? ` ${followLine("start", c.name, c.kind)}` : ""), "creature");
}
/** Under the sea: a shoal scattered by a rush now and then says so; touched gently, it swirls round you. */
let scatteredAt = -10, scatteredEver = false, shoalTouches = 0, hidAt = -30, hidEver = false, cleanedN = 0, stationAt = -60, leftAt = -30, trailAt = -30, trailN = 0, trailTold = null, nipAt = -30, nipN = 0, nipEver = false, nipTold = null, biteAt = -1;
const NUMBER = ["no", "one", "two", "three"];
// Your body's radius, for the cleaners to pick at your skin, cached per creature.
let reachFor = null, reachM = 1.4;
const myReach = () => { if (reachFor !== graph) { reachFor = graph; const b = graph.parts.find((p) => p.kind === "body") ?? graph.parts[0]; reachM = sizeOf(graph) * Math.max(b.size[0], b.size[2]) * (b.prim === "box" ? 0.8 : 0.95); } return reachM; }; // primitives have radius 1 (a box, 0.8)
let leapSeenAt = -60, leapsSeen = 0; const runsSeen = new Set(); // runsSeen: rivers whose salmon run you've been told of
function fishNews(events, t) {
  for (const ev of events) {
    if (ev.what === "leap" || ev.what === "splash" || ev.what === "called") { riverFishNews(ev, t); continue; }
    if (ev.cl) { // a cleaning station
      const n = NUMBER[ev.cl.n] ?? String(ev.cl.n);
      if (ev.what === "station") { if (t - stationAt > 45) { logLine(cleanerLine("seen", myName, ev.coral.name, n), "creature"); stationAt = t; } continue; }
      if (ev.what === "came") { sound.bubble(2); logLine(cleanerLine("came", myName, ev.coral.name, n, cleanedN), "creature"); continue; }
      if (ev.what === "left") { sound.bubble(1); if (t - leftAt > 20) { logLine(cleanerLine("left", myName, ev.coral.name, n), "creature"); leftAt = t; } continue; }
      if (ev.what === "clean") {
        sound.glow();
        bursts.emit({ at: new THREE.Vector3(state.pos.x, state.pos.y + myReach() * 0.5, state.pos.z), colors: [new THREE.Color(0xcff6ff), new THREE.Color(0xffffff)], n: 16, spread: myReach() * 0.8, up: 1.6, fall: -0.4, life: 1.8 });
        logLine(cleanerLine("clean", myName, ev.coral.name, n, cleanedN++), "creature");
      }
      continue;
    }
    if (ev.rf && (ev.what === "nip" || ev.what === "off" || ev.what === "bite")) {
      // Damselfish nipping you off their patch (12-11): a tick and a fleck for each nip, the start and the end now and then.
      if (ev.what === "bite") {
        if (t - biteAt > 0.15) { sound.nip(); biteAt = t; }
        bursts.emit({ at: new THREE.Vector3(ev.x, ev.y, ev.z), colors: [new THREE.Color(0x9fd4ff), new THREE.Color(0xffffff)], n: 3, spread: 0.25, up: 0.8, fall: -0.3, life: 0.6 });
        continue;
      }
      if (ev.what === "off") sound.bubble(1);
      const pair = ev.what === "off" && nipTold === ev.coral.key;
      if (ev.what === "nip" ? t - nipAt > 20 : pair) { logLine(defendLine(ev.what, ev.rf.name, ev.coral.name, myName, nipN++, ev.what === "nip" && !nipEver), "creature"); nipAt = t; if (ev.what === "nip") nipEver = true; }
      nipTold = ev.what === "nip" && nipAt === t ? ev.coral.key : pair ? null : nipTold;
      continue;
    }
    if (ev.rf && (ev.what === "trail" || ev.what === "home" || ev.what === "fled")) {
      // A coral head's own fish trailing you a little way, then darting back (12-10).
      // The dart home is always told after "trail" for the same coral; otherwise now and then.
      if (ev.what !== "trail") sound.bubble(1);
      const pair = ev.what !== "trail" && trailTold === ev.coral.key;
      if (ev.what === "trail" || pair || t - trailAt > 20) { logLine(trailLine(ev.what, ev.rf.name, ev.coral.name, myName, trailN++), "creature"); trailAt = t; }
      trailTold = ev.what === "trail" ? ev.coral.key : pair ? null : trailTold;
      continue;
    }
    if (ev.what === "hid") {
      // A coral head's own fish ducking in: said now and then, not for every head on the reef.
      if (t - hidAt > 25) { logLine(HIDE_LINE(ev.rf.name, ev.coral.name, !hidEver), "creature"); hidAt = t; hidEver = true; }
      continue;
    }
    if (ev.what === "following") continue; // said when you greeted it
    if (ev.what === "bubble") { sound.bubble(1); continue; } // a shoal following you, now and then
    if (ev.what !== "scattered") { sound.bubble(2); logLine(shoalFollowLine(ev.what, ev.s.name), "creature"); continue; } // it swims home
    sound.bubble(3);
    if (t - scatteredAt > 8) { logLine(SCATTER_LINE(ev.s.name, !scatteredEver), "creature"); scatteredAt = t; scatteredEver = true; }
  }
}
/** A river fish leaping (11-29): a splash where it comes out and goes back in, and now and then a line in the log. */
function riverFishNews(ev, t) {
  if (ev.what === "called") return;
  const d = Math.hypot(ev.x - state.pos.x, ev.z - state.pos.z);
  if (d > 260) return;
  const big = ev.what === "splash";
  bursts.emit({ at: new THREE.Vector3(ev.x, ev.y + 0.2, ev.z), colors: [new THREE.Color(0xcff3ff), new THREE.Color(0xffffff)], n: big ? 14 : 8, spread: 0.9 * ev.s.size, up: big ? 3.2 : 2, fall: 1.4, life: 1.1 });
  if (big && d < 50) sound.splash();
  if (ev.what !== "leap") return;
  if (ev.here) { logLine(leapLine(ev.s.name, ev.s.river, leapsSeen++, true, myName, ev.s.run), "creature"); leapSeenAt = t; return; }
  // The salmon run (12-08): said once a river, the first time you see one of its salmon leap.
  const runKey = ev.s.river || "";
  if (ev.s.run && d < 140 && !runsSeen.has(runKey)) { runsSeen.add(runKey); logLine(runLine(ev.s.river, runsSeen.size), "creature"); leapSeenAt = t; return; }
  if (d < 90 && t - leapSeenAt > 40) { logLine(leapLine(ev.s.name, ev.s.river, leapsSeen++, false, "you", ev.s.run), "creature"); leapSeenAt = t; }
}
let coralTouches = 0;
function touchCoral(key) {
  const c = world.fish.touchCoral(key, simT);
  if (!c) return squeak();
  sound.glow();
  bursts.emit({ at: new THREE.Vector3(c.x, c.y + 0.5, c.z), colors: [new THREE.Color(0xfff2c0), new THREE.Color(0xcff6ff)], n: 8, spread: 1, up: 1.4, fall: -0.3, life: 1.6 });
  logLine(coralLine(c.name, hashString(key), coralTouches++), "creature");
}
let anemoneVisits = 0;
function visitAnemone(key) {
  const a = world.fish.visitAnemone(key, simT);
  if (!a) return squeak();
  sound.bubble(2);
  bursts.emit({ at: new THREE.Vector3(a.x, a.y + 0.6, a.z), colors: [new THREE.Color(0xffa04a), new THREE.Color(0xffffff)], n: 8, spread: 0.8, up: 1.4, fall: -0.3, life: 1.4 });
  logLine(anemoneLine(myName, hashString(key), anemoneVisits++), "creature");
}
function touchShoal(key) {
  const s = world.fish.touch(key, simT, state.mode === "water");
  if (!s) return squeak();
  sound.bubble();
  const at = new THREE.Vector3(state.pos.x, state.pos.y + 1.5, state.pos.z);
  director.play("butterfly", simT, butterflyShot(state.pos.clone(), new THREE.Vector3(s.x, s.y, s.z)), { dur: 3, blendIn: 0.5, blendOut: 0.9 });
  bursts.emit({ at, colors: [new THREE.Color(0xcff6ff), new THREE.Color(0xffffff)], n: 12, spread: 1.4, up: 2.4, fall: -0.4, life: 1.6 });
  logLine(shoalLine(s.name, myName, hashString(key), shoalTouches++) + (s.following ? ` ${shoalFollowLine("start", s.name)}` : ""), "creature");
}
function hum(being, obj) {
  director.play("being", simT, beingShot(state.pos.clone(), obj.getWorldPosition(new THREE.Vector3())), { dur: 4.5, blendIn: 0.9, blendOut: 1.2 });
  humWith(being);
}
function humWith(being) {
  sound.hum();
  const at = state.pos.clone();
  at.y += 6;
  bursts.emit({ at, colors: [new THREE.Color(0xc9b6ff), new THREE.Color(0x9ef0ff)], n: 18, spread: 6, up: 1, fall: 0.4, life: 3 });
  logLine(beingLine(being.seed, hums++), "sky");
}
// ---- Doors to other games (doorways.js, doors.js; Jason, 11-10: "a shrine in Dream can link to the page") ----
/**
 * Through a door: its game opens in a new tab. A browser opens a tab only from a key, click or tap just pressed, so this
 * runs inside that input's handler. From anywhere else (the end of a walk you tapped for, a controller's button), it
 * says how instead of being blocked.
 */
function openDoor(dr) {
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    logLine(pad.using ? `A controller can't open a new tab: press E, or click or tap the prompt, to enter ${dr.name}.` : `${COARSE ? "Tap the prompt" : "Press E"} to enter ${dr.name} (it opens in a new tab).`, "note");
    return;
  }
  window.open(dr.url, "_blank", "noopener");
  sound.chime();
  bursts.emit({ at: new THREE.Vector3(dr.x, dr.y + 4, dr.z), colors: [new THREE.Color(0x5dffa0), new THREE.Color(0xffffff)], n: 20, spread: 2, up: 2.5, fall: 0.5, life: 1.8 });
  logLine(`${capital(dr.name)} opens in a new tab.`, "note");
}
// ---- What's in reach: a glint on each, and a prompt for the likeliest, "(E) Shake the baobab" ----
const glints = buildGlints(scene);
const actBtn = document.getElementById("act"), actWhat = actBtn.querySelector(".what");
setActGlyph();
actBtn.addEventListener("pointerdown", (e) => e.preventDefault()); // don't take focus: Space is "up"
actBtn.addEventListener("click", () => { sound.unlock(); interact(); });
const REACH_ZOOM = 2500; // zoomed out farther than this, the glints and the prompt step aside
let reach = [], lit = [], focus = null, scanAt = 0, shownPrompt = "";
const glintAt = new THREE.Vector3();
/** Everything in reach of the creature, each { kind, key, d, range, facing, ... } (see chooseFocus). */
function inReach() {
  const p = state.pos, out = [], v = new THREE.Vector3();
  const fx = -Math.sin(state.heading), fz = -Math.cos(state.heading);
  const add = (c, x, z) => {
    const dx = x - p.x, dz = z - p.z, L = Math.hypot(dx, dz);
    c.facing = L > 0.5 ? (dx * fx + dz * fz) / L : 1;
    c.phase = (hashString(c.key) % 997) / 997;
    out.push(c);
  };
  for (const rec of world.plants.near(p.x, p.z, RANGE.tree + 40)) {
    const range = RANGE.tree + rec.height * 0.4, d = Math.hypot(rec.x - p.x, rec.z - p.z); // as a tap reaches
    if (d < range) add({ kind: "tree", key: `t${rec.seed}`, species: rec.species, d, range, rec }, rec.x, rec.z);
  }
  for (const b of world.insects.butterflies()) {
    const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
    if (d < RANGE.butterfly) add({ kind: "butterfly", key: `b${b.seed}`, seed: b.seed, k: b.k, hue: b.hue, d, range: RANGE.butterfly }, b.x, b.z);
  }
  for (const f of world.insects.fireflies(p.x, p.z, RANGE.firefly)) {
    const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z);
    if (d < RANGE.firefly) add({ kind: "firefly", key: `f${Math.round(f.seed * 1e6)}`, seed: f.seed, x: f.x, y: f.y, z: f.z, d, range: RANGE.firefly }, f.x, f.z);
  }
  for (const f of world.finds.near(p.x, p.z, RANGE.find)) {
    const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z); // in three dimensions: one on the seabed is down there
    if (d < RANGE.find) add({ kind: "find", key: f.key, name: ITEMS[f.holds].name, d, range: RANGE.find, f }, f.x, f.z);
  }
  for (const c of world.stones.near(p.x, p.z, RANGE.stones)) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    add({ kind: "stones", key: `n${c.i}`, d, range: RANGE.stones, c }, c.x, c.z);
    if (d < CIRCLE_R) out[out.length - 1].facing = 1; // inside the ring, the ring is all round you
  }
  for (const w of world.waymarks.near(p.x, p.z, RANGE.waymark)) {
    add({ kind: w.kind === "spring" ? "spring" : "waymark", key: w.key, d: Math.hypot(w.x - p.x, w.z - p.z), range: RANGE.waymark, w, read: w.read, done: w.done }, w.x, w.z);
  }
  for (const dr of world.doors.near(p.x, p.z, RANGE.door)) {
    add({ kind: "door", key: `door:${dr.key}`, name: dr.name, d: Math.hypot(dr.x - p.x, dr.z - p.z), range: RANGE.door, door: dr }, dr.x, dr.z);
  }
  for (const s of world.shrines.near(p.x, p.z, RANGE.shrine)) {
    add({ kind: "shrine", key: s.key, name: SPELLS[s.spell].name, state: s.state, dream: canDream(s), wake: s.state === "asleep" && canWake(s), d: Math.hypot(s.x - p.x, s.z - p.z), range: RANGE.shrine, s }, s.x, s.z);
  }
  for (const c of world.critters.near(p.x, p.z, RANGE.critter + 4)) {
    const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
    if (d < RANGE.critter) add({ kind: "critter", key: c.key, species: c.kind, name: c.name, brood: c.brood, d, range: RANGE.critter, c }, c.x, c.z);
  }
  if (state.mode === "water") for (const c of world.fish.corals(p.x, p.y, p.z, RANGE.coral)) {
    add({ kind: "coral", key: c.key, name: c.name, d: Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), range: RANGE.coral, c }, c.x, c.z);
  }
  if (state.mode === "water") for (const a of world.fish.anemones(p.x, p.y, p.z, RANGE.anemone)) {
    add({ kind: "anemone", key: a.key, name: a.name, d: Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z), range: RANGE.anemone, a }, a.x, a.z);
  }
  for (const s of world.fish.near(p.x, p.y, p.z, RANGE.shoal)) {
    if (s.lake && state.mode !== "water") continue; // a lake's fish meet only a swimmer
    add({ kind: "shoal", key: s.key, name: s.name, d: Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z), range: RANGE.shoal, s }, s.x, s.z);
  }
  for (const o of seesBeings() ? world.beings.group.children : []) {
    const being = o.userData.being;
    if (!being) continue;
    const d = o.getWorldPosition(v).distanceTo(p);
    if (d < RANGE.being) add({ kind: "being", key: `s${being.seed}`, d, range: RANGE.being, being, obj: o }, v.x, v.z);
  }
  for (const m of flock.near(p.x, p.z, RANGE.artifact)) {
    add({ kind: "mutual", key: `m${m.did}`, d: Math.hypot(m.x - p.x, m.z - p.z), range: RANGE.artifact, handle: m.handle, m }, m.x, m.z);
  }
  for (const b of builder.near(p.x, p.z, RANGE.building)) {
    add({ kind: "building", key: `b${b.key}`, d: b.metres, range: RANGE.building, site: b.key, built: b.building, x: b.x, z: b.z }, b.x, b.z);
  }
  for (const e of cairns.near(p.x, p.z, RANGE.artifact)) {
    add({ kind: "artifact", key: `a${e.a.uri}`, d: Math.hypot(e.x - p.x, e.z - p.z), range: RANGE.artifact, entry: e, handle: e.a.handle, own: e.a.own }, e.x, e.z);
  }
  const dv = state.mode === "ground" && !state.realm ? world.divides?.nearest(p.x, p.z, RANGE.divide) : null; // on a divide
  if (dv) { const s = world.divides.sidesOf(dv); if (s.left !== null && s.right !== null && s.left !== s.right) add({ kind: "divide", key: "divide", d: dv.d, range: RANGE.divide, n: dv }, dv.x, dv.z); }
  // In a flowing river, facing downstream (within about 50°), the river offers to take you, whatever else is about (a
  // duck right under your nose still wins); facing any other way, a drink, when nothing you came for is in reach.
  const wading = state.mode === "ground" && !state.realm && !state.ride ? world.inland.wadingAt(p.x, p.z, p.y) : null;
  const downstream = wading?.flow && -Math.sin(state.heading) * wading.flow.x + -Math.cos(state.heading) * wading.flow.z > 0.64;
  if (downstream) add({ kind: "rideriver", key: `ride:${wading.name ?? ""}`, name: wading.name, d: 0, range: 1 }, p.x, p.z);
  const wt = !downstream && waterAsks(out) && waterHere();
  if (wt) add({ kind: "water", key: `water:${wt.water}:${wt.name ?? ""}`, d: 0, range: 1, ...wt }, wt.x, wt.z);
  return out;
}
/** Where a thing's glint sits: on the near side of a crown, on a butterfly, a sky being, the line overhead. */
function glintSpot(c, v, bs) {
  if (c.kind === "tree") {
    const r = c.rec, cx = camera.position.x - r.x, cz = camera.position.z - r.z, L = Math.hypot(cx, cz) || 1;
    const off = Math.min(r.height * 0.25, 5, L * 0.5);
    return v.set(r.x + (cx / L) * off, r.y + Math.min(r.height * 0.55, 6 + r.height * 0.15), r.z + (cz / L) * off);
  }
  if (c.kind === "butterfly") { const b = bs.find((q) => q.seed === c.seed); return b ? v.set(b.x, b.y + 0.6, b.z) : null; }
  if (c.kind === "firefly") return v.set(c.x, c.y, c.z);
  if (c.kind === "water") return v.set(c.x, c.y + 0.8, c.z);
  if (c.kind === "rideriver") return v.set(state.pos.x - Math.sin(state.heading) * 6, state.pos.y + 1.2, state.pos.z - Math.cos(state.heading) * 6);
  if (c.kind === "find") return v.set(c.f.x, c.f.y + 0.7, c.f.z);
  if (c.kind === "shrine") return v.set(c.s.x, c.s.y + 2.4, c.s.z);
  if (c.kind === "stones") return v.set(c.c.x, c.c.y + 3.5, c.c.z);
  if (c.kind === "door") return v.set(c.door.x, c.door.y + 6, c.door.z);
  if (c.kind === "waymark" || c.kind === "spring") return v.set(c.w.x, c.w.y + (c.kind === "spring" ? 3 : 5), c.w.z);
  if (c.kind === "divide") return v.set(c.n.x, Math.max(0, world.terrain.heightAt(c.n.x, c.n.z)) + 1.5, c.n.z);
  if (c.kind === "critter") { const q = world.critters.near(c.c.x, c.c.z, 40).find((x) => x.key === c.key); return q ? v.set(q.x, q.y + q.size * 1.3, q.z) : null; }
  if (c.kind === "coral") return v.set(c.c.x, c.c.y + c.c.size * 0.6, c.c.z);
  if (c.kind === "anemone") return v.set(c.a.x, c.a.y + c.a.size * 0.7, c.a.z);
  if (c.kind === "shoal") { const q = world.fish.near(c.s.x, c.s.y, c.s.z, 60).find((x) => x.key === c.key); return q ? v.set(q.x, q.y + q.size * 2, q.z) : null; }
  if (c.kind === "being") return c.obj.getWorldPosition(v);
  if (c.kind === "artifact") return v.set(c.entry.x, c.entry.root.position.y + c.entry.top + 0.6, c.entry.z);
  if (c.kind === "building") return v.set(c.x, Math.max(0, world.terrain.heightAt(c.x, c.z)) + 4, c.z);
  if (c.kind === "mutual") return v.set(c.m.x, c.m.y + 6 * c.m.entry.body.size, c.m.z);
  return v.set(c.x, c.alt, c.z);
}
function updateReach(t, dt) {
  const on = allows("reach"); // walking the world, close enough, and not in the editor (where nothing else asks for you)
  if (!on) { reach = lit = []; focus = null; }
  else if (t >= scanAt) {
    scanAt = t + 0.15;
    reach = inReach();
    focus = chooseFocus(reach, focus?.key);
    lit = glinting(reach, focus, 5);
  }
  const r = state.ride, g = state.gate;
  const words = state.float ? promptFor({ kind: "ashore" }) : r ? (!r.leaving && r.age > 0.6 ? promptFor({ kind: "ride" }) : "") : g ? (g.phase === "choose" ? promptFor({ kind: "lane" }) : "") : focus ? promptFor(focus) : "";
  if (words !== shownPrompt) {
    shownPrompt = words;
    if (words) actWhat.textContent = words;
    actBtn.classList.toggle("on", !!words);
    actBtn.setAttribute("aria-hidden", words ? "false" : "true");
  }
  if (lit.length) {
    const bs = lit.some((c) => c.kind === "butterfly") ? world.insects.butterflies() : null, spots = [];
    for (const c of lit) {
      const s = glintSpot(c, glintAt, bs);
      if (s && !spots.some((o) => Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < 15)) spots.push({ x: s.x, y: s.y, z: s.z, focus: c === focus, phase: c.phase }); // one glint per spot
    }
    glints.set(spots);
  }
  glints.update(t, dt, lit.length > 0);
}
/** The interact button (E): touch what has the prompt; with nothing in reach, squeak. On a highway, step off. */
function interact() {
  const r = state.ride;
  if (r) { if (!r.leaving && r.age > 0.6) leaveRide(false); return; }
  if (state.gate) { if (state.gate.phase === "choose") takeLane(); return; }
  if (state.float) return endFloat("ashore");
  const m = modeSnap();
  if (!m.ready || m.view === "globe" || m.travel === "travelling") return;
  director.input(simT);
  clearTarget();
  actBtn.classList.remove("hit");
  void actBtn.offsetWidth; // restart the press animation
  actBtn.classList.add("hit");
  const c = focus;
  if (!c) return squeak();
  scanAt = 0; // look again next frame: a highway takes you away, a butterfly moves on
  if (c.kind === "tree") return shakeTree(c.rec);
  if (c.kind === "butterfly") { const b = world.insects.butterflies().find((q) => q.seed === c.seed); return b ? chirp(b.k) : squeak(); }
  if (c.kind === "firefly") return touchFirefly(c.x, c.y, c.z, c.seed);
  if (c.kind === "water") return touchWater(c);
  if (c.kind === "rideriver") { const at = world.inland.rideFrom(state.pos.x, state.pos.z); return at ? startFloat(at) : squeak(); }
  if (c.kind === "find") return pickUp(c.f);
  if (c.kind === "shrine") return canDream(c.s) ? enterDream(c.s) : castSpell(c.s);
  if (c.kind === "critter") return touchCritter(c.key);
  if (c.kind === "shoal") return touchShoal(c.key);
  if (c.kind === "coral") return touchCoral(c.key);
  if (c.kind === "anemone") return visitAnemone(c.key);
  if (c.kind === "being") return hum(c.being, c.obj);
  if (c.kind === "stones") return enterStones(c.c);
  if (c.kind === "door") return openDoor(c.door);
  if (c.kind === "divide") return partWater(c.n);
  if (c.kind === "waymark") return touchWaymark(c.w);
  if (c.kind === "spring") return touchSpring(c.w);
  if (c.kind === "artifact") return touchCairn(c.entry);
  if (c.kind === "building") { sound.chime(); return builder.open(c.site); }
  if (c.kind === "mutual") return squeakAt(c.m);
}

// ---- Artifacts: what your mutuals left around here, and cairns of your own ----
// Records in players' own Bluesky repos, found through a backlink index (atproto.js), checked (artifacts.js),
// and shown only from mutuals. Nothing about them is stored by this game's server.
const cairns = buildCairns(scene);
// Building sites (Jason, 12-15: "Collaborative architecture - propose and ratify!"): builder.js, buildings.js.
const buildings = buildBuildings(scene);
let buildingsWorld = null;
const clearedFor = { v: -1, w: null }; // which drawing the plants were last cleared for
const people = { viewer: null, handle: null }; // whose mutuals' cairns to show (a DID); signed in, or just looking
const mine = new Map(); // uri -> artifact you made or renewed this session (the index can lag a minute or two)
const gone = new Set(); // uris you took down this session
let artifacts = [], artifactsAt = -Infinity, discovering = false, cairnsWorld = null;
let everywhere = [], everywhereAt = -Infinity, listing = false; // every mutual's cairn, anywhere (the list and the globe)
const realNow = () => (film?.manual ? film.base + film.ms : Date.now()) / 1000; // the real clock (film mode steps it exactly)
async function refreshArtifacts() {
  if (!people.viewer || !world || discovering) return;
  discovering = true;
  artifactsAt = simT;
  const w = world, viewer = people.viewer, o = w.frame.toLatLon(0, 0);
  try {
    const found = await discover({ viewer, lat: o.lat, lon: o.lon, radiusM: 16000 });
    if (w !== world || viewer !== people.viewer) return; // the world regrew, or someone else is looking: next time
    const byUri = new Map(found.filter((a) => !gone.has(a.uri)).map((a) => [a.uri, a]));
    for (const [uri, a] of mine) if (a.did === viewer && (!byUri.has(uri) || byUri.get(uri).since < a.since)) byUri.set(uri, a);
    for (const a of everywhere) if (!byUri.has(a.uri) && metresBetween(o.lat, o.lon, a.lat, a.lon) < 16000) byUri.set(a.uri, a); // the index may lag
    showArtifacts([...byUri.values()]);
  } catch (e) {
    console.warn("artifacts:", e.message);
  } finally {
    discovering = false;
  }
}
/** Every cairn your mutuals (and you) left anywhere: the CAIRNS list and the dots on the globe. */
async function refreshEverywhere() {
  if (!people.viewer || listing) return;
  listing = true;
  everywhereAt = simT;
  const viewer = people.viewer;
  try {
    const found = await discoverWorld({ viewer });
    if (viewer !== people.viewer) return;
    const byUri = new Map(found.filter((a) => !gone.has(a.uri)).map((a) => [a.uri, a]));
    for (const [uri, a] of mine) if (a.did === viewer && (!byUri.has(uri) || byUri.get(uri).since < a.since)) byUri.set(uri, a);
    setEverywhere([...byUri.values()]);
  } catch (e) {
    console.warn("cairns:", e.message);
  } finally {
    listing = false;
  }
}
function setEverywhere(list) {
  everywhere = list;
  globe.setMarks(everywhere);
  maker.setCount(everywhere.length, who.size);
}
/** Off to a cairn: arrive 30 m south and 20 m west of it, facing north, so it stands ahead and to the right. */
function travelTo(a) {
  if (!a.own && !usePortal(a.handle ? `@${a.handle}'s cairn` : "a mutual's cairn")) return;
  const dLat = -30 / 111320, dLon = -20 / (111320 * Math.max(0.05, Math.cos((a.lat * Math.PI) / 180)));
  teleport({ name: a.own ? "your cairn" : a.handle ? `@${a.handle}'s cairn` : "a cairn", lat: a.lat + dLat, lon: a.lon + dLon, alt: 10, heading: 0, zoom: 85 });
}
function showArtifacts(list) {
  artifacts = list;
  cairns.set(artifacts, world);
  cairnsWorld = world;
  scanAt = 0;
}
function setViewer(did, handle) {
  if (did !== people.viewer) { builder.clear(); artifacts = []; cairns.set([], world || { frame: null }); who.clear(); flock.set([]); setEverywhere([]); everywhereAt = -Infinity; intentsAt = -Infinity; }
  people.viewer = did;
  people.handle = handle;
  maker.setPerson({ did, handle, signedIn: !!did && account.did === did });
  sayBtn.hidden = !(did && account.did === did);
  artifactsAt = -Infinity;
  hearMutuals(!!did);
}
async function lookAs(handle, persist = true) {
  const did = await didOf(handle);
  if (!did) throw new Error("Couldn't find that handle on Bluesky.");
  const name = (await handlesOf([did])).get(did) || String(handle).replace(/^@/, "");
  if (persist) try { localStorage.setItem("dream.look", name); } catch { /* private mode */ }
  setViewer(did, name);
  logLine(`Looking for cairns left by @${name}'s mutuals.`, "note");
}
/** The game's URL parameters for right here, to come back to after signing in. */
function hereQuery() {
  const q = new URLSearchParams(location.search), ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn;
  q.set("seed", String(seed));
  q.set("stats", statsList(stats).join(","));
  q.set("lat", ll.lat.toFixed(6)); q.set("lon", ll.lon.toFixed(6));
  if (world) q.set("alt", String(Math.max(2, Math.round(state.pos.y - Math.max(0, world.terrain.heightAt(state.pos.x, state.pos.z))))));
  q.set("heading", String(Math.round((((-state.heading * 180) / Math.PI) % 360 + 360) % 360)));
  q.set("zoom", String(Math.round(zoom)));
  return q.toString();
}
/** Where a new cairn goes: 12 m ahead and to the left, where the camera behind you can see it (the sheet is on the right). */
function cairnSpot() {
  const fx = -Math.sin(state.heading), fz = -Math.cos(state.heading), rx = Math.cos(state.heading), rz = -Math.sin(state.heading);
  const a = -0.7, d = 12;
  return { x: state.pos.x + (fx * Math.cos(a) + rx * Math.sin(a)) * d, z: state.pos.z + (fz * Math.cos(a) + rz * Math.sin(a)) * d };
}
const maker = buildMaker({
  build: () => builder.openHere(),
  cairns: () => {
    if (simT - everywhereAt > 30) refreshEverywhere(); // fresh enough; the sheet redraws when it lands
    const ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn, nowS = realNow();
    return byDistance(everywhere, ll.lat, ll.lon).map((a) => ({ a, metres: a.metres, age: ago(a.since, nowS) }));
  },
  travel: (a) => travelTo(a),
  globe: () => toGlobe("The whole Earth. Tap a cairn's dot to go there."),
  look: (handle) => lookAs(handle),
  signIn: (handle) => account.signIn(handle, hereQuery()),
  signOut: async () => { await stopSharing(); await account.signOut(); logLine("Signed out of Bluesky.", "note"); },
  toggleShare: async () => {
    share.on = !share.on;
    try { localStorage.setItem("dream.share", share.on ? "on" : "off"); } catch { /* */ }
    if (!share.on) await stopSharing();
    maker.setSharing({ on: share.on, can: share.can, keep: keep.can && carry.can && mapping.can });
    logLine(share.on ? "Your mutuals can see your creature now." : "You're hidden from your mutuals now.", "note");
  },
  flock: () => {
    const ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn, nowS = realNow();
    return [...who.values()].map((w) => {
      const at = whereAt(w.intent, nowS);
      const doing = w.intent.kind === "ride" ? "on a highway" : at.moving ? (at.mode === "air" ? "flying" : "on the move") : "resting";
      return { did: w.did, handle: w.handle, metres: metresBetween(ll.lat, ll.lon, at.lat, at.lon), doing };
    }).sort((a, b) => a.metres - b.metres);
  },
  travelToMutual: (did) => travelToMutual(did),
  stopLooking: () => { try { localStorage.removeItem("dream.look"); } catch { /* */ } setViewer(null, null); },
  preview: (spec) => {
    if (!world) return;
    if (!spec) { cairns.preview(null); if (director.shot === "cairn") director.release(simT); return; }
    const at = cairnSpot(), g = Math.max(0, world.terrain.heightAt(at.x, at.z));
    cairns.preview(spec, at, world);
    // Hold a low side angle on you and the cairn while you choose it (the follow camera would hide it behind you).
    if (director.shot !== "cairn") director.play("cairn", simT, cairnShot(state.pos.clone(), { x: at.x, y: g, z: at.z }, cairnForm(spec.seed).height), { dur: 600, blendIn: 0.8, blendOut: 1 });
  },
  leave: async ({ seed: cs, hue, note }) => {
    if (!world || !account.did) throw new Error("Sign in first.");
    const at = cairnSpot(), ll = world.frame.toLatLon(at.x, at.z);
    const record = makeCairn({ lat: ll.lat, lon: ll.lon, seed: cs, hue, note });
    const r = await account.create(record);
    const a = parseArtifact(record, realNow()), rkey = String(r.uri).split("/").pop();
    mine.set(r.uri, { ...a, did: account.did, rkey, uri: r.uri, handle: people.handle, own: true });
    showArtifacts([...artifacts.filter((x) => x.uri !== r.uri), mine.get(r.uri)]);
    setEverywhere([...everywhere.filter((x) => x.uri !== r.uri), mine.get(r.uri)]);
    sound.chime();
    logLine("You stack a cairn. It will stand here for a moon.", "artifact");
  },
  renew: async (e) => {
    const value = await getRecord(e.a.did, e.a.rkey);
    const next = renew(value);
    await account.put(e.a.rkey, next);
    const a = { ...e.a, ...parseArtifact(next, realNow()) };
    mine.set(a.uri, a);
    showArtifacts(artifacts.map((x) => (x.uri === a.uri ? a : x)));
    setEverywhere(everywhere.map((x) => (x.uri === a.uri ? a : x)));
    sound.chime();
    logLine("You restack your cairn. It will stand another moon.", "artifact");
  },
  takeDown: async (e) => {
    await account.remove(e.a.rkey);
    gone.add(e.a.uri);
    mine.delete(e.a.uri);
    showArtifacts(artifacts.filter((x) => x.uri !== e.a.uri));
    setEverywhere(everywhere.filter((x) => x.uri !== e.a.uri));
    logLine("You unstack your cairn, stone by stone.", "artifact");
  },
});
/** Where your creature is, for staking and finding building sites: { lat, lon, x, z, ground }, or null. */
function hereForBuilding() {
  if (!world) return null;
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z);
  return { lat: ll.lat, lon: ll.lon, x: state.pos.x, z: state.pos.z, ground: world.terrain.heightAt(state.pos.x, state.pos.z) };
}
const builder = makeBuilder({
  buildings, maker, account,
  hooks: {
    world: () => world,
    viewer: () => people.viewer,
    me: () => account.did,
    canBuild: () => account.canBuild(),
    here: hereForBuilding,
    now: realNow,
    say: (text) => logLine(text, "artifact"),
    chime: () => sound.chime(),
    signIn: () => maker.openSignIn(),
    // Barn raising and the pattern book (barn.js): a bell for a raising near you, and patterns of yours that now stand.
    bell: (n) => sound.bell(n),
    book: () => been.patterns,
    raised: (fresh) => { Object.assign(been.patterns, fresh); keepAtlas(); },
  },
});
// Your creature's editor, under its name in the top-right stack. While it's open the camera turns to face the creature.
/** The creature's radius in metres, for framing it. */
const reachOf = (g) => sizeOf(g) * Math.max(...g.parts.map((p) => Math.hypot(...p.pos) + Math.max(...p.size)));
const editor = buildEditor({
  maker,
  button: document.getElementById("mine"),
  hooks: {
    get: myCreature,
    set: (next) => {
      const newName = next.seed >>> 0 !== seed;
      setCreature(next);
      editor.setName(myName);
      // A puff of its own colours, and a squeak in its new voice (smaller creatures squeak higher).
      const at = state.pos.clone();
      at.y += 3 * creature.size;
      bursts.emit({ at, colors: graph.palette.map((c) => new THREE.Color().setHSL(c.h, c.s, c.l)), n: 18, spread: 3 * creature.size, up: 3, fall: 2, life: 1.1 });
      sound.squeak(1.25 / graph.scale);
      if (newName) logLine(`Meet ${myName}.`, "creature");
    },
    name: creatureName,
    isMine: () => showingMine,
    ceiling: (k) => ceilingOf(k),
    wings: () => hasPower("wings"),
    birth: (c) => { const b = bornOf(c.stats, c.born); return { asleep: ASLEEP[b], waker: WAKER[b], wakerName: `a ${ITEMS[WAKER[b]].name}`, awake: !asleep(ASLEEP[b], b, wornOf(inv)) }; },
    respec: () => ({ open: respec.open, free: respec.free, seeds: countOf(inv, "moonseed"), next: nextSeedAt(inv, realNow()) - realNow() }),
    eatMoonseed,
    settle: () => {
      if (!respec.open) return;
      respec.open = false;
      if (respec.free) { respec.free = false; logLine("Your stats settle in.", "shrine"); return; }
      if (`${statsList(stats).join(",")}:${born}` === respec.before) { keepInventory(refund(inv, "moonseed")); logLine("Nothing changed, so the moonseed is still yours.", "note"); }
      else logLine("Your new stats settle in.", "shrine");
    },
    portrait: (on) => {
      editing = on;
      if (!on) { if (director.shot === "portrait") director.release(simT); return; }
      // Stand where no tree is in the way (a rainforest has plenty).
      const r = reachOf(graph), p = creature.group.position;
      const angle = world ? portraitAngle(p, state.heading, r, world.plants.near(p.x, p.z, portraitDistance(r) + 25)) : 0.55;
      director.play("portrait", simT, portraitShot(() => reachOf(graph), matchMedia("(max-width: 640px)").matches, angle), { dur: 1e9, blendIn: 0.9, blendOut: 1 });
    },
  },
});
editor.setName(myName);
// Respecs are moonseeds (11-09): eat one and your stats loosen until you close the editor.
const respec = { open: false, before: "", free: false };
function eatMoonseed() {
  const next = spend(inv, "moonseed");
  if (!next) return false;
  keepInventory(next);
  respec.open = true;
  respec.before = `${statsList(stats).join(",")}:${born}`;
  sound.chime();
  logLine("You eat a moonseed. Your points loosen: move them, then close the editor.", "shrine");
  return true;
}
const bag = buildBag({
  maker,
  button: document.getElementById("bag"),
  hooks: {
    inventory: () => inv,
    use: (kind) => { if (kind === "moonseed" && (respec.open || eatMoonseed())) editor.open(); else if (kind === "farfeather") holdFeather(); },
    nextSeed: () => whenText(nextSeedAt(inv, realNow()), realNow()),
    wear: (kind) => changeWorn(kind, true),
    takeOff: (kind) => changeWorn(kind, false),
    whyNot: () => wornLock(),
    canSend: () => !!account.did && flying.can && people.viewer === account.did,
    send: (kind, handle, note) => sendPigeon(kind, handle, note),
    mutuals: () => [...new Set([...who.values()].map((w) => w.handle).concat(everywhere.filter((a) => !a.own).map((a) => a.handle)).filter(Boolean))].sort(),
    incoming: () => {
      const ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn, now = realNow();
      return flying.list.filter((p) => !hadPigeon(inv, p.uri)).map((p) => ({ handle: p.handle, kind: p.kind, count: p.count, eta: arrivalOf(p, ll.lat, ll.lon) <= now ? "here soon" : `in ${whenWords(arrivalOf(p, ll.lat, ll.lon) - now)}` }));
    },
  },
});
bagView = bag;
bag.refresh();
// What you wear (Jason, 11-09: "limited equip slots too so we have to choose between abilities"): two things at once,
// changed on the ground or in the water, not in the air or on a highway, so you choose before you set off.
wornChanged = () => { swapBody(graph); lookAt = realNow(); };
// ---- The rhizome's sheet, and setting gems ----
const rhizomeView = buildRhizomeView({
  maker,
  button: document.getElementById("rhizome"),
  hooks: {
    rhizome: () => rhiz().R,
    filled: () => rhiz().filled,
    view: () => viewOf(rhiz().R, rhiz().filled),
    effects: () => rhiz().fx,
    gems: () => inv.items,
    slot: (i) => setGem(i),
    unslot: (i) => takeGem(i),
    canUnslot: (i) => canUnslot(rhiz().R, rhiz().filled, i),
    respecOpen: () => respec.open,
  },
});
rhizomeChanged = () => rhizomeView.refresh();
/** A gem from your pouch into slot i: words if it can't, else null. Waking Wings opens your stats, free, once. */
function setGem(i) {
  const z = rhiz(), s = z.R.slots[i], gem = s && GEM_OF_COLOUR[s.colour];
  if (!s || !canSlot(z.R, z.filled, i, gem)) return "That slot can't take a gem now.";
  const before = new Set(z.fx.powers), words = new Set(effectsWords(z.fx));
  const next = slotGem({ ...inv, rhizome: { ...inv.rhizome, slots: z.filled } }, i, gem);
  if (!next) return `You have no ${ITEMS[gem].plural}.`;
  keepInventory(next);
  sound.chime();
  const fx = rhiz().fx, woke = effectsWords(fx).filter((w) => !words.has(w));
  logLine(woke.length ? `The ${ITEMS[gem].name} wakes: ${woke.join(", ")}.` : `You set the ${ITEMS[gem].name}. It waits for a neighbour.`, "shrine");
  for (const p of fx.powers) if (!before.has(p)) logLine(`${POWERS[p].name}: ${POWERS[p].about}`, "shrine");
  if (fx.powers.has("wings") && !before.has("wings")) {
    // Flight comes back as its own stat: open your points, free this once, so some can go into it.
    respec.open = true; respec.free = true; respec.before = `${statsList(stats).join(",")}:${born}`;
    logLine("Your points loosen (free, this once): open your creature's sheet and move some into fly.", "shrine");
  }
  return null;
}
/** Slot i's gem back to your pouch (with a moonseed working): words if it can't, else null. */
function takeGem(i) {
  const z = rhiz();
  if (!respec.open) return "Gems move only with a moonseed working.";
  if (!canUnslot(z.R, z.filled, i)) return "Others hang from this one: take theirs out first.";
  const next = unslotGem({ ...inv, rhizome: { ...inv.rhizome, slots: z.filled } }, i);
  if (!next) return "Your pouch has no room for it.";
  keepInventory(next);
  logLine("You take the gem out. What it woke sleeps again.", "note");
  return null;
}
function wornLock() {
  if (state.ride) return "Not while you're riding a highway.";
  if (state.mode === "air") return "Not in the air: land (or float) first.";
  return null;
}
// ---- Finds (findlore.js): each spot gives you its thing once a moon ----
function pickUp(f) {
  const p = state.pos, below = p.y - f.y;
  if (below > RANGE.find) { logLine(`The ${ITEMS[f.holds].name} lies ${Math.round(below)} m down. Dive (Shift or ▼) to reach it.`, "note"); return; }
  const r = take(inv, f, realNow());
  const name = ITEMS[f.holds].name;
  if (!r.ok) { logLine(r.why === "full" ? `Your pouch holds no more ${ITEMS[f.holds].plural} (${ITEMS[f.holds].max}).` : `You've had this moon's ${name} here.`, "note"); return; }
  keepInventory(r.inv);
  sound.chime();
  const at = new THREE.Vector3(f.x, f.y + 0.5, f.z);
  bursts.emit({ at, colors: [new THREE.Color(FIND_COLOUR[f.holds]), new THREE.Color(0xffffff)], n: 14, spread: 1.2, up: 2, fall: 1, life: 1 });
  const wakes = WAKER[born] === f.holds && asleep(ASLEEP[born], born, wornOf(inv));
  const where = { shore: "washed up here", seabed: "on the seabed", meadow: "in the grass", summit: "on the summit" }[f.place];
  logLine(`You pick up a ${name}, ${where}.${wakes ? ` Wear it (BAG ▾) and your ${ASLEEP[born]} wakes.` : ""}`, "shrine");
}
function changeWorn(kind, on) {
  const why = wornLock();
  if (why) { logLine(why, "note"); return false; }
  const next = on ? wear(inv, kind) : takeOff(inv, kind);
  if (!next) { if (on && wornOf(inv).length >= WORN_MAX) logLine(`You can wear ${WORN_MAX} things at once. Take one off first.`, "note"); return false; }
  keepInventory(next);
  sound.chime();
  logLine(on ? ITEMS[kind].on ?? `You put on the ${ITEMS[kind].name}.` : ITEMS[kind].off ?? `You take off the ${ITEMS[kind].name}.`, "shrine");
  const at = state.pos.clone();
  at.y += 4 * creature.size;
  bursts.emit({ at, colors: [new THREE.Color().setHSL(simT % 1, 0.9, 0.7), new THREE.Color(0xffffff)], n: 12, spread: 2 * creature.size, up: 2, fall: 1.5, life: 0.9 });
  return true;
}
/** Seeing the basins you know on the atlas's map (watersheds, stage two): their divides, and a tint inside, the one
 *  you're in brighter. Worked out from the basin tiles (all 72 load the first time, about 100 KB), kept until what you
 *  know or where you are changes. */
let basinsCache = null;
const atlasHere = () => (state.ride ? rideLatLon(state.ride) : world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn);
async function basinsSeen() {
  const keys = Object.keys(been.basins);
  if (!keys.length) return null;
  await ensureAllBasins();
  const p = atlasHere(), here = basinAt(p.lat, p.lon);
  const ids = new Set(keys.map(idOfKey).filter(Boolean)), hereId = here && ids.has(here.id) ? here.id : 0;
  const sig = `${[...ids].sort((a, b) => a - b).join(",")}|${hereId}`;
  if (basinsCache?.sig === sig) return basinsCache.out;
  const rows = basinRows(), boxes = basinBoxes(rows, ids), segs = [];
  for (const [id, box] of boxes) segs.push(...basinOutline(gridId, new Set([id]), hereId, box).segs);
  const tints = [];
  const touches = (col, row) => [...boxes.values()].some((b) => b.x0 < (col + 1) * 300 && b.x1 >= col * 300 && b.y0 < (row + 1) * 300 && b.y1 >= row * 300);
  rows.forEach((r, row) => r.forEach((t, col) => {
    if (!t || !touches(col, row)) return;
    const px = basinTint(gridId, ids, hereId, col * 300, row * 300, 300, 300);
    if (px) tints.push({ px, x0: col * 300, y0: row * 300, n: 300 });
  }));
  basinsCache = { sig, out: { segs, tints } };
  return basinsCache.out;
}
/** The water's way (watersheds, still "see"): the main stem of each river basin you know, where you've cleared the
 *  cloud, running downstream; a river whose spring you've drunk from is drawn whole already (rivers). Kept until what you
 *  know, where you've been or where you are changes. */
let stemsCache = null;
function stemsSeen() {
  const p = atlasHere(), keys = Object.keys(been.basins).filter((k) => been.springs[k] == null && questOf(k)).sort();
  const sig = `${keys.join(",")}|${been.seen.size}|${cellOf(p.lat, p.lon)}`;
  if (stemsCache?.sig === sig) return stemsCache.out;
  const clear = (lat, lon) => cleared(lat, lon, been.seen, [p]);
  const out = keys.flatMap((k) => stemRuns(questOf(k).line, clear).map((run) => run.map(([lat, lon]) => ({ lat, lon }))));
  stemsCache = { sig, out };
  return out;
}
atlasView = buildAtlas({
  maker,
  button: document.getElementById("atlas"),
  hooks: {
    places: () => [
      ...foundList().filter((f) => f.spell).map((f) => {
        const st = shrineClock.state ? (WAKES[f.spell].test(shrineClock.state) ? (shrineUsed[f.key] != null && shrineStateOf({ key: f.key, spell: f.spell }) === "resting" ? "resting" : "awake") : `asleep, wakes ${WAKES[f.spell].when}`) : "";
        return { key: f.key, kind: "shrine", name: capital(SPELLS[f.spell].name), lat: f.lat, lon: f.lon, colour: `#${new THREE.Color(f.colour).getHexString()}`, note: st };
      }),
      ...Object.keys(been.nodes).map((i) => { const n = network().nodes[i]; return n && { key: `node${i}`, kind: "node", name: capital(nodeName(n)), lat: n.lat, lon: n.lon, note: "a ley node" }; }).filter(Boolean),
      ...LANDMARKS.filter((l) => been.marks[l.name] != null).map((l) => ({ key: `mark:${l.name}`, kind: "mark", name: l.name, lat: l.lat, lon: l.lon, note: "a landmark" })),
      ...allQuests().flatMap((q) => q.ways.map((w, i) => been.ways[wayKey(q, i)] != null && { key: `way:${q.key}:${i}`, kind: "way", name: `Waymark ${i + 1} of ${q.ways.length}, ${riverWords(q).river ?? riverWords(q).label}`, lat: w.at[0], lon: w.at[1], note: w.town ? `${w.townKm <= 15 ? "by" : "near"} ${w.town}` : "a waymark" }).filter(Boolean)),
      ...allQuests().filter((q) => been.springs[q.key] != null).map((q) => ({ key: `spring:${q.key}`, kind: "spring", name: `The spring of the ${riverWords(q).river ?? riverWords(q).label}`, lat: q.source.at[0], lon: q.source.at[1], note: "its source", colour: `hsl(${Math.round(stoneOf(q).hue * 360)} 80% 65%)`, song: () => sound.river(songOf(q)) })),
    ],
    rivers: () => allQuests().filter((q) => been.springs[q.key] != null).map((q) => q.line.map(([la, lo]) => ({ lat: la, lon: lo }))),
    stems: stemsSeen,
    here: atlasHere,
    basins: basinsSeen,
    seen: () => been.seen,
    tally: () => {
      const n = (o) => Object.keys(o).length, marks = n(been.marks), known = n(been.basins);
      return [`Shrines ${n(found)}`, `ley nodes ${n(been.nodes)}`, `landmarks ${marks} of ${LANDMARKS.length}`, `river basins ${known}${basinTotal() ? ` of ${basinTotal()}` : ""}`, `waymarks ${n(been.ways)}`, `springs ${n(been.springs)}${allQuests().length ? ` of ${allQuests().length}` : ""}`, bookTally(been.patterns, OPS, MODS).words].join(" · ");
    },
    // A clear spot, in words: the river basin if you know it, the sea, or a basin you haven't come to know.
    spotWords: async (lat, lon) => {
      await Promise.all([ensureBasins(lat, lon), ensureKoppen(lat, lon, 1)]);
      const b = basinAt(lat, lon);
      if (b && been.basins[b.key] != null) return `The ${b.label}: ${areaText(b.area)}; its rain ${endsText(b)}.`;
      if (!koppenAt(lat, lon)) return "The sea.";
      return b ? "A river basin you haven't come to know: you passed by, but never stood in it." : "Land whose rain runs to the sea in a basin too small to name.";
    },
    landReady: () => ensureKoppenAll(),
    landColour: (lat, lon) => { const k = koppenAt(lat, lon); return k ? BIOMES[biomeFor(k, 0, lat, 0)].color : null; },
    travel: travelToShrine,
    globe: () => toGlobe("The whole Earth. Tap a dot to go there."),
  },
});
atlasView.refresh(placesFound());
globe.setShrines(foundList());
// A moonseed falls for you at each new moon, once (checked once a second).
/** A portal used up to reach a mutual (Jason: "portal items (everyone starts with one) to travel to friends"). */
function usePortal(to) {
  const next = spend(inv, "portal");
  if (!next) {
    logLine(`You have no portal. One opens for you at each full moon (the next ${whenText(nextPortalAt(inv, realNow()), realNow())}), and a friend can send you one by pigeon.`, "note");
    return false;
  }
  keepInventory(next);
  sound.whoosh();
  logLine(`You step through a portal to ${to}. It closes behind you (${countOf(next, "portal")} left).`, "highway");
  return true;
}
function portalTick() {
  const r = portalFor(inv, realNow());
  if (!r.fell) return;
  keepInventory(r.inv);
  sound.chime();
  logLine("The full moon opens a portal for you. (BAG \u25be)", "shrine");
}
function seedTick() {
  const r = moonseedFor(inv, realNow());
  if (!r.fell) return;
  keepInventory(r.inv);
  sound.chime();
  logLine("The new moon leaves a moonseed for you. (BAG \u25be)", "shrine");
}
// Your pouch in your repo, like your creature: brought into step on sign-in and when you come back; written once things
// settle (2 s after the last change).
const invKey = () => JSON.stringify([inv.items, wornOf(inv), inv.kit, inv.lunation, inv.portalMoon, inv.took, inv.got, inv.rhizome]);
const carry = createKept({
  name: "inventory", now: () => Date.now() / 1000, key: invKey, changedAt: () => invAt, settleS: 2,
  ready: () => people.viewer === account.did,
  say: (ev, e) => keptSaid(carry, ev, e, "your pouch"),
  push: () => account.putInventory(makeInventoryRecord(inv, inv.at || Date.now())),
  async pull() {
    const remote = parseInventoryRecord(await account.getInventory());
    const which = reconcileInventory(inv, remote);
    if (which === "remote") keepInventory(remote, { changed: true, at: remote.at });
    else if (which === "local") await account.putInventory(makeInventoryRecord(inv, inv.changed ? inv.at || Date.now() : Date.now()));
  },
});
// Your atlas in your repo: merged on sign-in and when you come back (a place found on any device is found), written
// when you find somewhere new, at most every 30 s (flying, new cells come often).
const mapping = createKept({
  name: "atlas", now: () => Date.now() / 1000, key: () => atlasKey(found, been), gapS: 30,
  ready: () => people.viewer === account.did,
  say: (ev, e) => keptSaid(mapping, ev, e, "your atlas"),
  push: () => account.putAtlas(makeAtlasRecord(found, Date.now(), been)),
  async pull() {
    const remote = parseAtlasRecord(await account.getAtlas());
    const merged = mergeAtlas(found, remote?.shrines), mergedBeen = { nodes: mergeBeen(been.nodes, remote?.nodes), marks: mergeBeen(been.marks, remote?.marks), basins: mergeBeen(been.basins, remote?.basins), seen: mergeSeen(been.seen, remote?.seen), ways: mergeBeen(been.ways, remote?.ways), springs: mergeBeen(been.springs, remote?.springs), patterns: mergeBeen(been.patterns, remote?.patterns) };
    if (atlasKey(merged, mergedBeen) !== atlasKey(found, been)) { Object.assign(found, merged); for (const k of ["nodes", "marks", "basins", "ways", "springs", "patterns"]) Object.assign(been[k], mergedBeen[k]); for (const c of mergedBeen.seen) been.seen.add(c); keepAtlas(); }
    if (!remote || atlasKey(found, been) !== atlasKey(remote.shrines, remote)) await account.putAtlas(makeAtlasRecord(found, Date.now(), been));
  },
});
// ---- Pigeons (pigeons.js): things carried between mutuals. Yours fly from your repo; theirs are found by the backlink
// index, only from mutuals, and arrive when a pigeon flying 1,000 km/h would have got here. ----
const flying = { can: false, list: [], polledAt: -Infinity, landing: false, busy: false };
const pigeonFx = buildPigeonFx(scene);
// Lightning (12-16): bolts near you, the land lit by a close flash, the thunder late by the distance, and once a night (or
// an afternoon) in each stretch of country the log counts the seconds between. The flashes in the clouds are the sky's.
const bolts = makeBolts(scene);
let lightningSaid = "", crawlerSaid = "";
function weatherHere(lat, lon, unix) {
  const at = (f) => (la, lo) => { const p = world.frame.toLocal(la, lo); return f(p.x, p.z); };
  return weatherAt(lat, lon, unix, at((x, z) => skyPass.reliefAt(x, z)?.broad ?? 0), at(skyPass.coastAt), at((x, z) => skyPass.reliefAt(x, z)?.height ?? 0), at(skyPass.shoreAt));
}
let lightningOn = true; // off only for side-by-side checks (__dream.lightningOn)
function lightningTick(unix) {
  skyPass.lightning = lightningOn;
  if (!lightningOn || !world || state.ride || state.realm || view.underwater) { bolts.group.visible = false; return 0; }
  bolts.group.visible = true;
  const ll = world.frame.toLatLon(camera.position.x, camera.position.z);
  const light = bolts.tick({
    unix, camera, ll, frame: world.frame,
    weather: (lat, lon) => weatherHere(lat, lon, unix),
    groundAt: (x, z) => Math.max(world.terrain.heightAt(x, z), waterTop(x, z).top), // a bolt strikes the water's top, not the lakebed
    thunder: (km, delay) => sound.thunder(km, delay),
    heard(km, delay) {
      if (km > 12) return;
      const key = `${Math.floor((unix + (ll.lon / 15) * 3600) / 43200)}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key === lightningSaid) return;
      lightningSaid = key;
      setTimeout(() => logLine(lightningLine(km, Math.round(ll.lat * 7 + ll.lon * 3)), "sky"), delay * 1000);
    },
    // Spider lightning (12-21): the first crawler you could see in a stretch of country each night, named in the log.
    // By day it's faint against sunlit cloud, so the log waits for the dark.
    crawled(km, path) {
      if (!sunState || sunState.altitude > -4) return;
      const key = `${Math.floor((unix + (ll.lon / 15) * 3600) / 43200)}:${Math.round(ll.lat / 2)}:${Math.round(ll.lon / 2)}`;
      if (key === crawlerSaid) return;
      crawlerSaid = key;
      logLine(crawlerLine(km, path.km, path.heading, Math.round(ll.lat * 5 + ll.lon * 11)), "sky");
    },
  });
  window.__dream.lightning = { ...bolts.state };
  window.__dream.lightningOn = (on) => { lightningOn = !!on; };
  return light;
}
const whenWords = (s) => (s < 90 ? "a minute" : s < 5400 ? `${Math.round(s / 60)} minutes` : s < 129600 ? `${Math.round(s / 3600)} hours` : `${Math.round(s / 86400)} days`);
async function pollPigeons() {
  if (!account.did || people.viewer !== account.did || flying.busy) return;
  flying.busy = true;
  flying.polledAt = realNow();
  try { flying.list = await pigeonsFor({ viewer: account.did }); bagView?.refresh(); }
  catch (e) { console.warn("pigeons:", e.message); }
  finally { flying.busy = false; }
}
/** Your own pigeons that have flown off (a moon on), cleared from your repo. */
async function clearFlownPigeons() {
  try {
    for (const p of await account.ownPigeons()) {
      const at = typeof p.value?.sentAt === "string" ? Date.parse(p.value.sentAt) / 1000 : NaN;
      if (Number.isFinite(at) && flownOff(at, realNow())) await account.clearPigeon(p.rkey);
    }
  } catch (e) { console.warn("pigeons:", e.message); }
}
async function sendPigeon(kind, handle, note) {
  if (!account.did || !flying.can) throw new Error("Sign in (BLUESKY ▾) to send pigeons.");
  const name = String(handle || "").trim().replace(/^@/, "");
  if (!name) throw new Error("Who's it for? Type their handle.");
  const did = await didOf(name);
  if (!did) throw new Error(`Couldn't find @${name}.`);
  if (did === account.did) throw new Error("A pigeon won't fly to you from you.");
  if (!(await visibleAmong(account.did, [did])).has(did)) throw new Error(`Pigeons fly only to mutuals, and @${name} isn't one (or can't be seen).`);
  if (countOf(inv, kind) <= 0) throw new Error(`You have no ${ITEMS[kind].plural} to send.`);
  const ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn;
  await account.sendPigeon(makePigeon({ to: did, kind, count: 1, from: ll, note }));
  const next = spend(inv, kind);
  if (next) keepInventory(next);
  const there = who.get(did)?.intent, toward = there && world ? world.frame.toLocal(there.lat, there.lon) : null;
  const from = state.pos.clone();
  from.y += 2 * creature.size;
  pigeonFx.depart(from, toward && new THREE.Vector3(toward.x, 0, toward.z), creature.size * 3);
  sound.flutter();
  logLine(`A pigeon takes the ${ITEMS[kind].name} and flies off to @${name}.`, "creature");
}
/** Once a second: a pigeon whose flight is done comes down to you with its gift (one at a time). */
function pigeonTick() {
  if (!allows("pigeon") || flying.landing || !account.did || people.viewer !== account.did) return;
  if (realNow() - flying.polledAt > 180) pollPigeons();
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z), now = realNow();
  const p = flying.list.find((q) => !hadPigeon(inv, q.uri) && !(q.waitUntil > now) && arrivalOf(q, ll.lat, ll.lon) <= now);
  if (p) landPigeon(p);
}
/** A pigeon comes down to you with its gift. */
function landPigeon(p) {
  flying.landing = true;
  // It comes down out of the sky ahead of the camera and hovers beside you and a little above, side on, where the
  // camera can see it (just beyond you, your own body hid it).
  const ahead = new THREE.Vector3(); camera.getWorldDirection(ahead);
  ahead.setY(0).normalize();
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const to = state.pos.clone().addScaledVector(right, 2.6 * creature.size);
  to.y += 4.5 * creature.size;
  pigeonFx.arrive(to, to.clone().addScaledVector(ahead, 60).addScaledVector(right, 30), creature.size * 3.5, () => {
    flying.landing = false;
    const r = receive(inv, p.uri, p.kind, p.count), what = p.count > 1 ? `${p.count} ${ITEMS[p.kind].plural}` : `a ${ITEMS[p.kind].name}`, who2 = p.handle ? `@${p.handle}` : "a mutual";
    if (!r.ok) {
      if (r.why === "full") { p.waitUntil = realNow() + 600; logLine(`A pigeon from ${who2} brings ${what}, but your pouch is full of them. It waits nearby.`, "note"); }
      return;
    }
    keepInventory(r.inv);
    sound.chime();
    bursts.emit({ at: to.clone(), colors: [new THREE.Color(0xc9cfdc), new THREE.Color(0x6fd6a8)], n: 16, spread: 1.5 * creature.size, up: 2, fall: 1, life: 1 });
    logLine(`A pigeon from ${who2} brings you ${what}${p.note ? `: “${p.note}”` : "."}`, "creature");
  }, Math.atan2(-right.x, -right.z));
}
account.onChange(async (did) => {
  flying.can = false;
  flying.list = [];
  share.can = false;
  for (const k of [keep, carry, mapping, sending]) k.reset(false); // a new generation: anything in flight lands nowhere
  if (did) {
    const name = (await handlesOf([did])).get(did) || null;
    setViewer(did, name);
    const cans = await Promise.all([account.canShare(), account.canKeep(), account.canCarry(), account.canMap(), account.canFly(), account.canPost()]);
    if (account.did !== did) return; // signed out (or in as someone else) while asking
    [share.can, , , , flying.can, posting.can] = cans;
    sending.reset(share.can); keep.reset(cans[1]); carry.reset(cans[2]); mapping.reset(cans[3]);
    maker.setSharing({ on: share.on, can: share.can, keep: keep.can && carry.can && mapping.can });
    pullAll();
    if (flying.can) clearFlownPigeons();
    flying.polledAt = -Infinity; // look for pigeons on the next tick
    account.mutes().then((m) => { setMuted(m); refreshIntents(); refreshEverywhere(); artifactsAt = -Infinity; });
  } else if (people.viewer && people.viewer === account.did) setViewer(null, null);
  else maker.setPerson({ did: people.viewer, handle: people.handle, signedIn: false });
});
// Pick up a session (or finish signing in), else keep looking as whoever you looked as last time.
account.resume().then((did) => {
  if (did) return;
  let look = null;
  try { look = localStorage.getItem("dream.look"); } catch { /* */ }
  if (look) lookAs(look, false).catch(() => {});
});
/** Reading someone's cairn, or tending your own. */
function touchCairn(e) {
  const a = e.a, nowS = realNow(), f = fadeOf(a.since, nowS);
  sound.chime();
  director.play("cairn", simT, cairnShot(state.pos.clone(), { x: e.x, y: e.y, z: e.z }, e.top), { dur: a.own ? 600 : 4.5, blendIn: 0.7, blendOut: 1.1 });
  bursts.emit({ at: new THREE.Vector3(e.x, e.root.position.y + e.top, e.z), colors: [e.crystal.material.color.clone(), new THREE.Color(0xffffff)], n: 16, spread: 1.5, up: 2, fall: 0.6, life: 2 });
  if (a.own) {
    const left = Math.max(0, Math.ceil((a.since + MOON_S - nowS) / 86400));
    maker.openTend(e, { note: a.note, age: ago(a.since, nowS), left: left <= 1 ? "It fades within a day." : `It fades in ${left} days.` });
    return;
  }
  logLine(cairnLine(a, nowS, f), "artifact");
}

// ---- Mutuals in the dream: intents (intents.js) ----
// Each player keeps one record, their current intent, overwritten when their plan changes; everyone else computes
// where their creature is from it. We only ever show mutuals (and not anyone blocked, hidden by Bluesky's moderation,
// deactivated, or muted by you).
const flock = buildFlock(scene, document.getElementById("whos"));
const who = new Map(); // did -> { did, handle, intent }
let intentsAt = -Infinity, hearing = null, fetchingIntents = false;
const share = { on: (() => { try { return localStorage.getItem("dream.share") !== "off"; } catch { return true; } })(), can: false, last: null, lastKind: "", lastKey: "", lastLook: "", lastAt: -Infinity, say: null, act: null, force: false, carried: false };
function setWho() {
  flock.set([...who.values()].map((w) => ({ ...w, bot: isBot(w.did) })));
  maker.setCount(everywhere.length, who.size);
  globe.setFlock(flock.everyone(realNow()));
}
async function refreshIntents() {
  if (!people.viewer || fetchingIntents) return;
  fetchingIntents = true;
  intentsAt = simT;
  const viewer = people.viewer;
  try {
    const list = await currentIntents({ viewer });
    if (viewer !== people.viewer) return;
    for (const w of list) { const had = who.get(w.did); if (!had || had.intent.at <= w.intent.at) who.set(w.did, w); }
    setWho();
  } catch (e) {
    console.warn("mutuals:", e.message);
  } finally {
    fetchingIntents = false;
  }
}
/** One live connection for the game's records: mutuals' intents, and cairns as they're left (no index lag). */
function hearMutuals(on) {
  if (!on) { hearing?.close(); hearing = null; return; }
  if (hearing) return;
  hearing = listen({
    collections: [INTENT_NSID, ARTIFACT_NSID, PIGEON_NSID],
    onOpen: () => refreshIntents(),
    onCommit: async (e) => {
      const viewer = people.viewer, c = e.commit;
      if (!viewer || e.did === viewer && c.collection === INTENT_NSID) return; // your own creature is you
      if (c.collection === PIGEON_NSID) { // one setting off for you: look properly (only mutuals' count, as always)
        if (c.operation !== "delete" && viewer === account.did && parsePigeon(c.record, realNow())?.to === viewer) flying.polledAt = -Infinity;
        return;
      }
      if (c.operation === "delete") {
        if (c.collection === INTENT_NSID) { who.delete(e.did); setWho(); }
        else { const uri = `at://${e.did}/${ARTIFACT_NSID}/${c.rkey}`; showArtifacts(artifacts.filter((a) => a.uri !== uri)); setEverywhere(everywhere.filter((a) => a.uri !== uri)); }
        return;
      }
      if (!(await visibleAmong(viewer, [e.did])).has(e.did) || viewer !== people.viewer) return;
      const handle = (await handlesOf([e.did])).get(e.did) || null;
      if (c.collection === INTENT_NSID) {
        const intent = c.rkey === "self" ? parseIntent(c.record) : null;
        if (!intent) return;
        const prev = who.get(e.did)?.intent;
        who.set(e.did, { did: e.did, handle, intent });
        setWho();
        heard(e.did, handle, intent, prev);
        return;
      }
      const a = parseArtifact(c.record, realNow());
      if (!a || fadeOf(a.since, realNow()) <= 0) return;
      const art = { ...a, did: e.did, rkey: c.rkey, uri: `at://${e.did}/${ARTIFACT_NSID}/${c.rkey}`, handle, own: e.did === viewer };
      setEverywhere([...everywhere.filter((x) => x.uri !== art.uri), art]);
      if (world) { const o = world.frame.toLatLon(0, 0); if (metresBetween(o.lat, o.lon, a.lat, a.lon) < 16000) showArtifacts([...artifacts.filter((x) => x.uri !== art.uri), art]); }
    },
  });
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hearMutuals(false); stopSharing(); }
  else if (people.viewer) { hearMutuals(true); refreshIntents(); }
  if (!document.hidden && realNow() - pulledAt > 20) pullAll(); // changed on another device meanwhile?
});
addEventListener("pagehide", () => { stopSharing(); });
/** Off to a mutual: arrive 40 m from where their creature is now. */
function travelToMutual(did) {
  const w = who.get(did);
  if (!w) return;
  if (!usePortal(w.handle ? `@${w.handle}` : "a mutual")) return;
  const at = whereAt(w.intent, realNow()), dLat = -40 / 111320;
  teleport({ name: w.handle ? `@${w.handle}` : "a mutual", lat: at.lat + dLat, lon: at.lon, alt: 10, heading: 0, zoom: 85 });
}
function squeakAt(m) {
  sound.squeak(1.25 / m.entry.graph.scale);
  hopAt = simT;
  bursts.emit({ at: new THREE.Vector3(m.x, m.y + 4 * m.entry.body.size, m.z), colors: [new THREE.Color(0xff9ec7), new THREE.Color(0xfff3b0)], n: 14, spread: 2.5, up: 4, fall: 2, life: 1.2 });
  logLine(`You squeak at @${m.handle || "them"}.`, "creature");
}

/** Something a mutual said or did just now: a line in the log if they're within 2 km, a squeak if within 600 m. */
function heard(did, handle, it, prev) {
  if (!world) return;
  const nowS = realNow(), at = whereAt(it, nowS), me = world.frame.toLatLon(state.pos.x, state.pos.z);
  const metres = metresBetween(me.lat, me.lon, at.lat, at.lon), name = handle ? `@${handle}` : "a mutual";
  if (fresh(it.say, nowS) && it.say.at !== prev?.say?.at && metres < 2000) logLine(`${name}: ${it.say.text}`, "say");
  if (fresh(it.act, nowS) && it.act.at !== prev?.act?.at && it.act.kind === "squeak") {
    const h = flock.hop(did, simT);
    if (h && h.pos.distanceTo(camera.position) < 600) {
      sound.squeak(1.25 / h.scale);
      bursts.emit({ at: h.pos.clone().add(new THREE.Vector3(0, 4 * h.size, 0)), colors: [new THREE.Color(0xff9ec7), new THREE.Color(0xfff3b0)], n: 14, spread: 2.5, up: 4, fall: 2, life: 1.2 });
      if (metres < 2000) logLine(`${name} squeaks!`, "creature");
    }
  }
}
// ---- Speaking: a line of up to 80 characters, carried on your intent for a few seconds ----
const sayForm = document.getElementById("sayform"), sayText = document.getElementById("saytext"), sayBtn = document.getElementById("saybtn"), myBubble = document.getElementById("mybubble");
const canSpeak = () => share.on && share.can && !!account.did && people.viewer === account.did;
function openSay() {
  if (!canSpeak()) { logLine(account.did ? "Show yourself to your mutuals first (Bluesky ▾), then you can speak." : "Sign in with Bluesky to speak to your mutuals.", "note"); return; }
  sayForm.hidden = false;
  sayText.value = "";
  sayText.focus();
}
function closeSay() { sayForm.hidden = true; sayText.blur(); }
sayForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = sayText.value.trim();
  closeSay();
  if (!text || !canSpeak()) return;
  share.say = { text: text.slice(0, 200), at: realNow() };
  share.force = true;
  shareTick();
  logLine(`You: ${makeIntent({ kind: "rest", p: { lat: 0, lon: 0 }, creature: { seed, stats }, say: share.say }).say?.text ?? ""}`, "say");
});
sayText.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeSay(); } });
sayBtn.addEventListener("click", () => (sayForm.hidden ? openSay() : closeSay()));
/** Your own bubble, over your creature, while it's fresh. */
function placeMyBubble() {
  const say = share.say;
  const show = !!say && fresh(say, realNow()) && !!world && !state.ride;
  myBubble.hidden = !show;
  if (!show) return;
  const r = canvas.getBoundingClientRect(), v = creature.group.position.clone().add(new THREE.Vector3(0, 7 * creature.size, 0)).project(camera);
  if (v.z > 1) { myBubble.hidden = true; return; }
  if (myBubble.textContent !== say.text) myBubble.textContent = makeIntent({ kind: "rest", p: { lat: 0, lon: 0 }, creature: { seed, stats }, say }).say?.text ?? say.text;
  myBubble.style.transform = `translate(${((v.x + 1) / 2) * r.width + r.left}px, ${((1 - v.y) / 2) * r.height + r.top}px) translate(-50%, -100%)`;
}
// ---- Sharing your own intent (signed in, sharing on) ----
/** What I'm doing now, as an intent: a ride, a trip, steering, or resting. */
function myIntent() {
  const p = state.pos, ll = world.frame.toLatLon(p.x, p.z), nowS = realNow();
  const base = { p: { lat: ll.lat, lon: ll.lon, alt: state.realm ? state.realm.shrine.y : p.y }, creature: { ...myCreature(), worn: wornOf(inv), looks: [...rhiz().fx.looks] }, say: fresh(share.say, nowS) ? share.say : null, act: fresh(share.act, nowS) ? share.act : null };
  if (state.ride) {
    const r = state.ride, rl = rideLatLon(r);
    return { ...base, p: { lat: rl.lat, lon: rl.lon, alt: p.y }, kind: "ride", key: `ride:${r.line.i}:${r.dir}`, ride: { line: r.line.i, t: r.t, dir: r.dir } };
  }
  if (state.target) {
    const tg = state.target, pts = tg.pts.slice(tg.idx), end = pts[pts.length - 1];
    return { ...base, kind: "goto", key: `goto:${end.lat.toFixed(4)},${end.lon.toFixed(4)}`, goto: { pts, speed: tg.fly ? sp.fly : sp.run, fly: tg.fly, cruise: tg.alt ?? p.y } };
  }
  if (Math.abs(state.speed) > 1.5 || Math.abs(state.vy) > 1.5) return { ...base, kind: "steer", key: "steer", steer: { heading: -state.heading, speed: state.speed, climb: state.vy } };
  return { ...base, kind: "rest", key: "rest" };
}
/** Whether to write a new intent now, and which: when my plan changed, I've drifted from what mutuals compute, or it's
 *  heartbeat time. null: not now. */
function intentPlan() {
  const nowS = realNow(), want = myIntent(), since = nowS - share.lastAt;
  const ll = want.p, drift = share.last ? driftOf(share.last, nowS, ll.lat, ll.lon) : Infinity;
  const changed = want.key !== share.lastKey, look = shownKey();
  const restyled = look !== share.lastLook && nowS - lookAt > 3 && since > 3; // a new look, once you've stopped fiddling
  const moment = !!(want.say || want.act), clearMoment = share.carried && !moment; // words leave your record once they've been heard
  if (!(share.force || clearMoment || restyled || (changed && since > 1.5) || (drift > 60 && since > 6) || since > HEARTBEAT_S)) return null;
  return { nowS, want, look, moment, record: makeIntent({ ...want, now: new Date(nowS * 1000) }) };
}
let plan = null;
// Your intent goes through the same machine as the records you keep: one write at a time, a failure retried with
// backoff (and said once), a sign-in that doesn't cover it switched off, and deleting it waits for any write in flight.
const sending = createKept({
  name: "intent", now: realNow, key: () => "", pull: null,
  ready: () => share.on && share.can && !!world && !rebuilding && people.viewer === account.did && !document.hidden,
  due: () => !!(plan = intentPlan()),
  say: (ev, e) => keptSaid(sending, ev, e, "where you are"),
  async push() {
    const p = plan, gen = sending.gen, was = { force: share.force, carried: share.carried };
    share.force = false;
    share.carried = p.moment;
    try { await account.putIntent(p.record); } catch (e) { if (gen === sending.gen) Object.assign(share, was); throw e; } // tried again soon, as it was
    if (gen !== sending.gen) return; // you left (or signed out) meanwhile
    share.last = parseIntent(p.record, p.nowS);
    share.lastKey = p.want.key;
    share.lastLook = p.look;
    share.lastAt = p.nowS;
  },
});
/** Once a second (and when you say something). */
const shareTick = () => sending.tick();
// ---- Your creature in your repo, so it follows you (signed in, with a sign-in that covers it) ----
/** The creature you keep, as a key: the one on screen if it's yours, else the one this device holds. */
const mineKey = () => { if (showingMine) return lookKey(); const c = keptCreature(); return c?.stats ? keyOf(c) : ""; };
const keep = createKept({
  name: "creature", now: realNow, key: mineKey, changedAt: () => lookAt, settleS: 3, // a burst of re-rolls is one write
  ready: () => showingMine && people.viewer === account.did,
  say: (ev, e) => keptSaid(keep, ev, e, "your creature"),
  push: () => account.putCreature(makeCreatureRecord(myCreature())),
  /** Bring this device and your repo into step: adopt the creature there, or put this one there. */
  async pull() {
    const remote = parseCreatureRecord(await account.getCreature());
    const local = keptCreature();
    const which = reconcile(local, remote);
    if (which === "remote") {
      if (showingMine) {
        const was = keyOf(myCreature());
        setCreature(remote, remote.at);
        editor.setName(myName);
        if (keyOf(remote) !== was) logLine(`${myName} found you here.`, "creature");
      } else {
        try { localStorage.setItem(CREATURE_KEY, JSON.stringify({ seed: remote.seed, genes: remote.genes, stats: STATS.map((k) => remote.stats[k]), at: remote.at, chosen: true })); } catch { /* */ }
      }
    } else if (which === "local") await account.putCreature(makeCreatureRecord(local, local.chosen ? local.at || Date.now() : Date.now()));
  },
});
/** What the machines say: a failed write once per streak, its recovery, and a sign-in that doesn't cover the record. */
function keptSaid(k, ev, e, what) {
  if (e) console.warn(`${k.name}:`, e.message);
  if (ev === "failed") logLine(k === sending ? "Mutuals can't see where you are just now; trying again." : `Your repo didn't take ${what} just now; trying again.`, "note");
  else if (ev === "recovered") logLine(k === sending ? "Mutuals can see you again." : `${what[0].toUpperCase()}${what.slice(1)} is kept in your repo again.`, "note");
  else if (ev === "off") {
    k.can = false;
    if (k === sending) share.can = false;
    maker.setSharing({ on: share.on, can: share.can, keep: keep.can && carry.can && mapping.can });
  }
}
async function stopSharing() {
  if (!share.last && share.lastAt === -Infinity && !sending.busy) return;
  share.last = null; share.lastKey = ""; share.lastLook = ""; share.lastAt = -Infinity;
  await sending.clear(() => account.clearIntent()); // after a write in flight, so it can't land after the delete
}
/** Bring every kept record into step with your repo (on sign-in, and back to the tab after a while). */
let pulledAt = -Infinity;
function pullAll() { pulledAt = realNow(); for (const k of [keep, carry, mapping]) k.pullNow(); }

// The way there, drawn as golden dots, and a ring where you're going.
const ROUTE_MAX = 64;
const routeGeo = new THREE.BufferGeometry();
routeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ROUTE_MAX * 3), 3));
const routeDots = new THREE.Points(routeGeo, curved(new THREE.PointsMaterial({ color: 0xffd34d, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false }), "-route"));
routeDots.frustumCulled = false;
routeDots.visible = false;
scene.add(routeDots);
layerTransparent(routeDots);
function drawRoute(t) {
  const tg = state.target;
  if (!tg || !world) return;
  const pos = routeGeo.attributes.position.array, H = (x, z) => Math.max(0, world.terrain.heightAt(x, z)) + 1.5;
  const legs = [{ x: state.pos.x, z: state.pos.z }, ...tg.pts.slice(tg.idx).map((q) => world.frame.toLocal(q.lat, q.lon))];
  const end = legs[legs.length - 1];
  let n = 0;
  // A ring at the goal, turning slowly.
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + t * 0.8; pos.set([end.x + Math.cos(a) * 6, H(end.x, end.z), end.z + Math.sin(a) * 6], n++ * 3); }
  // Dots along the legs, spaced to fit.
  let total = 0;
  for (let k = 1; k < legs.length; k++) total += Math.hypot(legs[k].x - legs[k - 1].x, legs[k].z - legs[k - 1].z);
  const spacing = Math.max(15, total / (ROUTE_MAX - 17)), phase = (t * 12) % spacing;
  for (let k = 1; k < legs.length && n < ROUTE_MAX; k++) {
    const a = legs[k - 1], b = legs[k], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = k === 1 ? phase : 0; s < L && n < ROUTE_MAX; s += spacing) { const x = a.x + ((b.x - a.x) * s) / L, z = a.z + ((b.z - a.z) * s) / L; pos.set([x, H(x, z), z], n++ * 3); }
  }
  routeGeo.setDrawRange(0, n);
  routeGeo.attributes.position.needsUpdate = true;
}

// ---- HUD ----
const hud = document.getElementById("hud");
const statusEl = document.getElementById("status");
const setStatus = (s) => { statusEl.textContent = s; statusEl.hidden = !s; };
const bar = (n, max = MAX) => "■".repeat(Math.max(0, n)) + "□".repeat(Math.max(0, max - n));
/** The HUD: two quiet lines (where you are; the sky), and what's happening (a trip, a spell, the camera far off); tap it,
 * or press I, for the rest (where exactly, frames, the nearest node, your stats). */
let hudMore = (() => { try { return localStorage.getItem("dream.hud") === "more"; } catch { return false; } })();
function toggleHud() {
  hudMore = !hudMore;
  try { localStorage.setItem("dream.hud", hudMore ? "more" : "less"); } catch { /* private mode */ }
  lastHud = -Infinity;
}
hud.addEventListener("click", toggleHud);
function updateHud() {
  const fold = hudMore ? " ▴" : " ▾", lines = [];
  const sky = COARSE && !hudMore ? "" : clockLine(); // on a touch screen, the sky is behind a tap
  if (state.gate && world) {
    lines.push(...gateLines());
  } else if (state.ride) {
    const r = state.ride, ll = rideLatLon(r), end = endOf(r);
    const x = r.leaving ? null : ahead(r)[0], take = !r.leaving && r.take, clsOf = (q) => lineAt(q.other).cls.name;
    const cross = interchangeHud(x && { km: metersTo(r, x) / 1000, cls: clsOf(x) }, take && { turn: take.turn, km: Math.max(0, metersTo(r, take.x)) / 1000, cls: clsOf(take.x), to: nodeName(endOf(turnOnto(r, take.x, take.turn))) }, pad.using ? "STICK TO TURN" : COARSE ? "DRAG ◀ ▶" : "A/D TO TURN");
    lines.push(`RIDING ${r.line.cls.name.toUpperCase()} · ${Math.round(r.speed / 1000)} KM/S${fold}`, sky,
      `TO ${nodeName(end).toUpperCase()} · ${Math.round(remainingMeters(r) / 1000).toLocaleString("en")} KM`,
      cross ?? `${pad.using ? "B" : COARSE ? "▼" : "SHIFT OR S"}: STEP OFF`);
    if (hudMore) lines.push(`${ll.lat.toFixed(3)}, ${ll.lon.toFixed(3)}`, statsLines());
  } else {
    const ll = world.frame.toLatLon(state.pos.x, state.pos.z), ground = world.terrain.heightAt(state.pos.x, state.pos.z);
    const k = koppenAt(ll.lat, ll.lon), biome = biomeFor(k, world.terrain.reliefAt(state.pos.x, state.pos.z), ll.lat, ground);
    const wt = waterTop(state.pos.x, state.pos.z), lakeName = wt.lake && state.mode === "water" ? (wt.lake.name || (wt.lake.reservoir ? "the reservoir" : "the lake")).toUpperCase() : null;
    const under = state.mode === "ground" && slide.on ? world.inland.wadingAt(state.pos.x, state.pos.z, state.pos.y) : null, iceHere = under && bears(under.ice) ? `${(under.name || (under.kind === "river" ? "the river" : "the lake")).toUpperCase()} · ${thickText(under.ice).toUpperCase()} OF ICE` : null;
    const floe = state.mode === "ground" ? seaIceAt(state.pos.x, state.pos.z) : null; // on the sea's ice, or under it
    const where = state.realm ? REALMS[state.realm.kind].name.toUpperCase() : lakeName ? `${lakeName} · ${Math.round(wt.lake.level - floorUnder(state.pos.x, state.pos.z))} M DEEP` : iceHere ? iceHere : floe?.bears ? `THE FROZEN SEA · ${thickText(floe.cm).toUpperCase()} OF ICE` : ground < 0 && underSeaIce() ? `UNDER THE ICE · ${Math.round(-ground)} M DEEP` : ground < 0 ? `THE SEA · ${Math.round(-ground)} M DEEP` : biome.toUpperCase();
    const height = state.realm ? "DREAMING" : state.mode === "water" ? (state.pos.y < wt.top - 3 ? `${Math.round(wt.top - state.pos.y)} M DOWN` : "AFLOAT") : state.mode === "air" ? `${Math.round(state.pos.y - topOf(world, state.pos.x, state.pos.z))} M UP` : "ON THE GROUND";
    const quiet = placeQuiet(`${where}|${state.realm ? "dream" : state.mode}`);
    const cp = compassNow();
    lines.push(quiet ? "" : `${where} · ${height}${fold}`, sky, targetLine(), spellsLine(), cp ? `${arrow(cp.rel)} ${kmText(cp.d).toUpperCase()} · ${cp.t.kind === "spring" ? "THE SPRING" : `WAYMARK ${cp.t.i + 1} OF ${cp.q.ways.length}`}` : "", COARSE ? zoomNote() : zoomLine());
    if (hudMore) {
      const { node, meters } = nearestNode(ll.lat, ll.lon), cls = CLASSES.filter((c) => node.classes.has(c.id)).map((c) => c.name).join(" + ");
      lines.push(`${ll.lat.toFixed(3)}, ${ll.lon.toFixed(3)} · ${Math.round(state.pos.y)} M · ${k ? koppenCode(k) : "—"}${basinHere.b && ground >= 0 ? ` · ${basinHere.b.label.toUpperCase()}` : ""}`,
        `${detail.fps} FPS${detail.scale < DETAIL_MAX ? ` · FORESTS ${Math.round(detail.scale * 100)}%` : ""} · LEY NODE ${(meters / 1000).toFixed(1)} KM: ${(placeOfNode(node) ?? cls).toUpperCase()}`, statsLines());
    }
  }
  const text = lines.filter(Boolean).join("\n");
  // On a touch screen, nothing to say: fade out (keeping the last words, so they fade rather than vanish).
  hud.classList.toggle("hush", COARSE && !text);
  if (text || !COARSE) hud.textContent = text;
  menuNews();
  contextButtons();
}
// The place line on a touch screen: shown when you stop, or arrive somewhere new (a biome, the water, the air, a dream),
// hushed after a moment on the move. Spells, a trip, a ride and the ring always show.
const placeCtx = { key: "", until: 0, movingSince: null };
function placeQuiet(key) {
  if (!COARSE || hudMore) return false;
  if (key !== placeCtx.key) { placeCtx.key = key; placeCtx.until = simT + 3.5; }
  const moving = Math.abs(state.speed) > 1.5 || !!state.target;
  placeCtx.movingSince = moving ? (placeCtx.movingSince ?? simT) : null;
  return simT > placeCtx.until && placeCtx.movingSince != null && simT - placeCtx.movingSince > 1.2;
}
// The camera's distance on a touch screen: only while it's changing.
let zoomSeen = { z: 1, at: -Infinity };
function zoomNote() {
  if (Math.abs(Math.log(zoom / zoomSeen.z)) > 0.02) zoomSeen = { z: zoom, at: simT };
  return simT - zoomSeen.at < 2.5 ? zoomLine() : "";
}
function targetLine() {
  if (!state.target || !world) return "";
  const last = state.target.pts[state.target.pts.length - 1], q = world.frame.toLocal(last.lat, last.lon);
  const m = Math.hypot(q.x - state.pos.x, q.z - state.pos.z);
  return `GOING THERE  ${m < 1000 ? `${Math.round(m)} M` : `${(m / 1000).toFixed(1)} KM`}${state.target.fly ? "  BY AIR" : ""}  ·  ANY KEY OR DRAG: TAKE OVER`;
}
function zoomLine() {
  if (zoom < 300) return "";
  const km = zoom / 1000;
  const d = km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en");
  return zoom > GLOBE_AT ? `ORBIT ${d} KM UP` : `CAMERA ${d} KM AWAY`;
}

// ---- Sharing a picture to Bluesky (Jason, 11-09: "Can we add a 'share screenshot to bluesky' button?") ----
let snapWanted = null;
const posting = { can: false };
/** The frame just drawn, made four times bigger with hard pixels (the dream's own 224 lines, sharp). */
function grabPicture() {
  const k = 4, c = document.createElement("canvas");
  c.width = canvas.width * k; c.height = canvas.height * k;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}
/** A picture as a file Bluesky will take (about a megabyte at most): PNG if it fits, else JPEG. */
async function pictureFile(c) {
  const as = (type, q) => new Promise((res) => c.toBlob(res, type, q));
  let blob = await as("image/png");
  for (const q of [0.92, 0.85, 0.75]) { if (blob.size <= IMAGE_MAX_BYTES) break; blob = await as("image/jpeg", q); }
  return { blob, width: c.width, height: c.height };
}
/** Where you are, in a few words, for the caption and the description. */
function hereWords() {
  if (state.realm) return `in ${REALMS[state.realm.kind].name}`;
  if (state.ride) return "riding a ley line";
  if (!world) return "somewhere on the Earth";
  const ll = world.frame.toLatLon(state.pos.x, state.pos.z), ground = world.terrain.heightAt(state.pos.x, state.pos.z);
  if (ground < 0 && underSeaIce()) return "under the ice of the sea";
  if (ground < 0 && state.mode === "ground") return "out on the frozen sea";
  if (ground < 0) return state.pos.y < -3 ? `under the sea, ${Math.round(-state.pos.y)} m down` : state.mode === "air" ? "over the sea" : "at sea";
  const biome = biomeFor(koppenAt(ll.lat, ll.lon), world.terrain.reliefAt(state.pos.x, state.pos.z), ll.lat, ground).toLowerCase();
  return state.mode === "air" ? `over the ${biome}` : `in the ${biome}`;
}
/** When it is, by the sun where you are. */
function sunWords() {
  const a = sunState?.altitude ?? 30, ll = world ? world.frame.toLatLon(state.pos.x, state.pos.z) : spawn;
  const solar = ((new Date(realNow() * 1000).getUTCHours() + new Date(realNow() * 1000).getUTCMinutes() / 60 + ll.lon / 15) % 24 + 24) % 24;
  if (a < -6) return "at night";
  if (a < 6) return solar < 12 ? "at dawn" : "at dusk";
  if (a < 30) return solar < 12 ? "in the morning" : "in the afternoon";
  return "in the full day";
}
/** The spot the picture was taken at, as a link that opens the game there. */
function hereUrl() {
  const sh = state.realm?.shrine;
  const p = sh ? { x: sh.x, z: sh.z - 22 } : state.pos, ll = world ? world.frame.toLatLon(p.x, p.z) : spawn;
  const ground = world ? Math.max(0, world.terrain.heightAt(p.x, p.z)) : 0;
  return spotUrl({ lat: ll.lat, lon: ll.lon, heading: ((((-state.heading * 180) / Math.PI) % 360) + 360) % 360, alt: sh ? 2 : state.pos.y - ground, zoom: Math.min(zoom, zoomMax()) });
}
const shareSheet = buildShareSheet({
  maker,
  button: document.getElementById("share"),
  hooks: {
    canPost: () => (!account.did ? "signin" : posting.can ? "yes" : "again"),
    signIn: () => maker.openSignIn(),
    post: async ({ blob, text, alt, width, height }) => {
      const ref = await account.uploadImage(blob);
      const r = await account.post(makeShotPost({ text, alt, url: hereUrl(), blob: ref, width, height }));
      logLine("Posted to Bluesky.", "note");
      return postWebUrl(r.uri, people.handle || account.did);
    },
  },
});
/** Take a picture of this moment and open the SHARE sheet with it. */
function takePicture() {
  if (maker.open === "share") { maker.close(); return; }
  snapWanted = async (c) => {
    const shot = await pictureFile(c), where = hereWords(), when = sunWords();
    sound.chime();
    shareSheet.open(shot, defaultText({ name: myName, where, when }), `A pixel-art picture from Dream of the Earth, an open world on the real Earth: ${myName}, a small creature, ${where}, ${when}.`);
  };
}
document.getElementById("share").addEventListener("click", takePicture);

// ---- Help: everything the corner hint leaves out ----
const helpBtn = document.getElementById("helpbtn"), helpHint = document.getElementById("help");
function openHelp() {
  if (maker.open === "help") { maker.close(); return; }
  const group = (title, rows) => [h("h3", {}, title), h("dl", {}, rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))];
  maker.custom("help", [
    h("h2", {}, "How to play"),
    ...group("Moving", [["WASD · arrows", "move and turn (on a phone, drag)"], ["Space", "jump; with Wings, take off and climb (▲)"], ["Shift", "crouch, slow and quiet (small creatures don't start); flying, go down (▼)"], ["Tap anything", "go to it; close enough, it answers"], ["Tap the night sky", "a constellation draws itself; or look up at the aurora, a ring round the Moon, or a shower of shooting stars"], ["Tap a shooting star", "quickly: you wish on it"], ["E at a ley node's stones", "the light lifts you to its ring: A/D chooses a lane, E or W sets off, Space or Shift lets go"], ["A/D on a highway", "turn left or right at the next ring, where the two ley networks cross (the same again: the one after)"], ["Wheel · + − · pinch", "the camera nearer or farther (about 500 m back; a far feather, or a shrine of the soaring eye, lifts it higher)"]]),
    ...group("Touching", [["E", "touch what glints (the bottom-right prompt): trees, creatures, shrines, the water you stand in"], ["Enter", "say something to mutuals nearby"], ["P", "a picture of this moment, to share"], ["Esc", "lift a spell, or wake from a dream"], ["I", "more on the HUD (top left; or tap it)"], ["M", "sound on or off"]]),
    ...group("On a phone", [["Drag", "move and turn"], ["Tap", "go there; close enough, it answers"], ["Pinch", "the camera nearer or farther"], ["✦", "touch what glints"], ["▲ ▼", "show when they do something, and say what (jump, fly, climb; crouch, dive, step off, let go)"], ["☰", "the menus; a dot means something new came"], ["Tilt to steer (in ☰)", "tip the phone to turn, away to go, toward you to slow; a shake squeaks"]]),
    ...group("A controller", [["Left stick", "move and turn"], ["Right stick", "turn; up or down, the camera nearer or farther (or LB · RB)"], ["A", "jump; with Wings, take off and climb; in a ley node's ring, set off"], ["B", "crouch; flying, go down; on a highway, step off; in a ring, let go"], ["X · Y", "touch what glints · take a picture"], ["D-pad", "moves like the left stick (in a ley node's ring: left and right choose, up sets off)"], ["Start", "into the menus (again to leave): the D-pad walks them, A presses, B closes"], ["Back", "Esc"]]),
    ...group("The dream", [["Shrines", "columns of light: touch one awake for a minute's spell, and again while it holds to enter its dream"], ["Dreams", "gather three lights for a gem"], ["RHIZOME ▾", "set gems; linked ones wake boosts and powers (Wings: flight)"], ["BAG ▾", "what you carry and wear (the prism shows the gold highways: ride one from a ley node's stones)"], ["ATLAS ▾", "a map of where you've been (the rest is cloud): tap a place you found to go back"], ["Waymarks", "river stones with a blue light, up each river from near the sea: read one for the way to the next, touch it again and the water carries you; the last wakes the spring at the source (its stone is the river's own)"], ["River compass", "worn, the HUD's arrow points up the river you're in, to its next waymark"], ["Rivers and lakes", "real ones (Natural Earth's), drawn as water; wade into one and you're told its name"], ["Sea ice", "near the poles in their winters: walk on it, or slip into a gap between the floes and swim underneath"], ["The aurora", "near the magnetic poles on dark, clear nights: tap the open sky to look up at it"], ["Rainbows", "opposite a low Sun when there's rain that way (and by a bright Moon, now and then): tap the open sky to look"], ["Rings", "round the Sun or a bright Moon, from thin ice running ahead of cloud: tap the open sky to look"], ["Your creature's name ▾", "change how it looks (its stats, with a moonseed)"], ["BLUESKY ▾", "sign in: your mutuals, their cairns, pigeons"]]),
    h("details", { class: "credits" }, h("summary", {}, "Credits"), ...credits()),
  ], { trigger: helpBtn, classes: ["help"] });
}
// The data the world is made of, and whose it is (docs/design.md has the licences). The terrain's block is the one its
// makers require (tilezen/joerd, docs/attribution.md, which the AWS Open Data listing gives as the licence).
const credits = () => [
  h("p", {}, "Terrain: Terrain Tiles (Mapzen, a Linux Foundation project), on AWS Open Data. River basins are worked out from them and from Natural Earth's rivers (scripts/basins)."),
  h("pre", {}, `* ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736;
* Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
* Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich;
* Canada terrain data contains information licensed under the Open Government Licence – Canada;
* Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers;
* Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
* Mexico terrain data source: INEGI, Continental relief, 2016;
* New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved);
* Norway terrain data © Kartverket;
* United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved;
* United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.`),
  h("p", {}, "Climate: Köppen-Geiger classification, 1991–2020 (Beck et al. 2023, Scientific Data 10:724)."),
  h("p", {}, "The stars: Wikidata (CC0). The constellations' figures are the game's own drawing of the usual ones."),
  h("p", {}, "Which snowflake grows at which temperature: Kenneth Libbrecht, snowcrystals.com."),
  h("p", {}, "The meteor showers: NASA's Meteoroid Environment Office (the 2027 forecast) and science.nasa.gov, after the American Meteor Society; and Wikidata (CC0)."),
  h("p", {}, "Made with Natural Earth: rivers, lakes, places and regions (the rivers and lakes you see, and the ley nodes' and the basins' names)."),
  h("p", {}, "Ley lines: leylines-solids (Joerg Roth, Apache-2.0), after Becker & Hagens and Leland. Rendering: three.js (MIT). Sign-in: @atproto/oauth-client-browser (MIT). Artifacts are found through Constellation (microcosm); mutuals through Bluesky's public AppView."),
  h("p", {}, "Buildings: street-smarts (Jason Edelman, MIT; its Rust crates are credited in vendor/street-smarts/THIRD-PARTY.txt), after Christopher Alexander, Sara Ishikawa, Murray Silverstein et al., A Pattern Language (Oxford University Press, 1977)."),
];
helpBtn.addEventListener("click", openHelp);
// The hint at the bottom fades once you've moved or after half a minute; ? HELP keeps the rest.
// On a touch screen the hint is the log's first line, fading with the rest (so the two never overlap).
if (COARSE) setTimeout(() => logLine("Drag to move · tap to go there · ✦ touches what glints · ☰ for the rest", "note"), 1500);
setTimeout(() => helpHint.classList.add("gone"), 30000);
function movedOnce(e) {
  if (!["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) return;
  removeEventListener("keydown", movedOnce);
  setTimeout(() => helpHint.classList.add("gone"), 6000);
}
addEventListener("keydown", movedOnce);

// ---- Loop ----
const clearAir = { near: 1, far: 2 }, mistColour = new THREE.Color(), fogLight = new THREE.Color();
let sunState = null, lastSun = -Infinity, lastHud = -Infinity, sunAheadWas = false;
const t0 = performance.now();
let last = t0;
// ?film: for recording. After __dream.filmStart(), the loop stops and __dream.filmStep(n) renders n frames exactly
// 1/fps apart in game time (and on the real clock that intents and cairns use), however slowly they render.
const film = params.get("film") !== null ? { fps: Number(params.get("film")) || 30, manual: false, ms: 0, base: 0 } : null;
function frame() {
  const nowMs = film?.manual ? film.ms : performance.now();
  const dt = Math.min(0.05, (nowMs - last) / 1000), t = (nowMs - t0) / 1000;
  // Only frames that draw forests steer the governor.
  meterFrame(nowMs - last, t, !!world && !state.ride && zoom < 6000);
  last = nowMs;
  // Input, once a frame: the pad read, then everything routed into actions (actions.js); +/− and the shoulders zoom.
  const padRead = pollPad();
  acts = inputs.frame({ route: routeOf(modeSnap(), padInMenu()), pad: padRead, touch, tilt: { turn: tiltNow("turn"), thrust: tiltNow("thrust") } });
  actTick(acts, padRead, dt);
  zoomTick(dt);
  const view = state.ride ? rideView(dt, t) : worldView(dt, t);
  modeCheck();

  // The real sun for this place and moment (refreshed every 10 s).
  const days = spells.world?.id === "days" ? spellNow("world") : null;
  if (t - lastSun > 10 || !sunState || days || sunAheadWas) {
    const ahead = days ? sunAhead(days.age) * days.fade : 0; // a whole day in a minute, then back to now
    sunState = sunPosition(new Date((unixAt(t) + ahead) * 1000), view.ll.lat, view.ll.lon);
    lastSun = t;
    sunAheadWas = !!days;
  }
  const dir = sunDirection(sunState);
  sunInfo = { dir, gold: sunState.altitude > -2 ? 1 - Math.min(1, Math.max(0, (sunState.altitude - 2) / 14)) : 0 };
  const horizon = skyColors(sunState.altitude).horizon;
  const day = Math.max(0, Math.min(1, (sunState.altitude + 6) / 16));
  const p = view.pos;
  sunLight.position.set(p.x + dir.x * 10000, p.y + dir.y * 10000, p.z + dir.z * 10000);
  sunLight.target.position.copy(p);
  sunLight.intensity = 0.15 + 2.2 * day;
  hemi.intensity = NIGHT_SKY + 0.9 * day;
  moonLightTick(p);
  // The aurora lights the land a little: the sky's light turns green, and a bright display overhead brightens it.
  hemi.color.copy(AUR_SKY).lerp(AUR_GREEN, 0.55 * aur.glow);
  hemi.intensity += 0.6 * aur.glow * (1 - day);

  // Under the sea: a murky blue world. The sky and the highways ignore fog by
  // design, so they're hidden down here, and the surface reads as a ceiling.
  const underwater = view.underwater;
  snowTick(t, dt, unixAt(t), day, underwater, view.ll.lat);
  if (snowy.veil > 0.01) { hemi.color.lerp(SNOW_LIGHT, 0.6 * snowy.veil); hemi.intensity += 1.3 * snowy.veil * day; } // a snowy day is bright all round, and has no shadows
  rainTick(t, dt, unixAt(t), day, underwater, view.ll.lat);
  const gloom = rainy.veil * (1 - 0.8 * rainy.open); // the Sun in a gap lights the rain up instead
  sunLight.intensity *= 1 - 0.55 * gloom;
  // Above water the fog is aerial perspective, not a wall: it thickens only
  // toward the real horizon, which recedes as you climb.
  if (underwater) { scene.fog.color.setHex(0x0b3b6e); scene.fog.near = 5; scene.fog.far = 700; }
  else if (state.realm) { // a dream's own air: the cyan dream is lost in mist, the others hazy at their edges
    scene.fog.color.setHex(REALM_FOG[state.realm.kind]);
    scene.fog.far = (REALMS[state.realm.kind].twist === "mist" ? 70 : 420) * sightOf(body().perception);
    scene.fog.near = scene.fog.far * 0.2;
  } else {
    const h = Math.max(30, camera.position.y);
    const horizonM = Math.sqrt(2 * 6371008.8 * h + h * h);
    scene.fog.color.copy(horizon);
    // Capped inside the outer terrain ring, so from high up its edge melts into haze.
    scene.fog.far = Math.min(440000, Math.max(40000, horizonM * 1.2)) * sightOf(body().perception); // perception: how far you see
    scene.fog.near = scene.fog.far * 0.25;
    // Down in the valley fog (12-17): a white-lavender murk, a few hundred metres deep, lit by whatever light there is.
    const mist = valleyFogTick(t, unixAt(t));
    if (mist > 0) {
      scene.fog.color.lerp(mistColour.setRGB(0.82, 0.8, 0.9).multiplyScalar(0.2 + 0.8 * day), mist);
      scene.fog.far += (260 * sightOf(body().perception) - scene.fog.far) * mist;
      scene.fog.near += (12 - scene.fog.near) * mist;
    }
    // And falling snow closes in the view the same way. The clouds it falls from keep the clear air's distances (the veil greys them).
    clearAir.near = scene.fog.near; clearAir.far = scene.fog.far;
    if (snowy.veil > 0.01) {
      const k = snowy.veil;
      scene.fog.color.lerp(mistColour.setRGB(0.84, 0.84, 0.93).multiplyScalar(0.05 + 0.95 * day + 0.08 * moonlit.land * (1 - day)), k * 0.92);
      scene.fog.far = snowSight(scene.fog.far, k, 700 * sightOf(body().perception));
      scene.fog.near = Math.min(scene.fog.near, scene.fog.far * (0.25 - 0.21 * k));
    }
    if (rainy.veil > 0.01) { // rain hides less, and greys it
      const k = rainy.veil;
      scene.fog.color.lerp(mistColour.setRGB(0.4, 0.42, 0.56).multiplyScalar(0.05 + 0.95 * day + 0.08 * moonlit.land * (1 - day)), 0.75 * gloom + 0.15 * k);
      scene.fog.far = snowSight(scene.fog.far, k, 2600 * sightOf(body().perception));
      scene.fog.near = Math.min(scene.fog.near, scene.fog.far * (0.25 - 0.18 * k));
    }
  }
  if (world) world.highways.group.visible = !underwater && seesLey();
  sea.underwater = underwater;
  scene.background = scene.fog.color;

  sea.mesh.visible = !state.realm; // a dream hangs over no sea
  if (t - tide.at > 5 && view.ll) { tide.at = t; tide.want = seaRise(realNow(), view.ll.lat, view.ll.lon); if (world?.seaIce?.cmAt(state.pos.x, state.pos.z) >= BEARS_CM) tide.want = Math.max(0, tide.want); } // (under ice it only ebbs to its mean, so a floe is always something to stand on)
  tide.y += (tide.want - tide.y) * Math.min(1, dt * 0.5); // eased, so a regrown world doesn't jump
  sea.mesh.position.set(camera.position.x, state.realm ? 0 : tide.y, camera.position.z); // its waves are keyed to world position
  if (world?.seaIce) { // snow on the sea is lit as snow on the land is
    sea.iceLight.copy(snowColor(iceSnow)).multiply(iceSun.copy(hemi.color).multiplyScalar(hemi.intensity).add(iceRay.copy(sunLight.color).multiplyScalar(sunLight.intensity * Math.max(0, dir.y))).add(iceRay.copy(moonLight.color).multiplyScalar(moonLight.intensity * Math.max(0, skyCache?.moon?.y ?? 0))).multiplyScalar(1 / Math.PI));
    world.seaIce.place(state.pos.x, state.pos.z);
    world.seaIce.mesh.position.y = tide.y;
    world.seaIce.mesh.visible = !state.realm && zoom < 2500;
  }
  sea.update(t, dir, day, horizon);
  updateInland(t, dir, day, horizon, tide.y);
  moonTick(t, dt, unixAt(t), sunState.altitude, view.ll, underwater);
  { const g = sunInfo.gold * (sunState.altitude > -4 ? 1 : 0); fogLight.setRGB(1, 0.97 - 0.2 * g, 0.95 - 0.3 * g).multiplyScalar(0.22 + 0.78 * day); }
  const byMoon = moonlit.on && moonlit.land > 0.02 && sunState.altitude < -7 && skyCache?.moon.y > 0; // the valley fog lies white under it
  if (byMoon) fogLight.setRGB(...moonTint(skyCache.moon.y)).multiplyScalar(0.3 + 0.4 * moonlit.land);
  updateFogSheet(world?.fogSheet, { grow: vfog.grow, amount: state.realm || underwater ? 0 : vfog.amount, t, sunDir: byMoon ? skyCache.moon : dir, day, sunCol: fogLight, mist: vfog.mist });
  // The shared clock: the real one, or ?t= when it's fixed. Sky beings and
  // clouds follow it, so every player sees the same sky.
  const unix = unixAt(t);
  if (world) { world.highways.update(t); world.stones.update(t, seesLey()); }
  laneMarksTick(t);
  if (world) { window.__dream.beings = world.beings.update(unix, t); layerTransparent(world.beings.group); world.beings.group.visible = seesBeings(); }
  divideTick(t);
  if (world) world.divideFx.update(t, day);
  // Plants and insects around you; too small to matter from far up.
  if (world && !state.ride) {
    world.shrines.update(state.pos.x, state.pos.z, t);
    discoverShrines();
    world.finds.update(state.pos.x, state.pos.z, t);
    world.finds.group.visible = zoom < 6000;
    if (t - shrineTickAt > 5) { shrineTickAt = t; shrineTick(); }
    world.shrines.group.visible = zoom < 120000; // seen from as high as a far feather lifts you
    world.doors.update(state.pos.x, state.pos.z, t);
    world.doors.group.visible = zoom < 120000;
    world.waymarks.update(state.pos.x, state.pos.z, t);
    world.waymarks.group.visible = zoom < 120000;
    const life = zoom < 6000;
    world.plants.group.visible = world.insects.group.visible = world.critters.group.visible = world.fish.group.visible = life;
    if (life) {
      window.__dream.plants = world.plants.update(state.pos.x, state.pos.z, t, camera.position, detail.scale);
      window.__dream.insects = world.insects.update(state.pos.x, state.pos.z, unix % 86400, sunState.altitude, rainy.amount > 0.25);
      const me = { x: state.pos.x, y: state.pos.y, z: state.pos.z, speed: Math.hypot(state.speed, state.vy), ground: Math.max(0, world.terrain.heightAt(state.pos.x, state.pos.z)), target: state.target?.critter ?? null };
      critterNews(world.critters.update(t, unix, sunState.altitude, me, (x, z) => world.terrain.heightAt(x, z) > 0.5 && !world.terrain.wet?.(x, z)), t, sunState.altitude);
      window.__dream.critters = world.critters.counts;
      fishNews(world.fish.update(t, unix, { ...me, target: state.target?.critter ?? null, swimming: state.mode === "water", r: myReach() }), t);
      window.__dream.fish = world.fish.counts;
    }
  }
  if (t - lastHud > 0.25) { updateHud(); lastHud = t; }
  drawRoute(t);
  simT = t;
  spellsTick(); // the spells' clock has moved: any that have run their course end here, not when something reads them
  bursts.update(dt);
  iceSings(t);
  pigeonFx.update(dt, t);
  if (world && cairnsWorld !== world) { cairns.place(world); cairnsWorld = world; artifactsAt = -Infinity; } // regrown: re-place, then look again
  if (people.viewer && world && !rebuilding && simT - artifactsAt > 90) refreshArtifacts();
  if (people.viewer && simT - everywhereAt > 180) refreshEverywhere();
  cairns.update(t, realNow());
  if (world && buildingsWorld !== world) { buildingsWorld = world; buildings.place(world); builder.redraw(); }
  if (world && !rebuilding && !state.realm) { const q = hereForBuilding(); if (q && builder.due(q, realNow())) builder.refresh(); } // signed out: public sites
  buildings.update(t);
  if (world && (clearedFor.v !== buildings.version || clearedFor.w !== world)) {
    world.plants.setClearings(buildings.clearings());
    world.critters?.setResidents(buildings.residents()); // Lived in: bunnies in a building's commons, birds in its courtyards
    window.__dream.residents = buildings.residents().map((r) => ({ kind: r.kind, sunny: r.sunny, napping: r.napsAt(realNow()) }));
    clearedFor.v = buildings.version; clearedFor.w = world;
  }
  if (world && !state.ride) flock.update(t, dt, realNow(), world, camera, canvas);
  placeMyBubble();
  if (t - shareTickAt > 1) {
    shareTickAt = t;
    shareTick();
    keep.tick();
    seedTick();
    portalTick();
    if (Math.floor(simT) % 3 === 0) discoverPlaces();
    carry.tick();
    mapping.tick();
    pigeonTick();
    const nowS = realNow();
    let gone = false;
    for (const [did, w] of who) if (nowS - w.intent.at > STALE_S) { who.delete(did); gone = true; } // stale: they've left
    if (gone) setWho(); else if (who.size) globe.setFlock(flock.everyone(nowS));
  }
  if (people.viewer && simT - intentsAt > 180) refreshIntents();
  updateReach(t, dt);
  // From far away: a sparkle on you, and the highways as thin lines.
  marker.visible = zoom > 700;
  marker.position.copy(view.pos);
  marker.material.size = 5 + 2 * Math.sin(t * 3);
  if (world) world.highways.overview(camera.position.y > 6000);
  if (zoom > GLOBE_AT) {
    // The whole planet.
    figureLabel.hidden = true;
    const fxg = -Math.sin(state.heading), fzg = -Math.cos(state.heading);
    globe.showLey(seesLey());
    globe.update(view.ll, { e: fxg, n: -fzg }, zoom, new Date(unixAt(t) * 1000), camera.aspect, t);
    auroraRingTick(unixAt(t));
    moonGlobeTick(unixAt(t), view.ll);
    renderer.render(globe.scene, globe.camera);
  } else {
    curveUniform.value.copy(camera.position); // the Earth curves away from the eye
    hemi.intensity += 2.2 * lightningTick(unix); // a close flash lights the land for a moment
    skyPass.update({ frame: world ? world.frame : makeFrame(view.ll.lat, view.ll.lon), camera, unix, sun: { altitude: sunState.altitude, dir }, day, fog: snowy.veil > 0.01 || rainy.veil > 0.01 ? { color: scene.fog.color, ...clearAir } : scene.fog, clouds: !underwater && !state.ride && !state.realm && !!world, underwater: underwater || !!state.realm, steps: 20 + 44 * detail.scale, mist: underwater || state.realm ? 0 : Math.max(vfog.mist, Math.min(1, snowy.veil * 1.25), 0.8 * gloom), shade: 1 - 0.8 * Math.max(snowy.veil, gloom), shafts: rainy.on ? rainy.shafts : 0, bow: underwater || state.realm || state.ride || rainy.bowK < 0.005 ? null : { dir: rainy.bowDir, k: rainy.bowK * (1 - THREE.MathUtils.smoothstep(camera.position.y, rainy.base, rainy.base + 800)), by: rainy.bowBy }, moonlight: moonlit.on ? moonlit : null, figure: starsTick(t, unix, view.ll, underwater), meteors: meteorTick(t, realNow(), view.ll, underwater), halo: haloTick(t, dt, unixAt(t), sunState.altitude, dir, view.ll, underwater), aurora: auroraTick(t, unix, sunState.altitude, view.ll, underwater), sky: skyNow(unix + (days ? sunAhead(days.age) * days.fade : 0), view.ll, t) });
    placeSkyLabels(day);
    worldSpell();
    if (worldview.active) { skyPass.render(renderer, scene, camera, worldview.target(renderer)); worldview.render(renderer, t); }
    else skyPass.render(renderer, scene, camera);
  }
  // A picture asked for: taken now, before the frame is shown and its buffer cleared.
  if (snapWanted) { const f = snapWanted; snapWanted = null; f(grabPicture()); }
  window.__dream.frames++;
  if (!film?.manual) requestAnimationFrame(frame);
}

/** Camera distance and pitch from the zoom: low and close behind you, then pulling back and tilting down. */
function cameraRig() {
  const k = THREE.MathUtils.smoothstep(Math.log(zoom), Math.log(ZOOM_HOME), Math.log(150000));
  const pitch = THREE.MathUtils.degToRad(18 + 52 * k);
  const z = zoom * spellZoom; // a giant needs the camera farther off, a tiny creature nearer
  return { back: z * Math.cos(pitch), up: z * Math.sin(pitch), near: z < 400 };
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
function worldView(dt, t) {
  step(dt);
  if (state.realm) { realmFx.update(simT - state.realm.t0, state.realm.got, state.realm.gemOut); realmTick(); }
  breathUniforms.uBreathT.value = t; // the land's swell rolls out from you
  breathUniforms.uBreathCentre.value.x = state.pos.x;
  breathUniforms.uBreathCentre.value.y = state.pos.z;
  if (state.ride) return rideView(0, t); // boarded this frame
  const p = state.pos;
  const hopAge = t - hopAt, hopY = hopAge < 0.45 ? Math.sin((Math.PI * hopAge) / 0.45) * 3 * creature.size : 0;
  // On its feet on land and in the air; in the water it floats, half in.
  footLift += ((state.mode === "water" ? 0 : creature.foot) - footLift) * Math.min(1, dt * 6);
  creature.group.position.set(p.x, p.y + footLift + hopY + (state.mode === "water" ? Math.sin(t * 2) * 0.4 : 0), p.z);
  creature.group.rotation.y = state.heading;
  creature.group.rotation.z = shakeRoll(t - rainy.shook); // shaking off the rain
  creature.update(t, { mode: state.mode, speed01: Math.min(1, Math.abs(state.speed) / (state.mode === "air" ? sp.fly : state.mode === "water" ? sp.swim : sp.run)) });
  // A shape spell: giant, tiny, stretched. It scales the body after it breathes, lifts it to its new feet, and moves the camera to suit.
  const sh = shapeOf(spells.shape?.id, spellNow("shape").w);
  creature.group.scale.multiply(sh);
  creature.group.position.y += footLift * (sh.y - 1);
  // Crouched: low and wide, feet still on the ground.
  state.crouchK = (state.crouchK ?? 0) + ((state.crouch ? 1 : 0) - (state.crouchK ?? 0)) * Math.min(1, dt * 10);
  if (state.crouchK > 0.01) {
    const k = state.crouchK, sy = 1 - 0.38 * k;
    creature.group.scale.y *= sy;
    creature.group.scale.x *= 1 + 0.12 * k; creature.group.scale.z *= 1 + 0.12 * k;
    creature.group.position.y += footLift * sh.y * (sy - 1);
  }
  spellZoom = sh.zoom;
  spellLegs = sh.y;

  // The camera: the director frames what you're doing.
  let goal = null;
  if (state.target) { const g = state.target.pts[state.target.pts.length - 1], q = world.frame.toLocal(g.lat, g.lon); goal = new THREE.Vector3(q.x, state.target.ground, q.z); }
  // Zoomed all the way in, you look through its eyes, and it fades so you can see past it.
  const eyes = editing ? 0 : THREE.MathUtils.smoothstep(14 - zoom, 0, 7); // in the editor you look at it, not through it
  fadeCreature(1 - 0.85 * eyes);
  const eye = eyeLocal.clone().multiplyScalar(creature.size).multiply(sh).applyAxisAngle(UP_AXIS, state.heading);
  const lakeDive = underLake(), iceDive = !lakeDive && underSeaIce(); // under either, the camera stays under too
  director.update({ t, dt, subject: creature.group.position, heading: state.heading, mode: state.mode, speed01: Math.min(1, Math.abs(state.speed) / sp.fly), riding: false, rig: cameraRig(), heightAt: lakeDive ? floorUnder : iceDive ? world.terrain.heightAt : landOrIce, ceil: lakeDive ? lakeCeil(state.pos.x, state.pos.z) : iceDive ? seaY() - UNDER_ICE_M - 0.6 : null, goal, sunDir: sunInfo.dir, gold: sunInfo.gold, scale: creature.size * sh.y, eyes, eye });
  cameraSpell();
  const underwater = camera.position.y < waterTop(camera.position.x, camera.position.z).top && floorUnder(camera.position.x, camera.position.z, camera.position.y) < camera.position.y;
  return { ll: world.frame.toLatLon(p.x, p.z), pos: p, underwater };
}

// In ley-space the frame is centred on the rider every frame.
const rideOrigin = new THREE.Vector3(0, LEY_ALT, 0);
const TURN_S = 0.9; // seconds to swing round onto the other line
function rideView(dt, t) {
  fadeCreature(1); // solid again on a highway
  rideStep(dt);
  const r = state.ride;
  if (!r) return worldView(0, t);
  const ll = rideLatLon(r);
  const tg = tangentEN(r.line, r.t, r.dir);
  state.heading = Math.atan2(-tg.e, tg.n);
  if (r.from !== undefined && r.age < TURN_S) { // swinging round an interchange's ring onto the other line
    const k = r.age / TURN_S, e = k * k * (3 - 2 * k), d = state.heading - r.from;
    state.heading = r.from + Math.atan2(Math.sin(d), Math.cos(d)) * e;
  }
  creature.group.position.copy(rideOrigin);
  creature.group.rotation.y = state.heading;
  creature.group.rotation.z = 0;
  creature.update(t, { mode: "air", speed01: r.leaving ? 0.2 : 1 });
  director.update({ t, dt, subject: rideOrigin, heading: state.heading, mode: "air", speed01: r.leaving ? 0.2 : 1, riding: true, rig: cameraRig(), heightAt: null, goal: null, sunDir: sunInfo.dir, gold: 0, scale: creature.size });
  rideFx.update(r, makeFrame(ll.lat, ll.lon), t, state.heading, dt);
  return { ll, pos: rideOrigin, underwater: false };
}

// ---- Boot ----
window.__dream = { seaIce: () => world.seaIce && { here: world.seaIce.at(state.pos.x, state.pos.z), sea: world.terrain.heightAt(state.pos.x, state.pos.z) < 0, under: underSeaIce(), blocks: world.seaIce.mesh.count, mode: state.mode, y: state.pos.y, tide: tide.y }, ice: () => ({ here: world.inland.wadingAt(state.pos.x, state.pos.z, state.pos.y), top: iceTop(state.pos.x, state.pos.z), slide: { ...slide }, mode: state.mode }), divides: () => { const D = world.divides, p = state.pos, n = D?.nearest(p.x, p.z, 20000), ll = n && world.frame.toLatLon(n.x, n.z), s = n && D.sidesOf(n); return { lines: D?.lines.length ?? 0, points: D?.lines.reduce((a, l) => a + l.length, 0) ?? 0, side: basinOfId(D?.sideAt(p.x, p.z))?.key ?? null, tiles: basinAt(world.frame.toLatLon(p.x, p.z).lat, world.frame.toLatLon(p.x, p.z).lon)?.key ?? null, nearest: n && { d: n.d, x: n.x, z: n.z, y: world.terrain.heightAt(n.x, n.z), ux: n.ux, uz: n.uz, lat: ll.lat, lon: ll.lon, left: basinOfId(s.left)?.key ?? null, right: basinOfId(s.right)?.key ?? null }, triangles: world.divideFx.triangles, shown: world.divideFx.group.visible }; }, interchanges: () => ({ inWorld: world.highways.braids.map((b) => ({ lat: b.lat, lon: b.lon, r: Math.round(b.r), y: Math.round(b.y), d: Math.round(Math.hypot(b.x - state.pos.x, b.z - state.pos.z)) })).sort((a, b) => a.d - b.d), ahead: rideFx.interchangeState() }), seed, stats, genes, spawn, seaLevel: () => tide.y, kept: () => ({ keep, carry, mapping, sending }), mode: () => ({ ...modeSnap(), refused: [...modes.refused], conflicts: modes.conflicts }), pad: () => ({ turn: pad.last?.turn ?? 0, thrust: pad.last?.thrust ?? 0, held: [...pad.held], using: pad.using }), input: () => input(), actions: () => acts, inv: () => inv, been: () => been, travelTo: (a) => travelTo(a), travelToPlace: (k) => travelToShrine(k), takePicture: () => takePicture(), hereUrl: () => hereUrl(), rhizome: () => { const z = rhiz(); return { R: z.R, filled: z.filled, fx: { ...z.fx, powers: [...z.fx.powers], deeper: [...z.fx.deeper], looks: [...z.fx.looks] }, view: z.R && (() => { const v = viewOf(z.R, z.filled); return { visible: [...v.visible], fillable: [...v.fillable], woken: [...v.woken] }; })() }; }, setGem: (i) => setGem(i), zoomNow: () => zoom, zoomBy: (f) => zoomBy(f), realm: () => state.realm && { kind: state.realm.kind, got: state.realm.got.size, lights: state.realm.L.lights.length, gemOut: state.realm.gemOut, L: state.realm.L, anchor: state.realm.anchor, t: simT - state.realm.t0 }, enterDream: (key) => { const s = world.shrines.all().find((q) => q.key === key); if (s) enterDream(s); }, canDream: (key) => { const s = world.shrines.all().find((q) => q.key === key); return !!s && canDream(s); }, landPigeon: (p) => landPigeon(p), pigeonOnScreen: () => pigeonFx.positions().map((v) => { const q = v.clone().project(camera); return [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, Math.round(v.distanceTo(camera.position))]; }), pigeonsAround: () => flying.list.length, pillars: () => world.highways.pillars.map((pl) => { const dx = pl.x - camera.position.x, dz = pl.z - camera.position.z, foot = Math.max(0, world.terrain.heightAt(pl.x, pl.z)), q = new THREE.Vector3(pl.x, foot + Math.min(150, (pl.top - foot) / 2) - (dx * dx + dz * dz) / TWO_R, pl.z).project(camera); return { name: nodeTitle(pl.node), x: pl.x, z: pl.z, d: Math.round(Math.hypot(pl.x - state.pos.x, pl.z - state.pos.z)), foot: Math.round(foot), top: Math.round(pl.top), glow: Math.round(pl.mat.opacity * 100) / 100, screen: [Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000, q.z < 1] }; }).sort((a, b) => a.d - b.d), reefHomes: (r = 40) => world.fish.reefHomes(state.pos.x, state.pos.y, state.pos.z, r).map((h) => ({ ...h, d: Math.round(Math.hypot(h.x - state.pos.x, h.y - state.pos.y, h.z - state.pos.z) * 10) / 10, screen: h.fish.map((f) => { const q = new THREE.Vector3(f.x, f.y, f.z).project(camera); return [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1]; }) })).sort((a, b) => a.d - b.d), cleaners: () => world.fish.stations(state.pos.x, state.pos.y, state.pos.z, 80, simT).map((s) => ({ ...s, d: Math.round(Math.hypot(s.x - state.pos.x, s.y - state.pos.y, s.z - state.pos.z) * 10) / 10, screen: s.fish.map((f) => { const q = new THREE.Vector3(f.x, f.y, f.z).project(camera); return [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1]; }) })), myReach: () => myReach(), critterFollower: () => { const f = world.critters.follower; if (!f) return null; const q = new THREE.Vector3(f.x, f.y, f.z).project(camera); return { ...f, d: Math.round(Math.hypot(f.x - state.pos.x, f.z - state.pos.z) * 10) / 10, screen: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1] }; }, touchCritter: (key) => touchCritter(key), ponds: () => world.critters.ponds().map((b) => { const q = new THREE.Vector3(b.x, b.y, b.z).project(camera); return { ...b, d: Math.round(Math.hypot(b.x - state.pos.x, b.z - state.pos.z) * 10) / 10, screen: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1] }; }), broods: () => world.critters.broods().map((b) => { const q = new THREE.Vector3(b.x, b.y, b.z).project(camera); return { ...b, d: Math.round(Math.hypot(b.x - state.pos.x, b.z - state.pos.z) * 10) / 10, screen: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1] }; }), riverFish: (r = 400) => world.fish.riverFish(state.pos.x, state.pos.z, r, unixAt(simT)).map((f) => { const q = new THREE.Vector3(f.x, f.top, f.z).project(camera); return { ...f, screen: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1] }; }), shoalFollower: () => { const f = world.fish.follower; if (!f) return null; const q = new THREE.Vector3(f.x, f.y, f.z).project(camera); return { ...f, screen: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.z < 1] }; }, born: () => born, body: () => body(), finds: () => world.finds.all(), pickUp: (key) => pickUp(world.finds.all().find((f) => f.key === key)), wearIt: (k, on = true) => changeWorn(k, on), seesLey: () => seesLey(), triangles: creature.triangles, editor: () => editor, editing: () => editing, shrines: () => world.shrines.all(), doors: () => world.doors.all(), atlas: () => ({ ...found }), atlasMap: () => atlasView.state(), quests: () => ({ ways: { ...been.ways }, springs: { ...been.springs } }), waymarks: () => world.waymarks.all(), tide: () => { const l = world.frame.toLatLon(state.pos.x, state.pos.z), td = tideNow(realNow(), l.lat, l.lon); return { ...td, line: tideLine(td) }; }, interact: () => interact(), inland: () => world && { ...world.inland.stats, here: world.inland.wadingAt(state.pos.x, state.pos.z, state.pos.y) }, compass: () => { const c = compassNow(); return c && { kind: c.t.kind, i: c.t.i ?? null, km: Math.round(c.d / 100) / 10, arrow: arrow(c.rel) }; }, spells: () => Object.fromEntries(Object.entries(spells).map(([k, v]) => [k, v && v.id])), testSpell: (id) => castSpell({ key: "test", spell: id, x: state.pos.x, y: state.pos.y + 3, z: state.pos.z }), endSpells, ready: false, frames: 0, state, objects: { sea: sea.mesh }, world: () => world, detail, pickAt: (x, y) => pick(x, y)?.kind ?? null, viewAs: (handle) => lookAs(handle, false), cairns: () => cairns, maker: () => maker, artifacts: () => artifacts.map((a) => ({ uri: a.uri, handle: a.handle, note: a.note, own: a.own })), pickGlobe: (x, y) => { const r = canvas.getBoundingClientRect(), h = globe.pick(x - r.left, y - r.top, r.width, r.height); return h ? (h.cairn ? `cairn:${h.cairn.handle}` : `mutual:${h.mutual.handle}`) : null; }, flock: () => [...who.values()].map((w) => ({ handle: w.handle, kind: w.intent.kind, genes: w.intent.creature.genes })), sharing: () => ({ ...share, last: share.last && share.last.kind }), everywhere: () => everywhere.map((a) => ({ uri: a.uri, handle: a.handle, lat: a.lat, lon: a.lon })), reach: () => ({ n: reach.length, lit: lit.map((c) => c.kind), focus: focus && { kind: focus.kind, key: focus.key, d: Math.round(focus.d) }, prompt: shownPrompt }) };
if (film) {
  window.__dream.filmStart = () => { film.ms = performance.now(); film.base = Date.now() - film.ms; film.manual = true; };
  window.__dream.filmStep = (n = 1) => { if (n === 0) frame(); for (let k = 0; k < n; k++) { film.ms += 1000 / film.fps; frame(); } }; // 0: draw this moment again
}
setStatus("dreaming…");
// ---- Waking: born of land or sea (birth.js), and somewhere that fits ----
/** A newcomer is asked where they were born, before they wake. Closing the question is "on land". */
function chooseBirth() {
  return new Promise((resolve) => {
    let done = false;
    const pick = (b) => { if (done) return; done = true; maker.close(); resolve(b); };
    const choice = (b, title, words) => h("button", { class: `go born-${b}`, onclick: () => pick(b) }, h("b", {}, title), h("span", {}, words));
    maker.custom("birth", [
      h("h2", {}, "Where were you born?"),
      h("p", {}, "You're about to wake on the Earth, near one of its ley nodes."),
      h("div", { class: "births" },
        choice("land", "On land", "You run, and wake on land. Your swim sleeps until you wear a tidefin."),
        choice("sea", "In the sea", "You swim and dive, and wake in coastal water. Your run sleeps until you wear a mossfoot.")),
      h("p", { class: "small" }, "Tidefins lie on the seabed, mossfeet in meadows inland, and now and then the tide leaves one on a beach. Eat a moonseed to be born again."),
    ], { classes: ["birth"], onClose: () => pick("land") });
  });
}
/** Near a random ley node, where your birth belongs: land well inland, or coastal water (the Köppen map's land mask). */
async function wakePlace(tried = new Set()) {
  if (spawnFixed) return spawn;
  const nodes = network().nodes.filter((n) => Math.abs(n.lat) <= 80 && !tried.has(n)).map((n) => ({ n, k: spawnRand() })).sort((a, b) => a.k - b.k).map((o) => o.n);
  for (let i = 0; i < 48; i += 6) {
    const batch = nodes.slice(i, i + 6);
    await Promise.all(batch.map((n) => ensureKoppen(n.lat, n.lon, 1)));
    const p = spawnAround(born, batch, (la, lo) => koppenAt(la, lo) > 0, spawnRand);
    if (p) return p;
  }
  return spawn; // nothing found (offline tiles?): near a node, as before
}
/**
 * The last few hundred metres, on the terrain itself: a land-born creature on ground, a sea-born one in water. False if
 * there's none within 12 km (the land mask was wrong here).
 */
function settleWaking(w) {
  if (spawnFixed) return true;
  // Born in the sea, over the shelf if there's one near (a seabed in reach, and the shore), else any water.
  const open = (x, z) => !(w.seaIce?.cmAt(x, z) > 2); // not under the ice
  const tests = born === "land" ? [(hh) => hh >= 3] : [(hh, x, z) => hh <= -6 && hh >= -200 && open(x, z), (hh, x, z) => hh <= -6 && open(x, z)];
  for (const ok of tests) {
    if (ok(w.terrain.heightAt(0, 0), 0, 0)) return true;
    for (let r = 150; r <= 12000; r += 150) {
      for (let b = 0; b < 24; b++) {
        const a = (b / 24) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ok(w.terrain.heightAt(x, z), x, z)) { state.pos.x = x; state.pos.z = z; return true; }
      }
    }
  }
  return false;
}
(async () => {
  if (newcomer) {
    setStatus("");
    born = await chooseBirth();
    stats = bornStats(stats, born);
    keepCreature(0, false); // the first creature you meet is yours (until you choose another)
    swapBody(graph);
    logLine(born === "land" ? `${myName} was born on land.` : `${myName} was born in the sea.`, "creature");
  }
  setStatus("waking…");
  spawn = await wakePlace();
  window.__dream.spawn = spawn;
  regrow(spawn.lat, spawn.lon, boot);
})();
const wakeTries = new Set();
function boot(w) {
  swapWorld(w);
  state.pos.set(0, 0, 0);
  // The land mask is coarse: if the terrain here disagrees with your birth, try another node (twice, then wake anyway).
  if (!settleWaking(w) && spawn.node && wakeTries.size < 2) {
    wakeTries.add(spawn.node);
    wakePlace(wakeTries).then((p) => { spawn = p; window.__dream.spawn = p; regrow(p.lat, p.lon, boot); });
    return;
  }
  const ground = w.terrain.heightAt(state.pos.x, state.pos.z);
  // In the air over land (the opening shot cranes down onto you); afloat, born in the sea.
  const lake = w.inland.lakeAt(state.pos.x, state.pos.z), top = topOf(w, state.pos.x, state.pos.z);
  state.pos.y = born === "sea" && altParam === null && (ground < 0 || (lake && !bears(lake.ice))) ? top - FLOAT_M : top + (altParam !== null ? Math.max(5, Number(altParam)) : wings() > 0 ? 350 : 40);
  establishing(); // the opening shot: a crane down onto you
  setStatus(w.terrain.failed ? `${w.terrain.failed} elevation tiles didn't load; that ground is drawn at sea level` : "");
  // ?ride=N starts on highway N, halfway along (a shortcut for trying the ride).
  if (params.get("ride") !== null) {
    const line = lineAt(Math.abs(Number(params.get("ride")) | 0) % lineCount());
    boardRide({ line, t: 0.5, dir: 1 });
  }
  window.__dream.ready = true;
  requestAnimationFrame(frame);
}

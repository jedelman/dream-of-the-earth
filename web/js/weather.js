// The weather, as a pure function of place and the real clock, so every player
// sees the same sky. A tileable noise field rides on the prevailing winds; the
// latitude's circulation cell sets how much of it is cloud (wet doldrums, clear
// subtropical highs, cloudy storm tracks), and the strongest cells in the
// tropics tower into storms that rain. The sky shader computes exactly this;
// this copy is for tests and for anything in the game that wants to know.
import { makeWeather, sampleWrap2 } from "./skynoise.js";
import { windSign, cloudiness, WIND } from "./cloudfield.js";

export const WEATHER_SIZE = 256;
export const WEATHER_KM = [700, 130]; // the field repeats every 700 km, with detail every 130 km
export const CLOUD_BASE = 1500; // metres
export const KM_PER_DEG = 111.32;

let field = null;
/** The weather field (made once). */
export const weatherField = () => (field ??= makeWeather(WEATHER_SIZE));

/** Kilometres the air has moved with the wind by unix time (wrapped every 40,000 km). */
export const windKm = (unixSeconds) => ((WIND * unixSeconds) / 1000) % 40000;

// The weather wanders north and south as well (1-2; Jason: "Yes let it wander!"). Until then it only went east and west, so
// each latitude saw the same strip of the field for ever: London was soaked and Norfolk dry. Three slow swings, [km, days,
// where in it it starts], that never come round together: days, weeks, and a season's. The whole sky's together, by the
// clock alone, so nothing tears between one latitude and the next.
export const WANDER = [[260, 5.3, 0.13], [800, 19.7, 0.58], [1500, 88.1, 0.31]];
/** Kilometres the air has wandered north (or, below 0, south) by unix time. */
export const northKm = (unixSeconds) => WANDER.reduce((s, [km, days, at]) => s + km * Math.sin(2 * Math.PI * (((unixSeconds / 86400 / days) % 1) + at)), 0);

/** Where a place sits in the drifting air, in km. */
export function airKm(lat, lon, unixSeconds) {
  return [lon * KM_PER_DEG * Math.cos((lat * Math.PI) / 180) - windSign(lat) * windKm(unixSeconds), lat * KM_PER_DEG - northKm(unixSeconds)];
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Orography: air pushed up a windward slope cools into cloud and, on big slopes, rain;
// air sinking down the lee side clears; and downwind of a high barrier the air has
// already rained out, so a rain shadow stretches far beyond it. Along the prevailing
// wind: "lift" is how much the broad land rises into the wind (over 12 km, or the
// broad slope over 40 km, unless it's going downhill right here); "barrier" is how much
// higher the highest land 12-100 km upwind was.
export const UPWIND_M = [12000, 40000, 70000, 100000];
export const OROGRAPHY_M = 7650; // the terrain texture's range: 30 m steps in a byte
export function orographic(cover, storm, lift, barrier = 0) {
  let c = Math.min(1, cover + 0.5 * smoothstep(100, 1200, lift));
  c *= 1 - 0.85 * smoothstep(100, 1200, -lift);
  c *= 1 - 0.6 * smoothstep(600, 2000, barrier);
  const s = Math.min(1, storm + 0.7 * smoothstep(500, 1800, lift) * c) * (1 - smoothstep(600, 2000, barrier));
  return { cover: c, storm: s };
}

// Lenticular clouds: when stable, moist air flows over a mountain range it rises and
// falls in standing waves downwind, and where a wave crests a smooth lens of cloud
// forms and stays put while the wind blows through it. "crest" is the highest broad
// land from here to 40 km upwind, "low" the lowest of here and 70-100 km upwind, so a
// range standing 0.8-2 km above its plains raises them; "moist" (0..1, its own slow
// field on the wind) decides which days have them; storms and overcast hide them.
// The waves are fixed to the ground, every LENS_KM along the wind, a pile of plates
// above the summits: one lens LENS_UP[0] over the crest, a thinner one over it on big days.
export const LENS_KM = 16;
export const LENS_UP = [2200, 3300];
export const LENS_HALF = [380, 260]; // half-thickness of each plate at its fullest (m)
export const LENS_C = 0.7; // a lens fills the wave's top where cos(phase) > this: ~a quarter of each wave
export const LENS_FOOT = [0.46, 0.64]; // the sky shader's noise threshold that breaks the bands into lenses
export function lensStrength(crest, low, moist, cover, storm) {
  return smoothstep(800, 2000, crest - low) * smoothstep(0.42, 0.62, moist) * (1 - storm) * (1 - 0.8 * smoothstep(0.6, 0.9, cover));
}
/**
 * Lens density (0..1) at a height: `along` is km along the ground in the wind's
 * direction (the waves don't drift), `foot` (0..1) breaks the bands into separate lenses.
 */
export function lensAt(strength, crest, along, foot, alt) {
  if (strength < 0.01) return 0;
  const s = ((Math.cos((2 * Math.PI * along) / LENS_KM) - LENS_C) / (1 - LENS_C)) * foot * strength;
  if (s <= 0) return 0;
  const k1 = LENS_HALF[0] * s - Math.abs(alt - crest - LENS_UP[0]);
  const k2 = LENS_HALF[1] * s * smoothstep(0.5, 1, strength) - Math.abs(alt - crest - LENS_UP[1]);
  return smoothstep(0, 60, Math.max(k1, k2));
}

// Sea breezes: on a sunny day the land warms faster than the sea, the warm air rises,
// and cool sea air flows in under it. Where it meets the land's air, a few km to a few
// tens of km inland, the air is pushed up into a line of cumulus that creeps inland
// through the afternoon (the sea-breeze front); behind it the sea air is cool and clear,
// and over the coastal sea the air sinks and clears. At night the land cools first and a
// weaker land breeze runs out to sea, with a line of cloud just offshore before dawn.
// By local solar time and how high the sun gets at noon, so it's strongest in summer and
// in the tropics, faint in a high-latitude winter. "coast" is the signed distance to the
// shore in km (land +, sea -); BREEZE_FAR km is "far from any coast".
export const BREEZE_FAR = 64;
/** The sun's declination (degrees) on a unix time: a cosine through the year, good to ~1°. */
export const declination = (unixSeconds) => -23.44 * Math.cos((2 * Math.PI * (((unixSeconds / 86400) % 365.2422) + 10)) / 365.2422);
/**
 * The breeze over a place: { day (0..1, the sea breeze), front (km inland its line has
 * reached), night (0..1, the land breeze) }.
 */
export function seaBreeze(lat, lon, unixSeconds) {
  const hour = ((((unixSeconds / 3600 + lon / 15) % 24) + 24) % 24); // local solar time
  const noonSun = Math.cos(((lat - declination(unixSeconds)) * Math.PI) / 180); // sine of the noon sun's height
  const season = smoothstep(0.35, 0.85, noonSun);
  const day = season * smoothstep(9.5, 13, hour) * (1 - smoothstep(17.5, 20, hour));
  const night = 0.6 * season * (hour < 12 ? 1 - smoothstep(6, 9, hour) : smoothstep(21, 24, hour));
  return { day, front: 3 + 37 * smoothstep(10, 18, hour), night };
}
/**
 * What the breeze does to the cover at `coast` km from the shore: { add, mul, line }.
 * line (0..1) is how much of a convergence line sits here (it can grow storms in warm air).
 */
export function breezeCover(coast, b) {
  if (coast <= -BREEZE_FAR) return { add: 0, mul: 1, line: 0 };
  const line = coast > 0 ? b.day * Math.exp(-(((coast - b.front) / 7) ** 2)) : 0;
  const offshore = coast < 0 ? b.night * Math.exp(-(((coast + 12) / 6) ** 2)) : 0;
  let mul = 1;
  if (coast > 0) mul -= 0.55 * b.day * (1 - smoothstep(b.front - 9, b.front - 3, coast)); // the cool sea air behind the front
  else mul -= 0.5 * b.day * (1 - smoothstep(25, 45, -coast)); // sinking over the coastal sea
  return { add: 0.5 * line + 0.3 * offshore, mul, line };
}

// Valley winds (12-13, overnight; the docs' "Next": "monsoon winds reversing, lake breezes, valley winds"). On a
// sunny day the slopes warm before the air over the valleys does, so from late morning the air climbs them (the valley
// wind, up the valleys and up the slopes) and rises off the ridges and peaks: cumulus builds over them through the
// afternoon, a cap on each summit, and in warm air the biggest grow into a storm before evening, while the valleys
// between, where the air sinks to replace it, stay clear. After sunset the slopes cool first and the air drains back
// down (the mountain wind): the caps go, and the summits stand clear under the stars. "rise" is how far the land stands
// above its broad surroundings (the sky's terrain texture: height minus the ~15 km blur), so a range's ridges and peaks
// lift and its valleys sink; flat land, high or low, has none. By local solar time and the noon sun, like the breezes.
export const VALLEY_RISE = [150, 700]; // metres above the broad land: a ridge starts to cap, and caps fully
/**
 * The valley wind over a place: { day (0..1, the air climbing the slopes), grow (0..1, how far the afternoon's
 * cumulus have built), night (0..1, the air draining down) }.
 */
export function valleyWind(lat, lon, unixSeconds) {
  const hour = ((((unixSeconds / 3600 + lon / 15) % 24) + 24) % 24); // local solar time
  const season = smoothstep(0.35, 0.85, Math.cos(((lat - declination(unixSeconds)) * Math.PI) / 180));
  const day = season * smoothstep(9, 12, hour) * (1 - smoothstep(17, 19.5, hour));
  const night = season * (hour < 12 ? 1 - smoothstep(6, 9, hour) : smoothstep(19, 21.5, hour));
  return { day, grow: smoothstep(10.5, 15, hour), night };
}
/**
 * What the valley wind does to the cover where the land stands `rise` metres above its surroundings (negative in a
 * valley): { add, mul, cap } (cap, 0..1: how much of a summit's cumulus sits here, which can grow a storm in warm air).
 */
export function valleyCover(rise, v) {
  const cap = v.day * v.grow * smoothstep(VALLEY_RISE[0], VALLEY_RISE[1], rise);
  const sink = smoothstep(100, 500, -rise);
  return { add: 0.55 * cap, mul: 1 - 0.45 * v.day * sink - 0.35 * v.night * smoothstep(VALLEY_RISE[0], VALLEY_RISE[1], rise), cap };
}
/** Cover and storm with the valley wind where the land stands `rise` m above its surroundings; summer peaks in warm air storm. */
export function valleyed(cover, storm, lat, rise, v, cell = 1) {
  const k = valleyCover(rise, v);
  const c = Math.min(1, cover * k.mul + k.add);
  const warm = 1 - smoothstep(42, 56, Math.abs(lat));
  return [c, Math.min(1, storm * k.mul + 0.55 * k.cap * smoothstep(0.6, 0.92, c) * warm * cell)];
}
/** What the log says on a summer afternoon among peaks capped with cloud (i: a seed, for the wording). */
export function valleyLine(i = 0) {
  return [
    "The sun has warmed the slopes all day, and the air is climbing them: cumulus is building over the peaks.",
    "Warm air is running up the valleys and off the ridges. Every summit around wears a cap of cloud this afternoon.",
  ][Math.abs(i) % 2];
}

/**
 * Whether a big lake's breeze is blowing where you are: "day" (a summer afternoon on its shore or out over it, the lake
 * air flowing inland), "night" (out over the water, the land breeze blowing off the shore), or null. shore: km to the
 * nearest shore of the sea or a big lake; coast: km to the sea's alone (land +); b: seaBreeze(). Only where the lake is
 * the nearer water by a clear margin, so a sea coast's breeze isn't called a lake's.
 */
export function lakeBreezeHere(shore, coast, b, lat = 90) {
  if (lakeStorm(shore, coast, b, lat) > 0.5) return "storm";
  if (!(shore < coast - 2) || shore <= -BREEZE_FAR) return null;
  if (b.day > 0.6 && shore > -25 && shore < Math.min(25, b.front)) return "day";
  if (b.night > 0.35 && shore < -2 && shore > -25) return "night";
  return null;
}
// Night storms over big warm lakes (12-15, overnight; the 12-14 log's "Left open": "Lake Victoria's famous night storms
// over the water"). At night the land breezes blow off every shore of a big lake at once, so out over the middle they
// meet with nowhere to go but up, and where the water is warm (the tropics) that rising air grows thunderstorms, all
// night and into the small hours, while the shores stay clear. Only on a lake (the nearer water, as the breezes judge
// it), from LAKE_STORM_KM out, so a lake has to be some 15 km across or more to make one, and only in warm air.
export const LAKE_STORM_KM = [6, 16]; // km from the shore: the meeting starts, and is complete
export const LAKE_STORM_LAT = [16, 30]; // degrees from the equator: warm enough, and too cool
/** How strongly the night breezes meet over a big warm lake here (0..1). shore, coast, b as lakeBreezeHere. */
export function lakeStorm(shore, coast, b, lat) {
  if (!(shore < coast - 2) || !(shore < 0)) return 0;
  return Math.min(1, b.night / 0.6) * smoothstep(LAKE_STORM_KM[0], LAKE_STORM_KM[1], -shore) * (1 - smoothstep(LAKE_STORM_LAT[0], LAKE_STORM_LAT[1], Math.abs(lat)));
}
/** Cover and storm with a big lake's night storms (k: lakeStorm()), in cells, as the breezes' line. */
export function lakeStormed(cover, storm, k, cell = 1) {
  if (k <= 0) return [cover, storm];
  const c = Math.min(1, cover + 0.45 * k);
  return [c, Math.min(1, storm + 0.75 * k * smoothstep(0.5, 0.85, c) * cell)];
}

/** What the log says of a lake breeze (name: the lake's own, as "Lake Erie" or "Storsjön", if it has one; i: a seed, for the wording). */
export function lakeBreezeLine(kind, name, i = 0) {
  const lake = name || "the lake";
  if (kind === "storm")
    return [
      `The night breezes are blowing off every shore of ${lake} at once, and out here they meet over the warm water and rise: thunderstorms are building over the lake.`,
      `The shores are clear tonight, but out over ${lake} the land breezes have met, and the warm water is feeding them. Storms are growing over the lake.`,
    ][Math.abs(i) % 2];
  if (kind === "night")
    return [
      `The shores have cooled faster than the water tonight, and a land breeze is blowing out over ${lake}.`,
      `A night breeze is coming off the land and out across ${lake}, where the water still holds the day's warmth.`,
    ][Math.abs(i) % 2];
  return [
    `A lake breeze is blowing in off ${lake}: the sky over the water has cleared, and a line of cumulus is creeping inland.`,
    `The land has warmed faster than ${lake} today, and cool air is flowing in off the water. Clouds are building along its edge, inland.`,
  ][Math.abs(i) % 2];
}

// Monsoons: the rains follow the sun. The belt of rising, raining air sits under the high sun,
// about five weeks behind it (the land and sea take that long to warm), and over the continents
// it swings far from the equator: in a hemisphere's summer the rains reach to 24° over land (the
// Sahel, India, northern Australia, the Brazilian plateau) and in its winter they draw back to 6°,
// so the savannas get a wet season and a dry one. Over the open sea the belt stays where it was.
// "coast" is the signed distance to the shore in km (land +, sea -): the monsoon is over the land
// and the sea beside it, fading out by MONSOON_SEA km offshore.
export const MONSOON_LAG = 35 * 86400; // seconds the rains lag the sun
export const RAIN_EDGE = 12; // degrees: where the doldrums end with no monsoon
export const MONSOON_REACH = [6, 12]; // degrees the edge draws back in winter, and pushes out in summer
export const MONSOON_SEA = 40; // km offshore where the monsoon has faded out
/** How far through its summer a hemisphere's rains are: 1 at their height, -1 in the depth of the dry season. */
export const rainSeason = (lat, unixSeconds) => (declination(unixSeconds - MONSOON_LAG) / 23.44) * (lat < 0 ? -1 : 1);
/** The latitude (degrees from the equator) the rains reach at a place: RAIN_EDGE over the open sea. */
export function rainEdge(lat, unixSeconds, coast = -BREEZE_FAR) {
  const h = rainSeason(lat, unixSeconds), land = smoothstep(-MONSOON_SEA, 10, coast);
  return RAIN_EDGE + land * (h > 0 ? MONSOON_REACH[1] : MONSOON_REACH[0]) * h;
}
/**
 * The monsoon wind (0..1): how far the low wind has swung round to blow from the west. The trades blow
 * from the east all year over the open sea, but in the wet season the air is drawn in toward the heated
 * land from the equator's side, and the Earth's turning bends it round to a westerly (India's south-west
 * monsoon, West Africa's, northern Australia's north-west). So it blows where the rains are (inside
 * `edge`), over the land and the sea beside it, once the wet season is under way, and not on the equator
 * itself. Only from Africa to Australia (MONSOON_LON): the Americas' rains come in on the trades, from
 * the Atlantic and the Amazon, so the Andes keep their wet side to the east all year. The weather's
 * mountains (rain on the windward side, clear in the lee) take their wind from this.
 */
export const MONSOON_WIND = [0.15, 0.45]; // rainSeason: the wind starts to turn, and has turned
export const MONSOON_LON = [-25, -18, 160, 170]; // degrees east: none west of the first, all between the middle two, none east of the last
export function monsoonWind(lat, lon, unixSeconds, coast = -BREEZE_FAR) {
  const a = Math.abs(lat), l = ((((lon + 180) % 360) + 360) % 360) - 180;
  const h = rainSeason(lat, unixSeconds), edge = rainEdge(lat, unixSeconds, coast);
  return smoothstep(-MONSOON_SEA, 10, coast) * smoothstep(MONSOON_WIND[0], MONSOON_WIND[1], h) * smoothstep(3, 6, a) * (1 - smoothstep(edge - 1.5, edge + 1.5, a))
    * smoothstep(MONSOON_LON[0], MONSOON_LON[1], l) * (1 - smoothstep(MONSOON_LON[2], MONSOON_LON[3], l));
}
/** How much of the air holds a cumulus (as cloudiness()), with the rains reaching to `edge` degrees. */
export function beltCloud(lat, edge = RAIN_EDGE) {
  const a = Math.abs(lat);
  return a >= 35 ? cloudiness(lat) : 0.55 - 0.37 * smoothstep(edge - 1.5, edge + 1.5, a);
}
/**
 * The season at a place that has a wet and a dry one: { kind: "wet" | "dry", toward: "north" | "south", west }
 * (where the rains have gone, or come from; west: the monsoon wind is blowing from the west, which needs `lon`), or null where the year's rains don't change (the open sea,
 * the equator, the deserts and everywhere poleward).
 */
export function seasonAt(lat, unixSeconds, coast, lon = null) {
  const land = smoothstep(-MONSOON_SEA, 10, coast);
  const lo = beltCloud(lat, RAIN_EDGE - land * MONSOON_REACH[0]), hi = beltCloud(lat, RAIN_EDGE + land * MONSOON_REACH[1]);
  if (hi - lo < 0.15) return null;
  const wet = beltCloud(lat, rainEdge(lat, unixSeconds, coast)) > (lo + hi) / 2, north = lat >= 0;
  return { kind: wet ? "wet" : "dry", toward: wet === north ? "north" : "south", west: wet && lon !== null && monsoonWind(lat, lon, unixSeconds, coast) > 0.5 };
}
/** What the log says of the season, on arriving somewhere that has one. */
export function seasonLine(s) {
  return s.kind === "wet"
    ? `It's the wet season here: the rains have followed the sun ${s.toward}, and the monsoon is over this land.${s.west ? " The wind has swung round with it, and blows from the west." : ""}`
    : `It's the dry season here: the rains have gone ${s.toward} with the sun. They'll be back when it returns.`;
}

/** Cover and storm with the breeze at `coast` km from the shore; in warm air the line grows storms, in cells. */
export function breezed(cover, storm, lat, coast, b, cell = 1) {
  const k = breezeCover(coast, b);
  const c = Math.min(1, cover * k.mul + k.add);
  const warm = 1 - smoothstep(28, 40, Math.abs(lat));
  return [c, Math.min(1, storm * k.mul + 0.6 * k.line * smoothstep(0.55, 0.9, c) * warm * cell)];
}

/**
 * The weather over a place: { n, cover (0..1), storm (0..1), base (m), top (m) }, and
 * with `broad`, the lenticulars: lens (strength 0..1) and crest (m), and west (0..1, the monsoon wind).
 * broad(lat, lon), if given, is the broad (~15 km smoothed) land height there in metres;
 * coast(lat, lon), if given too, the signed distance to the shore in km (land +, sea -), for the breezes and the monsoon;
 * height(lat, lon), if given too, the land's own height there in metres (unblurred), for the valley winds;
 * lakeShore(lat, lon), if given too, the signed distance to the nearest shore of the sea or a big lake, for the breezes alone.
 */
export function weatherAt(lat, lon, unixSeconds, broad = null, coast = null, height = null, lakeShore = null) {
  const [qx, qz] = airKm(lat, lon, unixSeconds);
  const f = weatherField();
  const n = 0.65 * sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[0], qz / WEATHER_KM[0]) + 0.35 * sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[1] + 0.37, qz / WEATHER_KM[1] + 0.37);
  const shore = broad && coast ? coast(lat, lon) : -BREEZE_FAR;
  const edge = rainEdge(lat, unixSeconds, shore), c = beltCloud(lat, edge); // the monsoon: the rains follow the sun
  let cover = smoothstep(1 - c - 0.1, 1 - c + 0.3, n);
  const tropic = 1 - smoothstep(edge, edge + 13, Math.abs(lat));
  // Storms come in cells ~10 km across within the stormy patches.
  const cell = smoothstep(0.45, 0.75, sampleWrap2(f, WEATHER_SIZE, qx / 37 + 0.71, qz / 37 + 0.71));
  let storm = (smoothstep(0.7, 0.88, n) * tropic * 0.9 + smoothstep(0.8, 0.95, n) * (1 - tropic) * 0.5) * cell;
  if (!broad) return { n, cover, storm, base: CLOUD_BASE, top: CLOUD_BASE + 1200 + 2800 * cover + 6000 * storm };
  if (coast) {
    const ls = lakeShore ? lakeShore(lat, lon) : shore, b = seaBreeze(lat, lon, unixSeconds);
    [cover, storm] = breezed(cover, storm, lat, ls, b, cell);
    [cover, storm] = lakeStormed(cover, storm, lakeStorm(ls, shore, b, lat), cell);
  }
  const here = Math.max(0, broad(lat, lon));
  if (height) [cover, storm] = valleyed(cover, storm, lat, Math.max(0, height(lat, lon)) - here, valleyWind(lat, lon, unixSeconds), cell);
  const base = CLOUD_BASE + here; // the base rides the broad land; peaks poke up into it
  const moist = sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[0] + 0.19, qz / WEATHER_KM[0] + 0.53);
  // The mountains, in a wind blowing toward the east (+1) or the west (-1).
  const inWind = (sign) => {
    const up = UPWIND_M.map((m) => Math.max(0, broad(lat, lon - (sign * m) / (KM_PER_DEG * 1000 * Math.cos((lat * Math.PI) / 180)))));
    const local = here - up[0];
    const o = orographic(cover, storm, local < 0 ? local : Math.max(local, 0.6 * (here - up[1])), Math.max(...up) - here);
    const crest = Math.max(here, up[0], up[1]);
    return { cover: o.cover, storm: o.storm, crest, lens: lensStrength(crest, Math.min(here, up[2], up[3]), moist, o.cover, o.storm) };
  };
  // The prevailing wind, or the monsoon's westerly, or while it turns a mix of both.
  const m = coast ? monsoonWind(lat, lon, unixSeconds, shore) : 0;
  let o = m > 0.99 ? inWind(1) : inWind(windSign(lat));
  if (m > 0.01 && m <= 0.99) {
    const w = inWind(1);
    for (const k in o) o[k] += (w[k] - o[k]) * m;
  }
  return { n, cover: o.cover, storm: o.storm, base, top: base + 1200 + 2800 * o.cover + 6000 * o.storm, lens: o.lens, crest: o.crest, west: m };
}

// Lake breezes (12-14, overnight; the docs' "Next": "monsoon winds reversing, lake breezes, valley winds"). A big lake
// does to the land round it what the sea does: on a summer afternoon the land warms faster than the water, so cool air
// flows in off the lake, the air over it sinks and clears, and a line of cumulus creeps inland where the lake air meets
// the land's; at night the land cools first and a land breeze blows out over the water. (The Great Lakes' shores are
// clear on summer afternoons while cumulus builds inland; Lake Victoria's nights are stormy over the water.) So the
// breezes read a second shore distance, which counts lakes of LAKE_BREEZE_KM2 or more as water; the monsoon still reads
// the sea's (a lake doesn't move the rains).
export const LAKE_BREEZE_KM2 = 100;
/**
 * The terrain the sky shader reads: size² texels over a square `span` metres wide
 * from (x0, z0) in a world frame, four bytes each: height and broad (blurred ~15 km)
 * height, in 30 m steps; the signed distance to the sea's shore (land +, sea -) in half-km
 * steps around 128 (so ±BREEZE_FAR km); and the same to the nearest shore of the sea or a big lake
 * (lakeAt(x, z): whether a lake that breathes a breeze covers that point; with none, the sea's).
 * Returns { data, min, max } (broad heights, metres).
 */
export function makeOrography(heightAt, x0, z0, span, size = 128, lakeAt = null) {
  const h = new Float32Array(size * size), cell = span / (size - 1);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = Math.max(0, heightAt(x0 + i * cell, z0 + j * cell));
  let wet = null; // the heights with the big lakes sunk to the sea's, for the breezes' shore
  if (lakeAt)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++)
        if (h[j * size + i] > 0 && lakeAt(x0 + i * cell, z0 + j * cell)) (wet ??= Float32Array.from(h))[j * size + i] = 0;
  const R = Math.max(1, Math.round(7500 / cell)); // blur radius: ±7.5 km
  const tmp = new Float32Array(size * size), broadH = new Float32Array(size * size);
  const blur = (src, dst, dx, dy) => {
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        let sum = 0, n = 0;
        for (let k = -R; k <= R; k++) {
          const ii = i + k * dx, jj = j + k * dy;
          if (ii >= 0 && jj >= 0 && ii < size && jj < size) { sum += src[jj * size + ii]; n++; }
        }
        dst[j * size + i] = sum / n;
      }
  };
  blur(h, tmp, 1, 0);
  blur(tmp, broadH, 0, 1);
  const coast = coastKm(h, size, cell / 1000), shore = wet ? coastKm(wet, size, cell / 1000) : coast;
  const data = new Uint8Array(size * size * 4);
  let min = Infinity, max = 0;
  for (let k = 0; k < size * size; k++) {
    data[k * 4] = Math.min(255, Math.round(h[k] / 30));
    data[k * 4 + 1] = Math.min(255, Math.round(broadH[k] / 30));
    data[k * 4 + 2] = Math.max(0, Math.min(255, Math.round(128 + 2 * coast[k])));
    data[k * 4 + 3] = Math.max(0, Math.min(255, Math.round(128 + 2 * shore[k])));
    min = Math.min(min, broadH[k]); max = Math.max(max, broadH[k]);
  }
  return { data, min, max };
}

/**
 * Signed distance to the shore (km, land +, sea -, within ±BREEZE_FAR) for each cell of a
 * size² height grid (land where the height is above 0), by a two-pass chamfer transform
 * (steps of 1 and √2 cells, good to a few per cent). With no sea in the grid, all land is far.
 */
export function coastKm(h, size, cellKm) {
  const dist = (isFrom) => {
    const d = new Float32Array(size * size);
    for (let k = 0; k < d.length; k++) d[k] = isFrom(k) ? 0 : 1e9;
    const R2 = Math.SQRT2;
    const relax = (k, i, j, di, dj, w) => {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= size || jj >= size) return;
      const v = d[jj * size + ii] + w;
      if (v < d[k]) d[k] = v;
    };
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i;
        relax(k, i, j, -1, 0, 1); relax(k, i, j, 0, -1, 1); relax(k, i, j, -1, -1, R2); relax(k, i, j, 1, -1, R2);
      }
    for (let j = size - 1; j >= 0; j--)
      for (let i = size - 1; i >= 0; i--) {
        const k = j * size + i;
        relax(k, i, j, 1, 0, 1); relax(k, i, j, 0, 1, 1); relax(k, i, j, 1, 1, R2); relax(k, i, j, -1, 1, R2);
      }
    return d;
  };
  const toSea = dist((k) => !(h[k] > 0)), toLand = dist((k) => h[k] > 0);
  const out = new Float32Array(size * size);
  for (let k = 0; k < out.length; k++) {
    const v = h[k] > 0 ? (toSea[k] - 0.5) * cellKm : -(toLand[k] - 0.5) * cellKm;
    out[k] = Math.max(-BREEZE_FAR, Math.min(BREEZE_FAR, v));
  }
  return out;
}

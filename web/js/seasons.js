// The land's own seasons (12-28). Jason, asked whether the land should change with the real date (snow, bare oaks, gold
// savannas): "Yes to seasons". Pure, so Node can test it.
//
// No new data: a Köppen class is itself a statement about temperature (its warmest and coldest months), so the class,
// the latitude, the height above the surroundings and the date give the usual temperature of any place on any day.
// From that come snow, bare and turning trees, and spring green; from the monsoon's rain belt (weather.js) and the
// Mediterranean's dry summer, gold grass. The same for everyone, and the same every year: this is the climate, not the
// weather.
import { rainEdge, beltCloud } from "./weather.js";
import { KOPPEN } from "./biome.js";

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Köppen number -> the usual warmest and coldest month (°C). The classes' definitions bound these (C: coldest between 0
// and 18; D: colder than that; a, b, c, d: how warm the summer is, or how bitter the winter); within the bounds they're
// round numbers chosen for the game.
export const WARMTH = {
  1: [27, 25], 2: [28, 25], 3: [29, 23], 4: [34, 14], 5: [25, -5], 6: [31, 13], 7: [23, -3],
  8: [26, 8], 9: [20, 8], 10: [14, 3], 11: [28, 10], 12: [19, 10], 13: [13, 4], 14: [26, 6], 15: [18, 4], 16: [13, 1],
  17: [25, -4], 18: [20, -6], 19: [14, -14], 20: [14, -40], 21: [25, -8], 22: [20, -14], 23: [15, -24], 24: [16, -42],
  25: [24, -4], 26: [20, -8], 27: [15, -18], 28: [16, -42], 29: [6, -20], 30: [-12, -45],
};
// Where winters are dry, the cold brings less snow.
export const SNOWFALL = { 4: 0, 5: 0.45, 6: 0.3, 7: 0.75, 21: 0.75, 22: 0.85, 23: 0.9, 24: 0.9 };
const DAY = 86400, YEAR = 365.2425;

/** The turn of the year at a latitude: 1 at midsummer's warmth (about 20 July in the north), -1 in the depth of winter. */
export function yearTurn(lat, unix, lagDays = 0) {
  const day = (unix / DAY - 10957 - lagDays) % YEAR; // days since the start of 2000
  return Math.cos((2 * Math.PI * (day - 200)) / YEAR) * (lat < 0 ? -1 : 1);
}
/** The usual temperature (°C) at a place on a day: its class, how far it stands above its surroundings (m), its height (for places with no class). */
export function usualTemp(k, lat, unix, reliefM = 0, heightM = 0, lagDays = 0) {
  const a = Math.abs(lat);
  let w = WARMTH[k];
  if (!w) { const m = 27 - 0.009 * lat * lat, s = Math.min(9, a * 0.15); w = [m + s, m - s]; reliefM = Math.max(0, heightM); } // a small island, a coast's edge
  let [hot, cold] = w;
  // The warm wet class reaches from Florida to New Jersey: its winters are colder poleward.
  if (k === 14 || k === 11) cold = Math.min(15, Math.max(0, cold + (36 - a) * 1.1));
  cold = hot - (hot - cold) * smoothstep(8, 30, a); // near the equator there's no winter to speak of
  return (hot + cold) / 2 + ((hot - cold) / 2) * yearTurn(lat, unix, lagDays) - (6.5 * Math.max(0, reliefM)) / 1000;
}

const RAINY = new Set([2, 3, 6, 11, 12]); // where the year's rains come and go with the sun
const DRY_SUMMER = new Set([8, 9, 10, 17, 18]);

/**
 * How the land lies at a place on a day: { t (°C), snow (0..1, how much of the ground it covers), bare (0..1, the share
 * of its oaks without leaves), turn (0..1, the share turning), fresh (0..1, spring green), brown (0..1, winter grass),
 * dry (0..1, gold grass; null where the grass doesn't follow the rains) }.
 */
export function landSeason(k, lat, unix, reliefM = 0, heightM = 0) {
  const t = usualTemp(k, lat, unix, reliefM, heightM), a = Math.abs(lat);
  const late = usualTemp(k, lat, unix, reliefM, heightM, 14); // snow lies on after the cold, and leaves keep behind the warmth
  const falling = yearTurn(lat, unix - 5 * DAY) > yearTurn(lat, unix + 5 * DAY);
  const snow = k === 30 ? 1 : smoothstep(1.5, -3.5, (t + late) / 2) * (SNOWFALL[k] ?? 1);
  const bare = smoothstep(10, 6, falling ? t : late);
  const turn = falling ? smoothstep(15, 10, t) : 0;
  const fresh = falling ? 0 : smoothstep(6, 9, late) * (1 - smoothstep(13, 17, late));
  let dry = null;
  if (RAINY.has(k) && a > 4 && a < 32) { // the grass follows the rains by a few weeks
    const b = Math.sign(lat || 1) * Math.min(a, 19); // the belt goes no further than about 24 degrees; the rains past it come with it
    dry = 0;
    for (const lag of [8, 26, 44]) dry += (1 - Math.min(1, Math.max(0, (beltCloud(b, rainEdge(b, unix - lag * DAY, 64)) - 0.18) / 0.37))) / 3;
  } else if (DRY_SUMMER.has(k)) dry = smoothstep(-0.35, 0.35, yearTurn(lat, unix, 42));
  return { t, snow, bare, turn, fresh, brown: smoothstep(9, 3, late), dry };
}

// ---- Colours (linear steps between display hexes; the callers turn them into three.js colours) ----
export const SNOW = 0xf4f2ff;
/** Snow is brighter than anything else here, and the dream's own light is violet: this much more of red, green and blue brings it back to white. */
export const SNOW_GLOW = [1.42, 1.4, 1.16];
/** How much of a biome's trees are oaks that drop their leaves. Mediterranean oaks are evergreen. */
export const SHEDS = { oceanic: 0.65, continental: 0.45, highland: 0.3, subtropical: 0.3 };
const GRASSY = { savanna: 1, steppe: 0.8, coldsteppe: 0.7, mediterranean: 0.9, highland: 0.55, oceanic: 0.5, continental: 0.4, subtropical: 0.4 };
/**
 * What the season lays over a biome's own ground: [[hex, amount], ...], in order. n: the facet's own number (0..1), so
 * snow goes and comes in patches. bareRock: a steep face, which holds less.
 */
export function groundCoats(biome, s, n = 0.5, bareRock = false) {
  const out = [], grass = bareRock ? 0 : GRASSY[biome] ?? 0, shed = bareRock ? 0 : SHEDS[biome] ?? 0;
  if (s.dry !== null && grass) {
    if (biome === "savanna") out.push([0x74c04e, 0.75 * (1 - s.dry)], [0xe2b04c, 0.45 * s.dry]);
    else if (biome === "mediterranean") out.push([0xe4b85a, 0.8 * s.dry]);
    else out.push([0xdcb25e, 0.55 * grass * s.dry]);
  }
  if (shed) out.push([0xd9803a, 0.75 * shed * s.turn * (1 - s.bare)], [0xb294a0, 0.75 * shed * s.bare]);
  if (grass) out.push([0xb8a274, 0.6 * grass * s.brown], [0xa4ec54, 0.6 * grass * s.fresh]);
  if (biome === "tundra" && !bareRock) out.push([0xb8705e, 0.4 * s.turn * (1 - s.snow)]);
  // Snow: each facet has its own moment, so it lies in patches at the edges of winter and up a mountain.
  if (biome !== "ice" && s.snow > 0) out.push([SNOW, (bareRock ? 0.75 : 0.96) * smoothstep(n * 0.8 - 0.1, n * 0.8 + 0.2, s.snow)]);
  return out.filter(([, k]) => k > 0.004);
}

/**
 * What the season does to one plant: { gone (not drawn: grass under snow), bare (an oak with no leaves), coats: as
 * groundCoats' }. u, v: the plant's own numbers (0..1), so a wood turns tree by tree.
 */
export function plantSeason(species, biome, s, u, v) {
  const coats = [], sheds = species === "quercus" && !!SHEDS[biome];
  if (species === "grass" || species === "moss") {
    if (u < s.snow * 0.92) return { gone: true, bare: false, coats };
    if (species === "grass") {
      if (s.dry !== null) coats.push(biome === "savanna" || biome === "mediterranean" ? [0x86cc52, 0.6 * (1 - s.dry)] : [0x86cc52, 0], [0xf0c05a, 0.8 * s.dry]);
      coats.push([0xc8ac78, 0.7 * s.brown], [0xa8ee62, 0.4 * s.fresh]);
    }
  }
  if (sheds && u < s.bare) return { gone: false, bare: true, coats: s.snow > 0 ? [[SNOW, 0.45 * s.snow]] : [] };
  if (sheds && v < s.turn) coats.push([[0xe8a020, 0xd8581c, 0xb8302c, 0xe0c030][Math.floor(u * 3.999)], 0.85]); // gold, orange, red, yellow
  if (sheds || species === "shrub") coats.push([0xa6e85a, 0.45 * s.fresh]);
  if (species === "shrub" && s.brown > 0) coats.push([0x9a6a5a, 0.6 * s.brown]);
  if (species === "vachellia" && s.dry) coats.push([0xa8944a, 0.45 * s.dry]);
  if (s.snow > 0) coats.push([SNOW, (species === "picea" || species === "sequoiadendron" ? 0.5 : species === "cupressus" ? 0.4 : 0.8) * s.snow]);
  return { gone: false, bare: false, coats: coats.filter(([, k]) => k > 0.004) };
}
/** Whether it's warm enough for butterflies (0..1), fireflies and frogs. */
export const stirring = (t) => ({ butterflies: smoothstep(7, 14, t), fireflies: t > 13, frogs: t > 4 });

/** Which season the log should name, or null where nothing on the land shows it. */
export function landKind(biome, s) {
  if (biome === "ice") return null;
  if (s.snow > 0.6) return "snow";
  if (s.snow > 0.12) return "patches";
  const sheds = !!SHEDS[biome];
  if (sheds && s.bare > 0.6) return "bare";
  if (sheds && s.turn > 0.35) return "turning";
  if (sheds && s.fresh > 0.4) return "spring";
  if (biome === "mediterranean" && s.dry !== null) return s.dry > 0.6 ? "gold" : s.dry < 0.2 && s.t < 14 ? "green" : null;
  if (biome === "savanna" && s.dry !== null) return s.dry > 0.7 ? "straw" : s.dry < 0.25 ? "lush" : null;
  return null;
}
const LINES = {
  snow: ["Snow lies over the land here, deep and quiet.", "The ground is white here as far as you can see, and the grass is asleep under it."],
  patches: ["There's snow in patches here, white on the high ground and gone from the low.", "Snow lies here and there. The year is turning."],
  bare: ["The oaks are bare here. You can see right through the woods.", "Winter woods: the oaks' leaves are down, and every branch shows against the sky."],
  turning: ["It's autumn here. The oaks are turning, gold and red, each in its own time.", "The leaves are turning. In a few weeks these oaks will be bare."],
  spring: ["It's spring here. The new leaves are out, that bright green they only have when they're new.", "Everything's in new leaf. It was bare a month ago."],
  gold: ["The hills are gold here. It's the dry summer: the grass is asleep till the rains.", "Dry summer, gold hills, dark oaks standing in them."],
  green: ["The hills are green here. This country does its growing in winter, when the rain comes.", "It's the green half of the year here: winter rain, new grass."],
  straw: ["The savanna has gone to straw. The grass is waiting for the rains.", "Dry grass, gold to the horizon. The rains are long gone."],
  lush: ["The savanna is green: the rains have come, and the grass is up.", "The rains have been here. Everything that was straw is green."],
};
export const landLine = (kind, h = 0) => LINES[kind][Math.abs(h) % LINES[kind].length];

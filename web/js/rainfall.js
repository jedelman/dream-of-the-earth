// Rain that falls near you, and the bow it makes (1-1, overnight). The sky has had shafts under its storms since 11-08, but
// none of it ever fell on you; the night snow came (12-31), rain was what was left. Pure, so Node can test it.
//
// No new data: the clouds are the sky's own (weather.js), a shower field rides the same wind, and the seasons' usual
// temperature says rain or snow. So it rains under the clouds you can see, the same for everyone, and the shafts you see
// far off (skyshader.js reads the same field) are the rain you'd walk into.
//
// The bow is geometry too. Light goes into a round drop, bounces once inside and comes out again, and never comes back
// further than about 42 degrees from straight back; it piles up there, red a little further out than violet because water
// bends violet more. Two bounces make the second bow, fainter, further out, its colours the other way round.
import { weatherField, WEATHER_SIZE, airKm } from "./weather.js";
import { sampleWrap2 } from "./skynoise.js";
import { yearTurn } from "./seasons.js";
import { phaseLight, moonWay } from "./moonlight.js";

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DEG = Math.PI / 180;

// ---- How hard it rains ----
export const SHOWER = { km: 41, off: [0.17, 0.59], from: 0.54, to: 0.7 }; // the showers' own field: how wide it repeats, and where in it they start and are full
export const WET_CLOUD = [0.55, 0.9], WET_STORM = [0.2, 0.6]; // the cover, and the storm, where rain starts and is full
// In dry country much of it dries up on the way down.
const DAMP = { 4: 0.2, 5: 0.35, 6: 0.55, 7: 0.6 }, DRY_SUMMER = new Set([8, 9, 10, 17, 18]);

/** How much of the cloud's rain reaches the ground (0..1) in a Köppen class on a day. */
export const dampness = (k, lat, unix) => (DAMP[k] ?? 1) * (DRY_SUMMER.has(k) ? 1 - 0.75 * smoothstep(-0.1, 0.6, yearTurn(lat, unix)) : 1);
/** The shower over a place (0..1), before asking whether there's cloud for it. */
export function showerAt(lat, lon, unix) {
  const [x, z] = airKm(lat, lon, unix);
  return smoothstep(SHOWER.from, SHOWER.to, sampleWrap2(weatherField(), WEATHER_SIZE, x / SHOWER.km + SHOWER.off[0], z / SHOWER.km + SHOWER.off[1]));
}
/** How hard it's raining (0..1): t, the usual temperature (°C; colder than about freezing it snows instead); damp: dampness(). */
export function raining(t, cover, storm = 0, shower = 1, damp = 1) {
  const warm = 1 - smoothstep(1.5, -0.5, t);
  return Math.min(1, warm * damp * Math.max(0.85 * smoothstep(WET_CLOUD[0], WET_CLOUD[1], cover) * shower, smoothstep(WET_STORM[0], WET_STORM[1], storm)));
}
/** How much of the distance the rain takes (0..1). Rain hides less than snow. */
export const rainVeil = (amount) => 0.9 * Math.min(1, Math.max(0, amount)) ** 0.7;

// ---- Getting wet ----
export const SOAK_S = 14, DRY_S = 70, WET_STILL_S = 3.5, SHAKE_S = 0.9;
export const newWet = () => ({ k: 0, still: 0 });
/**
 * One step of the rain on your creature. s: { k (0..1, how wet), still }; o: { amount, speed (m/s), grounded, swimming, dt }.
 * Soaked, it stands a moment and then shakes itself, nose to tail. Returns { ...s, event: "shake" | null }.
 */
export function wetStep(s, o) {
  if (o.swimming) return { k: 0, still: 0, event: null }; // in the water already: nobody minds the rain
  const still = o.grounded && o.speed < 0.5 ? s.still + o.dt : 0;
  const k = Math.min(1, Math.max(0, s.k + (o.amount > 0.03 ? (o.dt * (0.35 + 0.65 * o.amount)) / SOAK_S : -o.dt / DRY_S)));
  if (k > 0.75 && still > WET_STILL_S) return { k: 0.1, still: 0, event: "shake" };
  return { k, still, event: null };
}
/** How far over it's rolled (radians), `age` seconds into a shake: quick, both ways, dying away. */
export const shakeRoll = (age) => (age >= 0 && age < SHAKE_S ? 0.38 * Math.sin(age * 42) * Math.sin((Math.PI * age) / SHAKE_S) : 0);

// ---- The bow ----
/** How far from straight back (degrees) light of refractive index n gathers after `bounces` inside a drop (Descartes' ray). */
export function bowAngle(n, bounces = 1) {
  const c = Math.sqrt((n * n - 1) / (bounces * (bounces + 2))), i = Math.acos(c), r = Math.asin(Math.sin(i) / n);
  const turned = (2 * (i - r) + bounces * (Math.PI - 2 * r)) / DEG; // how far the light has been turned
  return Math.abs(180 - (turned % 360));
}
export const WATER = { red: 1.3314, violet: 1.3435 }; // water's index for red and violet light
export const BOW = { red: bowAngle(WATER.red), violet: bowAngle(WATER.violet), red2: bowAngle(WATER.red, 2), violet2: bowAngle(WATER.violet, 2) };

/**
 * The bow now: { by ("sun", "moon" or null), k (0..1), second (0..1), top (degrees: how high the top of it stands) }.
 * sunAlt: degrees; moonY: the sine of the Moon's altitude; lit: how much of its disc is lit; cover: the cloud where
 * the light comes through; drops: how hard it's raining on the other side of you from it (0..1).
 */
export function bowAt({ sunAlt, moonY = -1, lit = 0, cover, drops }) {
  const sun = sunAlt > -1, alt = sun ? sunAlt : Math.asin(Math.max(-1, Math.min(1, moonY))) / DEG;
  const light = sun ? smoothstep(-1, 3, alt) : 0.6 * smoothstep(-6, -11, sunAlt) * smoothstep(1, 6, alt) * smoothstep(0.35, 0.8, phaseLight(lit));
  const k = light * (1 - smoothstep(36, 41, alt)) * (1 - smoothstep(0.45, 0.8, cover)) * smoothstep(0.03, 0.3, drops);
  if (k < 0.01) return { by: null, k: 0, second: 0, top: 0 };
  return { by: sun ? "sun" : "moon", k, second: sun ? k : 0, top: BOW.red - alt };
}

// ---- Words ----
/** Said once a stretch of country as it begins, or as you come into it. i varies the words; atSea: out on the open sea. */
export function rainLine(amount, i = 0, atSea = false) {
  const k = Math.abs(Math.round(i)) % 2;
  if (atSea) return amount > 0.25 ? ["Rain on the sea: a hiss all round, and the far waves gone grey.", "It's raining, and the sea is all rings."][k] : "A little rain is falling on the sea.";
  if (amount > 0.6) return ["It's pouring. The hills have gone grey, and then gone.", "Rain is coming down hard, drumming on everything there is."][k];
  if (amount > 0.25) return ["It's raining. Somewhere a frog is delighted.", "Rain is falling, steady and soft."][k];
  return ["A little rain is falling.", "A few drops, and then a few more."][k];
}
export const shakeDryLine = (who, still) => `${who} shakes, nose to tail, and drops fly everywhere.${still ? " It's still raining." : ""}`;
/** dir: toward the light (unit vector, y up). */
export function bowLine({ by, top, dir, who }) {
  const way = moonWay({ x: -dir.x, z: -dir.z }), up = Math.max(1, Math.round(top));
  if (by === "moon") return `A moonbow, pale in the ${way}: the Moon is behind you, and the rain over there sends its light back. Few ever see one. (Tap the open sky to look.)`;
  return `A rainbow in the ${way}, its top ${up}° up: the Sun is behind you, and every drop over there sends a little of its light back to ${who}. Anyone standing elsewhere sees a bow of their own. (Tap the open sky to look.)`;
}

// The bow, for the sky shader: over the finished picture, land and all, since the drops are between. Colours in display values.
const f = (x) => x.toFixed(2);
export const BOW_GLSL = /* glsl */ `
  uniform vec3 uBowDir; // toward the light: the bow is round the point straight across from it
  uniform vec4 uBowK;   // how strong the bow is, the second bow, how much colour (the Moon's: little), how much light there is to add to
  vec3 bowHue(float h) { // 0 red .. 1 violet
    vec3 c = clamp(vec3(abs(h * 4.6 - 3.0) - 1.0, 2.0 - abs(h * 4.6 - 2.0), 2.0 - abs(h * 4.6 - 4.0)), 0.0, 1.0);
    return mix(vec3(0.85, 0.88, 1.0), c, uBowK.z);
  }
  vec3 bowed(vec3 c, vec3 d, float dist) {
    if (uBowK.x <= 0.003) return c;
    float cs = -dot(d, uBowDir);
    if (cs < 0.54) return c;
    float a = degrees(acos(min(cs, 1.0)));
    float k = uBowK.x * (1.0 - exp(-dist / 900.0)); // the more rain between, the brighter
    float w1 = ${f(BOW.red - BOW.violet)}, h1 = (${f(BOW.red)} - a) / w1;
    float w2 = ${f(BOW.violet2 - BOW.red2)}, h2 = (a - ${f(BOW.red2)}) / w2;
    c *= 1.0 - 0.10 * k * smoothstep(${f(BOW.red)}, ${f(BOW.red + 1)}, a) * (1.0 - smoothstep(${f(BOW.red2 - 1)}, ${f(BOW.red2)}, a)); // Alexander's dark band
    vec3 add = vec3(0.10, 0.10, 0.11) * (1.0 - smoothstep(${f(BOW.violet - 1.5)}, ${f(BOW.violet)}, a)) * (0.45 + 0.55 * smoothstep(20.0, 41.0, a)); // brighter inside
    add += 0.52 * bowHue(clamp(h1, 0.0, 1.0)) * smoothstep(-0.22, 0.12, h1) * (1.0 - smoothstep(0.85, 1.35, h1));
    add += 0.20 * uBowK.y / max(uBowK.x, 0.01) * bowHue(clamp(h2, 0.0, 1.0)) * smoothstep(-0.2, 0.12, h2) * (1.0 - smoothstep(0.85, 1.3, h2));
    add *= k * uBowK.w;
    return c + add * (1.0 - 0.55 * c);
  }
`;

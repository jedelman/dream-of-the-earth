// Rings round the Moon and the Sun (12-24, overnight). Thin ice cloud, too thin to see, runs high up ahead of thicker
// weather, and its crystals bend light by 22 degrees or a little more, never less: so a ring stands 22 degrees out
// from the Sun or a bright Moon, sharp and red on its inside edge, white further out. Flat crystals floating level
// gather the light into a bright spot either side of it, at the same height: sundogs (and, by the Moon, moondogs).
// The ice here really does run ahead of the weather: it's thickest where weather.js has cloud coming in the next hours,
// so the old saying holds in the dream (a ring round the Moon, rain soon), and the log can say how long.
// Pure functions of the place and the real clock, so everyone sees the same ring. The sky shader draws it.
import { weatherAt, weatherField, WEATHER_SIZE, KM_PER_DEG, northKm } from "./weather.js";
import { sampleWrap2 } from "./skynoise.js";
import { phaseLight, moonWay } from "./moonlight.js";

const smoothstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const DEG = Math.PI / 180;

export const ICE = 1.31; // the refractive index of ice
export const JET = 25; // m/s: the high air's wind, eastward everywhere
export const AHEAD_H = [3, 5, 7, 9]; // the ice runs this many hours ahead of the weather

/** How far a prism of ice with 60 degrees between its faces bends light at the least, for a ray `h` degrees out of its
 *  plane: seen as the turn in bearing from the Sun to its dog. null when no light gets through (a Sun over ~61 degrees). */
export function dogTurn(h) {
  const n = Math.sqrt(ICE * ICE - Math.sin(h * DEG) ** 2) / Math.cos(h * DEG); // Bravais' index for a slanting ray
  return n / 2 >= 1 ? null : (2 * Math.asin(n / 2)) / DEG - 60;
}
/** The ring's radius in degrees: the same bending, straight through. */
export const RING = dogTurn(0);

/** The two dogs of a light at `dir` (unit vector; y up): unit vectors at its height, or null when it's too high. */
export function dogsOf(dir) {
  const h = Math.asin(Math.max(-1, Math.min(1, dir.y))) / DEG, a = dogTurn(h);
  if (a === null) return null;
  return [a, -a].map((t) => {
    const c = Math.cos(t * DEG), s = Math.sin(t * DEG);
    return { x: dir.x * c - dir.z * s, y: dir.y, z: dir.x * s + dir.z * c };
  });
}

/** How much ice is in the high air, 0..1: its own slow field on the jet, where the big weather has cloud on the way. */
export function iceVeil(lat, lon, unix) {
  const x = lon * KM_PER_DEG * Math.cos(lat * DEG) - (JET * unix) / 1000, z = lat * KM_PER_DEG - northKm(unix), f = weatherField();
  const high = 0.7 * sampleWrap2(f, WEATHER_SIZE, x / 5200 + 0.23, z / 5200 + 0.67) + 0.3 * sampleWrap2(f, WEATHER_SIZE, x / 900 + 0.81, z / 900 + 0.11);
  const wet = smoothstep(0.42, 0.62, high);
  if (wet === 0) return 0;
  let ahead = 0;
  for (const h of AHEAD_H) ahead += weatherAt(lat, lon, unix + h * 3600).cover / AHEAD_H.length;
  return wet * smoothstep(0.15, 0.45, ahead);
}

/**
 * The ring now: { by ("sun", "moon" or null), ring (0..1, how strongly it's drawn), dogs (0..1), seen (0..1, the ring
 * with the cloud between you and it) }. veil: iceVeil(); sunAlt: degrees; moonY: the sine of the Moon's altitude; lit:
 * how much of its disc is lit; cover: the cloud where you are, 0..1.
 */
export function haloAt({ veil, sunAlt, moonY, lit, cover = 0 }) {
  const sun = sunAlt > -2, alt = sun ? sunAlt : Math.asin(Math.max(-1, Math.min(1, moonY))) / DEG;
  // The Moon needs the dark, and to be well past half: a thin Moon's ring is too faint to see.
  const light = sun ? smoothstep(0, 6, sunAlt) : smoothstep(-4, -10, sunAlt) * smoothstep(2, 10, alt) * smoothstep(0.3, 0.8, phaseLight(lit));
  const ring = veil * light;
  if (ring < 0.01) return { by: null, ring: 0, dogs: 0, seen: 0 };
  return { by: sun ? "sun" : "moon", ring, dogs: ring * (1 - smoothstep(38, 56, alt)), seen: ring * (1 - smoothstep(0.35, 0.75, cover)) };
}

/** Hours until thicker cloud stands over a place (to the half hour, at most 12), or null. coverAt(unix): the cover there. */
export function cloudIn(coverAt, unix) {
  for (let h = 1; h <= 12; h += 0.5) if (coverAt(unix + h * 3600) >= 0.6) return h;
  return null;
}

/** What the log says of it. dir: toward the light; hours: cloudIn(); who: your creature's name. */
export function haloLine({ by, dogs, dir, hours, who }) {
  const light = by === "sun" ? "Sun" : "Moon", way = dir.y > 0.94 ? "overhead" : `in the ${moonWay(dir)}`;
  const spots = dogs > 0.25 ? `, with a bright ${by}dog on either side` : "";
  const next = hours === null
    ? "Ice like that runs ahead of the weather, but this weather looks set to pass by."
    : `Ice like that runs ahead of the weather: thicker cloud will be over ${who} in about ${hours < 1.5 ? "an hour" : `${Math.round(hours)} hours`}.`;
  return `There's a ring round the ${light} ${way}${spots}: its light, bent by ice too thin and high to see. ${next} (Tap the open sky to look.)`;
}

// The ring and its dogs, for the sky shader (skyColor). Colours in display values, like the rest of the sky.
export const HALO_GLSL = /* glsl */ `
  uniform vec3 uHaloDir, uDogs[2];
  uniform vec3 uHaloK; // how strong the ring is, how strong the dogs are, and how much colour they have (the Moon's: little)
  vec3 iceHue(float e) { // red on the side toward the light, through gold, to a cool white
    vec3 c = mix(mix(vec3(1.0, 0.42, 0.30), vec3(1.0, 0.86, 0.50), smoothstep(0.1, 0.9, e)), vec3(0.94, 0.97, 1.0), smoothstep(0.9, 2.0, e));
    return mix(vec3(0.92, 0.94, 1.0), c, uHaloK.z);
  }
  vec3 haloed(vec3 c, vec3 d) {
    if (uHaloK.x <= 0.003) return c;
    float cs = dot(d, uHaloDir);
    if (cs < 0.6 || d.y < -0.02) return c;
    float e = degrees(acos(min(cs, 1.0))) - ${(RING - 0.4).toFixed(2)};
    // The ice is uneven: the ring is stronger in some parts of the sky than others.
    vec2 q = d.xz / max(0.12, d.y) * 0.05 + uWindKm * 0.0004;
    float ice = 0.6 + 0.4 * smoothstep(0.25, 0.7, texture(tWeather, q + 0.43).r);
    float a = smoothstep(-0.5, 0.35, e) * (0.62 * exp(-max(e, 0.0) / 1.5) + 0.16 * exp(-max(e, 0.0) / 7.0));
    c *= 1.0 - 0.07 * uHaloK.x * (1.0 - smoothstep(-1.0, 0.0, e)); // the sky inside the ring is a little darker
    c = mix(c, iceHue(e), a * ice * uHaloK.x * smoothstep(-0.02, 0.06, d.y));
    if (uHaloK.y > 0.003) for (int i = 0; i < 2; i++) {
      vec3 g = uDogs[i], off = degrees(d - g);
      vec2 away = normalize(g.xz - uHaloDir.xz);
      float x = dot(off.xz, away), y = off.y;
      if (abs(y) > 5.0 || x < -4.0 || x > 20.0) continue;
      float s = exp(-y * y / 1.6) * (x < 0.0 ? exp(-x * x / 0.8) : 0.55 * exp(-x / 1.1) + 0.45 * exp(-x / 5.0));
      c = mix(c, iceHue(x + 0.7), min(1.0, 0.95 * s * uHaloK.y));
    }
    return c;
  }
`;

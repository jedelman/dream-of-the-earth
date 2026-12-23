// Moonlight on water, as GLSL shared by the sea (water.js) and the lakes and rivers (inlandwater.js); the numbers come
// from moonlight.js. The road is where ripples lean just so to mirror the Moon at you: slopes spread like a bell curve
// (Cox and Munk's way of reading the Sun's glitter from the air), so it's long and narrow under a low Moon and draws up
// into a pool under a high one, without marching anything.
import * as THREE from "three";
import { NIGHT_WATER, MOONLIGHT } from "./moonlight.js";

const v3 = (c) => `vec3(${c.map((x) => x.toFixed(3)).join(", ")})`;
export const MOON_WATER_GLSL = /* glsl */ `
  uniform vec3 uMoonDir; uniform vec3 uMoonK; // uMoonK: the road's strength, how lit the whole water is, the clock (s)
  // Water at night: dark, less so under the Moon; its day colours from about 1° of Sun under the horizon.
  vec3 nightWater(vec3 col, float day) {
    float night = mix(${NIGHT_WATER.dark.toFixed(3)}, ${NIGHT_WATER.moon.toFixed(3)}, uMoonK.y);
    return col * mix(night, 1.0, smoothstep(0.0, 0.3, day));
  }
  float moonHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  // p: the water's point (world x, z); v: toward the eye; rough: the variance of its slopes; dist: from the eye, m.
  vec3 moonGlade(vec2 p, vec3 v, float rough, float dist) {
    if (uMoonK.x <= 0.003) return vec3(0.0);
    vec3 h = normalize(v + uMoonDir);
    float s2 = dot(h.xz, h.xz) / max(1e-4, h.y * h.y);
    float lean = exp(-s2 / (2.0 * rough)); // how many of the ripples here mirror it
    if (lean < 0.01) return vec3(0.0);
    // Sparkles: patches of water that catch it and lose it, bigger with distance so they never shimmer below a pixel.
    float size = 0.4 * exp2(floor(log2(max(1.0, dist / 30.0))));
    vec2 cell = floor(p / size);
    float own = moonHash(vec3(cell, 7.0));
    float catches = step(1.0 - 0.75 * lean, moonHash(vec3(cell, floor(uMoonK.z * 2.2 + own * 8.0))));
    vec3 tint = mix(${v3(MOONLIGHT.low)}, ${v3(MOONLIGHT.high)}, smoothstep(0.02, 0.35, uMoonDir.y)); // amber when low
    float sheen = floor(lean * 4.0 + 0.5) / 4.0; // banded, like the rest of the water
    return tint * uMoonK.x * (0.1 * sheen + 0.75 * catches);
  }
`;

/** Shared by every water material (not cloned), like the aurora's. */
export const moonUniforms = { uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonK: { value: new THREE.Vector3(0, 0, 0) } };

/** Each frame: dir (local unit vector to the Moon, or null), road and night (moonlight.js's moonOnWater), t seconds. */
export function setMoonWater(dir, road, night, t) {
  if (dir) moonUniforms.uMoonDir.value.copy(dir);
  moonUniforms.uMoonK.value.set(dir ? road : 0, dir ? night : 0, t % 3600);
}

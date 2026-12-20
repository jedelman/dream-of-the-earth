// The aurora's curtains, as GLSL shared by the sky (skyshader.js) and the water that mirrors it (water.js,
// inlandwater.js), so a reflection is the same curtain the sky draws: same oval, same folds at the same moment.
// The shader that includes AURORA_GLSL defines `float auroraRay(float along, float fi, float t)` first (the bright
// and dark streaks along a curtain: the sky reads its noise texture, the water uses a cheap sum of sines).
import * as THREE from "three";

export const AURORA_GLSL = /* glsl */ `
  // Curtains on the oval round the magnetic pole, 90–320 km up, taken locally as straight walls across the way to the
  // pole. Seven slices through the oval's width; a ray finds how high it is where it crosses each one.
  // d: a unit direction (east +x, up +y, north -z). aur: x, z toward the pole; km to the oval's near edge; its width (km).
  // busy: 0..1. t: seconds. Returns light, not yet scaled by how well it shows, nor banded.
  vec3 auroraCurtains(vec3 d, vec4 aur, float busy, float t) {
    float hl = max(length(d.xz), 1e-4);
    vec2 P = aur.xy, Q = vec2(-P.y, P.x);
    float cp = dot(d.xz, P) / hl, cq = dot(d.xz, Q) / hl, tanE = d.y / hl;
    if (abs(cp) < 0.02) cp = cp < 0.0 ? -0.02 : 0.02;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float D = aur.z + aur.w * (fi + 0.5) / 7.0;
      float s = D / cp;
      if (s <= 0.0 || s > 2600.0) continue;
      float along = s * cq;
      // The curtain folds: its line wanders across the way, slowly.
      D += 45.0 * sin(along / 210.0 + t * 0.021 + fi * 1.7) + 22.0 * sin(along / 63.0 - t * 0.047 + fi);
      s = D / cp;
      if (s <= 0.0 || s > 2600.0) continue;
      along = s * cq;
      float alt = s * tanE - s * s / 12742.0; // km up where the ray crosses it (the Earth curving away)
      if (alt < 88.0 || alt > 330.0) continue;
      float green = smoothstep(92.0, 112.0, alt) * (1.0 - smoothstep(140.0, 230.0, alt));
      float red = smoothstep(165.0, 215.0, alt) * (1.0 - smoothstep(250.0, 330.0, alt)) * (0.35 + 0.9 * busy);
      float hem = smoothstep(88.0, 96.0, alt) * (1.0 - smoothstep(100.0, 112.0, alt)) * smoothstep(0.45, 0.8, busy);
      float ray = auroraRay(along, fi, t);
      // Seen edge-on a curtain is brighter (a longer path through it).
      float path = min(4.0, 0.6 / abs(cp) + 0.4);
      acc += (vec3(0.22, 1.0, 0.52) * green + vec3(1.0, 0.22, 0.42) * red + vec3(0.95, 0.35, 1.0) * hem) * ray * path;
    }
    return acc;
  }
  // Banded, like the sky.
  vec3 auroraBands(vec3 acc) {
    float L = max(acc.g, max(acc.r, acc.b));
    return L > 0.0 ? acc * (floor(min(L, 1.0) * 6.0 + 0.5) / 6.0) / L : acc;
  }
`;

// What water needs to mirror it: the lights reflected off the surface along each pixel's mirrored ray.
export const AURORA_MIRROR_GLSL = /* glsl */ `
  uniform vec4 uAur; uniform vec3 uAurK; // uAurK: how strongly the water mirrors it (0 for none), how busy (0..1), the sky's clock (s)
  float auroraRay(float along, float fi, float t) {
    return 0.25 + 0.95 * smoothstep(0.3, 0.75, 0.5 + 0.5 * sin(along / 7.5 + fi * 2.1 + t * 0.05) * sin(along / 19.0 - t * 0.03 + fi));
  }
  ${AURORA_GLSL}
  // n: the water's normal; v: toward the eye; fres: 0 looking straight down, 1 at a grazing angle.
  vec3 auroraMirror(vec3 n, vec3 v, float fres) {
    if (uAurK.x <= 0.0) return vec3(0.0);
    vec3 r = reflect(-v, n);
    if (r.y < 0.02) return vec3(0.0);
    return auroraBands(auroraCurtains(r, uAur, uAurK.y, uAurK.z) * 0.16 * uAurK.x) * (0.5 + 0.5 * fres);
  }
`;

/** Shared by every water material (not cloned), like the curvature's. */
export const auroraUniforms = { uAur: { value: new THREE.Vector4(0, -1, 1e4, 1) }, uAurK: { value: new THREE.Vector3(0, 0, 0) } };

/** Each frame: a (aurora.js's auroraAt, or null), k (auroraMirror's strength), unix. */
export function setAuroraMirror(a, k, unix) {
  if (!a || !(k > 0.004)) { auroraUniforms.uAurK.value.set(0, 0, 0); return; }
  const b = (a.bearing * Math.PI) / 180;
  auroraUniforms.uAur.value.set(Math.sin(b), -Math.cos(b), a.d0, a.width);
  auroraUniforms.uAurK.value.set(k, a.kp / 9, unix % 3600);
}

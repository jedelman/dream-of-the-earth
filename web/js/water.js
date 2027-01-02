// The sea, as a shader. A mesh of rings centred on the camera (dense near, sparse
// far, out past the horizon) carries a sum of directional waves. The fragment
// shader re-evaluates the waves per pixel for lighting: banded crests, foam, a
// sun glint that sparkles, and the sky reflected at grazing angles. Fine waves
// fade out with distance before they can shimmer, so the shrinking pattern
// reads as depth.
import * as THREE from "three";
import { CURVE_GLSL, curveUniform } from "./curvature.js";
import { AURORA_MIRROR_GLSL, auroraUniforms } from "./auroraglsl.js";
import { MOON_WATER_GLSL, moonUniforms } from "./moonglsl.js";
import { ROUGH } from "./moonlight.js";
import { FLOES_GLSL, SEA } from "./seaice.js";
import { BEARS_CM } from "./ice.js";

// The sea's ice (1-2; seaice.js, seaicefx.js): how thick it is here, and how fast to the land, from two small textures.
const ICE_GLSL = /* glsl */ `
  uniform float uIceOn; uniform sampler2D uIceNear, uIceFar; uniform vec2 uIceM; // the textures' half-widths, m
  // x: thickness (cm), y: how fast to the land
  vec2 seaIce(vec2 p) {
    vec2 a = abs(p);
    vec2 s = max(a.x, a.y) < uIceM.x * 0.98 ? texture2D(uIceNear, p / uIceM.x * 0.5 + 0.5).rg : vec2(texture2D(uIceFar, p / uIceM.y * 0.5 + 0.5).r, 0.0);
    return vec2(s.x * s.x * ${SEA.most.toFixed(1)}, s.y);
  }
`;

export const WAVES = /* glsl */ `
  // xy: direction (unit), z: wavelength (m), w: amplitude (m). Speed follows from
  // the deep-water dispersion relation, c = sqrt(g * wavelength / 2π).
  const int NW = 6;
  const vec4 W[NW] = vec4[NW](
    vec4( 0.94,  0.34, 420.0, 4.0),
    vec4(-0.47,  0.88, 160.0, 2.2),
    vec4( 0.71, -0.70,  64.0, 1.1),
    vec4( 0.20,  0.98,  27.0, 0.55),
    vec4(-0.86, -0.51,  11.0, 0.25),
    vec4( 0.55,  0.83,   4.6, 0.12)
  );
  float waveSpeed(float wl) { return sqrt(9.81 * wl / 6.2832); }
  // height and gradient at world xz, with each wave faded by 'fade' (per pixel footprint)
  vec3 waves(vec2 p, float t, float footprint) {
    float h = 0.0; vec2 g = vec2(0.0);
    for (int i = 0; i < NW; i++) {
      vec2 d = W[i].xy; float wl = W[i].z; float a = W[i].w;
      float k = 6.2832 / wl;
      float f = 1.0 - smoothstep(wl * 0.12, wl * 0.45, footprint); // fade waves smaller than a pixel
      if (f < 0.01) continue; // far away, the small waves cost nothing
      float ph = k * dot(d, p) - k * waveSpeed(wl) * t;
      h += a * f * sin(ph);
      g += a * f * k * cos(ph) * d;
    }
    return vec3(h, g);
  }
`;

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  ${CURVE_GLSL}
  ${WAVES}
  ${ICE_GLSL}
  uniform float uTime;
  varying vec3 vWorld;
  varying float vDist;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vDist = length(w.xz - cameraPosition.xz);
    // Geometry only carries the waves its ring spacing can hold.
    float footprint = max(8.0, vDist * 0.08);
    float calm = uIceOn > 0.5 ? 1.0 - smoothstep(0.0, ${BEARS_CM.toFixed(1)}, seaIce(w.xz).x) : 1.0; // the ice holds the swell down
    w.y += calm > 0.0 ? calm * waves(w.xz, uTime, footprint).x : 0.0;
    vWorld = w.xyz;
    vec4 mvPosition = viewMatrix * curveWorld(w);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  ${WAVES}
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform float uDay;
  uniform float uOpacity;
  varying vec3 vWorld;
  varying float vDist;
  ${AURORA_MIRROR_GLSL}
  ${MOON_WATER_GLSL}
  ${ICE_GLSL}
  ${FLOES_GLSL}
  uniform vec3 uIceLight; // the light on snow lying flat here
  float iceSoft(vec2 p) { // 0..1, soft patches
    vec2 c = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define IH(o) lo16(cellHash(ivec2(c) + o, 5u))
    return mix(mix(IH(ivec2(0, 0)), IH(ivec2(1, 0)), f.x), mix(IH(ivec2(0, 1)), IH(ivec2(1, 1)), f.x), f.y);
  }
  void main() {
    #include <logdepthbuf_fragment>
    float footprint = length(fwidth(vWorld.xz));
    vec2 ice = uIceOn > 0.5 ? seaIce(vWorld.xz) : vec2(0.0);
    float calm = 1.0 - smoothstep(0.0, ${BEARS_CM.toFixed(1)}, ice.x);
    uint floeId = 0u;
    vec4 pack = ice.x > 0.0 ? packAt(iceQ(vWorld.xz), ice.x, ice.y, footprint, floeId) : vec4(0.0);
    float iced = pack.x * smoothstep(0.0, 4.0, ice.x);
    vec3 hw = waves(vWorld.xz, uTime, footprint) * (0.06 + 0.94 * calm);
    vec3 n = normalize(vec3(-hw.y, 1.0, -hw.z));
    vec3 v = normalize(cameraPosition - vWorld);
    if (!gl_FrontFacing) {
      // From below: a bright, rippling ceiling, still fogged by the murk.
      float lit = 0.5 + 0.5 * n.y;
      vec3 under = mix(uDeep, uShallow * 1.4, lit * 0.6);
      // Under the ice: a blue ceiling, darker the thicker it is, and the leads are cracks of light in it.
      float patchy = mix(0.5, step(0.45, iceSoft(iceQ(vWorld.xz) / vec2(31.0, 17.0))), 1.0 - smoothstep(3.0, 20.0, footprint));
      float through = (0.28 + 0.6 * exp(-ice.x / 60.0)) * (0.7 + 0.35 * patchy + 0.25 * hi16(floeId));
      under = mix(under * mix(1.25, 1.0, calm), mix(vec3(0.03, 0.16, 0.34), vec3(0.2, 0.72, 0.86), through) * (0.2 + 0.8 * uDay), iced);
      gl_FragColor = vec4(under, 0.95);
      #include <fog_fragment>
      return;
    }
    float diffuse = clamp(dot(n, uSunDir), 0.0, 1.0);
    // Posterize: a few hard bands, like an old palette.
    diffuse = floor(diffuse * 4.0 + 0.5) / 4.0;
    vec3 col = mix(uDeep, uShallow, 0.35 + 0.65 * diffuse * uDay);
    // The sky at grazing angles.
    float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
    col = mix(col, uSky, clamp(fres * 1.4, 0.0, 0.85));
    // Crests and foam: the tops of the waves, in hard white bands.
    float crest = hw.x / 9.0;
    col = mix(col, vec3(0.92, 0.97, 1.0), step(0.55, crest) * 0.55 * (1.0 - smoothstep(4000.0, 20000.0, vDist)));
    col = nightWater(col, uDay);
    // The sun glint sparkles.
    vec3 r = reflect(-uSunDir, n);
    float glint = pow(clamp(dot(r, v), 0.0, 1.0), 90.0);
    col += uSunColor * step(0.35, glint) * uDay * 1.2;
    // The aurora, mirrored (12-20): the same curtains the sky draws, broken up by the waves.
    col += auroraMirror(n, v, fres);
    // The Moon's road (12-22): glitter where the swell and its ripples lean to mirror it at you.
    col += moonGlade(vWorld.xz, normalize(v + vec3(n.x, 0.0, n.z) * 0.5), ${ROUGH.sea.toFixed(3)}, vDist);
    if (iced > 0.0) {
      // Ice: grey and clear while it's new, then under snow, which the wind lays in long low drifts; each floe a shade of
      // its own, blue at its edge where it meets a lead, and a ridge lit on the side toward the light.
      float snowy = smoothstep(14.0, 34.0, ice.x), near = 1.0 - smoothstep(3.0, 30.0, footprint);
      vec2 q = iceQ(vWorld.xz);
      float lie = 0.5 * iceSoft(q / vec2(46.0, 15.0)) + 0.5 * iceSoft(q.yx / vec2(13.0, 31.0) + 9.0);
      float own = mix(hi16(floeId), 0.5, smoothstep(90.0, 300.0, footprint));
      vec3 clear = mix(vec3(0.16, 0.33, 0.45), vec3(0.5, 0.78, 0.92), smoothstep(4.0, 30.0, ice.x));
      vec3 snow = mix(vec3(0.74, 0.88, 1.06), vec3(1.0, 0.99, 1.0), 0.35 + 0.35 * own + 0.3 * mix(0.5, step(0.46, lie), near));
      vec3 top = mix(clear, snow, snowy * mix(0.9, step(0.26, lie), near));
      float toLight = dot(pack.zw, normalize(uSunDir.xz + vec2(1e-4)));
      top *= 1.0 + pack.y * (0.1 + 0.3 * toLight) * snowy;
      vec3 lit = pow(top * uIceLight, vec3(1.0 / 2.2)); // the sea's colours here are the screen's own, so the light's are turned into those
      lit = mix(lit, uSky * (0.2 + 0.8 * uDay), (1.0 - snowy) * clamp(fres, 0.0, 0.5)); // clear ice still holds some sky
      col = mix(col, lit, iced);
    }
    gl_FragColor = vec4(col, mix(uOpacity, 1.0, iced));
    #include <fog_fragment>
  }`;

/** Rings from ~15 m out to ~700 km, geometric spacing; returns positions for a flat disc. */
function ringDisc(innerStep = 15, growth = 1.16, outer = 700000, segments = 128) {
  const radii = [0];
  let r = innerStep;
  while (r < outer) { radii.push(r); r *= growth; }
  radii.push(outer);
  const pos = [], idx = [];
  pos.push(0, 0, 0);
  for (let i = 1; i < radii.length; i++)
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      pos.push(Math.cos(a) * radii[i], 0, Math.sin(a) * radii[i]);
    }
  const ring = (i, s) => (i === 0 ? 0 : 1 + (i - 1) * segments + (s % segments));
  for (let s = 0; s < segments; s++) idx.push(0, ring(1, s + 1), ring(1, s));
  for (let i = 1; i < radii.length - 1; i++)
    for (let s = 0; s < segments; s++) {
      const a = ring(i, s), b = ring(i, s + 1), c = ring(i + 1, s), d = ring(i + 1, s + 1);
      idx.push(a, b, c, b, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

export function buildSea() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(0xfff1c8) },
      uSky: { value: new THREE.Color(0xff9ec7) },
      uDeep: { value: new THREE.Color(0x0d2f7a) },
      uShallow: { value: new THREE.Color(0x3fd6ff) },
      uDay: { value: 1 },
      uOpacity: { value: 0.82 },
      uIceOn: { value: 0 }, uIceM: { value: new THREE.Vector2(1, 1) }, uIceGrid: { value: new THREE.Vector3(1, 0, 0) }, uIceLight: { value: new THREE.Color(1, 1, 1) },
    },
  ]);
  uniforms.uCurve = curveUniform; // shared, not cloned
  uniforms.uIceNear = { value: null }; uniforms.uIceFar = { value: null }; uniforms.uIceBase = { value: [0, 0] };
  uniforms.uAur = auroraUniforms.uAur; uniforms.uAurK = auroraUniforms.uAurK;
  uniforms.uMoonDir = moonUniforms.uMoonDir; uniforms.uMoonK = moonUniforms.uMoonK;
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(ringDisc(), mat);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return {
    mesh,
    /** t seconds; sunDir a local unit vector; day 0..1; sky the horizon colour. */
    update(t, sunDir, day, sky) {
      uniforms.uTime.value = t;
      uniforms.uSunDir.value.set(sunDir.x, Math.max(-0.2, sunDir.y), sunDir.z).normalize();
      uniforms.uDay.value = day;
      uniforms.uSky.value.copy(sky);
    },
    /** The ice on it: seaicefx.js's (or null, for none). */
    setIce(ice) {
      uniforms.uIceOn.value = ice ? 1 : 0;
      uniforms.uIceNear.value = ice?.textures.near ?? null; uniforms.uIceFar.value = ice?.textures.far ?? null;
      if (!ice) return;
      uniforms.uIceM.value.set(ice.textures.nearM, ice.textures.farM);
      uniforms.uIceGrid.value.set(ice.grid.kx, ...ice.grid.rem);
      uniforms.uIceBase.value = ice.grid.base;
    },
    /** The light falling on snow lying flat (r, g, b). */
    iceLight: uniforms.uIceLight.value,
    set underwater(on) { uniforms.uOpacity.value = on ? 0.95 : 0.82; },
  };
}

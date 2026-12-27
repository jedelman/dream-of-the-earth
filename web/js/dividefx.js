// The divides, drawn (12-27; divides.js says where they run). Along the ridge lies a ribbon of blue light with drops of it
// running off down both sides, the way the rain goes, and over it a low veil, so the line stands up on a skyline; from far
// off, a thin line. It lies on the land as drawn, and breathes with it. Shown to whoever wears the river compass.
import * as THREE from "three";
import { curved, curveUniform, CURVE_GLSL } from "./curvature.js";
import { breathingLand, breathUniforms } from "./breath.js";

const HALF_M = 16, VEIL_M = 7, STEP_M = 60, LIGHT = 0x6fd8ff;

const vertexShader = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${CURVE_GLSL}
  uniform float uBreathT, uBreathLand; uniform vec2 uBreathCentre;
  attribute vec3 at; // metres along; across (-1..1); up the veil (0..1), or -1 on the ribbon
  varying vec3 vAt; varying float vFar;
  void main() {
    vAt = at;
    vec4 w = modelMatrix * vec4(position, 1.0);
    float d = distance(w.xz, uBreathCentre);
    w.y += uBreathLand * (0.5 + 0.003 * max(w.y, 0.0)) * smoothstep(300.0, 4000.0, d) * sin(uBreathT * 0.7 - d * 0.0011); // as the land does
    w.y += 0.0012 * d; // clear of the facets far off
    vFar = distance(w.xyz, cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * curveWorld(w);
    #include <logdepthbuf_vertex>
  }`;
const fragmentShader = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform float uTime, uDay, uPulse; uniform vec3 uColour;
  varying vec3 vAt; varying float vFar;
  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  void main() {
    #include <logdepthbuf_fragment>
    float a;
    vec3 c = uColour;
    if (vAt.z < 0.0) {
      float off = abs(vAt.y);
      float core = 1.0 - smoothstep(0.03, 0.10, off);
      // Drops in lanes 2.4 m apart, each on its own time, running down from the crest and thinning as they go.
      float lane = floor(vAt.x / 2.4), side = vAt.y < 0.0 ? 0.0 : 71.0, r = h1(lane + side);
      float run = fract(off * 1.1 - uTime * (0.22 + 0.14 * r) + r * 7.0);
      float drop = step(0.72, run) * step(0.25, fract(vAt.x / 2.4)) * step(r, 0.8) * (1.0 - off) * smoothstep(0.05, 0.12, off);
      a = max(core * 0.9, drop * 0.75) + (1.0 - off) * (1.0 - off) * 0.12;
      c = mix(c, vec3(1.0), 0.5 * core);
    } else {
      float sway = 0.75 + 0.25 * sin(vAt.x * 0.11 + uTime * 0.7) * sin(vAt.x * 0.037 - uTime * 0.4);
      a = pow(1.0 - vAt.z, 2.0) * 0.5 * sway;
    }
    a *= 1.0 - smoothstep(5000.0, 9000.0, vFar);
    a *= vAt.z < 0.0 ? 1.0 : smoothstep(4.0, 30.0, vFar); // the veil thins right by your eye
    a = min(1.0, a * uPulse) * mix(0.75, 1.0, uDay);
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
  }`;

/** The far line gives way to the ribbon within a few hundred metres of your eye. */
function farOnly(material) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vEyeD;").replace("#include <project_vertex>", "#include <project_vertex>\nvEyeD = -mvPosition.z;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vEyeD;").replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.a *= smoothstep(250.0, 900.0, vEyeD);");
    if (prev) prev(shader, renderer);
  };
  return material;
}

/** A line resampled every step metres or less. */
function dense(line, step) {
  const out = [line[0]];
  for (let k = 1; k < line.length; k++) {
    const [ax, az] = line[k - 1], [bx, bz] = line[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let s = 1; s <= n; s++) out.push([ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n]);
  }
  return out;
}

/** divides: makeDivides' (or null). Returns { group, update(t, day), pulse(t) }. */
export function buildDivides(divides, heightAt) {
  const group = new THREE.Group();
  if (!divides) return { group, update() {}, pulse() {}, triangles: 0 };
  const pos = [], ats = [], idx = [], thin = [];
  const top = (x, z) => Math.max(0, heightAt(x, z));
  for (const l of divides.lines) {
    const line = dense(l, STEP_M);
    let along = 0;
    for (let k = 0; k < line.length; k++) {
      const [x, z] = line[k], p = line[Math.max(0, k - 1)], q = line[Math.min(line.length - 1, k + 1)], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L, base = pos.length / 3, y = top(x, z) + 0.5;
      if (k) along += Math.hypot(x - line[k - 1][0], z - line[k - 1][1]);
      // Five across, so it folds over the crest and lies down both slopes; then the veil's foot and top.
      for (const u of [-1, -0.4, 0, 0.4, 1]) { const px = x + nx * u * HALF_M, pz = z + nz * u * HALF_M; pos.push(px, top(px, pz) + 0.5, pz); ats.push(along, u, -1); }
      pos.push(x, y, z, x, y + VEIL_M, z); ats.push(along, 0, 0, along, 0, 1);
      if (!k) continue;
      const was = base - 7;
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6]]) idx.push(was + a, was + b, base + a, was + b, base + b, base + a);
      thin.push(pos[(was + 2) * 3], pos[(was + 2) * 3 + 1] + 4, pos[(was + 2) * 3 + 2], x, y + 4, z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("at", new THREE.Float32BufferAttribute(ats, 3));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uDay: { value: 1 }, uPulse: { value: 1 }, uColour: { value: new THREE.Color(LIGHT) }, uCurve: curveUniform, uBreathT: breathUniforms.uBreathT, uBreathLand: breathUniforms.uBreathLand, uBreathCentre: breathUniforms.uBreathCentre }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const far = new THREE.BufferGeometry();
  far.setAttribute("position", new THREE.Float32BufferAttribute(thin, 3));
  const line = new THREE.LineSegments(far, farOnly(curved(breathingLand(new THREE.LineBasicMaterial({ color: LIGHT, transparent: true, opacity: 0.7, depthWrite: false })), "-divide")));
  for (const m of [new THREE.Mesh(geo, mat), line]) { m.frustumCulled = false; m.renderOrder = 2; group.add(m); }
  let pulsedAt = -Infinity;
  return {
    group,
    triangles: idx.length / 3,
    /** It brightens for a moment (you let a drop fall on it). */
    pulse(t) { pulsedAt = t; },
    update(t, day) {
      mat.uniforms.uTime.value = t % 10000;
      mat.uniforms.uDay.value = day;
      mat.uniforms.uPulse.value = 1 + 0.8 * Math.exp(-Math.max(0, t - pulsedAt) / 1.2);
    },
  };
}

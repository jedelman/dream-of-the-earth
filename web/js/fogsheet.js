// Valley fog, drawn (12-17): a soft sheet lying in the valleys at the top of the pooled cold air (valleyfog.js says where
// and how much). The land cuts it where it rises out of the fog, so ridges stand up out of a white sea. Its top swells
// slowly; lit gold and pink by a low sun, pale lavender before dawn, and it thins at its shores and at the grid's edge.
// One mesh per world, only over the valleys; hidden while there's no fog (most of the day), so it costs nothing then.
import * as THREE from "three";
import { CURVE_GLSL, curveUniform } from "./curvature.js";
import { fogField } from "./valleyfog.js";

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  ${CURVE_GLSL}
  attribute vec3 fogv; // the valley floor (m), the fog's fullest thickness over it (m), the ground here (m)
  uniform float uGrow, uTime;
  varying vec3 vWorld;
  varying float vThick, vDepth;
  // A slow swell on the top: two long waves drifting different ways.
  float swell(vec2 p) { return 4.0 * sin(p.x * 0.0041 + uTime * 0.05) * cos(p.y * 0.0053 - uTime * 0.04) + 2.5 * sin(dot(p, vec2(0.0089, 0.0067)) - uTime * 0.07); }
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    float d = fogv.y * uGrow;
    w.y = fogv.x + d + swell(w.xz) * smoothstep(5.0, 40.0, d);
    vThick = w.y - fogv.z;
    vDepth = d;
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
  uniform float uAmount, uDay, uTime, uReach;
  uniform vec3 uSunDir, uSunColor, uShade;
  varying vec3 vWorld;
  varying float vThick, vDepth;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = vWorld.xz;
    // The swell's slope, for light: posterized, like the sea and the land.
    vec2 g = vec2(0.0041 * 4.0 * cos(p.x * 0.0041 + uTime * 0.05) * cos(p.y * 0.0053 - uTime * 0.04),
                  -0.0053 * 4.0 * sin(p.x * 0.0041 + uTime * 0.05) * sin(p.y * 0.0053 - uTime * 0.04));
    g += 2.5 * cos(dot(p, vec2(0.0089, 0.0067)) - uTime * 0.07) * vec2(0.0089, 0.0067);
    vec3 n = normalize(vec3(-g.x * 4.0, 1.0, -g.y * 4.0));
    float lit = clamp(dot(n, uSunDir) * 2.0 + 0.5, 0.0, 1.0);
    lit = floor(lit * 3.0 + 0.5) / 3.0;
    vec3 col = mix(uShade, uSunColor, (0.5 + 0.5 * lit) * smoothstep(-0.06, 0.04, uSunDir.y));
    float edge = 1.0 - smoothstep(uReach * 0.8, uReach, max(abs(p.x), abs(p.y)));
    float a = uAmount * 0.94 * smoothstep(0.0, 30.0, vThick) * smoothstep(4.0, 30.0, vDepth) * edge;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
    #include <fog_fragment>
  }`;

const uniforms = THREE.UniformsUtils.merge([
  THREE.UniformsLib.fog,
  {
    uGrow: { value: 0 }, uAmount: { value: 0 }, uTime: { value: 0 }, uDay: { value: 1 }, uReach: { value: 36000 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 0.97, 0.94) }, uShade: { value: new THREE.Color(0.7, 0.68, 0.86) },
  },
]);
uniforms.uCurve = curveUniform; // shared, not cloned
const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });

/**
 * The valley fog round a world's middle: { mesh, field }. groundAt(x, z): the land's top, or a lake's water, in metres (null
 * for the sea). Only cells with a valley under them get triangles.
 */
export function buildFogSheet(groundAt) {
  const field = fogField(groundAt);
  const { n, cell, x0, ground, floor, depth } = field;
  const pos = new Float32Array(n * n * 3), fv = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos.set([x0 + i * cell, 0, x0 + j * cell], k * 3);
      fv.set([floor[k], depth[k], ground[k]], k * 3);
    }
  const idx = [];
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (depth[a] <= 1 && depth[b] <= 1 && depth[c] <= 1 && depth[d] <= 1) continue;
      idx.push(a, c, b, b, c, d);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("fogv", new THREE.BufferAttribute(fv, 3));
  geo.setIndex(idx);
  // The top moves in the shader, so bound it generously.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), Math.SQRT2 * (n - 1) * cell * 0.5 + 9000);
  const mesh = new THREE.Mesh(geo, material);
  mesh.visible = false;
  mesh.renderOrder = 2;
  return { mesh, field, triangles: idx.length / 3 };
}

/**
 * Each frame: grow and amount (valleyfog.js), t seconds, sunDir a local unit vector, day 0..1, sunCol the light's colour
 * (gold when low), mist how deep in it the eye is. Hidden when there's no fog to draw, or you're down in it.
 */
export function updateFogSheet(sheet, { grow, amount, t, sunDir, day, sunCol, mist = 0 }) {
  if (!sheet) return;
  sheet.mesh.visible = amount * (1 - mist) > 0.01 && grow > 0.02; // from inside it the murk is the fog (main's scene fog), not a sheet
  if (!sheet.mesh.visible) return;
  uniforms.uGrow.value = grow;
  uniforms.uAmount.value = amount * (1 - mist);
  uniforms.uTime.value = t % 100000;
  uniforms.uDay.value = day;
  uniforms.uReach.value = -sheet.field.x0;
  uniforms.uSunDir.value.set(sunDir.x, sunDir.y, sunDir.z).normalize();
  // Lit: near white by day, gold and rose while the sun is low, a dim moonlit grey at night. Shaded: lavender.
  uniforms.uSunColor.value.copy(sunCol);
  uniforms.uShade.value.setRGB(0.72, 0.7, 0.9).multiplyScalar(0.3 + 0.7 * Math.sqrt(day));
}

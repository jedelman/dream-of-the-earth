// Falling snow you can see (12-31; the rules are snowfall.js): flakes in a box of air that goes along with the camera,
// each keeping its own place in the world, so you walk through them; and the one that lands on your nose, big enough to
// see its shape.
import * as THREE from "three";
import { TRANSPARENT_LAYER } from "./skyshader.js";
import { mulberry32 } from "./rng.js";
import { flakeLines } from "./snowfall.js";

const MOST = 8000, BOX = [110, 64, 110]; // metres
const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function buildSnow(scene) {
  const rand = mulberry32(1231), seeds = new Float32Array(MOST * 4);
  for (let k = 0; k < seeds.length; k++) seeds[k] = rand();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOST * 3), 3)); // unused: the shader places them
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const u = { uBox: { value: new THREE.Vector3(...BOX) }, uCam: { value: new THREE.Vector3() }, uBlown: { value: new THREE.Vector3() }, uTime: { value: 0 }, uLight: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uPx: { value: 200 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aSeed;
      uniform vec3 uBox, uCam, uBlown;
      uniform float uTime, uPx;
      varying float vA, vShade;
      void main() {
        float own = 0.75 + 0.5 * aSeed.w; // the bigger ones fall faster
        vec3 q = aSeed.xyz * uBox + uBlown * vec3(1.0, own, 1.0);
        q += vec3(sin(uTime * 0.9 + aSeed.w * 40.0), 0.0, cos(uTime * 0.7 + aSeed.x * 40.0)) * 0.7; // each rocks as it comes
        vec3 d = mod(q - uCam, uBox) - 0.5 * uBox;
        vec4 mv = viewMatrix * vec4(uCam + d, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = (0.1 + 0.12 * aSeed.w) * uPx / max(0.5, -mv.z);
        gl_PointSize = clamp(px, 1.0, 5.0);
        vec3 e = abs(d) / (0.5 * uBox);
        vA = (1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)))) * clamp(px * 1.3, 0.35, 1.0) * smoothstep(1.0, 3.0, -mv.z);
        vShade = fract(aSeed.w * 7.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uLight, uShade;
      varying float vA, vShade;
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(mix(uLight, uShade, vShade * vShade), vA);
      }`,
  });
  const flakes = new THREE.Points(geo, mat);
  flakes.frustumCulled = false;
  flakes.visible = false;
  flakes.layers.set(TRANSPARENT_LAYER);
  scene.add(flakes);

  // The one on your nose: its own shape in flat ribbons, facing the eye, turning slowly.
  const one = new THREE.Group();
  one.visible = false;
  one.layers.set(TRANSPARENT_LAYER);
  scene.add(one);
  let born = -Infinity;
  const ONE_S = 7, blown = u.uBlown.value;
  function ribbons(lines, w, color, z) {
    const pos = [];
    for (const [x0, y0, x1, y1] of lines) {
      const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * w, ny = ((x1 - x0) / l) * w, ex = ((x1 - x0) / l) * w, ey = ((y1 - y0) / l) * w;
      const a = [x0 - ex + nx, y0 - ey + ny], b = [x0 - ex - nx, y0 - ey - ny], c = [x1 + ex + nx, y1 + ey + ny], d = [x1 + ex - nx, y1 + ey - ny];
      for (const p of [a, b, c, b, d, c]) pos.push(p[0], p[1], z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    m.layers.set(TRANSPARENT_LAYER);
    return m;
  }

  return {
    flakes,
    /** Show a flake (snowfall.js's flakeOf) over your nose from time t. */
    land(flake, t) {
      for (const c of [...one.children]) { one.remove(c); c.geometry.dispose(); c.material.dispose(); }
      const lines = flakeLines(flake), edge = ribbons(lines, 0.075, 0x4a6fd0, 0), ice = ribbons(lines, 0.035, 0xffffff, 0.01);
      edge.renderOrder = 5; ice.renderOrder = 6;
      one.add(edge, ice);
      born = t;
    },
    landing: (t) => t - born < ONE_S,
    /**
     * Once a frame: amount (0..1), camera, t, dt, wind { x, z } (m/s), light and shade (colours, linear), lines (the picture's height in
     * pixels), at (Vector3: where the flake on your nose is), size (its radius, m).
     */
    update({ amount, camera, t, dt, wind, light, shade, lines, at, size }) {
      const age = t - born;
      one.visible = age >= 0 && age < ONE_S && !!at;
      if (one.visible) {
        const k = Math.min(1, age / 0.5, (ONE_S - age) / 1.2), fall = Math.max(0, 1 - age / 1.6); // it comes down the last bit, and rests
        one.position.copy(at); one.position.y += fall * fall * size * 5;
        one.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.25 * t));
        one.scale.setScalar(size);
        for (const c of one.children) c.material.opacity = Math.max(0, k);
      }
      flakes.visible = amount > 0.01;
      if (!flakes.visible) return;
      const gust = reduce ? 0.5 : 1 + 0.5 * Math.sin(t * 0.23) + 0.3 * Math.sin(t * 0.61 + 1);
      blown.x = (blown.x + wind.x * gust * dt) % BOX[0];
      blown.z = (blown.z + wind.z * gust * dt) % BOX[2];
      blown.y -= (1.7 + amount) * dt; // not wrapped here: each falls at its own pace
      if (blown.y < -40000) blown.y = 0;
      u.uCam.value.copy(camera.position);
      u.uTime.value = t;
      u.uLight.value.copy(light); u.uShade.value.copy(shade);
      u.uPx.value = lines / (2 * Math.tan((camera.fov * Math.PI) / 360));
      geo.setDrawRange(0, Math.round(MOST * (0.12 + 0.88 * amount) * Math.min(1, amount * 8) * (reduce ? 0.5 : 1)));
    },
  };
}

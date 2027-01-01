// Rain you can see near you (1-1; the rules are rainfall.js): streaks in a box of air that goes along with the camera, each
// keeping its own place in the world, and rings where drops land, on the ground and on the water (on the sea they ride
// its waves).
import * as THREE from "three";
import { TRANSPARENT_LAYER } from "./skyshader.js";
import { mulberry32 } from "./rng.js";
import { WAVES } from "./water.js";

const MOST = 3200, BOX = [90, 46, 90], RINGS = 220, RING_S = 0.55, REACH = 38; // metres, seconds
const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function buildRain(scene) {
  const rand = mulberry32(101);
  // Each drop is a line: two points with the same seed, the second a little way back up the way it fell.
  const seeds = new Float32Array(MOST * 8), ends = new Float32Array(MOST * 2);
  for (let k = 0; k < MOST; k++) {
    for (let c = 0; c < 4; c++) seeds[k * 8 + c] = seeds[k * 8 + 4 + c] = rand();
    ends[k * 2 + 1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOST * 6), 3)); // unused: the shader places them
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  geo.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
  const u = { uBox: { value: new THREE.Vector3(...BOX) }, uCam: { value: new THREE.Vector3() }, uBlown: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color() }, uAmount: { value: 0 } };
  const streaks = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aSeed;
      attribute float aEnd;
      uniform vec3 uBox, uCam, uBlown, uVel;
      uniform float uAmount;
      varying float vA;
      void main() {
        vec3 d = mod(aSeed.xyz * uBox + uBlown - uCam, uBox) - 0.5 * uBox;
        vec3 e = abs(d) / (0.5 * uBox);
        vec4 mv = viewMatrix * vec4(uCam + d - uVel * aEnd * (0.045 + 0.05 * aSeed.w), 1.0);
        gl_Position = projectionMatrix * mv;
        float far = length(d);
        vA = (1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(1.5, 5.0, far) * mix(0.55, 0.2, smoothstep(8.0, 42.0, far)) * (1.0 - 0.75 * aEnd) * (0.6 + 0.4 * uAmount);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uLight;
      varying float vA;
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(uLight, vA);
      }`,
  }));

  // The rings: flat squares, each opening out where its drop fell and gone in half a second, then used again.
  const ring = new THREE.InstancedBufferGeometry();
  ring.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  ring.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 3), 3), born = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 2).fill(-100), 2); // born: when, and what on (0 land, 1 still water, 2 the sea)
  ring.setAttribute("aAt", at); ring.setAttribute("aBorn", born);
  ring.instanceCount = RINGS;
  const ru = { uTime: { value: 0 }, uLight: u.uLight };
  const rings = new THREE.Mesh(ring, new THREE.ShaderMaterial({
    uniforms: ru, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${WAVES}
      attribute vec3 aAt;
      attribute vec2 aBorn;
      uniform float uTime;
      varying vec2 vAt;
      varying float vAge, vWet;
      void main() {
        vAge = (uTime - aBorn.x) / ${RING_S.toFixed(2)};
        vWet = min(1.0, aBorn.y);
        vAt = position.xz;
        vec3 w = aAt + position * mix(0.55, 1.0, vWet);
        if (aBorn.y > 1.5) w.y += waves(w.xz, uTime, max(8.0, length(w.xz - cameraPosition.xz) * 0.08)).x; // as the sea's own mesh does
        if (vAge < 0.0 || vAge > 1.0) w = vec3(0.0, -1e5, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uLight;
      varying vec2 vAt;
      varying float vAge, vWet;
      void main() {
        #include <logdepthbuf_fragment>
        float r = length(vAt), at = 0.15 + 0.75 * sqrt(clamp(vAge, 0.0, 1.0));
        float a = 1.0 - smoothstep(0.08, 0.2, abs(r - at));
        if (a <= 0.01) discard;
        gl_FragColor = vec4(uLight, a * (1.0 - vAge) * mix(0.5, 0.75, vWet));
      }`,
  }));
  for (const m of [streaks, rings]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 4; m.layers.set(TRANSPARENT_LAYER); scene.add(m); }

  let next = 0, owed = 0;
  const blown = u.uBlown.value, vel = u.uVel.value;
  return {
    streaks, rings,
    /** Once a frame: amount (0..1), camera, t, dt, wind { x, z } (m/s), light (linear), about (where you are), landsOn(x, z): { y, on }. */
    update({ amount, camera, t, dt, wind, light, about, landsOn }) {
      streaks.visible = rings.visible = amount > 0.01;
      if (!streaks.visible) { owed = 0; return; }
      vel.set(wind.x, -(13 + 5 * amount), wind.z);
      for (const [c, k] of [["x", 0], ["y", 1], ["z", 2]]) blown[c] = (blown[c] + vel[c] * dt) % BOX[k];
      u.uCam.value.copy(camera.position);
      u.uLight.value.copy(light);
      u.uAmount.value = amount;
      ru.uTime.value = t;
      geo.setDrawRange(0, 2 * Math.round(MOST * (0.1 + 0.9 * amount) * Math.min(1, amount * 8) * (reduce ? 0.5 : 1)));
      if (reduce) { rings.visible = false; return; }
      owed = Math.min(40, owed + (dt * RINGS * (0.15 + 0.85 * amount)) / RING_S);
      for (; owed >= 1; owed--) {
        const a = rand() * Math.PI * 2, r = REACH * Math.sqrt(rand()), x = about.x + Math.cos(a) * r, z = about.z + Math.sin(a) * r, l = landsOn(x, z);
        at.setXYZ(next, x, l.y + 0.12, z); born.setXY(next, t - rand() * dt, l.on);
        next = (next + 1) % RINGS;
      }
      at.needsUpdate = born.needsUpdate = true;
    },
  };
}

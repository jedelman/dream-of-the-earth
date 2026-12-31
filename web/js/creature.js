// Builds a creature's meshes from its body graph and animates it from the body
// and the motion. Nothing here is sent over a network: only position is.
import * as THREE from "three";
import { BREATH } from "./breath.js";
import { TRIANGLE_CAP, sizeOf } from "./creature-graph.js";
import { wearOn } from "./wearables.js";

function geometryFor(part) {
  switch (part.prim) {
    case "ico": return new THREE.IcosahedronGeometry(1, 0);
    case "octa": return new THREE.OctahedronGeometry(1, 0);
    case "tetra": return new THREE.TetrahedronGeometry(1, 0);
    case "box": return new THREE.BoxGeometry(1.6, 1.6, 1.6);
    case "cone3": return new THREE.ConeGeometry(1, 1, 3).translate(0, 0.5, 0);
    case "cone4": return new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0);
    case "wing1": case "wing2": {
      // A flat wing in the x/z plane, rooted at x = 0, spanning +x.
      const g = new THREE.BufferGeometry();
      const v = part.prim === "wing1"
        ? [0, 0, -0.5, 1, 0, 0.3, 0, 0, 0.5]
        : [0, 0, -0.5, 1, 0, -0.1, 0.8, 0, 0.6, 0, 0, -0.5, 0.8, 0, 0.6, 0, 0, 0.5];
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      return g;
    }
  }
  throw new Error(`unknown primitive ${part.prim}`);
}

const triCount = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * Returns { group, update(t, motion), setSnow(0..1), triangles, size (metres per body unit), foot (metres from its origin down to
 * its lowest point, so it can stand on the ground) }. worn: the things it wears (wearables.js), by kind; looks: the
 * rhizome's looks it has (halo, motes, sheen).
 */
export function buildCreature(graph, stats, worn = [], looks = []) {
  const group = new THREE.Group();
  const gleam = stats.gleam / 6;
  const animated = [];
  const pivots = [];
  let triangles = 0;
  const snowed = { value: 0 }; // how much snow lies on it (snowfall.js): on whatever faces up, the flattest first
  const snowy = (shader) => {
    shader.uniforms.uSnowed = snowed;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnowed;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        if (uSnowed > 0.0) {
          float lies = smoothstep(1.0 - 0.95 * uSnowed, 1.15 - 0.95 * uSnowed, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.42, 1.4, 1.2), lies);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.12, 0.12, 0.15), lies);
        }`);
  };

  for (const part of graph.parts) {
    const raw = geometryFor(part);
    const geo = raw.index ? raw.toNonIndexed() : raw;
    triangles += triCount(geo);
    geo.computeVertexNormals();
    const c = new THREE.Color().setHSL(part.color.h, part.color.s, part.color.l);
    const mat = new THREE.MeshPhongMaterial({
      color: c,
      flatShading: true,
      side: part.kind === "wing" ? THREE.DoubleSide : THREE.FrontSide,
      shininess: 4 + gleam * 140,
      specular: new THREE.Color().setHSL(part.color.h, 0.6, 0.15 + gleam * 0.7),
      emissive: c.clone().multiplyScalar(0.08 + gleam * 0.25),
    });
    mat.onBeforeCompile = snowy;
    const mesh = new THREE.Mesh(geo, mat);
    const pivot = new THREE.Group();
    pivot.position.set(...part.pos);
    if (part.kind === "wing") {
      mesh.scale.set(part.size[0] * part.side, 1, part.size[1]);
    } else {
      mesh.scale.set(...part.size);
      mesh.rotation.set(...part.rot);
    }
    pivot.add(mesh);
    group.add(pivot);
    pivots.push(pivot);
    if (["wing", "leg", "tail"].includes(part.kind)) animated.push({ part, pivot, mat });
    if (gleam > 0) animated.push({ part, pivot, mat, gleamOnly: true, base: c });
  }
  if (triangles > TRIANGLE_CAP) throw new Error(`creature has ${triangles} triangles, over the ${TRIANGLE_CAP} cap`);

  // Gleam: a few sparkles that orbit the creature. Points, not triangles.
  let sparkles = null;
  if (gleam > 0) {
    const n = Math.round(6 + gleam * 30);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.set([Math.cos(a) * 9, Math.sin(a * 3) * 4, Math.sin(a) * 9], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    // A few pixels at any distance: sized in metres they swelled into white blocks when the camera came close.
    sparkles = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff3b0, size: 2 + gleam * 2, sizeAttenuation: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    group.add(sparkles);
  }

  // Where its feet are: the lowest point of its parts (not its sparkles), at rest. Then what it wears, on its parts.
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  group.traverse((o) => { if (o.isMesh) box.expandByObject(o); });
  const wornUpdate = wearOn(graph.parts, pivots, box, worn, looks);
  const size = sizeOf(graph);
  group.scale.setScalar(size);
  const foot = Math.max(0, -box.min.y) * size;
  // It breathes: slow at rest, quicker on the move. Animals breathe the most of anything in the dream.
  let breath = (graph.seed % 1000) / 159, lastT = null;

  function update(t, motion) {
    // motion: { mode: "air" | "ground" | "water", speed01 }
    const s = motion.speed01;
    const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    breath += dt * (Math.PI * 2) / (3.6 - 2.2 * s);
    const b = Math.sin(breath) * BREATH.animal;
    group.scale.set(size * (1 + 0.025 * b), size * (1 + 0.05 * b), size * (1 + 0.025 * b));
    for (const a of animated) {
      const { part, pivot } = a;
      if (a.gleamOnly) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + part.pos[2]);
        a.mat.emissive.copy(a.base).multiplyScalar(0.08 + gleam * (0.15 + 0.35 * pulse));
        continue;
      }
      if (part.kind === "wing") {
        const amp = motion.mode === "air" ? 0.6 + 0.3 * s : motion.mode === "water" ? 0.35 : 0.08;
        const rate = motion.mode === "air" ? 7 : motion.mode === "water" ? 2.5 : 1.5;
        pivot.rotation.z = part.side * (Math.sin(t * rate + (part.phase || 0)) * amp + (motion.mode === "ground" ? 0.9 : 0));
      } else if (part.kind === "leg") {
        const amp = motion.mode === "ground" ? 0.7 * s : motion.mode === "water" ? 0.4 : 0.1;
        pivot.rotation.x = Math.sin(t * (4 + 6 * s) + part.phase) * amp;
      } else if (part.kind === "tail") {
        pivot.rotation.y = Math.sin(t * 2.2 + part.phase) * (0.25 + 0.2 * s);
      }
    }
    if (sparkles) sparkles.rotation.y = t * 0.8;
    wornUpdate(t, motion);
  }

  return { group, update, triangles, size, foot, setSnow: (k) => { snowed.value = k; } };
}

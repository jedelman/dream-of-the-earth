// Ley-space: what you see while riding a highway. At hundreds of kilometres a
// second the ground can't stream, so it falls away: there's only the line of
// light you're on, streaks of speed, the sky, and the sea far below.
import * as THREE from "three";
import { highwayMaterial } from "./highways.js";
import { pointOn, halfWidth, lineAt } from "./ride.js";
import { ahead, metersTo, strand } from "./interchange.js";
import { curved } from "./curvature.js";
import { vecToLatLon, R_EARTH } from "./geo.js";

export const LEY_ALT = 1500; // metres: the height of ley-space
const SAMPLES = 90;
const GATES = 4; // interchanges drawn ahead of you
const BACK = 20000, AHEAD = 700000; // metres of line drawn behind and ahead

export function buildRideFx() {
  const group = new THREE.Group();
  const segs = SAMPLES - 1;
  const pos = new Float32Array(segs * 12 * 3), us = new Float32Array(segs * 12), sides = new Float32Array(segs * 12);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("u", new THREE.BufferAttribute(us, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("side", new THREE.BufferAttribute(sides, 1));
  for (let i = 0; i < segs * 2; i++) sides.set([1, -1, 1, -1, -1, 1], i * 6);
  // No near fade (the beam under you is the point), a steady glow, and pulses
  // that stream back past you, faster on rarer lines.
  const mats = [0, 1, 2, 3].map((r) => highwayMaterial(r, { nearFade: [0, 1], pulseDepth: 0.18, speed: -12 * 2 ** r }));
  const ribbon = new THREE.Mesh(geo, mats[0]);
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 2;
  group.add(ribbon);

  // Streaks: points around the creature that rush past.
  const N = 420, sp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) sp.set([(Math.random() - 0.5) * 1600, (Math.random() - 0.5) * 600, (Math.random() - 0.5) * 8000], i * 3);
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute("position", new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
  const streaks = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xffe9a8, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  streaks.frustumCulled = false;
  const streakHolder = new THREE.Group();
  streakHolder.add(streaks);
  group.add(streakHolder);

  // The interchanges ahead: where a line of the other network crosses yours, a braided ring you ride through, with a stretch
  // of the other highway passing through it. Drawn far bigger than life, since you see each for a second or two. The one
  // you've chosen to turn at is brighter, and so is the side you'll turn to.
  const glow = (hex) => curved(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }), "-interchange");
  const strandGeo = [0, Math.PI].map((phase) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(strand({ phase, r: 0.1, tube: 0.05 }), 3)); return g; });
  const ARM = 90000, ARM_N = 10; // metres of the other highway shown on each side
  const armGeo = new THREE.BufferGeometry();
  {
    const p = []; // a flat strip and an upright one, along +x from 0 to 1, one unit wide each way
    for (let k = 0; k < ARM_N; k++) {
      const a = k / ARM_N, b = (k + 1) / ARM_N, w = 1 - a, v = 1 - b; // tapering away from you
      p.push(a, 0, w, a, 0, -w, b, 0, v, a, 0, -w, b, 0, -v, b, 0, v, a, w, 0, a, -w, 0, b, v, 0, a, -w, 0, b, -v, 0, b, v, 0);
    }
    armGeo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  }
  const gates = Array.from({ length: GATES }, () => {
    const g = new THREE.Group(), ring = new THREE.Group(), arms = new THREE.Group();
    strandGeo.forEach((geo, k) => ring.add(new THREE.Mesh(geo, glow(k ? 0xffe29a : 0xffa01e))));
    for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(armGeo, glow(0xffb52e)); m.rotation.y = k ? Math.PI : 0; arms.add(m); }
    g.add(ring, arms);
    g.traverse((o) => { o.frustumCulled = false; o.renderOrder = 2; });
    g.visible = false;
    group.add(g);
    return { g, ring, arms };
  });
  /** Where each ring is right now, for checks. */
  const interchangeState = () => gates.filter((q) => q.g.visible).map((q) => ({ x: q.g.position.x, y: q.g.position.y, z: q.g.position.z, r: q.ring.scale.x, opacity: q.ring.children[0].material.opacity }));
  function placeGates(ride, frame, t) {
    const list = ride.leaving ? [] : ahead(ride, GATES, 0);
    const local = (line, tt) => { const ll = vecToLatLon(pointOn(line, tt)); return frame.toLocal(ll.lat, ll.lon); };
    gates.forEach((q, k) => {
      const x = list[k], d = x ? metersTo(ride, x) : Infinity;
      q.g.visible = d < AHEAD;
      if (!q.g.visible) return;
      const at = local(ride.line, x.t), other = lineAt(x.other), eps = 20000;
      const before = local(ride.line, x.t - (ride.dir * eps) / (ride.line.arc * R_EARTH));
      const p = local(other, x.ot - eps / (other.arc * R_EARTH)), n = local(other, x.ot + eps / (other.arc * R_EARTH));
      const picked = ride.take && ride.take.x === x;
      // Never smaller on screen than a few degrees, however far, so it stands up over the horizon like a gate.
      const R = Math.max(5000, d * 0.075) * (picked ? 1.3 : 1);
      q.g.position.set(at.x, LEY_ALT, at.z);
      q.ring.scale.setScalar(R);
      q.ring.rotation.set(0, Math.atan2(at.x - before.x, at.z - before.z), 0); // facing you: you go through it
      q.ring.children.forEach((m, i) => { m.rotation.z = t * (picked ? 1.6 : 0.5); m.material.opacity = (i ? 0.75 : 0.9) * (picked ? 1 : 0.6) * (1 - d / AHEAD); });
      const yaw = Math.atan2(-(n.z - p.z), n.x - p.x), w = halfWidth(other.cls.rank) * 3 + R * 0.05;
      q.arms.rotation.y = yaw;
      // Which arm is on your right: the way you're going is (ux, uz); right of it is (-uz, ux).
      const ux = at.x - before.x, uz = at.z - before.z, firstRight = Math.cos(yaw) * -uz - Math.sin(yaw) * ux > 0;
      q.arms.children.forEach((m, i) => {
        m.scale.set(ARM, w, w);
        const right = (i === 0) === firstRight, mine = picked && right === ride.take.turn > 0;
        m.material.opacity = (mine ? 0.95 : picked ? 0.15 : 0.4) * (1 - d / AHEAD);
      });
    });
  }

  /** ride: the current ride; frame: a local frame centred on the rider; heading: yaw. */
  function update(ride, frame, t, heading, dt) {
    placeGates(ride, frame, t);
    const rank = ride.line.cls.rank;
    ribbon.material = mats[rank];
    mats[rank].uniforms.time.value = t;
    const L = ride.line.arc * R_EARTH;
    const w = halfWidth(rank) * 3;
    const pts = [];
    for (let i = 0; i < SAMPLES; i++) {
      const f = i / (SAMPLES - 1);
      const d = -BACK + (AHEAD + BACK) * f * f; // dense near the rider
      const tt = Math.min(1, Math.max(0, ride.t + (ride.dir * d) / L));
      const ll = vecToLatLon(pointOn(ride.line, tt));
      const l = frame.toLocal(ll.lat, ll.lon);
      pts.push({ x: l.x, z: l.z, d });
    }
    let k = 0;
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * w, nz = (dx / len) * w, y = LEY_ALT - 6;
      const quads = [
        [[a.x + nx, y, a.z + nz], [a.x - nx, y, a.z - nz], [b.x + nx, y, b.z + nz], [b.x - nx, y, b.z - nz]],
        [[a.x, y + w, a.z], [a.x, y - w, a.z], [b.x, y + w, b.z], [b.x, y - w, b.z]],
      ];
      for (const [p0, p1, p2, p3] of quads) {
        for (const v of [p0, p1, p2, p1, p3, p2]) { pos[k * 3] = v[0]; pos[k * 3 + 1] = v[1]; pos[k * 3 + 2] = v[2]; k++; }
        us.set([a.d, a.d, b.d, a.d, b.d, b.d], k - 6);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.u.needsUpdate = true;

    // Streaks rush backward (toward +z in the rider's frame), capped so they
    // read as motion rather than strobing.
    streakHolder.position.set(0, LEY_ALT, 0);
    streakHolder.rotation.y = heading;
    const shift = Math.min(ride.speed, 9000) * dt * 0.9;
    const a = sgeo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      a[i * 3 + 2] += shift;
      if (a[i * 3 + 2] > 4000) a[i * 3 + 2] -= 8000;
    }
    sgeo.attributes.position.needsUpdate = true;
  }

  return { group, update, interchangeState };
}

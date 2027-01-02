// The sea's ice in a world (1-2): how thick it is round here, as two small textures the sea's shader reads (water.js) and
// main.js asks (what you stand on), and the blocks piled along the ridges. What it's worked out from is in seaice.js.
import * as THREE from "three";
import { koppenAt, ensureKoppen } from "./koppen.js";
import { seaAir, seaIceCm, packAt, iceGrid, fastOver, toByte, ofByte, cellHash, SEA_LOOKS, seaOpens } from "./seaice.js";
import { BEARS_CM } from "./ice.js";
import { curved } from "./curvature.js";
import { snowColor } from "./terrain.js";

const NEAR = 160, NEAR_M = 80000, FAR = 64, FAR_M = 480000; // texels, and metres from the middle to the edge
const ICY_LAT = 36; // no sea freezes nearer the equator
const nodes = new Map(); // "lat:lon:day" -> cm: one answer for each degree, whoever asks
let nodesDay = 0;

/** The climate map for as far round as the sea's air is read from, wherever the sea could freeze. */
export const ensureSeaIce = (lat, lon) => (Math.abs(lat) < ICY_LAT - 5 ? null : ensureKoppen(Math.max(-83, Math.min(83, lat)), lon, SEA_LOOKS + 5));

/** How thick, between the whole degrees round a place. step: see seaIceCm. */
export function seaCmAt(lat, lon, unix, step = 1) {
  if (Math.abs(lat) < ICY_LAT || Math.abs(lat) >= 89) return Math.abs(lat) >= 89 ? 300 : 0;
  const day = Math.floor(unix / 86400);
  if (day !== nodesDay) { nodes.clear(); nodesDay = day; }
  const wide = Math.abs(lat) > 60 ? 2 : 1, i = Math.floor(lat), j = Math.floor(lon / wide), u = lat - i, v = lon / wide - j;
  const at = (la, lo) => {
    const l = ((((lo * wide + 180) % 360) + 360) % 360) - 180, key = `${la}:${l}:${step}`;
    let c = nodes.get(key);
    if (c === undefined) nodes.set(key, (c = seaIceCm(seaAir(la, l, koppenAt), la, unix, step)));
    return c;
  };
  return (at(i, j) * (1 - v) + at(i, j + 1) * v) * (1 - u) + (at(i + 1, j) * (1 - v) + at(i + 1, j + 1) * v) * u;
}

const texture = (data, n) => { const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
/** A channel of a texture at (x, z), read as the GPU reads it. */
function read(d, n, m, x, z, ch) {
  const px = Math.min(n - 1, Math.max(0, ((x / m + 1) / 2) * n - 0.5)), pz = Math.min(n - 1, Math.max(0, ((z / m + 1) / 2) * n - 0.5));
  const i = Math.min(n - 2, Math.floor(px)), j = Math.min(n - 2, Math.floor(pz)), u = px - i, v = pz - j, g = (a, b) => d[((j + b) * n + i + a) * 4 + ch];
  return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v;
}

/** The ice on the sea of a world, or null where there's none for 480 km round. */
export function buildSeaIce(frame, heightAt, unix = Date.now() / 1000) {
  if (Math.abs(frame.lat0) < ICY_LAT - 5) return null;
  let any = false;
  const fill = (n, m, near) => {
    const d = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (((i + 0.5) / n) * 2 - 1) * m, z = (((j + 0.5) / n) * 2 - 1) * m, ll = frame.toLatLon(x, z);
      const b = toByte(seaCmAt(Math.max(-90, Math.min(90, ll.lat)), ll.lon, unix)), o = (j * n + i) * 4;
      d[o] = b; d[o + 1] = near ? Math.round(255 * fastOver(-heightAt(x, z))) : 0; d[o + 3] = 255;
      any ||= b > 0;
    }
    return d;
  };
  const far = fill(FAR, FAR_M, false);
  if (!any) return null;
  const near = fill(NEAR, NEAR_M, true), grid = iceGrid(frame.lat0, frame.lon0);
  const inNear = (x, z) => Math.abs(x) < NEAR_M * 0.98 && Math.abs(z) < NEAR_M * 0.98;
  const cmAt = (x, z) => ofByte(inNear(x, z) ? read(near, NEAR, NEAR_M, x, z, 0) : read(far, FAR, FAR_M, x, z, 0));
  const fastAt = (x, z) => (inNear(x, z) ? read(near, NEAR, NEAR_M, x, z, 1) / 255 : 0);
  /** At (x, z), if it's sea: { cm, fast, ice (a floe, not a lead), bears, ridge }. */
  function at(x, z) {
    const cm = cmAt(x, z);
    if (cm <= 0) return null;
    const fast = fastAt(x, z), p = packAt(x * grid.kx + grid.gx, -z + grid.gz, cm, fast);
    return { cm, fast, ice: p.ice, bears: p.ice && cm >= BEARS_CM, ridge: p.ridge };
  }

  // Blocks heaped along the ridges near you: where they stand is the place's own, so everyone's are the same.
  const MOST = 420, STEP = 9, REACH = 260;
  const geo = new THREE.IcosahedronGeometry(1, 0), mat = curved(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), "-seaice");
  const blocks = new THREE.InstancedMesh(geo, mat, MOST), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), c = new THREE.Color(), put = { x: Infinity, z: 0 };
  blocks.frustumCulled = false; blocks.count = 0;
  function place(x, z) {
    if (Math.hypot(x - put.x, z - put.z) < 30) return;
    put.x = x; put.z = z;
    const qx = x * grid.kx + grid.gx, qz = -z + grid.gz, i0 = Math.round(qx / STEP), j0 = Math.round(qz / STEP), R = Math.ceil(REACH / STEP);
    let n = 0;
    for (let j = -R; j <= R && n < MOST; j++) for (let i = -R; i <= R && n < MOST; i++) {
      if (i * i + j * j > R * R) continue;
      const h = cellHash(i0 + i, j0 + j, 3), gx = (i0 + i + (h & 255) / 255) * STEP, gz = (j0 + j + ((h >>> 8) & 255) / 255) * STEP;
      const wx = (gx - grid.gx) / grid.kx, wz = -(gz - grid.gz);
      if (heightAt(wx, wz) > -1) continue;
      const s = at(wx, wz);
      const lone = s?.cm > 50 && (h & 0xfff) < 90; // and on thick old ice, a few far from any ridge, where one was once
      if (!s?.bears || s.cm < 25 || (s.ridge < 0.35 && !lone)) continue;
      const k = ((h >>> 16) & 255) / 255, size = (0.7 + 2.2 * k * k) * (0.6 + 0.6 * s.ridge) * Math.min(1.8, 0.8 + s.cm / 150);
      E.set(k * 2, (h >>> 24) / 40, k * 5); Q.setFromEuler(E);
      M.compose(new THREE.Vector3(wx, size * 0.25, wz), Q, new THREE.Vector3(size * 1.5, size * 0.8, size));
      blocks.setMatrixAt(n, M);
      blocks.setColorAt(n++, k > 0.7 ? c.setRGB(0.8, 1.15, 1.25) : snowColor(c, k));
    }
    blocks.count = n;
    blocks.instanceMatrix.needsUpdate = true;
    if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true;
  }
  const textures = { near: texture(near, NEAR), far: texture(far, FAR), nearM: NEAR_M, farM: FAR_M };
  return {
    at, cmAt, grid, textures, mesh: blocks, place,
    /** The first month the sea's usually open at (x, z), or null. */
    opens(x, z) { const ll = frame.toLatLon(x, z); return seaOpens(seaAir(ll.lat, ll.lon, koppenAt), ll.lat, unix); },
    dispose() { textures.near.dispose(); textures.far.dispose(); },
  };
}

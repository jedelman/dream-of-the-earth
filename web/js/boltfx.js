// Lightning you can see and hear (12-16; the computing is lightning.js): the bolts that strike the ground near you, a
// flicker of light on the land when a flash is close, and the thunder, late by the distance. The flashes inside the
// clouds are the sky shader's; since 12-21 some of them crawl out along the cloud base (spider lightning), drawn here.
import * as THREE from "three";
import { curved, TWO_R } from "./curvature.js";
import { TRANSPARENT_LAYER } from "./skyshader.js";
import { flashesNear, flashGlow, boltPath, crawlerPath, crawlSpread, thunderDelay, slotOf, placeOfAir, FLASH_LEN, THUNDER_KM } from "./lightning.js";
import { airKm } from "./weather.js";

export const BOLT_KM = 30; // bolts are drawn out to here

/**
 * The bolts and the thunder. tick() once a frame with { unix, camera, ll (the camera's place), frame, weather(lat, lon)
 * → { storm, base }, groundAt(x, z) → metres, thunder(km, delay), heard(km) }; returns how much a near flash lights
 * the land (0..1), for the scene's light.
 */
export function makeBolts(scene) {
  const group = new THREE.Group();
  group.layers.set(TRANSPARENT_LAYER);
  scene.add(group);
  const core = curved(new THREE.MeshBasicMaterial({ color: 0xf4f2ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), "-bolt");
  const halo = curved(new THREE.MeshBasicMaterial({ color: 0x8f7dff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), "-bolthalo");
  let slot = -1, flashes = [];
  const shown = new Map(); // flash key → { mesh, flash }
  const heardOf = new Set();
  const state = { flashes: 0, bolts: 0, crawlers: 0, light: 0, nearest: null, list: [], unix: 0, crawling: null };

  // A ribbon along each line, turned to face the eye, w metres wide (wider far off so it stays a line on screen).
  function ribbon(lines, w, cam) {
    const pos = [], idx = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const line of lines) for (let i = 0; i + 1 < line.length; i++) {
      a.set(...line[i]); b.set(...line[i + 1]);
      d.subVectors(b, a);
      v.subVectors(a, cam);
      s.crossVectors(d, v).normalize().multiplyScalar(w * (i === line.length - 2 ? 0.6 : 1) / 2);
      const k = pos.length / 3;
      pos.push(a.x - s.x, a.y - s.y, a.z - s.z, a.x + s.x, a.y + s.y, a.z + s.z, b.x - s.x, b.y - s.y, b.z - s.z, b.x + s.x, b.y + s.y, b.z + s.z);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  // A crawler's segments as camera-facing quads, in the order the spread reaches them (so a draw range grows it), each
  // as wide as its distance needs to stay a line on screen. Returns { geometry, ts (each quad's spread) }.
  function ribbonSegs(segs, cam, scale, at) {
    const pos = [], idx = [], ts = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const g of [...segs].sort((x, y) => x.t - y.t)) {
      a.set(...at(g.a)); b.set(...at(g.b));
      d.subVectors(b, a);
      v.subVectors(a, cam);
      const w = Math.max(10, v.length() * 0.004) * scale * (1 - 0.5 * g.t); // thinning toward its tips
      s.crossVectors(d, v).normalize().multiplyScalar(w / 2);
      const k = pos.length / 3;
      pos.push(a.x - s.x, a.y - s.y, a.z - s.z, a.x + s.x, a.y + s.y, a.z + s.z, b.x - s.x, b.y - s.y, b.z - s.z, b.x + s.x, b.y + s.y, b.z + s.z);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      ts.push(g.t);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(idx);
    return { geometry, ts };
  }

  // A crawler: along the cloud base over its flash, spreading out.
  function showCrawler(f, o, p, w, ground) {
    const cam = o.camera.position;
    const y = Math.max(ground + 500, w.base + 120);
    const path = crawlerPath(f.seed, y);
    const at = (q) => [p.x + q[0], q[1], p.z + q[2]];
    const c = ribbonSegs(path.segs, cam, 1, at), h = ribbonSegs(path.segs, cam, 6, at);
    const m = new THREE.Group();
    const cm = new THREE.Mesh(c.geometry, core.clone()), hm = new THREE.Mesh(h.geometry, halo.clone());
    // Like a bolt, it shines through the rain and cloud between, but a hill standing between you and its flash hides it.
    let open = true;
    for (let k = 1; k < 24 && open; k++) {
      const u = k / 24, x = cam.x + (p.x - cam.x) * u, z = cam.z + (p.z - cam.z) * u;
      if (o.groundAt(x, z) > cam.y + (y - cam.y) * u) open = false;
    }
    for (const x of [cm, hm]) { x.frustumCulled = false; x.layers.set(TRANSPARENT_LAYER); x.material.depthTest = !open; x.geometry.setDrawRange(0, 0); m.add(x); }
    m.layers.set(TRANSPARENT_LAYER);
    m.userData = { ts: c.ts, path, near: Math.min(...path.segs.map((g) => Math.hypot(p.x + g.b[0] - cam.x, g.b[1] - cam.y, p.z + g.b[2] - cam.z))) / 1000 };
    group.add(m);
    return m;
  }

  function show(f, o) {
    const pl = placeOfAir(f.qx, f.qz, o.unix, o.ll.lon), p = o.frame.toLocal(pl.lat, pl.lon);
    const w = o.weather(pl.lat, pl.lon), ground = o.groundAt(p.x, p.z);
    if (f.crawl) return showCrawler(f, o, p, w, ground);
    const cam = o.camera.position, dist = Math.hypot(p.x - cam.x, p.z - cam.z);
    // Past the horizon the Earth's curve hides the foot of a bolt, so it ends where it goes out of sight (drawn through
    // the rain, nothing else would hide it).
    const reach = Math.sqrt(TWO_R * Math.max(1, cam.y - ground)), hidden = dist > reach ? (dist - reach) ** 2 / TWO_R : 0;
    const top = Math.max(ground + 600, w.base + 300), bottom = Math.min(top - 200, ground + hidden);
    const path = boltPath(f.seed, top, bottom);
    const at = (q) => [p.x + q[0], q[1], p.z + q[2]];
    const lines = [path.main.map(at), ...path.forks.map((fk) => fk.map(at))];
    const wCore = Math.max(10, dist * 0.0035);
    const m = new THREE.Group();
    const c = new THREE.Mesh(ribbon(lines, wCore, cam), core.clone()), h = new THREE.Mesh(ribbon(lines, wCore * 6, cam), halo.clone());
    // A bolt shines through the rain and the cloud between (they'd otherwise hide it), but not through hills: when the land
    // stands between you and where it strikes, it's depth-tested like anything else.
    let open = true;
    for (let k = 1; k < 24 && open; k++) {
      const u = k / 24, x = cam.x + (p.x - cam.x) * u, z = cam.z + (p.z - cam.z) * u;
      if (o.groundAt(x, z) > cam.y + (ground + 60 - cam.y) * u) open = false;
    }
    for (const x of [c, h]) { x.frustumCulled = false; x.layers.set(TRANSPARENT_LAYER); x.material.depthTest = !open; m.add(x); }
    m.layers.set(TRANSPARENT_LAYER);
    group.add(m);
    return m;
  }
  function drop(key) {
    const s = shown.get(key);
    if (!s) return;
    group.remove(s.mesh);
    s.mesh.traverse((x) => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } });
    shown.delete(key);
  }

  return {
    group,
    state,
    tick(o) {
      const [qx, qz] = airKm(o.ll.lat, o.ll.lon, o.unix);
      const sNow = slotOf(o.unix);
      if (sNow !== slot) {
        // A new slot: which cells around flash in it (each asks the weather once, where its flash would be).
        slot = sNow;
        heardOf.clear(); // the last slot's flashes are all over
        flashes = flashesNear(qx, qz, BOLT_KM, o.unix, (fx, fz) => { const pl = placeOfAir(fx, fz, o.unix, o.ll.lon); return o.weather(pl.lat, pl.lon).storm; })
          .map((f) => ({ ...f, km: Math.hypot(f.qx - qx, f.qz - qz), key: `${f.ix}:${f.iz}:${slot}` }));
        state.flashes = flashes.length;
        state.nearest = flashes.length ? Math.min(...flashes.map((f) => f.km)) : null;
        state.list = flashes.map((f) => ({ km: Math.round(f.km * 10) / 10, east: f.qx - qx, north: f.qz - qz, ground: f.ground, crawl: f.crawl, start: f.start }));
      }
      let light = 0;
      for (const f of flashes) {
        const g = flashGlow(o.unix - f.start);
        if (o.unix >= f.start && !heardOf.has(f.key)) {
          heardOf.add(f.key);
          if (f.km <= THUNDER_KM) { o.thunder(f.km, thunderDelay(f.km)); o.heard?.(f.km, thunderDelay(f.km)); }
        }
        light = Math.max(light, g * Math.max(0, 1 - f.km / 12) ** 2);
        if (f.crawl && o.unix >= f.start && o.unix - f.start <= FLASH_LEN) {
          if (!shown.has(f.key)) {
            const mesh = show(f, o);
            shown.set(f.key, { mesh, flash: f });
            state.crawlers++;
            const pth = mesh.userData.path;
            state.crawling = { km: Math.round(f.km * 10) / 10, run: Math.round(pth.km * 10) / 10, heading: pth.heading, near: Math.round(mesh.userData.near * 10) / 10, legs: pth.segs.length };
            o.crawled?.(f.km, pth);
          }
          const s = shown.get(f.key), ts = s.mesh.userData.ts, spread = crawlSpread(o.unix - f.start);
          let n = 0;
          while (n < ts.length && ts[n] <= spread + 1e-6) n++;
          // It lights up as it runs out, then flickers with its flash's strokes, never quite dark until it's over.
          const gc = Math.max(g, 0.35 * (1 - (o.unix - f.start) / FLASH_LEN));
          for (const x of s.mesh.children) x.geometry.setDrawRange(0, n * 6);
          s.mesh.children[0].material.opacity = Math.min(1, gc * 1.3);
          s.mesh.children[1].material.opacity = 0.4 * gc;
          light = Math.max(light, gc * 0.8 * Math.max(0, 1 - s.mesh.userData.near / 10) ** 2);
        }
        if (f.ground && g > 0.02) {
          if (!shown.has(f.key)) { shown.set(f.key, { mesh: show(f, o), flash: f }); state.bolts++; }
          const s = shown.get(f.key);
          s.mesh.children[0].material.opacity = Math.min(1, g * 1.4);
          s.mesh.children[1].material.opacity = 0.45 * g;
        }
      }
      for (const [key, s] of shown) if (o.unix - s.flash.start > FLASH_LEN || !flashes.includes(s.flash)) drop(key);
      state.light = light;
      state.unix = o.unix;
      return light;
    },
  };
}

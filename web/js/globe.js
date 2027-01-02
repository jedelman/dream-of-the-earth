// The whole Earth, for when you zoom far enough out: a faceted low-poly globe
// coloured and lifted by real elevation (relief exaggerated so it reads at this
// scale), the ley grid wrapped around it in gold, an atmosphere glow, the real
// sun on the day side, the real Moon on the night side (12-25), and a sparkle
// where you are.
import { stars as realStars, starColour, sidereal } from "./stars.js";
import * as THREE from "three";
import { fetchDecoded, groundColor, snowColor } from "./terrain.js";
import { ensureKoppen } from "./koppen.js";
import { seaCmAt } from "./seaicefx.js";
import { lonLatToTile, latLonToVec, vecToLatLon, R_EARTH } from "./geo.js";
import { network, greatCircle } from "./ley.js";
import { subsolarPoint } from "./sun.js";
import { ovalRing, kpAt } from "./aurora.js";
import { sublunarPoint, skyClock } from "./astro.js";
import { MOONLIGHT, MOON_GLOBE, moonOnGlobe, moonFromOrbit } from "./moonlight.js";

const RELIEF = 25; // vertical exaggeration
const Z = 2; // 4×4 tiles: the whole world at ~39 km a pixel

async function worldHeights() {
  const n = 2 ** Z, size = 256 * n;
  const h = new Float32Array(size * size);
  await Promise.all(
    Array.from({ length: n * n }, (_, i) => fetchDecoded(Z, i % n, Math.floor(i / n)).then((t) => {
      if (!t) return;
      const tx = i % n, ty = Math.floor(i / n);
      for (let y = 0; y < 256; y++) h.set(t.subarray(y * 256, y * 256 + 256), (ty * 256 + y) * size + tx * 256);
    }).catch(() => {})),
  );
  return (lat, lon) => {
    if (lat > 85) return 0; // Arctic sea ice
    if (lat < -85) return 2800; // the Antarctic plateau
    const t = lonLatToTile(lon, lat, Z);
    const x = Math.min(size - 1, Math.max(0, Math.floor(t.x * 256))), y = Math.min(size - 1, Math.max(0, Math.floor(t.y * 256)));
    return h[y * size + x];
  };
}

export function buildGlobe() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05030f);
  const camera = new THREE.PerspectiveCamera(50, 1, 5000, 2e8);
  camera.up.set(0, 0, 1); // north up (the globe uses z toward the north pole)
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
  // The Moon (12-25): its light on the night side, by its phase, and itself, hung in space the way it really is. It's 8°
  // across, as in the dream's sky; a real ball lit from where the Sun is, so its phase comes out right by itself.
  const moonLight = new THREE.DirectionalLight(new THREE.Color().setRGB(...MOONLIGHT.blue), 0);
  const MOON_AT = 8e7, moonUni = { uSun: { value: new THREE.Vector3(1, 0, 0) } };
  const moonBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(MOON_AT * Math.tan((4 * Math.PI) / 180), 6),
    new THREE.ShaderMaterial({
      uniforms: moonUni,
      vertexShader: "varying vec3 vN; void main() { vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; varying vec3 vN;
        void main() {
          vec3 n = normalize(vN);
          float day = floor(smoothstep(-0.04, 0.3, dot(n, uSun)) * 4.0 + 0.5) / 4.0; // banded, like the rest
          float seas = smoothstep(0.1, 0.35, sin(n.x * 5.0 + 1.7) * sin(n.y * 4.0 + 0.6) + 0.5 * sin(n.z * 7.0 + n.x * 3.0));
          gl_FragColor = vec4(mix(vec3(0.05, 0.05, 0.1), vec3(0.95, 0.93, 0.86) * (1.0 - 0.28 * seas), day), 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false, // after the stars, before the Earth, which covers it
    }),
  );
  moonBall.renderOrder = -1;
  moonBall.frustumCulled = false;
  scene.add(sun, moonLight, moonBall, new THREE.AmbientLight(0x5a4a8a, 0.35));
  const glint = { uMoon: { value: new THREE.Vector3(1, 0, 0) }, uSunAt: { value: new THREE.Vector3(1, 0, 0) }, uPool: { value: 0 } };
  let moonOn = true, heightOf = null;
  const moonState = { light: 0, pool: false, lit: 0, waxing: true, under: { lat: 0, lon: 0 }, inView: false }, moonClock = { at: -Infinity };

  // The real stars (stars.js), standing still while the Earth turns under them (update).
  const sp = new Float32Array(realStars.length * 3), sc = new Float32Array(realStars.length * 3);
  realStars.forEach((s, i) => {
    sp.set(s.v.map((x) => x * 9e7), i * 3);
    sc.set(starColour(s.bv).map((x) => x * Math.min(1, Math.max(0.12, 1.1 - 0.2 * s.mag))), i * 3);
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ vertexColors: true, size: 1.5, sizeAttenuation: false, depthWrite: false }));
  stars.renderOrder = -2;
  scene.add(stars);

  // The ley grid, a little above the surface: one set of lines per class,
  // brighter for the rarer ones. From far out only the two rarest show, so the
  // planet isn't lost in a net of gold.
  const c = new THREE.Color();
  const classLines = new Map();
  for (const line of network().lines) {
    if (!classLines.has(line.cls.id)) classLines.set(line.cls.id, { rank: line.cls.rank, pos: [] });
    const pts = greatCircle(line.a, line.b, 1);
    for (let i = 0; i < pts.length - 1; i++)
      for (const p of [pts[i], pts[i + 1]]) classLines.get(line.cls.id).pos.push(p[0] * R_EARTH * 1.012, p[1] * R_EARTH * 1.012, p[2] * R_EARTH * 1.012);
  }
  const leyMeshes = [];
  let leyOn = true; // the ley grid shows only to someone wearing a prism
  for (const { rank, pos } of classLines.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color().setHSL(0.11, 1, 0.3 + 0.08 * rank), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.rank = rank;
    leyMeshes.push(m);
    scene.add(m);
  }

  // Atmosphere: a rim of light, brighter on the day side.
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(R_EARTH * 1.035, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new THREE.Vector3(1, 0, 0) }, uMoon: { value: new THREE.Vector4(0, 0, 0, 0) } }, // uMoon: the way to it, and how bright
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN; varying vec3 vW;
        void main() { vN = normalize(position); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uSun; uniform vec4 uMoon; varying vec3 vN; varying vec3 vW;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 v = normalize(cameraPosition - vW);
          float rim = pow(1.0 - abs(dot(vN, v)), 3.0);
          float day = 0.25 + 0.75 * smoothstep(-0.25, 0.4, dot(vN, uSun));
          gl_FragColor = vec4(mix(vec3(0.5, 0.3, 1.0), vec3(1.0, 0.5, 0.72), day) * rim * day * 0.9 + vec3(0.25, 0.42, 0.8) * rim * uMoon.w * 0.4 * smoothstep(-0.1, 0.5, dot(vN, uMoon.xyz)) * (1.0 - smoothstep(-0.25, 0.1, dot(vN, uSun))), rim * day);
        }`,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(atmo);

  // The aurora (12-20): the oval round each magnetic pole as a ring of green light on the night side, a little above
  // the land. aurora.js says where it is and how bright each part (what someone standing under it there would see).
  const RING_N = 96, RING_LIFT = R_EARTH * 1.03;
  const ringPos = new Float32Array(2 * RING_N * 3 * 3), ringCol = new Float32Array(2 * RING_N * 3 * 3), ringIdx = [];
  for (let h = 0; h < 2; h++)
    for (let i = 0; i < RING_N; i++) {
      const a = (h * RING_N + i) * 3, b = (h * RING_N + ((i + 1) % RING_N)) * 3;
      ringIdx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute("position", new THREE.BufferAttribute(ringPos, 3));
  ringGeo.setAttribute("color", new THREE.BufferAttribute(ringCol, 3));
  ringGeo.setIndex(ringIdx);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ring.frustumCulled = false;
  ring.renderOrder = 5;
  scene.add(ring);
  const ringState = { at: -Infinity, parts: [[], []], mids: [[], []], kp: 0, north: 0, south: 0 };
  function updateRing(unix, sub, t) {
    if (Math.abs(unix - ringState.at) > 20) { // the oval moves with the hours, not the frames
      ringState.at = unix;
      ringState.kp = kpAt(unix);
      for (let h = 0; h < 2; h++) {
        const parts = ovalRing(unix, sub, h === 1, RING_N);
        ringState.parts[h] = parts;
        ringState.mids[h] = parts.map((p) => new THREE.Vector3(...latLonToVec(p.mid.lat, p.mid.lon)));
        parts.forEach((p, i) => [p.lo, p.mid, p.hi].forEach((q, r) => {
          const v = latLonToVec(q.lat, q.lon);
          ringPos.set([v[0] * RING_LIFT, v[1] * RING_LIFT, v[2] * RING_LIFT], ((h * RING_N + i) * 3 + r) * 3);
        }));
      }
      ringGeo.attributes.position.needsUpdate = true;
    }
    const busy = ringState.kp / 9;
    for (let h = 0; h < 2; h++) {
      let seen = 0;
      ringState.parts[h].forEach((p, i) => {
        // Rays run round the ring, slowly; a brighter knot drifts along it.
        const k = Math.min(1, p.strength * 1.7) * (0.78 + 0.22 * Math.sin(t * 1.1 + i * 0.9) * Math.sin(t * 0.37 - i * 0.23));
        const o = (h * RING_N + i) * 9;
        ringCol.set([0.04 * k, 0.36 * k, 0.14 * k, 0.1 * k, 0.9 * k, 0.38 * k, (0.18 + 0.7 * busy) * 0.5 * k, (0.5 - 0.3 * busy) * 0.5 * k, 0.3 * k], o);
        if (p.strength > seen && facing(ringState.mids[h][i])) seen = p.strength;
      });
      ringState[h ? "south" : "north"] = seen;
    }
    ringGeo.attributes.color.needsUpdate = true;
  }

  // You are here.
  const markerGeo = new THREE.BufferGeometry();
  markerGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const marker = new THREE.Points(markerGeo, new THREE.PointsMaterial({ color: 0xfff3b0, size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
  marker.renderOrder = 10;
  scene.add(marker);

  // The Earth itself loads once (16 tiles) the first time you zoom out this far.
  // Cairns your mutuals left: a dot of each one's colour, only on the side of the planet facing you.
  const MARKS = 256, LIFT = R_EARTH * 1.02;
  const markPos = new Float32Array(MARKS * 3), markCol = new Float32Array(MARKS * 4); // RGBA: alpha hides the far side
  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute("position", new THREE.BufferAttribute(markPos, 3));
  markGeo.setAttribute("color", new THREE.BufferAttribute(markCol, 4));
  markGeo.setDrawRange(0, 0);
  const marks = new THREE.Points(markGeo, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true })); // its maker's colour, not washed out by the land
  marks.renderOrder = 9;
  marks.frustumCulled = false;
  scene.add(marks);
  let markList = []; // [{ a, v (unit vector), color }]
  const facing = (v) => camera.position.dot(v) - LIFT > 0; // the camera is on v's side of the planet
  function setMarks(list) {
    markList = list.slice(0, MARKS).map((a) => ({ a, v: new THREE.Vector3(...latLonToVec(a.lat, a.lon)), color: new THREE.Color().setHSL(a.hue / 360, 0.95, 0.55) }));
    markList.forEach((m, k) => markPos.set([m.v.x * LIFT, m.v.y * LIFT, m.v.z * LIFT], k * 3));
    markGeo.setDrawRange(0, markList.length);
    markGeo.attributes.position.needsUpdate = true;
  }
  // Mutuals in the dream right now: pale cyan dots that move as their intents say.
  const FLOCK = 64, flockPos = new Float32Array(FLOCK * 3), flockCol = new Float32Array(FLOCK * 4);
  const flockGeo = new THREE.BufferGeometry();
  flockGeo.setAttribute("position", new THREE.BufferAttribute(flockPos, 3));
  flockGeo.setAttribute("color", new THREE.BufferAttribute(flockCol, 4));
  flockGeo.setDrawRange(0, 0);
  const flockDots = new THREE.Points(flockGeo, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true }));
  flockDots.renderOrder = 9;
  flockDots.frustumCulled = false;
  scene.add(flockDots);
  let flockList = []; // [{ m, v }]
  function setFlock(list) {
    flockList = list.slice(0, FLOCK).map((m) => ({ m, v: new THREE.Vector3(...latLonToVec(m.lat, m.lon)) }));
    flockList.forEach((f, k) => flockPos.set([f.v.x * LIFT, f.v.y * LIFT, f.v.z * LIFT], k * 3));
    flockGeo.setDrawRange(0, flockList.length);
    flockGeo.attributes.position.needsUpdate = true;
  }
  // Shrines you've found: dots in the colour of what they do.
  const SHRINE_MAX = 128, shrinePos = new Float32Array(SHRINE_MAX * 3), shrineCol = new Float32Array(SHRINE_MAX * 4);
  const shrineGeo = new THREE.BufferGeometry();
  shrineGeo.setAttribute("position", new THREE.BufferAttribute(shrinePos, 3));
  shrineGeo.setAttribute("color", new THREE.BufferAttribute(shrineCol, 4));
  shrineGeo.setDrawRange(0, 0);
  const shrineDots = new THREE.Points(shrineGeo, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true }));
  shrineDots.renderOrder = 9;
  shrineDots.frustumCulled = false;
  scene.add(shrineDots);
  let shrineList = []; // [{ s, v, color }]
  /** list: [{ lat, lon, colour (hex), ... }] */
  function setShrines(list) {
    shrineList = list.slice(0, SHRINE_MAX).map((s) => ({ s, v: new THREE.Vector3(...latLonToVec(s.lat, s.lon)), color: new THREE.Color(s.colour) }));
    shrineList.forEach((m, k) => shrinePos.set([m.v.x * LIFT, m.v.y * LIFT, m.v.z * LIFT], k * 3));
    shrineGeo.setDrawRange(0, shrineList.length);
    shrineGeo.attributes.position.needsUpdate = true;
  }
  /** What's nearest a point on screen (x, y in 0..width, 0..height), within maxPx, on the near side: { cairn }, { mutual } or { shrine }, or null. */
  function pick(x, y, width, height, maxPx = 28) {
    let best = null, bestD = maxPx;
    const p = new THREE.Vector3();
    const near = (v) => { p.copy(v).multiplyScalar(LIFT).project(camera); return Math.hypot(((p.x + 1) / 2) * width - x, ((1 - p.y) / 2) * height - y); };
    for (const m of markList) { if (!facing(m.v)) continue; const d = near(m.v); if (d < bestD) { best = { cairn: m.a }; bestD = d; } }
    for (const f of flockList) { if (!facing(f.v)) continue; const d = near(f.v); if (d < bestD) { best = { mutual: f.m }; bestD = d; } }
    for (const m of shrineList) { if (!facing(m.v)) continue; const d = near(m.v); if (d < bestD) { best = { shrine: m.s }; bestD = d; } }
    return best;
  }

  let earth = null, loading = null;
  function load() {
    if (loading) return loading;
    // The whole climate map (72 small tiles) for the biomes.
    const allTiles = Promise.all([-75, -45, -15, 15, 45, 75].flatMap((la) => [-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165].map((lo) => ensureKoppen(la, lo, 1))));
    loading = Promise.all([worldHeights(), allTiles]).then(([heights]) => {
      heightOf = heights;
      const unixNow = Date.now() / 1000;
      // Detail subdivides each of the 20 faces linearly: (31 + 1)² × 20 = 20,480 facets.
      const geo = new THREE.IcosahedronGeometry(R_EARTH, 31);
      const pos = geo.attributes.position;
      const cols = new Float32Array(pos.count * 3), wet = new Float32Array(pos.count);
      const v = new THREE.Vector3(), ice = new THREE.Color();
      for (let i = 0; i < pos.count; i += 3) {
        // One colour per facet, from its centre; each vertex lifted by its own height.
        let clat = 0, ch = 0;
        const clon = [];
        const lls = [];
        for (let k = 0; k < 3; k++) {
          v.fromBufferAttribute(pos, i + k);
          const ll = vecToLatLon([v.x, v.y, v.z]);
          const h = heightOf(ll.lat, ll.lon);
          lls.push(h);
          v.setLength(R_EARTH + Math.max(0, h) * RELIEF);
          pos.setXYZ(i + k, v.x, v.y, v.z);
          clat += ll.lat / 3; ch += h / 3; clon.push(ll.lon);
        }
        const steep = Math.max(...lls) - Math.min(...lls) > 1800;
        // From orbit, the ocean is water, not seafloor: bright in the shallows, deep offshore.
        // Mean longitude of the facet's corners (careful across the date line).
        const lon0 = clon[0], own = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
        const lonMean = ((lon0 + clon.reduce((s, l) => s + (((l - lon0 + 540) % 360) - 180), 0) / 3 + 540) % 360) - 180;
        let iced = false;
        if (ch < 0) {
          c.setHSL(0.56 + 0.06 * Math.min(1, -ch / 5000), 0.85, 0.5 - 0.28 * Math.min(1, -ch / 4000));
          const cm = seaCmAt(clat, lonMean, unixNow, 5); // the sea's ice in its season (1-2): whiter as it thickens, ragged at its edge
          iced = cm > 6 + 24 * own;
          if (iced) c.lerp(snowColor(ice, own), 0.62 + 0.3 * Math.min(1, cm / 90));
        } else {
          groundColor(c, clat, lonMean, ch, 0, steep, unixNow, own); // as the season has it: a white north in January
        }
        for (let k = 0; k < 3; k++) { cols.set([c.r, c.g, c.b], (i + k) * 3); wet[i + k] = ch < 0 && !iced ? 1 : 0; }
      }
      geo.setAttribute("aWet", new THREE.BufferAttribute(wet, 1));
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      // The Moon's light on the sea, seen from orbit: a banded silver pool where the water mirrors it, on the night side.
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, glint);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aWet; varying float vWet; varying vec3 vAt;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWet = aWet; vAt = position;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWet; varying vec3 vAt; uniform vec3 uMoon, uSunAt; uniform float uPool;")
          .replace("#include <opaque_fragment>", /* glsl */ `
          if (uPool > 0.003 && vWet > 0.5) {
            vec3 n = normalize(vAt), h = normalize(normalize(cameraPosition - vAt) + uMoon);
            float k = pow(max(0.0, dot(n, h)), ${(MOON_GLOBE.tight * 4).toFixed(1)}) * smoothstep(0.0, 0.1, dot(n, uMoon)) * smoothstep(-0.05, -0.25, dot(n, uSunAt));
            vec3 cell = floor(n * 90.0); // patches of sea ~70 km across, some catching more of it than others: glitter, not a disc
            float catches = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55);
            outgoingLight += vec3(${MOONLIGHT.high.map((v) => v.toFixed(3)).join(", ")}) * uPool * floor(k * (0.55 + 0.9 * catches) * 5.0 + 0.5) / 5.0;
          }
          #include <opaque_fragment>`);
      };
      earth = new THREE.Mesh(geo, mat);
      scene.add(earth);
    });
    return loading;
  }

  const eyeAt = [0, 0, 0], inView = new THREE.Vector3();
  function updateMoon(unix, sv) {
    if (Math.abs(unix - moonClock.at) > 5) {
      const c = skyClock(unix), under = sublunarPoint(unix);
      Object.assign(moonClock, { at: unix, v: latLonToVec(under.lat, under.lon) });
      Object.assign(moonState, { lit: c.moonLit, waxing: c.waxing, under });
    }
    const mv = moonClock.v, on = moonOn ? moonOnGlobe(moonState.lit) : 0;
    moonLight.position.set(mv[0] * 1e8, mv[1] * 1e8, mv[2] * 1e8);
    moonLight.intensity = MOON_GLOBE.land * on;
    atmo.material.uniforms.uMoon.value.set(...mv, on);
    glint.uMoon.value.set(...mv);
    glint.uSunAt.value.set(...sv);
    glint.uPool.value = MOON_GLOBE.pool * on;
    moonUni.uSun.value.set(...sv);
    moonBall.visible = moonOn;
    moonBall.position.set(...mv).multiplyScalar(MOON_AT).add(camera.position); // far away: the same way from wherever you look
    camera.updateMatrixWorld();
    camera.position.toArray(eyeAt);
    const sea = (n) => { if (!heightOf) return false; const ll = vecToLatLon(n); return heightOf(ll.lat, ll.lon) < 0; };
    Object.assign(moonState, moonFromOrbit({ eye: eyeAt.map((v) => v / R_EARTH), moon: mv, sun: sv, lit: moonOn ? moonState.lit : 0, sea }));
    inView.copy(moonBall.position).project(camera);
    // In the picture, and not behind the Earth.
    const c = eyeAt.reduce((s, v, i) => s + v * mv[i], 0), clear = c > 0 || Math.hypot(...eyeAt.map((v, i) => v - c * mv[i])) > R_EARTH;
    moonState.inView = moonOn && clear && inView.z < 1 && Math.abs(inView.x) < 1 && Math.abs(inView.y) < 1;
  }

  /** ll: where you are; heading: east/north unit; altitude: metres above the surface; date; aspect. */
  function update(ll, heading, altitude, date, aspect, t) {
    if (!earth) load();
    const s = subsolarPoint(date);
    const sv = latLonToVec(s.lat, s.lon);
    sun.position.set(sv[0] * 1e8, sv[1] * 1e8, sv[2] * 1e8);
    atmo.material.uniforms.uSun.value.set(...sv);
    const here = new THREE.Vector3(...latLonToVec(ll.lat, ll.lon));
    marker.geometry.attributes.position.setXYZ(0, here.x * R_EARTH * 1.015, here.y * R_EARTH * 1.015, here.z * R_EARTH * 1.015);
    marker.geometry.attributes.position.needsUpdate = true;
    marker.material.size = 6 + 3 * Math.sin(t * 3);
    markList.forEach((m, k) => {
      const on = facing(m.v) ? 0.8 + 0.2 * Math.sin(t * 2 + k) : 0;
      markCol.set([m.color.r, m.color.g, m.color.b, on], k * 4);
    });
    if (markList.length) markGeo.attributes.color.needsUpdate = true;
    flockList.forEach((f, k) => flockCol.set([0.62, 0.94, 1, facing(f.v) ? 0.85 + 0.15 * Math.sin(t * 4 + k) : 0], k * 4));
    if (flockList.length) flockGeo.attributes.color.needsUpdate = true;
    shrineList.forEach((m, k) => shrineCol.set([m.color.r, m.color.g, m.color.b, facing(m.v) ? 0.9 : 0], k * 4));
    if (shrineList.length) shrineGeo.attributes.color.needsUpdate = true;
    // Fewer, fainter lines the further out you are.
    const out = THREE.MathUtils.smoothstep(altitude, 2.5e6, 9e6);
    for (const m of leyMeshes) {
      m.visible = leyOn && (m.userData.rank >= 2 || out < 0.95);
      m.material.opacity = (m.userData.rank >= 2 ? 0.85 : 0.6) * (1 - 0.55 * out);
    }
    // Camera: above you, tilted back along your heading when close, swinging to
    // look at the whole planet as you pull away.
    const la = (ll.lat * Math.PI) / 180, lo = (ll.lon * Math.PI) / 180;
    const east = new THREE.Vector3(-Math.sin(lo), Math.cos(lo), 0);
    const north = new THREE.Vector3(-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la));
    const fwd = east.multiplyScalar(heading.e).add(north.multiplyScalar(heading.n)).normalize();
    const far = THREE.MathUtils.smoothstep(altitude, 800e3, 9000e3);
    const tilt = Math.min(0.6, (1.2 * altitude) / R_EARTH) * (1 - far); // ~50° pitch, flattening out with distance
    const dir = here.clone().addScaledVector(fwd, -tilt).normalize();
    camera.position.copy(dir).multiplyScalar(R_EARTH + altitude);
    const target = here.clone().multiplyScalar(R_EARTH * (1 - far));
    camera.up.copy(fwd).lerp(new THREE.Vector3(0, 0, 1), far).normalize();
    camera.lookAt(target);
    camera.aspect = aspect;
    camera.fov = (2 * Math.atan(Math.tan((25 * Math.PI) / 180) * Math.max(1, 0.714 / aspect)) * 180) / Math.PI; // on a tall screen, wide enough to hold the Earth
    camera.updateProjectionMatrix();
    stars.rotation.z = (-sidereal(date.getTime() / 1000) * Math.PI) / 180;
    updateRing(date.getTime() / 1000, s, t);
    updateMoon(date.getTime() / 1000, sv);
  }

  return { scene, camera, update, load, setMarks, setFlock, setShrines, pick, /** The aurora's rings as seen now: { kp, north, south } (the brightest part of each on the side facing you, 0..1). */ aurora: () => ({ kp: ringState.kp, north: ringState.north, south: ringState.south }), showLey: (on) => { leyOn = !!on; }, /** The Moon as it lights the globe now: { light, pool, lit, waxing, under, inView }. */ moon: () => ({ ...moonState, ready: !!earth }), moonOn: (on) => { moonOn = !!on; } };
}

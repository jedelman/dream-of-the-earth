// The sky as one shader. The opaque world is drawn into a texture first; then a
// full-screen pass draws the sky behind it and marches each pixel's ray through
// volumetric clouds on the curved Earth, up to whatever the world put in the way:
// cumulus that tower into storms, rain shafts beneath them, cirrus streaks high
// above, cloud shadows on the ground, sólstafir (shafts of sunlight through the
// gaps, in a second pass), the sun with a banded halo, and stars. The weather is weather.js's,
// riding the prevailing winds on the real clock, so everyone shares one sky.
// Then the transparent things (sea, highways, sparkles) are drawn on top,
// depth-tested against the clouds.
//
// Written for this game from published techniques (Beer-Lambert extinction,
// Henyey-Greenstein scattering, billowy Worley noise eroded by a coverage map),
// not adapted from any one shader.
import * as THREE from "three";
import { makeNoise3 } from "./skynoise.js";
import { weatherField, windKm, northKm, makeOrography, WEATHER_SIZE, WEATHER_KM, CLOUD_BASE, KM_PER_DEG, UPWIND_M, OROGRAPHY_M, LENS_KM, LENS_UP, LENS_HALF, LENS_C, LENS_FOOT, BREEZE_FAR, VALLEY_RISE, declination, MONSOON_LAG, RAIN_EDGE, MONSOON_REACH, MONSOON_SEA, MONSOON_WIND, MONSOON_LON, LAKE_STORM_KM, LAKE_STORM_LAT } from "./weather.js";
import { R_EARTH } from "./geo.js";
import { cloudLight, moonTint, SHADOW } from "./moonlight.js";
import { AURORA_GLSL } from "./auroraglsl.js";
import { HALO_GLSL, dogsOf } from "./halo.js";
import { BOW_GLSL, SHOWER, WET_CLOUD } from "./rainfall.js";
import { STARS_GLSL, MOST_LINES, CELLS, starCells } from "./stars.js";
import { METEORS_GLSL, MOST, meteorColour } from "./meteors.js";
import { BOLT_CELL_KM, FLASH_SLOT, FLASH_ODDS, STORM_FLASH, FLASH_LEN, CELL_OFF } from "./lightning.js";

export const TRANSPARENT_LAYER = 1;

/** The real stars, a cell to a texel (stars.js). */
function starTexture() {
  const tex = new THREE.DataTexture(starCells().data, CELLS * 6, CELLS, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const lerpColor = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)));

/** Zenith and horizon colours for a sun altitude in degrees (the dream's palette). */
export function skyColors(alt) {
  if (alt > 12) return { zenith: new THREE.Color(0x3d3fd6), horizon: new THREE.Color(0xff9ec7) };
  if (alt > -2) { // golden hour into sunset
    const t = (alt + 2) / 14;
    return { zenith: lerpColor(0x2a1a6e, 0x3d3fd6, t), horizon: lerpColor(0xff6a3d, 0xff9ec7, t) };
  }
  if (alt > -12) { // twilight
    const t = (alt + 12) / 10;
    return { zenith: lerpColor(0x070418, 0x2a1a6e, t), horizon: lerpColor(0x1e0f45, 0xff6a3d, t) };
  }
  return { zenith: new THREE.Color(0x070418), horizon: new THREE.Color(0x1e0f45) };
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const fragmentShader = /* glsl */ `
  precision highp sampler3D;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tWeather;
  uniform sampler3D tNoise;
  uniform mat4 uInvProj;
  uniform mat4 uCamWorld;
  uniform vec3 uCam;
  uniform float uLogFar;
  uniform float uLat0, uLon0, uKx, uKz, uWindKm, uNorthKm; // how far the air has come: east or west, and north
  uniform vec3 uKeyDir, uKeyCol; // what lights the clouds and casts their shadows: the Sun, or on a dark night the Moon
  uniform vec3 uSunDir, uSunCol, uAmbTop, uAmbBot, uZenith, uHorizon, uHalo, uSunDisc, uFogCol;
  uniform float uFogNear, uFogFar, uStars, uSunUp, uClouds, uUnder, uSteps, uTime, uFlashOn, uMist;
  uniform vec3 uMoonDir; uniform float uMoonUp;
  uniform vec4 uPlanets[8]; uniform vec3 uPlanetCols[8]; uniform float uPlanetDay;
  uniform float uShadow, uShafts;
  uniform vec4 uAur;  // the aurora (aurora.js): x, z toward the pole it's round; km to the oval's near edge (+ that way); its width (km)
  uniform vec2 uAurK; // how strongly it shows here (0 for none), and how busy the night is (0..1)
  varying vec2 vUv;

  #define TWO_R ${(2 * R_EARTH).toFixed(1)}
  uniform sampler2D tOro; // the land around: height, broad height, distance to the shore
  uniform vec4 uOro;       // its west and north edges (frame x, z), its width (m), whether it's loaded
  uniform vec2 uSlab;      // the lowest cloud base and highest top anywhere in it
  uniform float uMonsoon; // how far through the northern summer the rains are (-1..1), for the monsoon
  uniform float uUtcH, uDecl; // the hour (UTC) and the sun's declination (degrees), for the breezes
  #define BASE0 ${CLOUD_BASE.toFixed(1)}
  #define LENS_C ${LENS_C.toFixed(2)}
  #define LENS_FOOT0 ${LENS_FOOT[0].toFixed(2)}
  #define LENS_FOOT1 ${LENS_FOOT[1].toFixed(2)}
  #define SIGMA 0.03
  #define SIGMA_RAIN 0.0004
  #define PI 3.14159265

  vec3 rd;      // this pixel's ray, in the world frame
  float gLens, gCrest; // set by weather(): how strong the lenticulars are there, and the ridge top upwind (m)
  float cosF;   // how far along the view axis it points

  vec3 toDisplay(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float cloudiness(float lat) { float a = abs(lat); return a < 12.0 ? 0.55 : a < 35.0 ? 0.18 : a < 65.0 ? 0.45 : 0.3; }
  float windSign(float lat) { float a = abs(lat); return (a < 30.0 || a >= 60.0) ? -1.0 : 1.0; }

  // Where a point sits in the drifting air (km), and its latitude.
  vec2 airKm(vec3 pos, out float lat) {
    lat = uLat0 - pos.z / uKz;
    float lon = uLon0 + pos.x / uKx;
    return vec2(lon * ${KM_PER_DEG} * cos(radians(lat)) - windSign(lat) * uWindKm, lat * ${KM_PER_DEG} - uNorthKm);
  }
  // The same weather as weather.js.
  // The land at a frame point: (height, broad height) in metres; sea level outside the texture.
  vec2 land(vec2 xz) {
    if (uOro.w < 0.5) return vec2(0.0);
    vec2 uv = (xz - uOro.xy) / uOro.z;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec2(0.0);
    return texture(tOro, uv).rg * ${OROGRAPHY_M.toFixed(1)};
  }
  // The signed distance to the shore at a frame point (km, land +, sea -); "far out to sea" outside the texture.
  float coastAt(vec2 xz) {
    if (uOro.w < 0.5) return -${BREEZE_FAR.toFixed(1)};
    vec2 uv = (xz - uOro.xy) / uOro.z;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -${BREEZE_FAR.toFixed(1)};
    return (texture(tOro, uv).b * 255.0 - 128.0) * 0.5;
  }
  // The same to the nearest shore of the sea or a big lake (the breezes read this one; lakes breathe them too).
  float shoreAt(vec2 xz) {
    if (uOro.w < 0.5) return -${BREEZE_FAR.toFixed(1)};
    vec2 uv = (xz - uOro.xy) / uOro.z;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -${BREEZE_FAR.toFixed(1)};
    return (texture(tOro, uv).a * 255.0 - 128.0) * 0.5;
  }
  // The mountains in a wind blowing toward the east (w = 1) or the west (-1): windward slopes cloud up
  // and rain, lee sides dry out; standing waves over and downwind of a range on moist days.
  // Returns (cover, storm, the ridge top upwind, how strong the lenticulars are).
  vec4 inWind(vec2 xz, float w, float here, float moist, float cover, float storm) {
    float up12 = land(xz - vec2(w * ${UPWIND_M[0].toFixed(1)}, 0.0)).g;
    float up40 = land(xz - vec2(w * ${UPWIND_M[1].toFixed(1)}, 0.0)).g;
    float up70 = land(xz - vec2(w * ${UPWIND_M[2].toFixed(1)}, 0.0)).g;
    float up100 = land(xz - vec2(w * ${UPWIND_M[3].toFixed(1)}, 0.0)).g;
    float local = here - up12;
    float lift = local < 0.0 ? local : max(local, 0.6 * (here - up40));
    float barrier = max(max(up12, up40), max(up70, up100)) - here;
    cover = min(1.0, cover + 0.5 * smoothstep(100.0, 1200.0, lift));
    cover *= 1.0 - 0.85 * smoothstep(100.0, 1200.0, -lift);
    cover *= 1.0 - 0.6 * smoothstep(600.0, 2000.0, barrier);
    storm = min(1.0, storm + 0.7 * smoothstep(500.0, 1800.0, lift) * cover) * (1.0 - smoothstep(600.0, 2000.0, barrier));
    float crest = max(here, max(up12, up40));
    float rise = crest - min(here, min(up70, up100));
    return vec4(cover, storm, crest, smoothstep(800.0, 2000.0, rise) * smoothstep(0.42, 0.62, moist) * (1.0 - storm) * (1.0 - 0.8 * smoothstep(0.6, 0.9, cover)));
  }
  void weather(vec2 q, float lat, vec2 xz, out float cover, out float storm, out float base) {
    float n = 0.65 * texture(tWeather, q / ${WEATHER_KM[0].toFixed(1)}).r + 0.35 * texture(tWeather, q / ${WEATHER_KM[1].toFixed(1)} + 0.37).r;
    // The monsoon (as weather.js): over the land and the sea beside it, the rains reach further from the
    // equator in that hemisphere's summer and draw back in its winter.
    float coast = coastAt(xz);
    float hs = uMonsoon * (lat < 0.0 ? -1.0 : 1.0);
    float edge = ${RAIN_EDGE.toFixed(1)} + smoothstep(-${MONSOON_SEA.toFixed(1)}, 10.0, coast) * (hs > 0.0 ? ${MONSOON_REACH[1].toFixed(1)} : ${MONSOON_REACH[0].toFixed(1)}) * hs;
    float c = abs(lat) >= 35.0 ? cloudiness(lat) : 0.55 - 0.37 * smoothstep(edge - 1.5, edge + 1.5, abs(lat));
    cover = smoothstep(1.0 - c - 0.1, 1.0 - c + 0.3, n);
    float tropic = 1.0 - smoothstep(edge, edge + 13.0, abs(lat));
    storm = smoothstep(0.7, 0.88, n) * tropic * 0.9 + smoothstep(0.8, 0.95, n) * (1.0 - tropic) * 0.5;
    if (storm > 0.0) storm *= smoothstep(0.45, 0.75, texture(tWeather, q / 37.0 + 0.71).r); // storms come in cells ~10 km across
    // Sea breezes (as weather.js): an afternoon line of cumulus creeping inland from the shore,
    // clear sea air behind it and over the coastal sea; a weaker land-breeze line offshore at night.
    // Big lakes breathe them too (12-14): "shore" is the nearest shore of either (the monsoon keeps the sea's "coast").
    float shore = shoreAt(xz);
    if (shore > -${BREEZE_FAR.toFixed(1)}) {
      float hour = mod(uUtcH + (uLon0 + xz.x / uKx) / 15.0, 24.0);
      float season = smoothstep(0.35, 0.85, cos(radians(lat - uDecl)));
      float day = season * smoothstep(9.5, 13.0, hour) * (1.0 - smoothstep(17.5, 20.0, hour));
      float night = 0.6 * season * (hour < 12.0 ? 1.0 - smoothstep(6.0, 9.0, hour) : smoothstep(21.0, 24.0, hour));
      float front = 3.0 + 37.0 * smoothstep(10.0, 18.0, hour);
      float dl = (shore - front) / 7.0, doff = (shore + 12.0) / 6.0;
      float line = shore > 0.0 ? day * exp(-dl * dl) : 0.0;
      float off = shore < 0.0 ? night * exp(-doff * doff) : 0.0;
      float mul = 1.0 - (shore > 0.0 ? 0.55 * day * (1.0 - smoothstep(front - 9.0, front - 3.0, shore)) : 0.5 * day * (1.0 - smoothstep(25.0, 45.0, -shore)));
      cover = min(1.0, cover * mul + 0.5 * line + 0.3 * off);
      float cellv = line > 0.01 ? smoothstep(0.45, 0.75, texture(tWeather, q / 37.0 + 0.71).r) : 0.0;
      storm = min(1.0, storm * mul + 0.6 * line * smoothstep(0.55, 0.9, cover) * (1.0 - smoothstep(28.0, 40.0, abs(lat))) * cellv);
    }
    // Night storms over big warm lakes (12-15, as weather.js): the land breezes off every shore meet out over the water
    // and rise, and in the tropics they grow thunderstorms there through the night. Only where a lake is the nearer water.
    if (shore < 0.0 && shore < coast - 2.0) {
      float hour = mod(uUtcH + (uLon0 + xz.x / uKx) / 15.0, 24.0);
      float season = smoothstep(0.35, 0.85, cos(radians(lat - uDecl)));
      float knight = season * (hour < 12.0 ? 1.0 - smoothstep(6.0, 9.0, hour) : smoothstep(21.0, 24.0, hour));
      float k = knight * smoothstep(${LAKE_STORM_KM[0].toFixed(1)}, ${LAKE_STORM_KM[1].toFixed(1)}, -shore) * (1.0 - smoothstep(${LAKE_STORM_LAT[0].toFixed(1)}, ${LAKE_STORM_LAT[1].toFixed(1)}, abs(lat)));
      if (k > 0.0) {
        cover = min(1.0, cover + 0.45 * k);
        storm = min(1.0, storm + 0.75 * k * smoothstep(0.5, 0.85, cover) * smoothstep(0.45, 0.75, texture(tWeather, q / 37.0 + 0.71).r));
      }
    }
    // Valley winds (as weather.js): on a sunny afternoon the air climbs the slopes and cumulus caps the ridges and
    // peaks (storms in warm air), the valleys between stay clear; at night it drains down and the summits clear.
    vec2 lh = land(xz);
    float rise = lh.r - lh.g;
    {
      float hour = mod(uUtcH + (uLon0 + xz.x / uKx) / 15.0, 24.0);
      float season = smoothstep(0.35, 0.85, cos(radians(lat - uDecl)));
      float vday = season * smoothstep(9.0, 12.0, hour) * (1.0 - smoothstep(17.0, 19.5, hour));
      float vnight = season * (hour < 12.0 ? 1.0 - smoothstep(6.0, 9.0, hour) : smoothstep(19.0, 21.5, hour));
      float ridge = smoothstep(${VALLEY_RISE[0].toFixed(1)}, ${VALLEY_RISE[1].toFixed(1)}, rise);
      float cap = vday * smoothstep(10.5, 15.0, hour) * ridge;
      float vmul = 1.0 - 0.45 * vday * smoothstep(100.0, 500.0, -rise) - 0.35 * vnight * ridge;
      cover = min(1.0, cover * vmul + 0.55 * cap);
      float cellv = cap > 0.01 ? smoothstep(0.45, 0.75, texture(tWeather, q / 37.0 + 0.71).r) : 0.0;
      storm = min(1.0, storm * vmul + 0.55 * cap * smoothstep(0.6, 0.92, cover) * (1.0 - smoothstep(42.0, 56.0, abs(lat))) * cellv);
    }
    // Orography and lenticulars (as weather.js), in the prevailing wind, or the monsoon's westerly
    // (where the rains are, over the land from Africa to Australia, once the wet season is under way), or a mix while it turns.
    float here = lh.g;
    float moist = texture(tWeather, q / ${WEATHER_KM[0].toFixed(1)} + vec2(0.19, 0.53)).r;
    float al = abs(lat), lon = mod(uLon0 + xz.x / uKx + 180.0, 360.0) - 180.0;
    float mw = smoothstep(${MONSOON_LON[0].toFixed(1)}, ${MONSOON_LON[1].toFixed(1)}, lon) * (1.0 - smoothstep(${MONSOON_LON[2].toFixed(1)}, ${MONSOON_LON[3].toFixed(1)}, lon)) * smoothstep(-${MONSOON_SEA.toFixed(1)}, 10.0, coast) * smoothstep(${MONSOON_WIND[0].toFixed(2)}, ${MONSOON_WIND[1].toFixed(2)}, hs) * smoothstep(3.0, 6.0, al) * (1.0 - smoothstep(edge - 1.5, edge + 1.5, al));
    vec4 o = inWind(xz, mw > 0.99 ? 1.0 : windSign(lat), here, moist, cover, storm);
    if (mw > 0.01 && mw <= 0.99) o = mix(o, inWind(xz, 1.0, here, moist, cover, storm), mw);
    cover = o.x; storm = o.y; gCrest = o.z; gLens = o.w;
    base = BASE0 + here; // the base rides the broad land; peaks poke up into it
  }
  // How full a lens is at air point q (0..1, after weather() there): the waves are fixed to the
  // ground, so undo the wind to find where along it we are; noise breaks each band into lenses
  // long across the wind.
  float lensFull(vec2 q, float lat) {
    if (gLens < 0.01) return 0.0;
    vec2 g = vec2(q.x + windSign(lat) * uWindKm, q.y + uNorthKm);
    float c = cos(6.2831853 * windSign(lat) * g.x / ${LENS_KM.toFixed(1)});
    if (c <= LENS_C) return 0.0;
    float foot = smoothstep(LENS_FOOT0, LENS_FOOT1, texture(tNoise, vec3(g.x / 23.0, 0.37, g.y / 19.0)).r);
    return (c - LENS_C) / (1.0 - LENS_C) * foot * gLens;
  }
  // Cloud density, 0..1: billows eroded by the coverage, rounded at the top, towering in storms.
  float cloud(vec2 q, float alt, float cover, float storm, float far, float base) {
    float top = base + 1200.0 + 2800.0 * cover + 6000.0 * storm;
    if (alt < base || alt > top || cover < 0.01) return 0.0;
    float hf = (alt - base) / (top - base);
    float prof = smoothstep(0.0, 0.06, hf) * (1.0 - smoothstep(0.4, 1.0, hf));
    vec3 p = vec3(q.x, alt * 0.001, q.y) / 12.0; // the detail repeats every 12 km: cumulus ~3 km across
    // Far away the fine octave would only alias: let it fade to its mean.
    float fine = far < 0.99 ? texture(tNoise, p * 3.1 + 0.31).r : 0.5;
    float b = texture(tNoise, p).r * 0.62 + mix(fine, 0.5, far) * 0.38;
    return clamp((b * prof - (1.0 - cover)) / max(cover, 0.05) * 1.6, 0.0, 1.0);
  }
  // Rain beneath a storm: streaks, falling. And fainter, under a thick cloud's showers (as rainfall.js: the same rain that falls on you there).
  float rain(vec2 q, float alt, float storm, float base, float cover) {
    if (alt < 0.0 || alt > base) return 0.0;
    float k = smoothstep(0.25, 0.6, storm);
    if (uShafts > 0.0 && cover > ${WET_CLOUD[0].toFixed(2)}) k = max(k, 0.5 * uShafts * smoothstep(${WET_CLOUD[0].toFixed(2)}, ${WET_CLOUD[1].toFixed(2)}, cover) * smoothstep(${SHOWER.from.toFixed(2)}, ${SHOWER.to.toFixed(2)}, texture(tWeather, q / ${SHOWER.km.toFixed(1)} + vec2(${SHOWER.off.map((x) => x.toFixed(2)).join(", ")})).r));
    if (k <= 0.0) return 0.0;
    float s = texture(tNoise, vec3(q.x * 2.0, alt * 0.0001 + uTime * 0.04, q.y * 2.0)).r;
    return k * smoothstep(0.3, 0.75, s);
  }
  float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); } // ×4π: 1 when isotropic
  // Lightning (12-16, as lightning.js, bit for bit): the storm's air in cells riding the wind, the clock in slots; a hash
  // of (cell, slot) says whether that cell flashes, when and where. Returns how brightly a flash lights the cloud here.
  uint hash3(int a, int b, int c) {
    uint h = uint(a) * 0x8da6b343u ^ uint(b) * 0xd8163841u ^ uint(c) * 0xcb1ab31fu;
    h ^= h >> 16u; h *= 0x7feb352du;
    h ^= h >> 15u; h *= 0x846ca68bu;
    h ^= h >> 16u;
    return h;
  }
  float flashAt(vec2 q, float alt, float base, float storm) {
    if (uFlashOn < 0.5 || storm < ${STORM_FLASH[0].toFixed(2)}) return 0.0;
    float rate = smoothstep(${STORM_FLASH[0].toFixed(2)}, ${STORM_FLASH[1].toFixed(2)}, storm);
    int slot = int(floor(uTime / ${FLASH_SLOT.toFixed(1)}));
    float into = uTime - float(slot) * ${FLASH_SLOT.toFixed(1)};
    ivec2 c0 = ivec2(floor(q / ${BOLT_CELL_KM.toFixed(1)} - 0.5));
    float F = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      ivec2 c = c0 + ivec2(i, j) + ${CELL_OFF};
      uint h = hash3(c.x, c.y, slot);
      if (float(h & 0xffffu) / 65536.0 >= ${FLASH_ODDS.toFixed(3)} * rate) continue;
      float dt = into - float((h >> 16u) & 0xffu) / 256.0 * ${(FLASH_SLOT - FLASH_LEN).toFixed(2)};
      if (dt < 0.0 || dt > ${FLASH_LEN.toFixed(2)}) continue;
      uint h2 = hash3(c.x + 911, c.y - 353, slot);
      vec2 p = (vec2(c - ${CELL_OFF}) + 0.3 + 0.4 * vec2(float(h2 & 0xffu), float((h2 >> 8u) & 0xffu)) / 256.0) * ${BOLT_CELL_KM.toFixed(1)};
      vec2 d = q - p;
      float glow = min(1.0, exp(-dt * 18.0) + 0.8 * step(0.13, dt) * exp(-(dt - 0.13) * 22.0) + 0.6 * step(0.31, dt) * exp(-(dt - 0.31) * 14.0));
      F += glow * exp(-dot(d, d) / 6.0); // a flash lights some 5 km of its cell
    }
    float mid = (alt - base - 3000.0) / 4500.0; // brightest low in the tower, but it shows through the tops
    return min(1.0, F) * exp(-mid * mid);
  }

  // The first stretch of the ray (t >= 0) where true altitude (over the curved Earth) is within [A, B].
  // alt(t) = a t² + b t + c: a parabola, because the ground falls away by d²/2R.
  bool roots(float A, out float r0, out float r1) {
    float a = dot(rd.xz, rd.xz) / TWO_R, b = rd.y, c = uCam.y - A;
    float disc = b * b - 4.0 * a * c;
    if (disc < 0.0) return false;
    float s = sqrt(disc), qq = -0.5 * (b + (b >= 0.0 ? s : -s));
    float x0 = qq / max(a, 1e-12), x1 = c / qq;
    r0 = min(x0, x1); r1 = max(x0, x1);
    return true;
  }
  bool slab(float A, float B, out float t0, out float t1) {
    float a0, a1, b0, b1;
    bool hitA = roots(A, a0, a1), hitB = roots(B, b0, b1);
    float h = uCam.y;
    if (h < A) { if (!hitA || !hitB) return false; t0 = a1; t1 = b1; }
    else if (h <= B) { t0 = 0.0; t1 = (hitA && a0 > 0.0) ? a0 : (hitB ? b1 : 1e9); }
    else { if (!hitB || b0 < 0.0) return false; t0 = b0; t1 = (hitA && a0 > b0) ? a0 : b1; }
    return t1 > t0;
  }
  float bayer4(vec2 p) {
    ivec2 i = ivec2(mod(p, 4.0));
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return (m[i.x + i.y * 4] + 0.5) / 16.0;
  }
  // Clouds melt into the haze a little sooner than the ground does.
  float fogAt(float t) { return smoothstep(uFogNear * 0.7, uFogFar * 0.95, t * cosF); }

  // March [t0, t1] front to back, adding light into C and using up transmittance T.
  void march(float t0, float t1, int n, bool isRain, inout vec3 C, inout float T, inout float tHalf) {
    // Steps grow geometrically: fine where the ray enters, coarse in the distance. Looking down
    // on the clouds from above, they sit at the far end of the stretch, so step evenly instead.
    float K = uCam.y > uSlab.y ? 1.0 : 5.0;
    float L = t1 - t0, j = bayer4(gl_FragCoord.xy), norm = L / (exp2(K) - 1.0);
    float cosT = dot(rd, uKeyDir);
    float phase = mix(hg(cosT, -0.25), hg(cosT, 0.6), 0.6);
    vec2 sunQ = vec2(uKeyDir.x, -uKeyDir.z) * 0.001; // km of air per metre toward the sun
    for (int i = 0; i < 64; i++) {
      if (i >= n || T < 0.03) break;
      float u = (float(i) + j) / float(n);
      float t = t0 + norm * (exp2(K * u) - 1.0);
      float dt = norm * K * 0.6931 * exp2(K * u) / float(n);
      vec3 pos = uCam + rd * t;
      vec2 dxz = pos.xz - uCam.xz;
      float alt = pos.y + dot(dxz, dxz) / TWO_R;
      float lat; vec2 q = airKm(pos, lat);
      float cover, storm, base; weather(q, lat, pos.xz, cover, storm, base);
      float fog = fogAt(t);
      if (isRain) {
        float r = rain(q, alt, storm, base, cover);
        if (r <= 0.0) continue;
        float a = 1.0 - exp(-SIGMA_RAIN * r * dt);
        vec3 col = mix(uAmbBot, uAmbTop, 0.35) * 0.8 + vec3(0.78, 0.82, 1.0) * 1.5 * flashAt(q, base, base, storm);
        C += T * a * mix(col, uFogCol, fog);
        T *= 1.0 - a;
      } else {
        float far = smoothstep(6000.0, 25000.0, t);
        float d = cloud(q, alt, cover, storm, far, base);
        if (d <= 0.0) continue;
        // Light: a short march toward the sun through the same cloud (skipped far away).
        float lit = 0.6;
        if (far < 0.99) {
          float od = 0.0;
          for (int k = 0; k < 2; k++) {
            float s = 150.0 * pow(3.5, float(k));
            od += cloud(q + sunQ * s, alt + uKeyDir.y * s, cover, storm, 1.0, base) * s * 0.6;
          }
          lit = mix(exp(-SIGMA * 0.25 * od), 0.6, far);
        }
        float powder = 1.0 - exp(-d * 6.0);
        float top = (alt - base) / (1200.0 + 2800.0 * cover + 6000.0 * storm);
        vec3 col = uKeyCol * lit * min(phase, 2.5) * mix(0.7, 1.5, powder) + mix(uAmbBot, uAmbTop, clamp(top, 0.0, 1.0)) * (0.8 - 0.3 * storm);
        col += vec3(0.78, 0.82, 1.0) * 2.4 * flashAt(q, alt, base, storm); // lightning, lighting the storm from inside
        col = 1.0 - exp(-1.6 * col); // soft shoulder: sunlit tops stay white without clipping flat
        float a = 1.0 - exp(-SIGMA * d * dt);
        C += T * a * mix(col, uFogCol, fog);
        T *= 1.0 - a;
      }
      if (tHalf < 0.0 && T < 0.5) tHalf = t;
    }
  }

  // Lenticulars are smooth plates too thin to march, so find where the ray crosses plate k
  // (k = 0: ${LENS_UP[0]} m over the crest; 1: ${LENS_UP[1]} m, on big days only): the crest under
  // the crossing decides its height, so a few rounds settle it. Returns t, or -1, and the
  // plate's opacity there from the path through it (thin at a lens's ends, so they fade).
  float lensHit(int k, out float a, out float full) {
    a = 0.0; full = 0.0;
    float up = k == 0 ? ${LENS_UP[0].toFixed(1)} : ${LENS_UP[1].toFixed(1)};
    float halfM = k == 0 ? ${LENS_HALF[0].toFixed(1)} : ${LENS_HALF[1].toFixed(1)};
    float lat, cv, st, bs, t = -1.0;
    vec3 pos = uCam;
    vec2 q = airKm(pos, lat);
    weather(q, lat, pos.xz, cv, st, bs);
    for (int i = 0; i < 3; i++) {
      float H = gCrest + up, r0, r1;
      if (!roots(H, r0, r1)) return -1.0;
      t = uCam.y < H ? r1 : r0;
      if (t <= 0.0) return -1.0;
      pos = uCam + rd * t;
      q = airKm(pos, lat);
      weather(q, lat, pos.xz, cv, st, bs);
    }
    full = lensFull(q, lat);
    float hm = halfM * full * (k == 0 ? 1.0 : smoothstep(0.5, 1.0, gLens));
    if (hm <= 0.0) return -1.0;
    float slope = abs(rd.y + 2.0 * t * dot(rd.xz, rd.xz) / TWO_R); // how fast the ray climbs there
    a = (1.0 - exp(-SIGMA * min(2.0 * hm / max(slope, 1e-3), 4000.0))) * smoothstep(0.0, 60.0, hm);
    return t;
  }
  vec3 lensColor(float h, float a) {
    bool below = uCam.y < h; // seen from beneath: shaded, glowing where thin toward the sun
    float cosT = dot(rd, uKeyDir);
    vec3 sun = below ? uKeyCol * (0.35 + 0.5 * (1.0 - a) * min(hg(cosT, 0.6), 2.5)) : uKeyCol * (0.75 + 0.35 * min(hg(cosT, 0.3), 2.0));
    vec3 c = sun + (below ? mix(uAmbBot, uAmbTop, 0.45) : uAmbTop) * 0.8;
    return 1.0 - exp(-1.6 * c);
  }

  // How much cloud stands between a point and the sun, 0 (clear) to 1: where the sun's ray
  // crosses the middle of the cloud layer. Cheap, so the ground and the air can both ask.
  float cloudShadow(vec3 pos, float alt) {
    float h = BASE0 + land(pos.xz).g + 900.0;
    if (uKeyDir.y < 0.02 || alt > h) return 0.0;
    vec3 p = pos + uKeyDir * ((h - alt) / uKeyDir.y);
    float lat; vec2 q = airKm(p, lat);
    float cover, storm, base; weather(q, lat, p.xz, cover, storm, base);
    return smoothstep(0.0, 0.3, cloud(q, max(h, base + 600.0), cover, storm, 1.0, base));
  }

  // The aurora (auroraglsl.js has the curtains, shared with the water that mirrors them): drawn where it shows, behind
  // the clouds, fading with the stars at dusk and as the camera climbs toward the globe.
  float auroraRay(float along, float fi, float t) {
    // Rays: bright and dark streaks along the curtain, drifting.
    float ray = texture(tNoise, vec3(along / 47.0, fi * 0.137, t * 0.0021)).r;
    return 0.25 + 0.95 * smoothstep(0.3, 0.75, ray);
  }
  ${AURORA_GLSL}
  vec3 aurora(vec3 d) {
    if (uAurK.x <= 0.0 || d.y < -0.01) return vec3(0.0);
    vec3 acc = auroraCurtains(d, uAur, uAurK.y, uTime);
    acc *= 0.16 * uAurK.x * uStars * (1.0 - smoothstep(20000.0, 80000.0, uCam.y));
    return auroraBands(acc);
  }

  ${HALO_GLSL}
  ${BOW_GLSL}
  ${STARS_GLSL}
  ${METEORS_GLSL}
  vec3 skyColor(vec3 d) {
    float h = clamp(d.y, 0.0, 1.0);
    float band = floor(pow(h, 0.45) * 7.0) / 7.0; // banded, like an old palette
    vec3 c = mix(uHorizon, uZenith, band);
    float cs = dot(d, uSunDir);
    float halo = floor(pow(max(cs, 0.0), 14.0) * 4.0) / 4.0;
    c = mix(c, uHalo, halo * 0.6 * uSunUp);
    if (uSunUp > 0.0 && cs > 0.99897) c = uSunDisc; // a big stylized sun, ~2.6° across
    if (uStars > 0.0 && d.y > -0.02) c = starry(c, d); // the real ones, turning with the Earth (stars.js)
    // The planets, where they really are, as discs 5° across (the dream exaggerates them), behind the Moon.
    for (int i = 0; i < 8; i++) {
      vec4 P = uPlanets[i];
      float cp = dot(d, P.xyz);
      if (P.w <= 0.0 || cp < 0.99905) continue; // 2.5° radius
      vec3 off = d - P.xyz * cp;
      float r = length(off) / 0.043619;
      vec3 u = normalize(cross(P.xyz, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), v = cross(u, P.xyz);
      vec2 q = vec2(dot(off, u), dot(off, v)) / 0.043619; // -1..1 across the disc
      float ball = i == 4 ? 0.58 : 1.0; // Saturn's ball is smaller, to fit its ring inside the 5°
      vec3 col = uPlanetCols[i];
      if (i == 3) col *= 0.82 + 0.18 * step(0.0, sin(q.y * 15.0)); // Jupiter's bands
      float a = 0.0;
      if (r < ball) {
        float rr = r / ball;
        vec3 n = -P.xyz * sqrt(max(0.0, 1.0 - rr * rr)) + normalize(off + 1e-6) * rr;
        col *= 0.55 + 0.6 * max(0.0, dot(n, uSunDir));
        a = smoothstep(1.0, 0.86, rr);
      }
      if (i == 4) { // Saturn's ring: a tilted ellipse, in front of the ball below its middle
        float e = length(vec2(q.x, q.y / 0.36));
        if (e > 0.72 && e < 0.98 && (r >= ball || q.y < 0.0)) { col = uPlanetCols[i] * vec3(0.95, 0.88, 0.7); a = 0.85; }
      }
      c = mix(c, col, a * P.w);
    }
    // The Moon, about 8° across, lit on the side toward the sun (its real phase), the rest faint with earthshine.
    float cm = dot(d, uMoonDir);
    if (uMoonUp > 0.0 && cm > 0.99756) {
      vec3 off = d - uMoonDir * cm;
      float r = length(off) / 0.069756;
      vec3 n = -uMoonDir * sqrt(max(0.0, 1.0 - r * r)) + normalize(off + 1e-6) * r;
      float lit = smoothstep(-0.04, 0.06, dot(n, uSunDir));
      float mare = step(0.62, fract(sin(dot(floor(n * 5.0), vec3(7.1, 3.7, 9.3))) * 4375.85)) * 0.12; // a few darker seas
      vec3 mc = mix(vec3(0.16, 0.14, 0.27), vec3(0.97, 0.95, 1.0) * (1.0 - mare), lit);
      c = mix(c, mc, smoothstep(1.0, 0.95, r) * uMoonUp);
    }
    c = haloed(c, d); // rings and dogs, in the ice above the weather (halo.js)
    return meteors(c + aurora(d), d); // both in front of the Moon: they're only 100 km up
  }

  void main() {
    vec4 scene = texture(tScene, vUv);
    float depth = texture(tDepth, vUv).r;
    gl_FragDepth = depth;
    if (uUnder > 0.5) { gl_FragColor = vec4(toDisplay(scene.rgb), 1.0); return; }
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 pv = uInvProj * vec4(ndc, 1.0, 1.0);
    rd = normalize((uCamWorld * vec4(normalize(pv.xyz / pv.w), 0.0)).xyz);
    vec3 fwd = normalize((uCamWorld * vec4(0.0, 0.0, -1.0, 0.0)).xyz);
    cosF = max(dot(rd, fwd), 1e-4);
    bool open = depth >= 0.9999999;
    float tScene = open ? 1e12 : (exp2(depth * uLogFar) - 1.0) / cosF;
    vec3 bg = open ? skyColor(rd) : toDisplay(scene.rgb);
    // Where open sky shows close around the sun: the source the sólstafir pass streaks outward.
    float cs0 = dot(rd, uSunDir);
    float sunMask = open ? uSunUp * (0.55 * smoothstep(0.95, 0.999, cs0) + 0.45 * step(0.99897, cs0)) : 0.0;
    // Cloud shadows on the ground.
    if (!open && uClouds > 0.5 && uShadow > 0.0 && fogAt(tScene) < 0.95) {
      vec3 sp = uCam + rd * tScene;
      vec2 sxz = sp.xz - uCam.xz;
      bg *= 1.0 - ${SHADOW.toFixed(2)} * uShadow * cloudShadow(sp, sp.y + dot(sxz, sxz) / TWO_R);
    }

    if (uClouds > 0.5) {
      float t0, t1;
      // Cirrus: thin streaks on a shell 9 km up, stretched along the wind.
      if (slab(9000.0, 9001.0, t0, t1) && t0 < tScene && t0 * cosF < uFogFar * 4.0) {
        vec3 pc = uCam + rd * t0;
        float lat; vec2 qc = airKm(pc, lat);
        float n = texture(tWeather, vec2(qc.x / 95.0, qc.y / 300.0) + 0.61).r;
        float cov = smoothstep(0.6, 0.9, n) * (0.35 + cloudiness(lat));
        float f = smoothstep(uFogNear, uFogFar * 4.0, t0 * cosF);
        bg = mix(bg, mix(mix(uAmbTop, uKeyCol, 0.55), uFogCol, f), cov * 0.5 * (1.0 - f));
      }
      vec3 C = vec3(0.0); float T = 1.0, tHalf = -1.0;
      float c0 = -1.0, c1 = -1.0, r0 = -1.0, r1 = -1.0;
      bool hasC = slab(uSlab.x, uSlab.y, c0, c1), hasR = slab(0.0, uSlab.x, r0, r1);
      if (hasC) { c1 = min(min(c1, c0 + 90000.0), tScene); hasC = c1 > c0 && c0 * cosF < uFogFar; }
      if (hasR) { r1 = min(min(r1, r0 + 40000.0), tScene); hasR = r1 > r0 && r0 * cosF < uFogFar; }
      int steps = int(uSteps);
      // Nearest stretch first.
      if (hasR && (!hasC || r0 < c0)) { march(r0, r1, 10, true, C, T, tHalf); if (hasC) march(c0, c1, steps, false, C, T, tHalf); }
      else { if (hasC) march(c0, c1, steps, false, C, T, tHalf); if (hasR) march(r0, r1, 10, true, C, T, tHalf); }
      // The lenticulars: in front of the cumulus or behind it, nearest last.
      float tc = tHalf > 0.0 ? tHalf : 1e12, la0 = 0.0, la1 = 0.0, lf;
      float lt0 = lensHit(0, la0, lf), lh0 = gCrest + ${LENS_UP[0].toFixed(1)};
      float lt1 = -1.0, lh1 = 0.0;
      if (lt0 > 0.0 || gLens > 0.5) { lt1 = lensHit(1, la1, lf); lh1 = gCrest + ${LENS_UP[1].toFixed(1)}; }
      for (int pass = 0; pass < 2; pass++) {
        bool farFirst = pass == 0;
        float tA = lt0, aA = la0, hA = lh0, tB = lt1, aB = la1, hB = lh1;
        if ((lt1 > lt0) == farFirst) { tA = lt1; aA = la1; hA = lh1; tB = lt0; aB = la0; hB = lh0; }
        for (int j = 0; j < 2; j++) {
          float lt = j == 0 ? tA : tB, la = j == 0 ? aA : aB, lh = j == 0 ? hA : hB;
          if (lt <= 0.0 || la <= 0.001 || lt >= tScene || lt * cosF > uFogFar) continue;
          bool front = lt < tc;
          if (front != farFirst) continue; // pass 0: in front, far to near; pass 1: behind, near to far
          vec3 col = mix(lensColor(lh, la), uFogCol, fogAt(lt));
          if (front) { C = col * la + (1.0 - la) * C; T *= 1.0 - la; if (la > 0.5) gl_FragDepth = min(gl_FragDepth, log2(1.0 + lt * cosF) / uLogFar); }
          else { C += T * la * col; T *= 1.0 - la; }
        }
      }
      bg = C + T * bg;
      sunMask *= T; // clouds hide the sun from the rays pass
      // Where a cloud hides what's behind it, the transparent things drawn next should be hidden too.
      if (tHalf > 0.0) gl_FragDepth = min(gl_FragDepth, log2(1.0 + tHalf * cosF) / uLogFar);
    }
    // Down in the valley fog: the sky and the clouds above it are lost in the murk (the land is fogged by its own shaders).
    if (uMist > 0.0) { bg = mix(bg, uFogCol, uMist * (open ? 1.0 : fogAt(tScene))); sunMask *= 1.0 - uMist; }
    bg = bowed(bg, rd, tScene); // the rainbow, in the rain between you and everything past it (rainfall.js)
    gl_FragColor = vec4(bg, sunMask);
  }`;

// Sólstafir: shafts of sunlight through every gap the clouds and the land leave.
// The classic screen-space way (light scattering as a post-process): march from
// each pixel toward the sun's place on screen, gathering the open-sky mask,
// fading with each step, and add what's gathered as golden light.
const raysShader = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uSunUV;
  uniform vec3 uSunCol;
  uniform float uRays;
  uniform float uLinearOut;
  varying vec2 vUv;
  void main() {
    vec4 c = texture(tColor, vUv);
    gl_FragDepth = texture(tDepth, vUv).r;
    vec3 col = c.rgb;
    if (uRays > 0.0) {
      vec2 step = (vUv - uSunUV) * (0.92 / 32.0);
      vec2 uv = vUv;
      float fall = 1.0, sum = 0.0;
      for (int i = 0; i < 32; i++) {
        uv -= step;
        sum += texture(tColor, clamp(uv, 0.0, 1.0)).a * fall;
        fall *= 0.962;
      }
      col += uSunCol * uRays * sum / 12.0;
    }
    // Drawn into a spell's (sRGB) target rather than the screen, it hands over linear colour like everything else.
    if (uLinearOut > 0.5) col = mix(col / 12.92, pow((col + 0.055) / 1.055, vec3(2.4)), step(0.04045, col));
    gl_FragColor = vec4(col, 1.0);
  }`;

/** The sky pass. update() once a frame, then render() in place of renderer.render(scene, camera). */
export function buildSkyShader() {
  const noise = new THREE.Data3DTexture(makeNoise3(32), 32, 32, 32);
  noise.format = THREE.RedFormat;
  noise.type = THREE.UnsignedByteType;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.unpackAlignment = 1;
  noise.needsUpdate = true;
  const weather = new THREE.DataTexture(weatherField(), WEATHER_SIZE, WEATHER_SIZE, THREE.RedFormat, THREE.UnsignedByteType);
  weather.minFilter = weather.magFilter = THREE.LinearFilter;
  weather.wrapS = weather.wrapT = THREE.RepeatWrapping;
  weather.unpackAlignment = 1;
  weather.needsUpdate = true;

  // The opaque world goes here first: colour (sRGB-encoded storage, linear values) and depth.
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1), colorSpace: THREE.SRGBColorSpace, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const U = (value) => ({ value });
  let shore = null; // the terrain texture's bytes, kept for coastAt()
  const uniforms = {
    tScene: U(rt.texture), tDepth: U(rt.depthTexture), tWeather: U(weather), tNoise: U(noise),
    uInvProj: U(new THREE.Matrix4()), uCamWorld: U(new THREE.Matrix4()), uCam: U(new THREE.Vector3()), uLogFar: U(1),
    uLat0: U(0), uLon0: U(0), uKx: U(1), uKz: U(1), uWindKm: U(0), uNorthKm: U(0),
    uKeyDir: U(new THREE.Vector3(0, 1, 0)), uKeyCol: U(new THREE.Color()),
    uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(new THREE.Color()), uAmbTop: U(new THREE.Color()), uAmbBot: U(new THREE.Color()),
    uZenith: U(new THREE.Color()), uHorizon: U(new THREE.Color()), uHalo: U(new THREE.Color(1, 0.86, 0.62)), uSunDisc: U(new THREE.Color(1, 0.945, 0.659)), uFogCol: U(new THREE.Color()),
    uFogNear: U(1), uFogFar: U(2), uStars: U(0), uSunUp: U(1), uClouds: U(1), uUnder: U(0), uSteps: U(48), uTime: U(0), uFlashOn: U(1), uShadow: U(0), uShafts: U(0), uBowDir: U(new THREE.Vector3(0, 1, 0)), uBowK: U(new THREE.Vector4(0, 0, 1, 1)), uMist: U(0),
    uMoonDir: U(new THREE.Vector3(0, -1, 0)), uMoonUp: U(0), uPlanetDay: U(0), uAur: U(new THREE.Vector4(0, -1, 1e4, 1)), uAurK: U(new THREE.Vector2(0, 0)),
    uHaloDir: U(new THREE.Vector3(0, 1, 0)), uHaloK: U(new THREE.Vector3(0, 0, 0)), uDogs: U([new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)]),
    tStars: U(starTexture()), uToSky: U(new THREE.Matrix3()), uPx: U(0.005), uFigMid: U(new THREE.Vector3(0, 0, 1)), uFig: U(new THREE.Vector4(0, 0, 0, 1)),
    uMets: U(0), ...Object.fromEntries(["uMetA", "uMetB", "uMetCol", "uMetK"].map((k) => [k, U(Array.from({ length: MOST }, () => new THREE.Vector3(1, 0, 0)))])),
    uFigA: U(Array.from({ length: MOST_LINES }, () => new THREE.Vector3(1, 0, 0))), uFigB: U(Array.from({ length: MOST_LINES }, () => new THREE.Vector3(0, 1, 0))),
    uPlanets: U(Array.from({ length: 8 }, () => new THREE.Vector4(0, -1, 0, 0))),
    // Mercury quicksilver, Venus pale gold, Mars red, Jupiter tan, Saturn butter, Uranus cyan, Neptune deep blue, Pluto dusky rose.
    uPlanetCols: U([0xb9b4d6, 0xfff1c4, 0xff5a3c, 0xe8b886, 0xf3dc8a, 0x8ff3ff, 0x4f6dff, 0xc98bb3].map((h) => new THREE.Color(h))),
    tOro: U(null), uOro: U(new THREE.Vector4(0, 0, 1, 0)), uUtcH: U(0), uDecl: U(0), uMonsoon: U(0), uSlab: U(new THREE.Vector2(CLOUD_BASE, CLOUD_BASE + 8500)),
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const pass = new THREE.Scene();
  pass.add(quad);
  // The sky pass draws here (its alpha is the open-sky mask), then the rays pass draws it to the screen.
  const rt2 = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1), minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const raysUniforms = { tColor: U(rt2.texture), tDepth: U(rt2.depthTexture), uSunUV: U(new THREE.Vector2(0.5, 2)), uSunCol: uniforms.uSunCol, uRays: U(0), uLinearOut: U(0) };
  const raysQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: raysUniforms, vertexShader, fragmentShader: raysShader, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }));
  raysQuad.frustumCulled = false;
  const raysPass = new THREE.Scene();
  raysPass.add(raysQuad);
  const sunPoint = new THREE.Vector3();
  const passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  const DEG = Math.PI / 180;

  return {
    /**
     * frame: the world frame; sun: { altitude, dir }; day 0..1; fog: { near, far, color (linear) };
     * clouds: whether to draw them; steps: march steps (the detail governor's); mist: how deep in the valley fog or falling snow the eye is (0..1);
     * shade: how much of the clouds' shadows to lay on the land (less under falling snow);
     * moonlight: what the Moon gives (moonOnLand's { aloft, land }), or null;
     * figure: the constellation being drawn ({ f, drawn (lines so far), k (0..1) }, from stars.js), or null;
     * halo: the ring round the Sun or the Moon ({ by, ring, dogs }, eased, from halo.js), or null;
     * shafts: how much of the showers' rain reaches the ground here (0..1, rainfall.js), for the shafts under ordinary cloud;
     * bow: the rainbow ({ dir toward its light, k (0..1), by "sun" or "moon" }, from rainfall.js), or null;
     * meteors: the shooting stars falling now ({ a, b, head, light, train, km }, from meteors.js), the brightest first.
     */
    update({ frame, camera, unix, sun, day, fog, clouds, underwater, steps, sky = null, mist = 0, shade = 1, aurora = null, moonlight = null, halo = null, figure = null, meteors = [], shafts = 0, bow = null }) {
      // The Moon and the planets (astro.js, through main): directions, and how much they show (faint by day).
      if (sky) {
        uniforms.uMoonDir.value.copy(sky.moon);
        uniforms.uMoonUp.value = sky.moon.y > -0.07 ? 1 : 0;
        const T = sky.turn; // local to equatorial: the turn's rows, as columns
        uniforms.uToSky.value.set(T[0][0], T[1][0], T[2][0], T[0][1], T[1][1], T[2][1], T[0][2], T[1][2], T[2][2]);
        sky.planets.forEach((p, i) => uniforms.uPlanets.value[i].set(p.x, p.y, p.z, p.y > -0.05 ? 0.4 + 0.6 * (1 - day) : 0));
      }
      uniforms.uPx.value = (2 * Math.tan((camera.fov * DEG) / 2)) / Math.max(1, rt.height);
      if (figure && figure.k > 0.005) {
        figure.f.lines.forEach(([a, b], i) => { uniforms.uFigA.value[i].set(...a); uniforms.uFigB.value[i].set(...b); });
        uniforms.uFigMid.value.set(...figure.f.mid);
        uniforms.uFig.value.set(figure.f.lines.length, figure.drawn, figure.k, Math.cos((figure.f.reach + 2) * DEG));
      } else uniforms.uFig.value.z = 0;
      const falls = camera.position.y < 60000 ? meteors.slice(0, MOST) : []; // higher than that you'd be among them
      uniforms.uMets.value = falls.length;
      falls.forEach((m, i) => {
        uniforms.uMetA.value[i].copy(m.a); uniforms.uMetB.value[i].copy(m.b);
        uniforms.uMetCol.value[i].set(...meteorColour(m.km)); uniforms.uMetK.value[i].set(m.head, m.light, m.train);
      });
      uniforms.uShafts.value = shafts;
      if (bow && bow.k > 0.003) { uniforms.uBowDir.value.copy(bow.dir); uniforms.uBowK.value.set(bow.k, bow.by === "sun" ? bow.k : 0, bow.by === "sun" ? 1 : 0.35, bow.by === "sun" ? 0.45 + 0.55 * day : 0.75); }
      else uniforms.uBowK.value.x = 0;
      // The ring and its dogs: gone as the camera climbs through the ice itself (about 9 km up), and never under water.
      const ringDir = halo?.by === "sun" ? sun.dir : sky?.moon, high = 1 - Math.min(1, Math.max(0, (camera.position.y - 7000) / 2000));
      if (halo?.by && ringDir && !underwater && high > 0) {
        const dogs = dogsOf(ringDir);
        uniforms.uHaloDir.value.copy(ringDir);
        uniforms.uHaloK.value.set(halo.ring * high, dogs ? halo.dogs * high : 0, halo.by === "sun" ? 1 : 0.55);
        dogs?.forEach((d, i) => uniforms.uDogs.value[i].copy(d));
      } else uniforms.uHaloK.value.set(0, 0, 0);
      const { zenith, horizon } = skyColors(sun.altitude);
      uniforms.uZenith.value.copy(zenith); // the dream's palette, shown as-is
      uniforms.uHorizon.value.copy(horizon);
      uniforms.uFogCol.value.copy(fog.color).convertLinearToSRGB();
      uniforms.uFogNear.value = fog.near;
      uniforms.uFogFar.value = fog.far;
      uniforms.uSunDir.value.copy(sun.dir);
      uniforms.uSunUp.value = sun.altitude > -3 ? 1 : 0;
      uniforms.uStars.value = Math.min(1, Math.max(0, (-sun.altitude - 4) / 8)) * (1 - 0.55 * (moonlight?.aloft ?? 0)); // fewer to see under a bright Moon
      // Cloud light: white by day, gold at the ends of it, dim violet at night.
      const gold = 1 - Math.min(1, Math.max(0, (sun.altitude - 2) / 14));
      uniforms.uSunCol.value.setRGB(1, 0.97 - 0.35 * gold, 0.95 - 0.55 * gold).multiplyScalar(0.12 + 0.95 * day);
      // Sólstafir are strongest when the sun is low and golden; shadows only while it's up.
      const up = Math.min(1, Math.max(0, (sun.altitude + 1) / 4));
      // On a dark night the clouds take the Moon's light instead, and their shadows cross the land by it.
      const key = cloudLight(sun.altitude, day, (sky && moonlight) || { aloft: 0, land: 0 }, sky?.moon.y);
      uniforms.uShadow.value = key.shade * shade;
      if (key.moon) { uniforms.uKeyDir.value.copy(sky.moon); uniforms.uKeyCol.value.setRGB(...moonTint(sky.moon.y)); }
      else { uniforms.uKeyDir.value.copy(sun.dir); uniforms.uKeyCol.value.setRGB(1, 0.97 - 0.35 * gold, 0.95 - 0.55 * gold); }
      uniforms.uKeyCol.value.multiplyScalar(key.level);
      // Where the sun sits on screen; the rays fade as it leaves the frame or goes behind you.
      camera.updateMatrixWorld();
      sunPoint.copy(sun.dir).multiplyScalar(1e5).add(camera.position).project(camera);
      const behind = sunPoint.z > 1 || sunPoint.z < -1;
      const off = Math.max(0, Math.abs(sunPoint.x) - 1, Math.abs(sunPoint.y) - 1);
      raysUniforms.uSunUV.value.set(sunPoint.x * 0.5 + 0.5, sunPoint.y * 0.5 + 0.5);
      raysUniforms.uRays.value = behind || underwater ? 0 : up * (0.5 + 0.55 * gold) * (1 - Math.min(1, off / 0.8));
      // Skylight on the clouds, in the dream's colours: lavender tops, pink-violet undersides.
      const fogDisp = fog.color.clone().convertLinearToSRGB();
      uniforms.uAmbTop.value.setRGB(0.86, 0.84, 1).lerp(zenith, 0.2).multiplyScalar(0.3 + 0.6 * day);
      uniforms.uAmbBot.value.copy(fogDisp).lerp(new THREE.Color(0.62, 0.55, 0.9), 0.5).multiplyScalar(0.3 + 0.5 * day);
      uniforms.uLat0.value = frame.lat0;
      uniforms.uLon0.value = frame.lon0;
      uniforms.uKz.value = R_EARTH * DEG;
      uniforms.uKx.value = R_EARTH * Math.cos(frame.lat0 * DEG) * DEG;
      uniforms.uWindKm.value = windKm(unix);
      uniforms.uNorthKm.value = northKm(unix);
      uniforms.uTime.value = unix % 3600;
      uniforms.uUtcH.value = (unix / 3600) % 24;
      uniforms.uDecl.value = declination(unix);
      uniforms.uMonsoon.value = declination(unix - MONSOON_LAG) / 23.44;
      uniforms.uClouds.value = clouds ? 1 : 0;
      uniforms.uUnder.value = underwater ? 1 : 0;
      uniforms.uMist.value = mist;
      // The aurora (aurora.js, through main): the bearing toward its pole as a direction in the frame (east +x, north -z).
      if (aurora && aurora.strength > 0.005 && !underwater) {
        const b = aurora.bearing * DEG;
        uniforms.uAur.value.set(Math.sin(b), -Math.cos(b), aurora.d0, aurora.width);
        uniforms.uAurK.value.set(aurora.seen, aurora.kp / 9);
      } else uniforms.uAurK.value.set(0, 0);
      uniforms.uSteps.value = Math.max(8, Math.min(64, Math.round(steps)));
      camera.updateMatrixWorld();
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uCamWorld.value.copy(camera.matrixWorld);
      uniforms.uCam.value.copy(camera.position);
      uniforms.uLogFar.value = Math.log2(camera.far + 1);
      return horizon;
    },
    /** Lightning in the clouds on or off (for side-by-side checks; it's always on in play). */
    set lightning(on) { uniforms.uFlashOn.value = on ? 1 : 0; },
    /** The signed distance to the shore at a world point (km, land +, sea -), from the terrain the sky was given. */
    coastAt(x, z) {
      if (!shore) return -BREEZE_FAR;
      const i = Math.round(((x - shore.x0) / shore.span) * (shore.size - 1)), j = Math.round(((z - shore.z0) / shore.span) * (shore.size - 1));
      if (i < 0 || j < 0 || i >= shore.size || j >= shore.size) return -BREEZE_FAR;
      return (shore.data[(j * shore.size + i) * 4 + 2] - 128) / 2;
    },
    /** The signed distance to the nearest shore of the sea or a big lake at a world point (km, land +), as the breezes read it. */
    shoreAt(x, z) {
      if (!shore) return -BREEZE_FAR;
      const i = Math.round(((x - shore.x0) / shore.span) * (shore.size - 1)), j = Math.round(((z - shore.z0) / shore.span) * (shore.size - 1));
      if (i < 0 || j < 0 || i >= shore.size || j >= shore.size) return -BREEZE_FAR;
      return (shore.data[(j * shore.size + i) * 4 + 3] - 128) / 2;
    },
    /** The land at a world point from the sky's terrain texture: { height, broad } in metres (null outside it), for the valley winds. */
    reliefAt(x, z) {
      if (!shore) return null;
      const i = Math.round(((x - shore.x0) / shore.span) * (shore.size - 1)), j = Math.round(((z - shore.z0) / shore.span) * (shore.size - 1));
      if (i < 0 || j < 0 || i >= shore.size || j >= shore.size) return null;
      const k = (j * shore.size + i) * 4;
      return { height: shore.data[k] * 30, broad: shore.data[k + 1] * 30 };
    },
    /** A new world: give the sky the land around it (±240 km), for orographic clouds and their bases, and its shores for the breezes (lakeAt: where a big lake lies, which breathes them too). */
    setWorld(terrain, lakeAt = null) {
      const SPAN = 480000, SIZE = 128, x0 = -SPAN / 2, z0 = -SPAN / 2;
      const o = makeOrography(terrain.heightAt, x0, z0, SPAN, SIZE, lakeAt);
      const tex = new THREE.DataTexture(o.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.unpackAlignment = 1;
      tex.needsUpdate = true;
      uniforms.tOro.value?.dispose();
      uniforms.tOro.value = tex;
      uniforms.uOro.value.set(x0, z0, SPAN, 1);
      shore = { data: o.data, x0, z0, span: SPAN, size: SIZE };
      uniforms.uSlab.value.set(CLOUD_BASE + o.min, CLOUD_BASE + o.max + 8500);
    },
    /** Opaque world into the texture; sky and clouds to the screen; then the transparent things. */
    /** out: where the finished frame goes (null: the screen; a target when a spell redraws it). */
    render(renderer, scene, camera, out = null) {
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) { rt.setSize(size.x, size.y); rt2.setSize(size.x, size.y); }
      camera.layers.set(0);
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(rt2);
      renderer.render(pass, passCam);
      raysUniforms.uLinearOut.value = out ? 1 : 0;
      renderer.setRenderTarget(out);
      renderer.render(raysPass, passCam);
      // three.js clears for a colour background even with autoClear off, so lift it for this pass.
      camera.layers.set(TRANSPARENT_LAYER);
      const ac = renderer.autoClear, bg = scene.background;
      renderer.autoClear = false;
      scene.background = null;
      renderer.render(scene, camera);
      scene.background = bg;
      renderer.autoClear = ac;
      camera.layers.set(0);
    },
  };
}

/** Put every transparent thing under root on the transparent layer (drawn after the sky). */
export function layerTransparent(root) {
  root.traverse((o) => {
    const m = o.material;
    if (m && (Array.isArray(m) ? m.some((x) => x.transparent) : m.transparent)) o.layers.set(TRANSPARENT_LAYER);
  });
}

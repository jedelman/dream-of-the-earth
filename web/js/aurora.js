// The aurora (12-19, overnight; nothing in the sky lit the long polar nights). Near the magnetic poles, on dark nights,
// the sky moves with curtains of light: green low down (oxygen, ~100–200 km up), red above it, and in a strong storm a
// pink hem along the bottom. They hang on a ring round each geomagnetic pole, the auroral oval; when the Sun is busy the
// ring widens and the lights come further south (or north).
//
// Computed, not random and not live: how busy the night is comes from a hash of the real clock's three-hour slot (like
// the Kp index, which is three-hourly), with a day-long storm now and then, so everyone sees the same lights at the same
// moment. Where you stand decides how far you are from the ring, and so how high the curtains stand in your sky, or
// whether they're over the horizon. The sky shader draws them (behind the clouds, so an overcast night hides them).
// Pure, so Node can test it.
//
// **Checked 12-19:** the geomagnetic north pole at 80.85° N, 72.76° W for 2025.0 (BGS's IGRF-14 table,
// geomag.bgs.ac.uk/education/poles.html; NOAA NCEI gives the same from WMM2025). The oval's equatorward edge "approximately
// 66 degrees" magnetic latitude at Kp 0, moving "equatorward about 2 degrees for each level of Kp" (NOAA SWPC, "Tips on
// Viewing the Aurora"). **From memory (unverified):** the green line's height ~100–200 km, the red ~200–300 km. The dream's lights are brighter and more often busy than
// the real ones, and the oval is simplified to a circle about the dipole pole.
import { hash3 } from "./lightning.js";

const DEG = Math.PI / 180;
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The geomagnetic north pole (the dipole's), degrees. The south pole is its antipode. */
export const GEO_POLE = { lat: 80.85, lon: -72.76 };
/** Seconds in a slot of activity (the Kp index is three-hourly). */
export const KP_SLOT = 10800;
/** Of the days, the share with a magnetic storm (activity lifted all day). */
export const STORM_DAYS = 0.05;
/** km in a degree of a great circle. */
export const KM_DEG = 111.19;
/** Ground distance (km) to the nearest part of the oval: the lights stand well up the sky, and are lost under the horizon. */
export const SEEN_KM = [100, 650];
/** How dark the sky must be: the Sun's altitude (degrees) where the lights begin to show, and show fully. */
export const DARK_ALT = [-7, -13];

const hash01 = (a, b, c) => hash3(a, b, c) / 4294967296;
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Magnetic latitude (degrees, + north) of a place, about the dipole. */
export function magLat(lat, lon) {
  const s = Math.sin(lat * DEG) * Math.sin(GEO_POLE.lat * DEG) + Math.cos(lat * DEG) * Math.cos(GEO_POLE.lat * DEG) * Math.cos((lon - GEO_POLE.lon) * DEG);
  return Math.asin(Math.max(-1, Math.min(1, s))) / DEG;
}

/** The initial compass bearing (degrees from north, clockwise) from one place to another along a great circle. */
export function bearingTo(lat, lon, lat2, lon2) {
  const p1 = lat * DEG, p2 = lat2 * DEG, dl = wrapLon(lon2 - lon) * DEG;
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

/** One slot's own activity, 0..9: mostly quiet, now and then busy (exponential, mean KP_MEAN: Kp 5 or more ~5% of slots). */
export const KP_MEAN = 1.7;
const slotKp = (slot) => Math.min(9, -KP_MEAN * Math.log(1 - hash01(slot, 0x5a17, 7)));
/** A day's storm lift (0..3.5): most days none. */
const dayStorm = (day) => { const u = hash01(day, 0xa11e, 3); return u < STORM_DAYS ? 2 + 1.5 * (u / STORM_DAYS) : 0; };

/** How busy the Sun has the sky at a moment, 0..9 like Kp: the slots eased into one another, plus any storm. */
export function kpAt(unix) {
  const f = unix / KP_SLOT, s = Math.floor(f), u = f - s, e = u * u * (3 - 2 * u);
  const base = slotKp(s) * (1 - e) + slotKp(s + 1) * e;
  const d = unix / 86400 - 0.5, di = Math.floor(d), du = d - di, de = du * du * (3 - 2 * du);
  const storm = dayStorm(di) * (1 - de) + dayStorm(di + 1) * de;
  return Math.min(9, base + storm);
}

/** The oval at an activity: its equatorward and poleward edges (magnetic latitude, degrees). */
export function ovalAt(kp) {
  const lo = 66 - 2 * kp;
  return { lo, hi: lo + 4 + 0.6 * kp };
}

/**
 * The aurora as seen from a place at a moment. sunAlt: the Sun's altitude (degrees) there.
 * Returns { kp, mlat, bearing (toward the pole the lights are round, degrees), d0 (km from you to the oval's
 * equatorward edge, + poleward of you), width (km), near (km to the nearest part of it, 0 under it), seen (0..1: how
 * well it stands in your sky, by distance, the hour and how busy), dark (0..1), strength (seen × dark), south }.
 */
export function auroraAt(lat, lon, unix, sunAlt) {
  const kp = kpAt(unix), mlat = magLat(lat, lon), south = mlat < 0;
  const pole = south ? { lat: -GEO_POLE.lat, lon: wrapLon(GEO_POLE.lon + 180) } : GEO_POLE;
  const { lo, hi } = ovalAt(kp), m = Math.abs(mlat);
  const d0 = (lo - m) * KM_DEG, width = (hi - lo) * KM_DEG;
  const near = d0 > 0 ? d0 : d0 + width < 0 ? -(d0 + width) : 0;
  // Brightest around local midnight (the substorms), and brighter the busier.
  const hour = ((((unix / 3600) % 24) + lon / 15) % 24 + 24) % 24;
  const midnight = 0.6 + 0.4 * Math.cos(((hour - 0.5) / 24) * 2 * Math.PI);
  const busy = 0.35 + 0.65 * (kp / 9);
  const seen = (1 - smoothstep(SEEN_KM[0], SEEN_KM[1], near)) * midnight * busy;
  const dark = smoothstep(DARK_ALT[0], DARK_ALT[1], sunAlt);
  return { kp, mlat, bearing: bearingTo(lat, lon, pole.lat, pole.lon), d0, width, near, seen, dark, strength: seen * dark, south };
}

/**
 * Where to look for it: { bearing (degrees from north), elevation (degrees) } toward the oval's nearest part, a little
 * above its lower hem (~150 km up). Toward the pole, unless a storm has pushed the oval past you; under it, high up.
 */
export function auroraLook(a) {
  const poleward = a.d0 + a.width / 2 >= 0;
  const bearing = poleward ? a.bearing : (a.bearing + 180) % 360;
  const s = Math.max(a.near, 90);
  const elevation = Math.min(65, Math.max(10, Math.atan((150 - (s * s) / 12742) / s) / DEG));
  return { bearing, elevation };
}

/**
 * How much the lights light the land (0..1): a bright display nearly overhead turns snow faintly green; a far glow on
 * the horizon doesn't. Cloud between dims it (cover 0..1).
 */
export function auroraGlow(a, cover = 0) {
  if (!a) return 0;
  return a.strength * (1 - smoothstep(150, 600, a.near)) * (1 - 0.85 * Math.min(1, Math.max(0, cover)));
}

/** The night an aurora belongs to (for saying it once a night): local days, turning at noon. */
export const auroraNight = (lon, unix) => Math.floor((unix + (lon / 15) * 3600) / 86400 - 0.5);

/** How it reads from where you stand: "low" (a glow on the horizon), "high" (curtains up the sky), "over" (overhead). */
export function auroraKind(a) {
  if (a.near === 0) return "over";
  return a.near < 450 ? "high" : "low";
}

/**
 * The log's line, the first night you see it in a stretch of country. kind from auroraKind; a: auroraAt's; i: which
 * of the wordings. Says which way to look, and a red top when the night is busy.
 */
export function auroraLine(kind, a, i = 0) {
  // Toward the pole, unless a storm has pushed the oval past you, toward the equator.
  const way = (auroraLook(a).bearing > 90 && auroraLook(a).bearing < 270) ? "south" : "north";
  const red = a.kp >= 5;
  const lines = {
    low: [
      `A green glow lies low along the ${way}ern sky, and moves: the aurora, far off over the ${way}.`,
      `Low in the ${way}, the sky is faintly green, brightening and fading. The aurora, over the horizon's edge.`,
    ],
    high: [
      `Curtains of green light hang over the ${way}ern sky, folding slowly${red ? ", red along their tops" : ""}: the aurora.`,
      `The aurora is up in the ${way}: tall green rays, rippling${red ? ", with a red sky above them" : ""}.`,
    ],
    over: [
      `The aurora is right overhead: green curtains ripple across the whole sky${red ? ", pink at the hems, red above" : ""}.`,
      `Look up: the sky is full of moving green light, the aurora, all round you${red ? ", red where it climbs highest" : ""}.`,
    ],
  };
  const pool = lines[kind] ?? lines.low;
  return pool[((i % pool.length) + pool.length) % pool.length];
}

// ---- Mirrored in water, and seen from orbit (12-20, overnight; Jason, 12-19: "keep going on this!") ----

/**
 * How strongly still water mirrors the lights (0..1). The sky shader hides the aurora behind each cloud it marches
 * through; water can't march clouds, so the mirror dims with the cover overhead instead and is gone under an overcast.
 * a: auroraAt's; sunAlt: the Sun's altitude (degrees), for the same fade-in the stars have; cover 0..1.
 */
export function auroraMirror(a, sunAlt, cover = 0) {
  if (!a || !(a.seen > 0)) return 0;
  const stars = Math.min(1, Math.max(0, (-sunAlt - 4) / 8)); // the sky shader's uStars
  return a.seen * stars * (1 - smoothstep(0.3, 0.8, cover));
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const vecOf = (lat, lon) => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
const POLE_V = vecOf(GEO_POLE.lat, GEO_POLE.lon);
const MAG_E1 = unit(cross([0, 0, 1], POLE_V)), MAG_E2 = cross(POLE_V, MAG_E1);

/** The place at a magnetic latitude and a magnetic longitude (degrees; the longitude's zero is arbitrary): { lat, lon }. */
export function fromMag(mlat, mlon) {
  const s = Math.sin(mlat * DEG), c = Math.cos(mlat * DEG), ca = Math.cos(mlon * DEG), sa = Math.sin(mlon * DEG);
  const v = [0, 1, 2].map((k) => s * POLE_V[k] + c * (ca * MAG_E1[k] + sa * MAG_E2[k]));
  return { lat: Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG, lon: Math.atan2(v[1], v[0]) / DEG };
}

/**
 * The oval as a ring round one magnetic pole, for the globe: n places round it, each { lo, mid, hi (places on its
 * equatorward edge, its middle and its poleward edge), strength (0..1) }. The strength at a place is what someone
 * standing under the oval there would see (auroraAt's own: the dark, the hour, how busy), so the ring glows on the
 * night side, brightest round local midnight, and is nowhere in daylight. sub: the subsolar point { lat, lon }.
 */
export function ovalRing(unix, sub, south = false, n = 96) {
  const { lo, hi } = ovalAt(kpAt(unix)), sgn = south ? -1 : 1, sv = vecOf(sub.lat, sub.lon);
  const out = [];
  for (let i = 0; i < n; i++) {
    const ml = (i / n) * 360, mid = fromMag(sgn * (lo + hi) / 2, ml), mv = vecOf(mid.lat, mid.lon);
    const sunAlt = Math.asin(Math.max(-1, Math.min(1, mv[0] * sv[0] + mv[1] * sv[1] + mv[2] * sv[2]))) / DEG;
    out.push({ lo: fromMag(sgn * lo, ml), mid, hi: fromMag(sgn * hi, ml), strength: auroraAt(mid.lat, mid.lon, unix, sunAlt).strength });
  }
  return out;
}

/** The log's line the first time you see the ring from orbit on a night. kp: how busy; both: both rings in view. */
export function ringLine(south, kp, both = false) {
  const busy = kp >= 5 ? " It's a wide one tonight: the Sun is busy." : "";
  if (both) return `From up here the aurora is two rings of green light, one round each magnetic pole, burning on the night side of the Earth.${busy}`;
  return `From up here the aurora is a ring of green light round the ${south ? "south" : "north"} magnetic pole, burning where the Earth is turned to the night.${busy}`;
}

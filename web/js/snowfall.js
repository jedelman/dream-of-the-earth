// Falling snow (12-31). Jason, asked whether the land should change with the real date (snow, bare oaks, gold savannas):
// "Yes to seasons". The land has lain white since 12-28; now it snows. Pure, so Node can test it.
//
// No new data: the clouds are the sky's own (weather.js), and how cold it is comes from the seasons' usual temperature
// (seasons.js). So it snows under the clouds you can see, where and when it's cold enough, the same for everyone.
//
// What a flake looks like depends on how cold it was where it grew: thin plates near -2 °C, slender columns and needles
// near -6, wide plates and feathered stars near -15, and plates or columns when it's colder (K. Libbrecht,
// snowcrystals.com, "Snow crystal morphology", read 12-31).
import { SNOWFALL } from "./seasons.js";
import { mulberry32 } from "./rng.js";

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Open sea is milder than the bare latitude says (the seasons' temperature is for land). */
export const SEA_MILD = 8;
/**
 * How hard it's snowing (0..1): t, the usual temperature (°C); cover and storm, the sky's (weatherAt); k, the Köppen
 * class (dry winters bring less). Bitterly cold air holds little water, so there it only sifts down.
 */
export function snowing(t, cover, storm = 0, k = 0) {
  const cold = smoothstep(1.5, -0.5, t), cloud = smoothstep(0.3, 0.95, cover);
  if (!(cold > 0) || !(cloud > 0)) return 0;
  const damp = (SNOWFALL[k] ?? 1) * (1 - 0.65 * smoothstep(-12, -30, t));
  return Math.min(1, cold * damp * (0.8 * cloud + 0.5 * storm * cloud));
}
/** How far you can see through it (m), from `far` on a clear day: a few flakes barely matter, a heavy fall closes in to `closest`. veil: snowVeil. */
export const snowSight = (far, veil, closest = 700) => far * (Math.min(far, closest) / far) ** veil;
/** How much of the view the snow takes (0..1): even a light fall greys the distance. */
export const snowVeil = (amount) => Math.min(1, Math.max(0, amount)) ** 0.45;

// ---- Keeping still in it ----
export const SETTLE_S = 26; // seconds for a heavy fall to cover you
export const FLAKE_STILL_S = 5, FLAKE_REST_S = 90; // keep still this long and a flake lands on your nose; then not for a while
export const SHAKE_SPEED = 4.5; // m/s: faster than this and it comes off
export const newSettle = () => ({ k: 0, still: 0, rest: 0 });
/**
 * One step of the snow on your creature. s: { k (0..1, how much lies on it), still, rest }; o: { amount, speed (m/s),
 * grounded, wet (in the water: it melts), squeaked, dt }. Returns { ...s, event: "flake" | "shake" | null }.
 */
export function settleStep(s, o) {
  const still = o.grounded && o.speed < 0.5 ? s.still + o.dt : 0, rest = Math.max(0, s.rest - o.dt);
  if (o.wet) return { k: Math.max(0, s.k - o.dt), still: 0, rest, event: null };
  if (!o.grounded || o.speed > SHAKE_SPEED || o.squeaked) return { k: Math.max(0, s.k - o.dt * 4), still: 0, rest, event: s.k > 0.3 && !s.shaking ? "shake" : null, shaking: s.k > 0 };
  const k = o.amount > 0 ? Math.min(1, s.k + (still > 1 ? (o.amount * o.dt) / SETTLE_S : 0)) : Math.max(0, s.k - o.dt / 90); // the snow over, it goes slowly
  if (still > FLAKE_STILL_S && rest <= 0 && o.amount > 0.1) return { k, still, rest: FLAKE_REST_S, event: "flake" };
  return { k, still, rest, event: null };
}

// ---- One flake ----
const LAPSE = 6.5; // °C a kilometre
/** The flake that lands on you: { kind, grew (°C), up (km), seed }. seed: its own (32 bits). */
export function flakeOf(t, seed) {
  const u = mulberry32(seed)(), up = 0.4 + 2 * u, grew = t - LAPSE * up;
  const kind = grew > -4 ? "plate" : grew > -9 ? "needle" : grew > -12 ? "sector" : grew > -19 ? "star" : seed & 1 ? "column" : "sector";
  return { kind, grew, up, seed };
}
/**
 * Its lines, in a disc of radius 1: [[x0, y0, x1, y1], ...]. A plate or a star is one arm grown from its seed and turned
 * five times, as in life: the six arms went through the same air. Needles and columns are seen side on.
 */
export function flakeLines({ kind, seed }) {
  const r = mulberry32(seed ^ 0x5f3759df), out = [], arm = [];
  r();
  if (kind === "needle") { const w = 0.05 + 0.05 * r(); return [[-1, -w, 1, -w], [-1, w, 1, w], [-1, -w, -1, w], [1, -w, 1, w], [-0.92, 0, -0.4, 0], [0.4, 0, 0.92, 0]]; }
  if (kind === "column") {
    const w = 0.28 + 0.16 * r(), l = 0.75 + 0.2 * r(), c = 0.12 + 0.2 * r(); // hollow at both ends
    return [[-l, -w, l, -w], [-l, w, l, w], [-l, -w, -l, w], [l, -w, l, w], [-l, -w * 0.6, -l + c * 2, 0], [-l, w * 0.6, -l + c * 2, 0], [l, -w * 0.6, l - c * 2, 0], [l, w * 0.6, l - c * 2, 0]];
  }
  const hex = (q) => arm.push([q, 0, q / 2, (q * Math.sqrt(3)) / 2]); // one side of a hexagon, from this arm to the next
  if (kind === "plate") { hex(0.95); hex(0.3 + 0.35 * r()); if (r() < 0.6) arm.push([0, 0, 0.95, 0]); else hex(0.15 + 0.1 * r()); }
  else if (kind === "sector") {
    const mid = 0.35 + 0.2 * r();
    hex(mid); arm.push([0, 0, 0.98, 0]);
    for (const s of [1, -1]) arm.push([mid, 0, 0.8, 0.26 * s], [0.8, 0.26 * s, 0.98, 0]);
  } else {
    arm.push([0, 0, 1, 0]);
    if (r() < 0.6) hex(0.15 + 0.13 * r());
    const n = 3 + Math.floor(r() * 3), full = 0.3 + 0.22 * r();
    for (let i = 0; i < n; i++) { // side branches at 60 degrees, as ice grows
      const at = 0.25 + (0.68 * (i + 0.6 * r())) / n, len = Math.min(full * (0.55 + 0.6 * r()), (1 - at) * 0.95 + 0.04, at * 0.9);
      for (const s of [1, -1]) arm.push([at, 0, at + len / 2, (s * len * Math.sqrt(3)) / 2]);
    }
  }
  for (let a = 0; a < 6; a++) {
    const c = Math.cos((a * Math.PI) / 3), s = Math.sin((a * Math.PI) / 3);
    for (const [x0, y0, x1, y1] of arm) out.push([x0 * c - y0 * s, x0 * s + y0 * c, x1 * c - y1 * s, x1 * s + y1 * c]);
  }
  return out;
}

// ---- Words ----
const SHAPES = {
  plate: "a thin six-sided plate, clear as a window",
  needle: "a needle, slender and hollow",
  sector: "a six-sided plate with a broad petal at every corner",
  star: "a star with six feathered arms",
  column: "a tiny six-sided column, like a glass pencil",
};
const degrees = (t) => { const d = Math.round(t); return d < 0 ? `−${-d} °C` : `${d} °C`; };
/** What landed on your nose. first: the first you've had this visit. */
export function flakeLine(f, who, first) {
  const arms = f.kind === "star" || f.kind === "sector" ? " All six sides match, because they all fell through the same air." : "";
  return `A snowflake lands on ${who}'s nose: ${SHAPES[f.kind]}. It grew about ${f.up < 1 ? `${Math.round(f.up * 10) * 100} m` : `${f.up.toFixed(1)} km`} up, where it's ${degrees(f.grew)}.${first ? arms : ""}`;
}
/** Said once a stretch of country as it begins, or as you come into it. i varies the words. */
export function snowLine(amount, storm = 0, i = 0) {
  const k = Math.abs(i) % 2;
  if (amount > 0.6) return ["It's snowing hard. The hills have gone, and the quiet has come in close.", "Snow is coming down thick, and there's nothing past it but more snow."][k];
  if (amount > 0.25) return ["It's snowing. Keep still a while, and it'll settle on you.", "Snow is falling, big slow flakes. Keep still and one may land on your nose."][k];
  return ["A little snow is sifting down.", "A few flakes are coming down, in no hurry."][k];
}
export const shakeLine = (who) => `${who} shakes off the snow.`;

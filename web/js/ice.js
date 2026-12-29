// Ice on lakes and rivers (12-29): the season's own, worked out, not stored. Pure, so Node can test it.
//
// seasons.js gives the usual temperature of any place on any day. Water follows the air, but slowly: a small lake by a
// week or two, a great one by two months, since all of it has to cool first; running water never cools as far. Once it
// reaches freezing, ice thickens as the square root of the cold it has had (Stefan's law: the ice itself keeps the cold
// out), and warm days melt it from the top. So a pond in Finland freezes in November, Baikal not till January, and Lake
// Geneva never. The same for everyone, and the same every year: this is the climate, not the weather.
import { usualTemp } from "./seasons.js";

const DAY = 86400;
/** Ice this thick (cm) covers the water and bears you. Thinner, it lies in floes and you swim among them. */
export const BEARS_CM = 10;
const GROWS = 2.4; // cm per root of a freezing degree-day: ice with some snow lying on it
const MELTS = 0.55; // cm a day for each degree above freezing

/** How slowly a water follows the air (days), and how much warmer than the air it settles (°C). */
export const lakeWater = (km2) => ({ lag: Math.min(75, 6 + 14 * Math.log10(1 + Math.max(0, km2) / 3)), warmer: 1.5 });
export const riverWater = (rank) => ({ lag: Math.max(6, 20 - 2 * rank), warmer: Math.max(2, 3.5 - 0.25 * rank) });

/** Day by day from day d0 (days since 1970) with the water and ice as they stand; tell(ice, d) may stop it by returning true. */
function run(k, lat, heightM, w, d0, days, s, tell) {
  for (let d = d0; d < d0 + days; d++) {
    const t = usualTemp(k, lat, d * DAY, 0, heightM);
    if (s.ice > 0) {
      s.ice = t < 0 ? Math.sqrt(s.ice * s.ice - GROWS * GROWS * t) : s.ice - MELTS * t;
      if (s.ice <= 0) { s.ice = 0; s.water = 0; }
    } else {
      s.water += (t + w.warmer - s.water) / w.lag;
      if (s.water <= 0) { s.water = 0; if (t < 0) s.ice = 0.5; }
    }
    if (tell?.(s.ice, d)) return s;
  }
  return s;
}
/** The usual thickness of ice (cm) on a water today, 0 for open water. k: Köppen class; w: lakeWater or riverWater. */
export function iceCm(k, lat, unix, w, heightM = 0) {
  const today = Math.floor(unix / DAY), back = 500; // from the summer before last, so where it began doesn't matter
  // Far from any frost there's nothing to work out.
  let coldest = Infinity;
  for (let m = 0; m < 12; m++) coldest = Math.min(coldest, usualTemp(k, lat, (today - m * 30) * DAY, 0, heightM));
  if (coldest > 0) return 0;
  return run(k, lat, heightM, w, today - back, back + 1, { water: 15, ice: 0 }).ice;
}
/** Days until ice this thick has gone; null if it isn't gone within a year (or there's none). */
export function iceOutDays(k, lat, unix, w, cm, heightM = 0) {
  if (!(cm > 0)) return null;
  const today = Math.floor(unix / DAY);
  let out = null;
  run(k, lat, heightM, w, today + 1, 366, { water: 0, ice: cm }, (ice, d) => { if (ice <= 0) out = d - today; return out !== null; });
  return out;
}
/** Whether ice bears you. */
export const bears = (cm) => cm >= BEARS_CM;
/** How a sheet of ice takes you: how fast your way over the ground follows where you mean to go (per second). Letting go,
 *  you slide a good way; crouched, or on a trip you tapped for, your claws bite. */
export const iceGrip = (crouch, trip) => (crouch ? 4 : trip ? 3 : 0.7);
/** One step of sliding: v is your way over the ground { x, z } (m/s), want is where your feet would take you. */
export function slideStep(v, want, grip, dt) {
  const k = 1 - Math.exp(-grip * dt);
  return { x: v.x + (want.x - v.x) * k, z: v.z + (want.z - v.z) * k };
}

// ---- Words ----
/** "7 cm", "60 cm", "1.3 m". */
export const thickText = (cm) => (cm >= 100 ? `${(cm / 100).toFixed(1)} m` : `${cm < 20 ? Math.max(1, Math.round(cm)) : Math.round(cm / 5) * 5} cm`);
const nameOf = (w) => (w.kind === "lake" ? w.name || (w.reservoir ? "a reservoir" : "a lake") : w.name ? `the ${w.name}` : "a river");
/** Said once as you come onto it, or into it where the ice is too thin. w: { kind, name, reservoir, ice (cm) }. */
export function iceLine(w) {
  const it = nameOf(w);
  if (!bears(w.ice)) return w.kind === "lake" ? `You swim out into ${it}. New ice, too thin to stand on, parts round you in plates.` : `You wade into ${it}. New ice, too thin to stand on, cracks round your feet and goes off downstream.`;
  return w.kind === "lake" ? `You step out onto ${it}. It's frozen over, ${thickText(w.ice)} thick. Run, then let go, and you slide.` : `You step out onto ${it}. It's still running, under ${thickText(w.ice)} of ice.`;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Knocking on it. days: iceOutDays; unix: now. Sound in a sheet of ice spreads out as it goes: its high notes travel fastest. */
export function knockLine(w, days, unix) {
  const it = w.name || w.reservoir ? nameOf(w).replace(/^a /, "the ") : w.kind === "lake" ? "the lake" : "the river";
  const goes = days === null ? "It doesn't go out all year." : `It usually goes out in ${MONTHS[new Date((unix + days * DAY) * 1000).getUTCMonth()]}.`;
  const ring = w.kind === "lake" ? "The knock runs away across it and comes back as a falling note: the high sounds travel fastest in ice, so they're home first." : "Under it you can hear the river, going on without you.";
  return `You knock on the ice of ${it}, ${thickText(w.ice)} thick. ${ring} ${goes}`;
}
export const SINGS = "The lake sings: the ice is tightening with the cold, and every crack goes off across it like a plucked wire.";

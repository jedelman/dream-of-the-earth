// Where the two ley networks cross (Jason, 11-07: "Both. Let them interact."): the design's interchanges, "the two
// highways braid into an interchange ring and you can hop across". A ride covers hundreds of kilometres a second, so
// being "at" a crossing lasts less than a frame. So you choose ahead: A/D says which way you'll turn, and the ride takes
// the turn exactly at the next crossing. Pure, so Node can test it; ridefx.js and highways.js draw the rings.
import { lineAt, lineCount, pointOn, tangentEN, startRide, advance, halfWidth } from "./ride.js";
import { angle } from "./ley.js";
import { R_EARTH, vecToLatLon } from "./geo.js";

const NODE_CLEAR = 30000 / R_EARTH; // no interchange this close to a node (radians): the node's own ring is there
const MERGE_M = 8000; // crossings closer together than this along a line are one interchange, onto the rarest line
const LEAST_AHEAD = 5000; // metres: nearer than this, it's behind you by the next frame

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const netOf = (line) => (line.cls.id === "beckerhagens" ? 0 : 1);

let cache = null;
/** Every place a line of one network crosses a line of the other: [{ vec, lat, lon, a, b (line indices), ta, tb }]. */
export function interchanges() {
  if (cache) return cache.all;
  const all = [], on = new Map(), nets = [[], []];
  for (let i = 0; i < lineCount(); i++) nets[netOf(lineAt(i))].push(lineAt(i));
  // The fraction along a line at which it passes p (a point on its circle), or null if that's past an end, or by a node.
  const along = (line, p) => {
    const da = angle(line.a, p), db = angle(p, line.b);
    return da < NODE_CLEAR || db < NODE_CLEAR || da + db - line.arc > 1e-7 ? null : da / line.arc;
  };
  for (const a of nets[0]) for (const b of nets[1]) {
    const c = cross(a.n, b.n), l = Math.hypot(...c);
    if (l < 1e-3) continue; // the same great circle: they run together, and never cross
    for (const s of [1, -1]) {
      const vec = c.map((x) => (x * s) / l), ta = along(a, vec);
      if (ta === null) continue;
      const tb = along(b, vec);
      if (tb !== null) all.push({ vec, ...vecToLatLon(vec), a: a.i, b: b.i, ta, tb });
    }
  }
  const add = (i, x) => { if (!on.has(i)) on.set(i, []); on.get(i).push(x); };
  for (const x of all) {
    add(x.a, { t: x.ta, other: x.b, ot: x.tb, lat: x.lat, lon: x.lon });
    add(x.b, { t: x.tb, other: x.a, ot: x.ta, lat: x.lat, lon: x.lon });
  }
  for (const [i, list] of on) {
    list.sort((p, q) => p.t - q.t || p.other - q.other);
    const L = lineAt(i).arc * R_EARTH, kept = [];
    for (const x of list) {
      const last = kept[kept.length - 1];
      if (!last || (x.t - last.t) * L > MERGE_M) kept.push(x);
      else if (lineAt(x.other).cls.rank > lineAt(last.other).cls.rank) kept[kept.length - 1] = x;
    }
    on.set(i, kept);
  }
  cache = { all, on };
  return all;
}

/** A line's interchanges, in order along it: [{ t, other (line index), ot (the fraction along that one), lat, lon }]. */
export function interchangesOn(i) {
  interchanges();
  return cache.on.get(i) ?? [];
}

/** Metres still to go to an interchange (negative once it's behind). */
export const metersTo = (ride, x) => (x.t - ride.t) * ride.dir * ride.line.arc * R_EARTH;

/** The next n interchanges ahead of a ride, nearest first. */
export function ahead(ride, n = 1, least = LEAST_AHEAD) {
  const list = interchangesOn(ride.line.i), out = [];
  for (let k = ride.dir > 0 ? 0 : list.length - 1; k >= 0 && k < list.length && out.length < n; k += ride.dir) if (metersTo(ride, list[k]) > least) out.push(list[k]);
  return out;
}

/**
 * Say which way you'll turn (turn: -1 left, 1 right): at the next interchange, or, if you'd already said so, at the one
 * after (skip). Returns the interchange chosen, or null if there's none ahead (a turn already chosen stands).
 */
export function chooseTurn(ride, turn, skip = false) {
  const x = ride.take && metersTo(ride, ride.take.x) > 0
    ? (skip ? ahead(ride, 1, metersTo(ride, ride.take.x) + 1)[0] : ride.take.x)
    : ahead(ride)[0];
  if (!x) return null;
  ride.take = { x, turn: turn < 0 ? -1 : 1 };
  return x;
}

/** The ride you'd be on after turning left (-1) or right (1) at an interchange. */
export function turnOnto(ride, x, turn) {
  const cur = tangentEN(ride.line, x.t, ride.dir), line = lineAt(x.other), tg = tangentEN(line, x.ot, 1);
  const right = tg.e * cur.n - tg.n * cur.e; // how far the other line's own direction points to your right
  return startRide({ line, t: x.ot, dir: right * turn >= 0 ? 1 : -1 });
}

/** One step of a ride. Returns the new ride if it took its chosen turn, else null (ride.done says if it arrived). */
export function rideOn(ride, dt) {
  const take = ride.take;
  advance(ride, dt, take ? Math.max(0, metersTo(ride, take.x)) : Infinity);
  return take && metersTo(ride, take.x) <= 0 ? turnOnto(ride, take.x, take.turn) : null;
}

/** How big an interchange's ring is in the world (metres), by the rarer of its two lines. */
export const ringRadius = (rankA, rankB) => 420 + 1.5 * halfWidth(Math.max(rankA, rankB));

/**
 * One strand of a braided ring: a thin three-sided tube that winds round a circle of radius 1 in the xy plane, `twists`
 * times, r away from it. Two of these half a turn apart (phase 0 and π) are the braid. Returns triangle positions.
 */
export function strand({ r = 0.09, tube = 0.035, twists = 7, segs = 42, phase = 0 } = {}) {
  const ring = (k) => {
    const th = (k / segs) * Math.PI * 2, w = th * twists + phase, out = [];
    const R = 1 + r * Math.cos(w), z = r * Math.sin(w);
    for (let s = 0; s < 3; s++) {
      const q = (s / 3) * Math.PI * 2, rr = R + tube * Math.cos(q);
      out.push([rr * Math.cos(th), rr * Math.sin(th), z + tube * Math.sin(q)]);
    }
    return out;
  };
  const pos = [];
  for (let k = 0; k < segs; k++) {
    const a = ring(k), b = ring(k + 1);
    for (let s = 0; s < 3; s++) { const n = (s + 1) % 3; pos.push(...a[s], ...b[s], ...a[n], ...a[n], ...b[s], ...b[n]); }
  }
  return pos;
}

const side = (turn) => (turn < 0 ? "left" : "right");
const far = (km) => `${Math.round(km).toLocaleString("en")} km`;
/** The HUD's line for what's ahead. x: { km, cls } or null; take: { turn, km, cls, to } or null; how: "A/D TO TURN". */
export function interchangeHud(x, take, how) {
  if (take) return `TURNING ${side(take.turn).toUpperCase()} IN ${far(take.km).toUpperCase()} · ${take.cls.toUpperCase()} TO ${take.to.toUpperCase()}`;
  return x ? `CROSSING IN ${far(x.km).toUpperCase()} · ${x.cls.toUpperCase()} · ${how}` : null;
}
/** The log's line as you turn. */
export const turnedLine = (turn, cls, to, km) => `The two highways braid into a ring of light, and you swing ${side(turn)} round it onto the ${cls} line: ${far(km)} to ${to}.`;
/** And when there's nothing left to turn at. */
export const noTurnLine = (to) => `No more crossings on this line before ${to}.`;

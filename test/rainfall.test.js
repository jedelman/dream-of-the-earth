import test from "node:test";
import assert from "node:assert/strict";
import { raining, showerAt, dampness, rainVeil, newWet, wetStep, shakeRoll, SHAKE_S, bowAngle, BOW, bowAt, rainLine, shakeDryLine, bowLine } from "../web/js/rainfall.js";
import { snowing } from "../web/js/snowfall.js";
import { usualTemp } from "../web/js/seasons.js";
import { weatherAt } from "../web/js/weather.js";

const JAN = Date.UTC(2027, 0, 15) / 1000, JUL = Date.UTC(2027, 6, 15) / 1000;
const share = (k, lat, lon) => { // the share of a year's hours with rain falling
  let n = 0, all = 0;
  for (let d = 0; d < 365; d += 2) for (let h = 0; h < 24; h += 2) {
    const u = JAN + d * 86400 + h * 3600, w = weatherAt(lat, lon, u);
    all++; if (raining(usualTemp(k, lat, u), w.cover, w.storm, showerAt(lat, lon, u), dampness(k, lat, u)) > 0.1) n++;
  }
  return n / all;
};

test("it rains more in Manaus than in Norfolk, now and then in Paris, and hardly ever in Cairo", () => {
  const manaus = share(2, -3.1, -60), norfolk = share(14, 36.85, -76.3), paris = share(15, 48.8, 2.3);
  assert.ok(manaus > norfolk && manaus < 0.4, `${manaus}`);
  assert.ok(norfolk > 0, `${norfolk}`);
  assert.ok(paris > 0.02 && paris < 0.2, `${paris}`);
  assert.ok(share(4, 30, 31) < 0.01);
});

test("no cloud, no rain; no shower, no rain, unless it's a storm; cold enough, it snows instead, and never much of both", () => {
  assert.equal(raining(20, 0.4), 0);
  assert.equal(raining(20, 1, 0, 0), 0);
  assert.ok(raining(20, 0.9, 0.6, 0) > 0.95);
  assert.equal(raining(-3, 1, 1), 0);
  let last = 0;
  for (let c = 0.5; c <= 1; c += 0.05) { const a = raining(20, c); assert.ok(a >= last && a <= 1); last = a; }
  for (let t = -4; t < 5; t += 0.1) assert.ok(raining(t, 1, 0.5) + snowing(t, 1, 0.5) < 1.3);
  assert.ok(dampness(4, 25, JUL) < 0.3);
  assert.ok(dampness(8, 38, JUL) < 0.4 && dampness(8, 38, JAN) > 0.95); // the Mediterranean's summer is dry
  assert.ok(dampness(8, -34, JAN) < 0.4); // and the Cape's, in January
  assert.ok(rainVeil(0) === 0 && rainVeil(1) < 1);
});

const run = (s, o, seconds, dt = 0.05) => { const ev = []; for (let t = 0; t < seconds; t += dt) { s = wetStep(s, { amount: 0.8, speed: 0, grounded: true, swimming: false, dt, ...o }); if (s.event) ev.push(t); } return { s, ev }; };

test("stand in the rain and you get wet, and shake it off; on the move you only get wet; out of it you dry; swimming, nobody minds", () => {
  const still = run(newWet(), {}, 30);
  assert.ok(still.ev.length >= 1 && still.ev.length <= 3 && still.ev[0] > 8, `${still.ev}`);
  const walk = run(newWet(), { speed: 6 }, 30);
  assert.ok(walk.s.k === 1 && walk.ev.length === 0);
  const stop = run(walk.s, {}, 6);
  assert.equal(stop.ev.length, 1);
  assert.ok(stop.ev[0] > 3 && stop.ev[0] < 4);
  assert.equal(run(walk.s, { amount: 0, speed: 6 }, 80).s.k, 0);
  assert.equal(run(walk.s, { swimming: true, grounded: false }, 1).s.k, 0);
  assert.ok(shakeRoll(-1) === 0 && shakeRoll(SHAKE_S + 0.01) === 0 && Math.abs(shakeRoll(SHAKE_S / 2)) <= 0.38);
});

test("the bow stands where drops of water put it: about 42 degrees, and the second about 51, its colours turned round", () => {
  assert.ok(BOW.red > 42 && BOW.red < 42.6 && BOW.violet > 40.2 && BOW.violet < 41, JSON.stringify(BOW));
  assert.ok(BOW.red2 > 50 && BOW.red2 < 51 && BOW.violet2 > 53 && BOW.violet2 < 54.2);
  // By brute force: no ray bounced once comes back further out than the formula says.
  const n = 1.3314; let most = 0;
  for (let b = 0; b < 1; b += 0.0005) { const i = Math.asin(b), r = Math.asin(b / n); most = Math.max(most, ((4 * r - 2 * i) * 180) / Math.PI); }
  assert.ok(Math.abs(most - bowAngle(n)) < 0.001);
});

test("a bow needs a low Sun, a gap in the cloud toward it, and rain across from it; the Moon's needs the dark and most of a Moon", () => {
  const good = { sunAlt: 12, cover: 0.3, drops: 0.6 }, b = bowAt(good);
  assert.ok(b.by === "sun" && b.k > 0.95 && Math.abs(b.top - (BOW.red - 12)) < 1e-9);
  for (const o of [{ sunAlt: 42 }, { cover: 0.9 }, { drops: 0 }, { sunAlt: -5 }]) assert.equal(bowAt({ ...good, ...o }).by, null);
  const moon = { sunAlt: -30, moonY: 0.3, lit: 1, cover: 0.3, drops: 0.6 };
  assert.ok(bowAt(moon).by === "moon" && bowAt(moon).k < b.k && bowAt(moon).second === 0);
  for (const o of [{ lit: 0.3 }, { moonY: -0.2 }, { moonY: 0.8 }, { sunAlt: -4 }]) assert.equal(bowAt({ ...moon, ...o }).by, null);
});

test("the words", () => {
  assert.notEqual(rainLine(0.9), rainLine(0.4));
  assert.notEqual(rainLine(0.4, 0), rainLine(0.4, 1));
  for (const a of [0.1, 0.4, 0.9]) for (const i of [0, 1]) assert.match(rainLine(a, i, true), /sea/);
  assert.match(shakeDryLine("Nyo", true), /still raining/);
  assert.match(bowLine({ by: "sun", top: 30.3, dir: { x: -0.9, y: 0.2, z: 0 }, who: "Nyo" }), /^A rainbow in the east, its top 30° up: the Sun is behind you/); // the Sun in the west
  assert.match(bowLine({ by: "moon", top: 30, dir: { x: 0, y: 0.2, z: 1 }, who: "Nyo" }), /^A moonbow, pale in the north/);
});

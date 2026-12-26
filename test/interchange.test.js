import test from "node:test";
import assert from "node:assert/strict";
import { interchanges, interchangesOn, ahead, metersTo, chooseTurn, turnOnto, rideOn, ringRadius, strand, interchangeHud, turnedLine } from "../web/js/interchange.js";
import { lineAt, lineCount, pointOn, tangentEN, startRide, advance, rideLatLon, rideSpeed, remainingMeters } from "../web/js/ride.js";
import { angle } from "../web/js/ley.js";
import { latLonToVec, R_EARTH } from "../web/js/geo.js";

const net = (i) => (lineAt(i).cls.id === "beckerhagens" ? "bh" : "gw");
const metres = (a, b) => angle(a, b) * R_EARTH;

test("an interchange is where a line of one network crosses a line of the other, on both, clear of the nodes", () => {
  const all = interchanges();
  assert.ok(all.length > 2000 && all.length < 4000, `${all.length}`);
  for (const x of all) {
    assert.notEqual(net(x.a), net(x.b));
    for (const [i, t] of [[x.a, x.ta], [x.b, x.tb]]) {
      assert.ok(metres(pointOn(lineAt(i), t), x.vec) < 5, "it lies on the line, where it says");
      const L = lineAt(i).arc * R_EARTH;
      assert.ok(t * L > 29000 && (1 - t) * L > 29000, "clear of the nodes");
    }
  }
});

test("along a line they're in order, spaced, and the next ones ahead depend on which way you're going", () => {
  let lines = 0;
  for (let i = 0; i < lineCount(); i += 7) {
    const list = interchangesOn(i), L = lineAt(i).arc * R_EARTH;
    for (let k = 1; k < list.length; k++) assert.ok((list[k].t - list[k - 1].t) * L > 8000);
    if (list.length < 3) continue;
    lines++;
    const mid = (list[0].t + list[1].t) / 2;
    assert.equal(ahead(startRide({ line: lineAt(i), t: mid, dir: 1 }))[0], list[1]);
    assert.equal(ahead(startRide({ line: lineAt(i), t: mid, dir: -1 }))[0], list[0]);
    assert.deepEqual(ahead(startRide({ line: lineAt(i), t: 0, dir: 1 }), 3), list.slice(0, 3));
    assert.deepEqual(ahead(startRide({ line: lineAt(i), t: 1, dir: 1 }), 3), []);
  }
  assert.ok(lines > 40, `${lines}`);
});

test("choosing a turn takes it, at any frame rate, exactly where the lines cross, and on the side you said", () => {
  let turned = 0;
  for (let i = 0; i < lineCount(); i += 11) for (const dir of [1, -1]) for (const turn of [-1, 1]) for (const dt of [1 / 60, 1 / 12]) {
    const r = startRide({ line: lineAt(i), t: dir > 0 ? 0 : 1, dir }), x = chooseTurn(r, turn);
    if (!x) continue;
    const before = tangentEN(r.line, x.t, dir);
    let next = null, s = 0;
    while (!next && !r.done && s < 90) { next = rideOn(r, dt); s += dt; }
    assert.ok(next, `line ${i} took its turn`);
    turned++;
    assert.equal(next.line.i, x.other);
    assert.ok(metres(latLonToVec(x.lat, x.lon), latLonToVec(rideLatLon(next).lat, rideLatLon(next).lon)) < 5);
    const after = tangentEN(next.line, next.t, next.dir);
    assert.ok((after.e * before.n - after.n * before.e) * turn > 0, "right is right, left is left");
    assert.equal(next.take, undefined, "one press, one turn");
  }
  assert.ok(turned > 300, `${turned}`);
});

test("say nothing and you ride on to the node, past every crossing", () => {
  for (let i = 0; i < lineCount(); i += 60) {
    const r = startRide({ line: lineAt(i), t: 0, dir: 1 });
    let s = 0;
    while (!r.done && s < 200) { assert.equal(rideOn(r, 1 / 30), null); s += 1 / 30; }
    assert.ok(r.done && r.t === 1);
  }
});

test("the other side changes your mind, the same side again goes on to the next; none left leaves your choice alone", () => {
  let i = 0;
  while (interchangesOn(i).length < 4) i++;
  const r = startRide({ line: lineAt(i), t: 0, dir: 1 }), list = interchangesOn(i);
  assert.equal(chooseTurn(r, -1), list[0]);
  assert.equal(chooseTurn(r, 1), list[0]);
  assert.equal(r.take.turn, 1);
  assert.equal(chooseTurn(r, 1, true), list[1]);
  while (chooseTurn(r, 1, true));
  assert.equal(r.take.x, list[list.length - 1], "still turning at the last");
  assert.equal(chooseTurn(startRide({ line: lineAt(i), t: 0.9999, dir: 1 }), 1), null);
});

test("a ride slows into its turn but never crawls, and only when it's turning", () => {
  let i = 0;
  while (!(lineAt(i).cls.rank === 0 && interchangesOn(i).length)) i++;
  const line = lineAt(i), v = rideSpeed(0), near = { ...startRide({ line, t: 0.5, dir: 1 }), age: 5 }, plain = { ...near };
  advance(near, 0.01, 1000); advance(plain, 0.01);
  assert.ok(near.speed > v * 0.15 && near.speed < v * 0.2, `${near.speed / v}`);
  assert.equal(plain.speed, v);
});

test("the ring: two strands wound round each other, never touching; bigger for rarer lines", () => {
  const a = strand({ phase: 0 }), b = strand({ phase: Math.PI });
  assert.equal(a.length, 42 * 6 * 3 * 3);
  let least = Infinity, most = 0;
  for (let k = 0; k < a.length; k += 3) {
    const r = Math.hypot(a[k], a[k + 1]);
    least = Math.min(least, Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2]));
    most = Math.max(most, Math.abs(r - 1), Math.abs(a[k + 2]));
  }
  assert.ok(least > 0.1, `${least}`);
  assert.ok(most < 0.13);
  assert.ok(ringRadius(1, 3) > ringRadius(1, 0));
});

test("the words", () => {
  assert.equal(interchangeHud({ km: 1240.4, cls: "Becker-Hagens" }, null, "A/D TO TURN"), "CROSSING IN 1,240 KM · BECKER-HAGENS · A/D TO TURN");
  assert.equal(interchangeHud(null, null, "A/D TO TURN"), null);
  assert.equal(interchangeHud(null, { turn: -1, km: 88, cls: "Becker-Hagens", to: "Quito, Ecuador" }, "A/D TO TURN"), "TURNING LEFT IN 88 KM · BECKER-HAGENS TO QUITO, ECUADOR");
  assert.match(turnedLine(1, "Becker-Hagens", "Quito, Ecuador", 1240), /swing right .* Becker-Hagens line: 1,240 km to Quito, Ecuador\.$/);
});

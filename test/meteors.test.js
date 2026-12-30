import { test } from "node:test";
import assert from "node:assert/strict";
import { SHOWERS, SLOT, REACH, MOST, daysFrom, rateOf, risen, strays, cellsNear, meteorsIn, seenFrom, falling, busiest, soon, showerLine, soonLine, firstLine, wishLine, wishedOn, meteorColour } from "../web/js/meteors.js";
import { skyTurn, toLocal } from "../web/js/stars.js";

const at = (s) => Date.parse(s) / 1000, by = (k) => SHOWERS.find((s) => s.key === k), DEG = Math.PI / 180;
const NORFOLK = [36.85, -76.29], PEAK = at("2027-01-04T08:00Z"), QUIET = at("2027-03-01T08:00Z");
const dirDot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const over = (t, [lat, lon], slots) => { const out = []; for (let i = 0; i < slots; i++) out.push(...meteorsIn(Math.floor(t / SLOT) + i, lat, lon)); return out; };

test("the showers come on their nights, every year, and are gone after", () => {
  for (const [k, day] of [["QUA", "01-04T01:00"], ["LYR", "04-22T12:00"], ["ETA", "05-06T12:00"], ["PER", "08-13T12:00"], ["ORI", "10-22T00:00"], ["LEO", "11-17T12:00"], ["GEM", "12-14T18:00"], ["URS", "12-22T20:00"]])
    for (const y of [2026, 2027, 2028, 2031]) assert.ok(Math.abs(daysFrom(by(k), at(`${y}-${day}Z`))) < 1.1, `${k} ${y} ${daysFrom(by(k), at(`${y}-${day}Z`))}`);
  assert.ok(rateOf(by("QUA"), at("2027-01-04T01:00Z")) > 110 && rateOf(by("QUA"), at("2027-01-05T01:00Z")) < 5); // a few hours, no more
  assert.ok(SHOWERS.every((s) => rateOf(s, at("2027-02-25T00:00Z")) < 0.2));
});

test("a shower falls only where its radiant is up: Quadrantids in Virginia before dawn, never in Sydney", () => {
  assert.equal(busiest(PEAK, skyTurn(PEAK, ...NORFOLK)).s.key, "QUA");
  assert.equal(busiest(PEAK, skyTurn(PEAK, -45, 151)), null);
  assert.ok(over(PEAK, [-45, 151], 60).every((m) => m.shower?.key !== "QUA"));
  assert.equal(soon(at("2026-12-30T09:00Z"), 36.85).s.key, "QUA");
  assert.equal(soon(at("2026-12-30T09:00Z"), -40), null);
  assert.equal(soon(QUIET, 36.85), null);
});

test("they fall as often as they should: a few a minute on any night, many more in a shower, most before dawn", () => {
  const seen = (t, slots) => { const turn = skyTurn(t, ...NORFOLK); return over(t, NORFOLK, slots).map((m) => seenFrom(m, turn)).filter((s) => s && s.light > 0.2).length / ((slots * SLOT) / 60); };
  const quiet = seen(QUIET, 300), busy = seen(at("2027-01-04T09:00Z"), 150);
  assert.ok(quiet > 0.8 && quiet < 8, quiet);
  assert.ok(busy > quiet * 2, `${busy} ${quiet}`);
  assert.ok(strays(at("2027-03-01T06:00Z"), 0) > 1.8 * strays(at("2027-03-01T18:00Z"), 0));
});

test("the same shooting star for everyone near, seen from where each stands", () => {
  const a = over(PEAK, NORFOLK, 20), b = over(PEAK, [37.9, -77.5], 20), shared = a.filter((m) => b.some((o) => o.seed === m.seed && o.start === m.start && o.a.every((v, i) => v === m.a[i])));
  assert.ok(shared.length > a.length * 0.6, `${shared.length}/${a.length}`);
  assert.deepEqual(over(PEAK, NORFOLK, 5), over(PEAK, NORFOLK, 5));
  const m = shared.map((o) => [seenFrom(o, skyTurn(PEAK, ...NORFOLK)), seenFrom(o, skyTurn(PEAK, 37.9, -77.5))]).find(([p, q]) => p && q && p.far < 250);
  assert.ok(dirDot(m[0].a, m[1].a) < 0.999); // 150 km apart, it stands elsewhere in the sky
});

test("every Quadrantid draws back to one place, falling away from it, longer the further off", () => {
  const turn = skyTurn(PEAK, ...NORFOLK), r = toLocal(turn, by("QUA").v);
  let n = 0;
  for (const m of over(PEAK, NORFOLK, 200)) {
    const s = m.shower?.key === "QUA" && seenFrom(m, turn);
    if (!s) continue;
    n++;
    const c = { x: s.a.y * s.b.z - s.a.z * s.b.y, y: s.a.z * s.b.x - s.a.x * s.b.z, z: s.a.x * s.b.y - s.a.y * s.b.x }, l = Math.hypot(c.x, c.y, c.z);
    assert.ok(Math.abs(Math.asin(dirDot(c, r) / l)) / DEG < 1.2); // its line runs back through the radiant (the sky turns a degree in the four minutes)
    assert.ok(dirDot(s.b, r) < dirDot(s.a, r));
  }
  assert.ok(n > 20, n);
});

test("each burns high in the air, for about a second, and the tail and trail follow it out", () => {
  for (const m of [...over(PEAK, NORFOLK, 60), ...over(QUIET, [64, 20], 200)]) {
    const h = (p) => Math.hypot(...p) - 6371;
    assert.ok(h(m.a) > 100 && h(m.a) < 116 && h(m.b) > 55 && h(m.b) < 116, `${h(m.a)} ${h(m.b)}`);
    assert.ok(m.burn > 0.15 && m.burn < 7.8 && m.bright <= 1 && m.long <= 140);
    assert.equal(falling(m, m.start - 0.01), null);
    assert.ok(falling(m, m.start + m.burn * 0.5).head > 0.45);
    assert.equal(falling(m, m.start + m.burn * 1.85 + 3), null);
    assert.ok(m.start + m.burn * 1.8 < (Math.floor(m.start / SLOT) + 5) * SLOT); // the game looks back four slots
  }
});

test("the cells cover the country round you once each, over the date line and by the poles", () => {
  for (const [lat, lon] of [[0, 0], [36.85, -76.29], [-17, 179.9], [-17, -179.9], [84, 10], [-89, 100], [89.9, 0]]) {
    const cells = cellsNear(lat, lon);
    assert.equal(new Set(cells.map((c) => `${c.b}:${c.l}`)).size, cells.length);
    assert.ok(cells.length >= 9 && cells.length < 130, `${lat} ${cells.length}`);
    assert.ok(cells.some((c) => Math.abs(c.lat - lat) <= 0.76 && Math.abs(((c.lon - lon + 540) % 360) - 180) <= c.w / 2 + 1e-9));
  }
  const turn = skyTurn(PEAK, ...NORFOLK);
  assert.ok(over(PEAK, NORFOLK, 40).every((m) => { const s = seenFrom(m, turn); return !s || (s.light <= 1 && s.far < REACH * 2); }) && MOST >= 4);
});

test("a wish: on the one you tap, not on empty sky", () => {
  const p = (e, b) => ({ x: Math.cos(e * DEG) * Math.sin(b * DEG), y: Math.sin(e * DEG), z: -Math.cos(e * DEG) * Math.cos(b * DEG) });
  const m = { shower: by("QUA"), km: 41, seed: 3 }, one = { m, a: p(50, 10), b: p(40, 30) }, two = { m, a: p(50, 180), b: p(40, 200) };
  assert.equal(wishedOn(p(46, 20), [two, one]), one);
  assert.equal(wishedOn(p(40, 100), [two, one]), null);
  assert.match(wishLine(m, "Nyo"), /^Nyo .*one of the Quadrantids: a grain of dust, 41 km a second/);
  assert.match(wishLine({ km: 20.4, seed: 1, shower: null }, "Nyo"), /a stray, from no shower/);
});

test("the words", () => {
  const turn = skyTurn(PEAK, ...NORFOLK), b = busiest(PEAK, turn), t = at("2027-01-04T02:00Z");
  assert.match(showerLine(b, toLocal(turn, b.s.v), "Nyo", t), /^The Quadrantids are falling, and tonight is their height\. Trace any of them back and it comes from one place, .*in the .*, by Boötes: dust of the asteroid 2003 EH1, burning up 100 km over Nyo at 41 km a second\./);
  assert.equal(soonLine(soon(at("2026-12-31T04:00Z"), 40)), "The Quadrantids are coming: in four nights, shooting stars will fall from Boötes.");
  assert.match(firstLine({ x: -0.95, y: 0.3, z: 0 }), /^A shooting star, low in the west!/);
  for (const km of [12, 40, 72]) assert.ok(meteorColour(km).every((v) => v >= 0 && v <= 1));
  assert.ok(SHOWERS.every((s) => risen(s, turn) <= 1));
});

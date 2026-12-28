import { test } from "node:test";
import assert from "node:assert/strict";
import { stars, figures, skyVector, skyTurn, toLocal, toSky, ofDate, cubeAt, starCells, CELLS, lineAngle, figureAt, finest, standing, passing, figureLine, starsLine, starColour, MOST_LINES } from "../web/js/stars.js";
import { horizontal, planetEcliptic, moonEcliptic, centuries } from "../web/js/astro.js";
import { sunDirection } from "../web/js/sun.js";

const DEG = Math.PI / 180, dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const alt = (d) => Math.asin(d.y) / DEG, az = (d) => ((Math.atan2(d.x, -d.z) / DEG) + 360) % 360;
const fig = (n) => figures.find((f) => f.name === n), star = (n) => figures.flatMap((f) => f.named).find((o) => o.name === n).star;
const NORFOLK = [36.85, -76.29], T = Date.UTC(2026, 11, 29, 5, 0) / 1000;

test("the stars are the ones you can see: about as many as the catalogues count, brightest first, the famous ones where they are", () => {
  const n = (m) => stars.filter((s) => s.mag < m).length;
  assert.ok(n(2) >= 44 && n(2) <= 52, n(2)); // 48 in the catalogues
  assert.ok(n(4) > 470 && n(4) < 560, n(4)); // 513
  assert.ok(stars.every((s, i) => !i || s.mag >= stars[i - 1].mag) && stars.every((s) => Math.abs(Math.hypot(...s.v) - 1) < 1e-9));
  assert.equal(stars[0], star("Sirius"));
  // Places from any star atlas (right ascension in hours, declination), to a quarter of a degree.
  for (const [name, h, d] of [["Sirius", 6.752, -16.72], ["Vega", 18.616, 38.78], ["Betelgeuse", 5.919, 7.41], ["Rigel", 5.242, -8.2], ["Antares", 16.49, -26.43], ["Polaris", 2.53, 89.26], ["Acrux", 12.443, -63.1], ["Arcturus", 14.261, 19.18], ["Alpha Centauri", 14.66, -60.83], ["Hadar", 14.064, -60.37]])
    assert.ok(Math.acos(Math.min(1, dot(star(name).v, skyVector(h * 15, d)))) / DEG < 0.25, name);
});

test("the sky turns as it should: the Pole Star stands at your latitude, Orion is due south an hour before midnight in late December", () => {
  for (const lat of [10, 36.85, 60]) {
    const p = toLocal(skyTurn(T, lat, -76.29), star("Polaris").v);
    assert.ok(Math.abs(alt(p) - lat) < 0.8 && Math.min(az(p), 360 - az(p)) < 1.6, `${lat}: ${alt(p)} ${az(p)}`);
  }
  const o = toLocal(skyTurn(T - 54 * 60, ...NORFOLK), fig("Orion").mid); // the sidereal time at midnight is 6h 30m then, and Orion lies at 5h 36m
  assert.ok(Math.abs(az(o) - 180) < 4 && Math.abs(alt(o) - 53) < 4, `${az(o)} ${alt(o)}`);
  assert.ok(toLocal(skyTurn(T, ...NORFOLK), fig("Crux").mid).y < 0); // never from Virginia
  assert.ok(toLocal(skyTurn(T, -33.9, 151.2), fig("Ursa Minor").mid).y < 0); // never from Sydney
});

test("the stars and the planets share one sky: a star turned by skyTurn stands where the astrological clock would put it", () => {
  for (const [lat, lon, t] of [[36.85, -76.29, T], [-41, 175, T + 8e6], [68, 20, T - 3e7]]) {
    const turn = skyTurn(t, lat, lon), eps = (23.439291 - 0.0130042 * centuries(t)) * DEG;
    for (const s of stars.slice(0, 40)) {
      const [x, y, z] = ofDate(s.v, t), e = { lon: Math.atan2(y * Math.cos(eps) + z * Math.sin(eps), x) / DEG, lat: Math.asin(z * Math.cos(eps) - y * Math.sin(eps)) / DEG };
      const a = sunDirection(horizontal(e, t, lat, lon)), b = toLocal(turn, s.v);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6);
    }
    const d = { x: 0.6, y: 0.64, z: Math.sqrt(1 - 0.36 - 0.4096) }, back = toLocal(turn, toSky(turn, d));
    assert.ok(Math.hypot(back.x - d.x, back.y - d.y, back.z - d.z) < 1e-9);
  }
});

test("every star is in the texture, in the cell its own direction falls on (unless a brighter one is there)", () => {
  const { data } = starCells();
  let lost = 0;
  stars.forEach((s, i) => {
    const p = cubeAt(s.v), c = (q) => Math.min(CELLS - 1, Math.floor((q * 0.5 + 0.5) * CELLS)), k = (c(p.v) * CELLS * 6 + p.face * CELLS + c(p.u)) * 4;
    const mag = Math.floor(data[k + 3]) / 100 - 2, bv = (data[k + 3] % 1) * 2.7 - 0.4;
    assert.ok(mag <= s.mag + 0.011);
    if (Math.hypot(...s.v.map((v, j) => v - data[k + j])) > 1e-6) { lost++; assert.ok(i > 60); } else assert.ok(Math.abs(bv - s.bv) < 0.08, `${bv} ${s.bv}`);
  });
  assert.ok(lost < stars.length * 0.12, lost);
});

test("the constellations: lines a hand could draw, found by a tap, only when wholly up", () => {
  assert.ok(figures.length >= 40 && figures.every((f) => f.lines.length <= MOST_LINES && f.reach < 28));
  for (const f of figures) for (const [a, b] of f.lines) { const d = Math.acos(dot(a, b)) / DEG; assert.ok(d > 0.2 && d < 23, `${f.name} ${d}`); }
  const turn = skyTurn(T, ...NORFOLK);
  assert.equal(finest(turn).name, "Orion");
  assert.notEqual(finest(turn, fig("Orion")).name, "Orion");
  assert.equal(figureAt(toLocal(turn, star("Rigel").v), turn).name, "Orion");
  assert.equal(figureAt(toLocal(turn, star("Capella").v), turn).name, "Auriga");
  assert.equal(figureAt(toLocal(turn, star("Aldebaran").v), turn).name, "Taurus");
  assert.ok(figures.every((f) => { const got = figureAt(toLocal(turn, f.lines[0][0]), turn); return !got || standing(got, turn).low > 0; }));
  assert.equal(figureAt({ x: 0, y: -1, z: 0 }, turn), null);
  const line = [skyVector(0, 0), skyVector(20, 0)];
  assert.ok(Math.abs(lineAngle(skyVector(10, 3), line) - 3) < 1e-6 && Math.abs(lineAngle(skyVector(25, 0), line) - 5) < 1e-6);
});

test("the words: where it stands, its stars' real colours, and what's passing through", () => {
  const turn = skyTurn(T, ...NORFOLK), o = figureLine(fig("Orion"), turn);
  assert.equal(o, "Orion, the hunter, high in the south. Rigel is its blue-white star, Betelgeuse its orange-red one.");
  assert.match(starsLine(fig("Orion"), turn, "Nyo"), /over Nyo tonight: Orion is high in the south\./);
  const at = (n) => ({ name: n, dir: toLocal(turn, star("Aldebaran").v) });
  assert.deepEqual(passing(fig("Taurus"), turn, [at("The Moon")]), ["The Moon"]);
  assert.match(figureLine(fig("Taurus"), turn, ["The Moon"]), /The Moon is passing through\.$/);
  assert.match(figureLine(fig("Taurus"), turn, ["Mars", "Venus"]), /Mars and Venus are passing through\.$/);
  for (const bv of [-0.4, 0, 0.6, 1.2, 2.2]) assert.ok(starColour(bv).every((v) => v >= 0 && v <= 1));
  assert.ok(starColour(-0.3)[2] > starColour(-0.3)[0] && starColour(1.8)[0] > starColour(1.8)[2]);
});

test("the Moon keeps to the zodiac: over a month it's always near one of its twelve constellations or their neighbours", () => {
  let near = 0, n = 0;
  for (let h = 0; h < 27 * 24; h += 6) {
    const t = T + h * 3600, m = moonEcliptic(t), turn = skyTurn(t, 0, 0), d = sunDirection(horizontal(m, t, 0, 0)), e = toSky(turn, d);
    n++; if (["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpius", "Sagittarius", "Capricornus", "Aquarius", "Pisces", "Ophiuchus"].some((k) => fig(k).lines.some((l) => lineAngle(e, l) < 11))) near++;
  }
  assert.ok(near / n > 0.95, `${near}/${n}`);
  assert.ok(planetEcliptic("jupiter", T).lon > 0);
});

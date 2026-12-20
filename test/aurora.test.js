import test from "node:test";
import assert from "node:assert/strict";
import { magLat, bearingTo, kpAt, ovalAt, auroraAt, auroraKind, auroraLine, auroraLook, auroraNight, auroraGlow, auroraMirror, fromMag, ovalRing, ringLine, GEO_POLE, KP_SLOT, DARK_ALT } from "../web/js/aurora.js";

const at = (y, mo, d, h, m = 0) => Date.UTC(y, mo - 1, d, h, m) / 1000;

test("magnetic latitude: 90 at the dipole pole, -90 at its antipode, and the Atlantic side nearer the pole than Asia's", () => {
  assert.ok(Math.abs(magLat(GEO_POLE.lat, GEO_POLE.lon) - 90) < 1e-6);
  assert.ok(Math.abs(magLat(-GEO_POLE.lat, GEO_POLE.lon + 180) + 90) < 1e-6);
  // At the same latitude, North America sits magnetically further north than Siberia (the pole leans toward Canada).
  assert.ok(magLat(60, -100) > magLat(60, 100) + 10);
  // Fairbanks and Tromsø are both in the 60s.
  for (const [la, lo] of [[64.84, -147.72], [69.65, 18.96]]) { const m = magLat(la, lo); assert.ok(m > 62 && m < 70, `${m}`); }
});

test("bearings: due north along a meridian, due east at the equator", () => {
  assert.ok(Math.abs(bearingTo(10, 20, 40, 20)) < 1e-6);
  assert.ok(Math.abs(bearingTo(0, 0, 0, 30) - 90) < 1e-6);
  assert.ok(Math.abs(bearingTo(0, 170, 0, -170) - 90) < 1e-6); // across the date line, the short way
});

test("activity: 0..9, smooth through slot boundaries, mostly quiet, busy now and then, the same for everyone", () => {
  const t0 = at(2026, 12, 19, 0), ks = [];
  let jump = 0;
  for (let i = 0; i < 24 * 400; i++) {
    const k = kpAt(t0 + i * 3600);
    assert.ok(k >= 0 && k <= 9);
    ks.push(k);
  }
  for (let s = 1; s < 200; s++) { const b = t0 + s * KP_SLOT; jump = Math.max(jump, Math.abs(kpAt(b + 1) - kpAt(b - 1))); }
  assert.ok(jump < 0.05, `jumps ${jump}`);
  ks.sort((a, b) => a - b);
  assert.ok(ks[Math.floor(ks.length / 2)] < 3, "the median night is quiet");
  const busy = ks.filter((k) => k >= 5).length / ks.length;
  assert.ok(busy > 0.03 && busy < 0.2, `busy ${busy}`);
  assert.equal(kpAt(t0 + 12345), kpAt(t0 + 12345));
});

test("the oval: widens and comes toward the equator as the night gets busy", () => {
  const q = ovalAt(0), s = ovalAt(8);
  assert.ok(q.lo > 64 && q.lo < 68);
  assert.ok(s.lo < q.lo - 12);
  assert.ok(s.hi - s.lo > q.hi - q.lo);
});

test("seen from where: under the oval in the far north, not at all in the tropics, not by day", () => {
  const t = at(2026, 12, 19, 9);
  const fair = auroraAt(64.84, -147.72, t, -30);
  const tropic = auroraAt(10, -80, t, -30);
  assert.ok(fair.seen > 0.2, `${fair.seen}`);
  assert.equal(tropic.seen, 0);
  assert.equal(tropic.strength, 0);
  // Daylight hides it; twilight half hides it.
  assert.equal(auroraAt(64.84, -147.72, t, 5).strength, 0);
  const tw = auroraAt(64.84, -147.72, t, (DARK_ALT[0] + DARK_ALT[1]) / 2);
  assert.ok(tw.strength > 0 && tw.strength < fair.strength);
  // The south has its own, round the southern pole: the bearing from Hobart points south-ish.
  const hob = auroraAt(-42.9, 147.3, t, -30);
  assert.ok(hob.south);
  assert.ok(hob.bearing > 120 && hob.bearing < 240, `${hob.bearing}`);
});

test("over a whole year, a high-latitude place sees it often, a mid-latitude one only on busy nights", () => {
  const t0 = at(2026, 1, 1, 0);
  let north = 0, mid = 0, midBusy = 0, n = 0;
  for (let h = 0; h < 365 * 24; h += 3) {
    const t = t0 + h * 3600;
    const a = auroraAt(69.65, 18.96, t, -20), b = auroraAt(52, 0, t, -20);
    n++;
    if (a.strength > 0.18) north++;
    if (b.strength > 0.18) { mid++; if (b.kp >= 4) midBusy++; }
  }
  assert.ok(north / n > 0.4, `Tromsø ${north / n}`);
  assert.ok(mid / n < 0.12, `England ${mid / n}`);
  assert.equal(midBusy, mid, "England only on busy nights");
});

test("which way to look, and the words", () => {
  const base = { kp: 2, south: false, d0: 600, width: 500, near: 600, bearing: 10 };
  assert.equal(auroraKind(base), "low");
  assert.equal(auroraKind({ ...base, d0: 200, near: 200 }), "high");
  assert.equal(auroraKind({ ...base, d0: -100, near: 0 }), "over");
  assert.match(auroraLine("low", base), /north/);
  assert.match(auroraLine("high", { ...base, south: true, bearing: 190 }), /south/);
  // A storm that has pushed the oval south of you: look south, even in the north.
  assert.match(auroraLine("low", { ...base, d0: -1400, near: 900, kp: 8 }), /south/);
  assert.match(auroraLine("high", { ...base, kp: 6 }, 0), /red/);
  assert.doesNotMatch(auroraLine("high", base, 0), /red/);
  for (let i = -3; i < 4; i++) assert.ok(auroraLine("over", base, i).length > 20);
});

test("the night turns at local noon", () => {
  assert.equal(auroraNight(0, at(2026, 12, 19, 23)), auroraNight(0, at(2026, 12, 20, 5)));
  assert.notEqual(auroraNight(0, at(2026, 12, 19, 11)), auroraNight(0, at(2026, 12, 19, 13)));
});

test("where to look: toward the oval, low when it's far, high when it's near, up when you're under it", () => {
  const far = auroraLook({ d0: 600, width: 500, near: 600, bearing: 10 });
  const near = auroraLook({ d0: 150, width: 500, near: 150, bearing: 10 });
  const under = auroraLook({ d0: -100, width: 500, near: 0, bearing: 10 });
  const past = auroraLook({ d0: -900, width: 500, near: 400, bearing: 10 }); // a storm pushed it south of you
  assert.equal(far.bearing, 10);
  assert.ok(far.elevation < near.elevation && near.elevation <= under.elevation, `${far.elevation} ${near.elevation} ${under.elevation}`);
  assert.ok(far.elevation >= 10 && under.elevation <= 65);
  assert.equal(past.bearing, 190);
});

test("the light on the land: from a display overhead, not from a far glow, dimmed by cloud", () => {
  const over = { strength: 0.8, near: 0 }, far = { strength: 0.8, near: 640 };
  assert.ok(auroraGlow(over) > 0.7);
  assert.equal(auroraGlow(far), 0);
  assert.ok(auroraGlow(over, 1) < 0.2 * auroraGlow(over));
  assert.equal(auroraGlow(null), 0);
});

test("the mirror: water shows the lights only when the sky does, and cloud takes them away", () => {
  const a = auroraAt(62.45, -114.37, at(2026, 12, 20, 8), -40); // Yellowknife, the small hours
  assert.ok(a.seen > 0.1, `${a.seen}`);
  const clear = auroraMirror(a, -40, 0);
  assert.ok(Math.abs(clear - a.seen) < 1e-9); // a clear dark night: all of it
  assert.equal(auroraMirror(a, 5, 0), 0); // by day, none
  assert.equal(auroraMirror(a, -4, 0), 0); // nor before the stars are out
  assert.ok(auroraMirror(a, -8, 0) > 0 && auroraMirror(a, -8, 0) < clear); // fading in with them at dusk
  assert.ok(auroraMirror(a, -40, 0.55) < clear && auroraMirror(a, -40, 0.55) > 0); // broken cloud dims it
  assert.equal(auroraMirror(a, -40, 0.9), 0); // overcast: nothing to mirror
  assert.equal(auroraMirror(null, -40, 0), 0);
  assert.equal(auroraMirror({ ...a, seen: 0 }, -40, 0), 0); // far from the oval
});

test("magnetic coordinates: a place made from them reads back the same magnetic latitude, all the way round", () => {
  for (const ml of [-67, -30, 0, 45, 66, 89])
    for (let lo = 0; lo < 360; lo += 37) {
      const p = fromMag(ml, lo);
      assert.ok(Math.abs(magLat(p.lat, p.lon) - ml) < 1e-6, `${ml} ${lo}`);
      assert.ok(p.lat >= -90 && p.lat <= 90 && p.lon >= -180 && p.lon <= 180);
    }
  const top = fromMag(90, 0);
  assert.ok(Math.abs(top.lat - GEO_POLE.lat) < 1e-6 && Math.abs(top.lon - GEO_POLE.lon) < 1e-6);
});

test("the ring from orbit: on the oval, round each pole, lit only on the night side and brightest near midnight", () => {
  const t = at(2026, 12, 20, 8), sub = { lat: -23.4, lon: 60 }; // 08:00 UTC near the solstice: the Sun over the Indian Ocean
  const kp = kpAt(t), { lo, hi } = ovalAt(kp);
  for (const south of [false, true]) {
    const ring = ovalRing(t, sub, south, 96), sgn = south ? -1 : 1;
    assert.equal(ring.length, 96);
    for (const p of ring) {
      assert.ok(Math.abs(magLat(p.lo.lat, p.lo.lon) - sgn * lo) < 1e-6);
      assert.ok(Math.abs(magLat(p.hi.lat, p.hi.lon) - sgn * hi) < 1e-6);
      assert.ok(Math.abs(magLat(p.mid.lat, p.mid.lon) - sgn * (lo + hi) / 2) < 1e-6);
      assert.ok(p.strength >= 0 && p.strength <= 1);
      // What the ring shows is what you'd see standing there: nothing in daylight.
      const v = (q) => [Math.cos(q.lat * Math.PI / 180) * Math.cos(q.lon * Math.PI / 180), Math.cos(q.lat * Math.PI / 180) * Math.sin(q.lon * Math.PI / 180), Math.sin(q.lat * Math.PI / 180)];
      const a = v(p.mid), b = v(sub), sunAlt = Math.asin(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * 180 / Math.PI;
      if (sunAlt > DARK_ALT[0]) assert.equal(p.strength, 0, `sun ${sunAlt}`);
      if (sunAlt < DARK_ALT[1]) assert.ok(Math.abs(p.strength - auroraAt(p.mid.lat, p.mid.lon, t, sunAlt).strength) < 1e-9 && p.strength > 0);
    }
  }
  // In December the north ring is in the polar night nearly all the way round; the south's is in the midnight sun.
  const lit = (r) => r.filter((p) => p.strength > 0).length;
  const north = ovalRing(t, sub, false), south = ovalRing(t, sub, true);
  assert.ok(lit(north) > 70, `${lit(north)}`);
  assert.ok(lit(south) < 30, `${lit(south)}`);
  // Brightest on the side turned away from the Sun (near lon -120 at this hour), not the side toward it.
  const best = north.reduce((m, p) => (p.strength > m.strength ? p : m));
  const off = Math.abs(((best.mid.lon - (sub.lon + 180) + 540) % 360) - 180);
  assert.ok(off < 60, `${best.mid.lon}`);
  // The same for everyone.
  assert.deepEqual(ovalRing(t, sub, false, 12), ovalRing(t, sub, false, 12));
});

test("the ring's words: which pole, both, and a wide one on a busy night", () => {
  assert.match(ringLine(false, 2), /north magnetic pole/);
  assert.match(ringLine(true, 2), /south magnetic pole/);
  assert.match(ringLine(false, 2, true), /two rings/);
  assert.doesNotMatch(ringLine(false, 2), /wide one/);
  assert.match(ringLine(false, 6), /wide one tonight/);
});

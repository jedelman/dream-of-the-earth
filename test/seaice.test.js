import test from "node:test";
import assert from "node:assert/strict";
import { seaAir, seaIceCm, driftAt, packAt, iceGrid, fastOver, toByte, ofByte, seaOpens, ontoLine, seaKnockLine, BIG, SMALL } from "../web/js/seaice.js";
import { bears } from "../web/js/ice.js";
import { promptFor } from "../web/js/interactions.js";
import { koppenMap } from "./koppen.js";

const koppen = koppenMap();
const on = (m, d = 15, y = 2027) => Date.UTC(y, m - 1, d) / 1000;
const cm = (lat, lon, m) => seaIceCm(seaAir(lat, lon, koppen), lat, on(m));

test("the sea freezes where cold land shuts it in, and the North Atlantic stays open past the top of Norway", () => {
  for (const [name, lat, lon] of [["James Bay", 53, -80.5], ["Hudson Strait", 62, -71], ["Labrador's coast", 55, -58.5], ["the north Bothnian Bay", 65, 23.5], ["the Gulf of Finland", 60, 26], ["the Tatar Strait", 50, 141], ["the north Bering Sea", 63, -172]]) {
    assert.ok(bears(cm(lat, lon, 3)), `${name} in March`);
    assert.equal(cm(lat, lon, 8), 0, `${name} in August`);
  }
  for (const [name, lat, lon] of [["Lofoten", 68, 12], ["Bergen", 60.5, 4], ["Tromsø", 70.3, 19], ["the Barents off Norway", 71, 35], ["Iceland's north", 67, -19], ["the North Sea", 56, 4], ["the south Bering Sea", 56, -172], ["the Labrador Sea", 57, -50], ["the Falklands", -52, -58]])
    for (let m = 1; m <= 12; m++) assert.ok(!bears(cm(lat, lon, m)), `${name}, month ${m}`);
  assert.ok(driftAt(70, 20) > 0.9 && driftAt(70, -60) === 0 && driftAt(57, 170) === 0);
});

test("the Arctic's middle never opens, Siberia's side nearly does, and the south's ice comes and goes half a year apart", () => {
  for (const m of [3, 9]) assert.ok(cm(88, 0, m) > 200);
  assert.ok(cm(75, 125, 4) > 120 && cm(75, 125, 9) < 20);
  assert.ok(bears(cm(-62, 0, 9)) && cm(-62, 0, 2) === 0 && bears(cm(-72, -45, 1)) && cm(-50, 0, 9) === 0);
});

test("the sea's ice: no leaps from day to day, the same every year, and the globe's rough steps come to the same", () => {
  const air = seaAir(65, 23.5, koppen);
  let last = seaIceCm(air, 65, on(9));
  for (let d = 1; d < 366; d++) { const c = seaIceCm(air, 65, on(9) + d * 86400); assert.ok(Math.abs(c - last) < 8, `day ${d}: ${last} to ${c}`); last = c; }
  assert.ok(Math.abs(seaIceCm(air, 65, on(3)) - seaIceCm(air, 65, on(3, 15, 2031))) < 2);
  assert.ok(Math.abs(seaIceCm(air, 65, on(3)) - seaIceCm(air, 65, on(3), 5)) < 8);
  const opens = seaOpens(air, 65, on(3));
  assert.ok(opens >= 3 && opens <= 5, String(opens));
  assert.equal(seaOpens(seaAir(88, 0, koppen), 88, on(3)), null);
});

const share = (c, fast) => { let n = 0, all = 0; for (let i = 0; i < 90; i++) for (let j = 0; j < 90; j++) { all++; if (packAt(i * 37.3, j * 41.9, c, fast).ice) n++; } return n / all; };
test("how it lies: one sheet by the shore, pack with leads further out, loose floes when it's new", () => {
  assert.equal(share(120, 1), 1);
  const old = share(120, 0), young = share(15, 0), none = share(0, 0);
  assert.ok(old > 0.9 && old < 0.998, String(old));
  assert.ok(young > 0.15 && young < 0.6, String(young));
  assert.equal(none, 0);
  assert.ok(fastOver(5) === 1 && fastOver(60) === 0);
  let ridges = 0;
  for (let i = 0; i < 4000; i++) { const p = packAt(i * 3.1, 500, 120, 0); if (p.ridge > 0.5) ridges++; assert.ok(!(p.ridge > 0 && !p.ice)); }
  assert.ok(ridges > 10);
});

test("the same floes for everyone: a world grown a few kilometres off agrees, and so do the shader's whole cells", () => {
  const A = iceGrid(70.1, -145), B = iceGrid(70.2, -144.8), M = (6371008.8 * Math.PI) / 180;
  const q = (g, lat0, lon0, lat, lon) => [((lon - lon0) * M * Math.cos((lat0 * Math.PI) / 180)) * g.kx + g.gx, (lat - lat0) * M + g.gz];
  const a = q(A, 70.1, -145, 70.15, -144.9), b = q(B, 70.2, -144.8, 70.15, -144.9);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3);
  assert.ok(A.rem.every((r) => r >= 0 && r < BIG) && Math.abs(A.base[0] * BIG + A.rem[0] - A.gx) < 1e-6);
  assert.equal(BIG % SMALL, 0);
  for (const c of [2, 10, 55, 180]) assert.ok(Math.abs(ofByte(toByte(c)) - c) < 2);
});

test("the sea's ice in words", () => {
  assert.match(ontoLine(95, 1, "Nyo"), /out onto the sea\. It's frozen to the shore here, 95 cm thick/);
  assert.match(ontoLine(130, 0, "Nyo"), /onto a floe, 1\.3 m thick.*Nyo can slip in/);
  assert.match(seaKnockLine(130, 6, 452), /1\.3 m of ice, and 452 m of water under it.*opens here in July\.$/);
  assert.match(seaKnockLine(300, null, 4000), /4,000 m of water.*never opens here/);
  assert.equal(promptFor({ kind: "water", water: "sea", ice: 60 }), "Knock on the ice");
  assert.equal(promptFor({ kind: "water", water: "sea" }), "Splash the sea");
});

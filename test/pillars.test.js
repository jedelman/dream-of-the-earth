import test from "node:test";
import assert from "node:assert/strict";
import { PILLAR, pillarHit, pillarWalk, pillarLine, pillarArriveLine, pillarGlow } from "../web/js/pillars.js";

const TWO_R = 2 * 6371008.8;
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const eye = { x: 0, y: 30, z: 0 };
const north = { x: 0, z: -5000, top: 900 }; // 5 km off, its ring 900 m up

test("a tap on a pillar finds it; a tap beside it, under it or over it doesn't", () => {
  const hit = pillarHit(eye, unit(0, 0.05, -1), [north], { twoR: TWO_R });
  assert.equal(hit.pillar, north);
  assert.ok(Math.abs(hit.dist - 5000) < 1);
  assert.ok(hit.t > 4800 && hit.t < 5010, `enters the light just short of its middle: ${hit.t}`);
  // A little to one side still counts (a pillar 5 km off is a few pixels wide): 90 m is the reach there.
  assert.ok(pillarHit(eye, unit(80, 250, -5000), [north], { twoR: TWO_R }));
  assert.equal(pillarHit(eye, unit(140, 250, -5000), [north], { twoR: TWO_R }), null, "wide of it");
  assert.equal(pillarHit(eye, unit(0, 0.05, 1), [north], { twoR: TWO_R }), null, "behind you");
  assert.equal(pillarHit(eye, unit(0, 0.3, -1), [north], { twoR: TWO_R }), null, "over its top (1,500 m up at 5 km)");
  assert.ok(pillarHit(eye, unit(0, 0.2, -1), [north], { twoR: TWO_R }), "the light runs on a little over the ring");
  assert.equal(pillarHit(eye, unit(0, -0.05, -1), [north], { twoR: TWO_R }), null, "under its foot");
  assert.equal(pillarHit(eye, unit(0, 1, 0), [north], { twoR: TWO_R }), null, "straight up");
});

test("it starts at its own foot: a pillar on a plateau isn't tapped below the plateau", () => {
  const high = { x: 0, z: -5000, top: 2900 };
  const footAt = () => 2000;
  assert.equal(pillarHit(eye, unit(0, 0.2, -1), [high], { footAt, twoR: TWO_R }), null, "1,030 m up: under the plateau");
  assert.ok(pillarHit(eye, unit(0, 0.45, -1), [high], { footAt, twoR: TWO_R }));
  // At sea the light shows from the surface up, whatever the seabed.
  assert.ok(pillarHit(eye, unit(0, 0.01, -1), [north], { footAt: () => -3000, twoR: TWO_R }));
});

test("the Earth's curve: a far pillar's foot is under the horizon, its top still in reach", () => {
  const far = { x: 0, z: -150000, top: 900 }; // 150 km: the world there is drawn 1,766 m lower
  assert.equal(pillarHit(eye, unit(0, 0, -1), [far], { twoR: TWO_R }), null, "level: 1,796 m of true height, over its top");
  const hit = pillarHit(eye, unit(0, -0.008, -1), [far], { twoR: TWO_R }); // a hair under level: about 600 m up, in the light
  assert.equal(hit?.pillar, far);
  assert.equal(pillarHit(eye, unit(0, -0.013, -1), [far]), null, "and with no curve that ray would be underground");
});

test("the nearest pillar along the ray wins, and one you're standing by is left to its stones", () => {
  const behind = { x: 0, z: -12000, top: 900 };
  assert.equal(pillarHit(eye, unit(0, 0.02, -1), [behind, north], { twoR: TWO_R }).pillar, north);
  const close = { x: 0, z: -(PILLAR.near - 20), top: 900 };
  assert.equal(pillarHit(eye, unit(0, 0.5, -1), [close], { twoR: TWO_R }), null);
  assert.ok(pillarHit(eye, unit(0, 0.5, -1), [{ ...close, z: -(PILLAR.near + 20) }], { twoR: TWO_R }));
  assert.equal(pillarHit(eye, unit(0, 0.05, -1), [], { twoR: TWO_R }), null);
});

test("how far a tap sets you off, and the words", () => {
  assert.ok(pillarWalk(4000) && pillarWalk(PILLAR.walk) && !pillarWalk(PILLAR.walk + 1));
  const first = pillarLine("Bordeaux, France", "3.2 km", "north-east");
  assert.match(first, /^That pillar of light stands over Bordeaux, France, 3\.2 km north-east of here\./);
  assert.match(first, /standing stones ring its foot/);
  assert.match(first, /You set off for it\.$/);
  const again = pillarLine("Bordeaux, France", "3.2 km", "north-east", { n: 1 });
  assert.ok(again.length < first.length && /set off for its stones/.test(again), "said shorter the next time");
  assert.match(pillarLine("the node off Nassau, the Bahamas", "8.0 km", "west", { sea: true }), /stones float at its foot/);
  const far = pillarLine("the Sahara, NE of Chegga", "212 km", "south", { walk: false, n: 3 });
  assert.match(far, /too far to set off for/);
  assert.ok(!/You set off/.test(far));
  assert.match(pillarArriveLine("Bordeaux, France"), /foot of the light over Bordeaux, France\. The stones stand round you/);
  assert.match(pillarArriveLine("the Gulf of Mexico", true), /bob round you/);
  for (const l of [first, again, far]) assert.ok(!l.includes("undefined"));
});

test("a touched pillar flares and settles back to its resting light", () => {
  assert.equal(pillarGlow(-1), 0.22);
  assert.ok(pillarGlow(0) > 0.55 && pillarGlow(0) <= 0.6);
  assert.ok(pillarGlow(1.5) > 0.22 && pillarGlow(1.5) < pillarGlow(0));
  assert.ok(Math.abs(pillarGlow(5.99) - 0.22) < 0.003, "no jump when the flare ends");
  assert.equal(pillarGlow(7), 0.22);
  for (let t = 0; t < 6; t += 0.05) assert.ok(pillarGlow(t) >= 0.22 && pillarGlow(t) <= 0.6);
});

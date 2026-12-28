import test from "node:test";
import assert from "node:assert/strict";
import { smoothDamp, shotWeight, bankFor, fovFor, orbitRate, angleTo, pictureSize, tallFov } from "../web/js/camerawork.js";

test("the spring arrives in about its smooth time, without overshooting", () => {
  let x = 0, v = 0;
  const xs = [];
  for (let k = 0; k < 120; k++) { [x, v] = smoothDamp(x, 10, v, 0.4, 1 / 60); xs.push(x); }
  assert.ok(xs.every((q) => q <= 10 + 1e-9), "no overshoot");
  const at = (s) => xs[Math.round(s * 60) - 1];
  assert.ok(at(0.4) > 5 && at(0.4) < 10, `halfway-ish at the smooth time: ${at(0.4)}`);
  assert.ok(at(2) > 9.9, `there by 2 s: ${at(2)}`);
  // Frame rate doesn't change where it ends up.
  let y = 0, w = 0;
  for (let k = 0; k < 240; k++) [y, w] = smoothDamp(y, 10, w, 0.4, 1 / 120);
  assert.ok(Math.abs(y - xs[119]) < 0.05);
});

test("an event shot eases in, holds, and eases out", () => {
  assert.equal(shotWeight(-0.1, 3), 0);
  assert.equal(shotWeight(3.1, 3), 0);
  assert.ok(shotWeight(0.3, 3) > 0 && shotWeight(0.3, 3) < 1);
  assert.equal(shotWeight(1.5, 3), 1);
  assert.ok(shotWeight(2.7, 3) < 0.5);
  assert.equal(shotWeight(0, 4, 0, 1), 1); // an establishing shot starts at full
});

test("banking, field of view and the idle orbit", () => {
  assert.ok(bankFor(1, 1) < 0 && bankFor(-1, 1) > 0, "lean into the turn");
  assert.equal(bankFor(1, 0), 0);
  assert.ok(Math.abs(bankFor(50, 1)) <= 0.21, "capped");
  assert.ok(fovFor(1) > fovFor(0) && fovFor(0, true) > fovFor(1));
  assert.ok(orbitRate(1, 1) < orbitRate(0, 1) && orbitRate(1, 0) === orbitRate(0, 0), "lingers on a golden sun");
  assert.ok(Math.abs(angleTo(3.1, -3.1) - (2 * Math.PI - 6.2)) < 1e-9, "the short way round");
});

test("the picture's pixels are square on every screen, and a tall one sees a little wider", () => {
  for (const [w, h] of [[412, 839], [390, 664], [320, 568], [360, 800], [768, 1024], [1280, 800], [1920, 1080], [844, 390]]) {
    const { W, H } = pictureSize(w, h);
    assert.ok(Math.abs(W / H / (w / h) - 1) < 0.01, `${w}x${h}: ${W}x${H}`);
    assert.ok(W >= 160 && H >= 224 && W * H < 224 * 224 * 2.3, `${W}x${H}`);
  }
  assert.deepEqual(pictureSize(1280, 800), { W: 358, H: 224 }); // wide screens as they were
  assert.ok(Math.abs(tallFov(62, 1.6) - 62) < 1e-9 && tallFov(62, 0.49) > 70 && tallFov(62, 0.49) < 78);
  const side = (a) => Math.tan((tallFov(62, a) * Math.PI) / 360) * a;
  for (let a = 0.4; a < 2; a += 0.05) assert.ok(side(a + 0.05) > side(a), "a wider screen always sees more to the sides");
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  makeSite, makeMove, makeRatify, parseMove, parseRatify, whatStands, canRatify, renew, chainKeys, moveUri, cutChain,
  vouch, vouchedChain, isPublic, MOVE, RATIFY, OPS, SITE, CHAIN_MAX, MOON_S, PUBLIC_URL,
} from "../web/js/builds.js";

const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", CLAUDE = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb", KIN = "did:plc:cccccccccccccccccccccccc";
const T0 = Date.parse("2026-12-15T12:00:00Z") / 1000;
const at = (s) => new Date((T0 + s) * 1000);
let tick = 0;
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
const tid = () => { let n = tick++, s = ""; for (let i = 0; i < 11; i++) { s = B32[n % 32] + s; n = Math.floor(n / 32); } return `3m${s}`; };

/** Write a move as `did` would: the record, where it lives, and how the game reads it back. */
function propose(did, value) {
  const uri = moveUri(did, tid());
  const parsed = parseMove(value, uri, T0 + 10);
  assert.ok(parsed, `parses: ${JSON.stringify(value).slice(0, 120)}`);
  return { uri, value, ...parsed };
}
const ratify = (did, chain, s = 0) => ({ did, ...parseRatify(makeRatify({ chain, now: at(s) }), T0 + s + 10) });

test("a site, a move on it, and a ratification make records that parse back", () => {
  const site = propose(JASON, makeSite({ lat: 36.86, lon: -76.29, seed: 7, now: at(0) }));
  assert.equal(site.value.$type, MOVE);
  assert.equal(site.chain.length, 1);
  assert.equal(site.chain[0].op, SITE);
  assert.equal(site.chain[0].did, JASON);
  const move = propose(CLAUDE, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(1) }));
  assert.equal(move.value.site, site.uri);
  assert.deepEqual(move.chain.map((e) => e.op), [SITE, "p37_house_cluster"]);
  assert.equal(move.chain[1].did, CLAUDE);
  const r = makeRatify({ chain: move.chain, now: at(2) });
  assert.equal(r.$type, RATIFY);
  assert.deepEqual(parseRatify(r, T0 + 5).chain, move.chain);
});

test("records that lie or overreach are refused", () => {
  const site = propose(JASON, makeSite({ lat: 36.86, lon: -76.29, seed: 7, now: at(0) }));
  const good = makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(1) });
  const uri = moveUri(CLAUDE, "3mzzzzzzzzzzz");
  assert.ok(parseMove(good, uri, T0 + 5));
  const bad = [
    { ...good, op: "drop_tables" },
    { ...good, op: SITE }, // a site can't stand on a site
    { ...good, target: "../../x" },
    { ...good, seed: -1 },
    { ...good, seed: 2 ** 32 },
    { ...good, site: moveUri(KIN, "3mzzzzzzzzzzy") }, // says it's on a site it isn't on
    { ...good, place: "https://dream-of-the-earth.jason-edelman.org/place/1/0/0" }, // indexed somewhere else
    { ...good, world: "https://example.com/" },
    { ...good, createdAt: at(7200).toISOString() }, // from the future
    { ...good, chain: [] },
    { ...good, chain: [{ ...good.chain[0], side: 5000 }] },
    { ...good, chain: [{ ...good.chain[0], op: "p37_house_cluster" }] }, // the root must be a site
    { ...good, chain: [good.chain[0], { uri, op: "p21_four_story_limit", target: "*", seed: 1 }] }, // carries itself
    { ...good, chain: Array.from({ length: CHAIN_MAX + 1 }, () => good.chain[0]) },
    { ...good, $type: RATIFY },
  ];
  for (const v of bad) assert.equal(parseMove(v, uri, T0 + 5), null, JSON.stringify(v).slice(0, 160));
  assert.equal(parseMove(good, "at://did:plc:bbbbbbbbbbbbbbbbbbbbbbbb/app.bsky.feed.post/3mzzzzzzzzzzz", T0 + 5), null, "read from another collection");
  assert.equal(parseRatify({ ...makeRatify({ chain: site.chain, now: at(1) }), site: uri }, T0 + 5), null);
});

test("a staked site is a ghost until someone else ratifies it; your own ratification doesn't count", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  let [s] = whatStands({ moves: [site], nowS: T0 + 60 });
  assert.equal(s.built.length, 0);
  assert.equal(s.sketches.length, 1);
  assert.deepEqual(s.sketches[0].ghosts.map((e) => e.op), [SITE]);
  assert.equal(canRatify(JASON, s.sketches[0]), false, "not your own stake");
  assert.equal(canRatify(CLAUDE, s.sketches[0]), true);
  [s] = whatStands({ moves: [site], ratifies: [ratify(JASON, site.chain)], nowS: T0 + 60 });
  assert.equal(s.built.length, 0, "self-ratification covers nothing");
  [s] = whatStands({ moves: [site], ratifies: [ratify(CLAUDE, site.chain)], nowS: T0 + 60 });
  assert.deepEqual(s.built.map((e) => e.op), [SITE]);
  assert.deepEqual(s.built[0].ratifiedBy, [CLAUDE]);
  assert.equal(s.sketches.length, 0, "nothing left to ratify");
});

test("ratifying a sketch affirms the whole chain under it, except the ratifier's own moves", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(JASON, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 2, now: at(1) }));
  const b = propose(CLAUDE, makeMove({ chain: a.chain, op: "p37_house_cluster", target: "SITE", seed: 3, now: at(2) }));
  const c = propose(JASON, makeMove({ chain: b.chain, op: "path_network", seed: 4, now: at(3) }));
  // Claude ratifies the top: Jason's three moves stand, Claude's own waits for someone else.
  let [s] = whatStands({ moves: [site, a, b, c], ratifies: [ratify(CLAUDE, c.chain, 4)], nowS: T0 + 60 });
  assert.deepEqual(s.built.map((e) => e.op), [SITE, "p29_density_rings"], "stops at Claude's own move");
  assert.equal(s.sketches[0].uri, c.uri);
  assert.deepEqual(s.sketches[0].ghosts.map((e) => e.op), ["p37_house_cluster", "path_network"]);
  // Jason ratifies too: now everything stands.
  [s] = whatStands({ moves: [site, a, b, c], ratifies: [ratify(CLAUDE, c.chain, 4), ratify(JASON, c.chain, 5)], nowS: T0 + 60 });
  assert.deepEqual(s.built.map((e) => e.op), [SITE, "p29_density_rings", "p37_house_cluster", "path_network"]);
  assert.equal(s.sketches.length, 0);
});

test("the building survives its makers deleting their moves, because ratifications carry the chain", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(JASON, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 2, now: at(1) }));
  const [s] = whatStands({ moves: [], ratifies: [ratify(KIN, a.chain, 2)], nowS: T0 + 60 });
  assert.deepEqual(s.built.map((e) => e.op), [SITE, "p29_density_rings"]);
});

test("a building stands as long as anyone tends any part of it; the top falls before the foundations", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(JASON, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 2, now: at(1) }));
  const b = propose(JASON, makeMove({ chain: a.chain, op: "p37_house_cluster", target: "SITE", seed: 3, now: at(2) }));
  const day = 86400;
  const low = ratify(CLAUDE, a.chain, 20 * day), high = ratify(KIN, b.chain, 2);
  const stand = (nowS) => (whatStands({ moves: [], ratifies: [low, high], nowS })[0]?.built || []).map((e) => e.op);
  assert.deepEqual(stand(T0 + 10 * day), [SITE, "p29_density_rings", "p37_house_cluster"]);
  assert.deepEqual(stand(T0 + 2 + MOON_S + 1), [SITE, "p29_density_rings"], "the top's ratification faded");
  assert.deepEqual(stand(T0 + 20 * day + MOON_S + 1), [], "nobody tended it: gone");
  const renewed = { ...high, ...parseRatify(renew(makeRatify({ chain: b.chain, now: at(2) }), at(25 * day)), T0 + 25 * day) };
  const again = whatStands({ moves: [], ratifies: [low, renewed], nowS: T0 + 2 + MOON_S + 1 })[0].built.map((e) => e.op);
  assert.deepEqual(again, [SITE, "p29_density_rings", "p37_house_cluster"], "renewing starts another moon");
});

test("two proposals on the same move: the first one ratified is built, the other is a road not taken", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const x = propose(JASON, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 2, now: at(1) }));
  const y = propose(KIN, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 3, now: at(2) }));
  const [s] = whatStands({ moves: [site, x, y], ratifies: [ratify(CLAUDE, y.chain, 5), ratify(CLAUDE, x.chain, 9)], nowS: T0 + 60 });
  assert.deepEqual(s.built.map((e) => e.op), [SITE, "p37_house_cluster"], "y was ratified first");
  assert.equal(s.sketches.length, 0, "x branches below the tip, so it isn't offered");
});

test("an edited move is a different move: old ratifications don't cover the new content", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(JASON, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 2, now: at(1) }));
  const r = ratify(CLAUDE, a.chain, 2);
  const edited = { ...a, chain: [a.chain[0], { ...a.chain[1], seed: 99 }] };
  const keysA = chainKeys(a.chain), keysE = chainKeys(edited.chain);
  assert.equal(keysA[0], keysE[0]);
  assert.notEqual(keysA[1], keysE[1]);
  const [s] = whatStands({ moves: [edited], ratifies: [r], nowS: T0 + 60 });
  assert.equal(s.built[s.built.length - 1].seed, 2, "what was ratified stands");
  assert.equal(s.sketches.length, 0, "the edit branches below what stands: a road not taken");
});

test("street-smarts' operators are the only moves", () => {
  assert.equal(OPS.length, 39);
  assert.equal(new Set(OPS).size, 39);
  assert.ok(!OPS.includes(SITE));
});

test("a building shows up to the first move by someone the viewer may not see", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(KIN, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 2, now: at(1) }));
  const b = propose(CLAUDE, makeMove({ chain: a.chain, op: "path_network", seed: 3, now: at(2) }));
  const hidden = new Set([KIN]);
  const seen = { uri: b.chain.at(-1).uri, chain: cutChain(b.chain, hidden), since: b.since };
  assert.deepEqual(seen.chain.map((e) => e.op), [SITE]);
  // What's left is the site, proposed by its maker, once (not again for every record that carried it).
  const [s] = whatStands({ moves: [site, { ...seen, uri: seen.chain.at(-1).uri }], ratifies: [], nowS: T0 + 10 });
  assert.equal(s.sketches.length, 1);
  assert.equal(s.sketches[0].did, JASON);
  assert.deepEqual(cutChain(b.chain, new Set()), b.chain);
});

test("a run of moves on one sketch shows as one sketch, carrying the moves under it", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const a = propose(KIN, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 2, now: at(1) }));
  const b = propose(KIN, makeMove({ chain: a.chain, op: "path_network", seed: 3, now: at(2) }));
  const other = propose(CLAUDE, makeMove({ chain: site.chain, op: "p29_density_rings", target: "SITE", seed: 4, now: at(3) }));
  const [s] = whatStands({ moves: [site, a, b, other], ratifies: [], nowS: T0 + 10 });
  assert.deepEqual(s.sketches.map((x) => x.uri).sort(), [b.uri, other.uri].sort());
  assert.deepEqual(s.sketches.find((x) => x.uri === b.uri).ghosts.map((e) => e.op), [SITE, "p37_house_cluster", "path_network"]);
});

test("a site staked for everyone says so, and so does every record built on it", () => {
  const site = propose(JASON, makeSite({ lat: 36.86, lon: -76.29, seed: 7, everyone: true, now: at(0) }));
  assert.equal(site.value.public, PUBLIC_URL);
  assert.equal(isPublic(site.chain), true);
  const move = propose(KIN, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(1) }));
  assert.equal(move.value.public, PUBLIC_URL);
  assert.equal(move.value.chain[0].public, PUBLIC_URL);
  assert.equal(isPublic(move.chain), true);
  const r = makeRatify({ chain: move.chain, now: at(2) });
  assert.equal(r.public, PUBLIC_URL);
  assert.deepEqual(parseRatify(r, T0 + 5).chain, move.chain);
  // A mutuals-only site says nothing, and keeps the keys it had before public sites existed.
  const quiet = parseMove(makeSite({ lat: 36.86, lon: -76.29, seed: 7, now: at(0) }), "at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/org.jason-edelman.dream.move/3mabcdefghijk", T0 + 5);
  assert.equal(isPublic(quiet.chain), false);
  assert.equal(chainKeys(quiet.chain)[0], "c3td91ti2l", "pinned from before");
  const loud = parseMove(makeSite({ lat: 36.86, lon: -76.29, seed: 7, everyone: true, now: at(0) }), "at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/org.jason-edelman.dream.move/3mabcdefghijk", T0 + 5);
  assert.notEqual(chainKeys(loud.chain)[0], chainKeys(quiet.chain)[0], "who sees it is part of the site");
});

test("a record can't be public on a mutuals site, or quiet on a public one", () => {
  const pub = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, everyone: true, now: at(0) }));
  const quiet = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }));
  const uri = moveUri(CLAUDE, "3mzzzzzzzzzzz");
  const onPub = makeMove({ chain: pub.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(1) });
  const onQuiet = makeMove({ chain: quiet.chain, op: "p37_house_cluster", target: "SITE", seed: 9, now: at(1) });
  assert.ok(parseMove(onPub, uri, T0 + 5));
  assert.ok(parseMove(onQuiet, uri, T0 + 5));
  const { public: _, ...hush } = onPub;
  for (const v of [hush, { ...onQuiet, public: PUBLIC_URL }, { ...onPub, public: "https://example.com/buildings" },
    { ...onPub, chain: [{ ...onPub.chain[0], public: "yes" }] }]) assert.equal(parseMove(v, uri, T0 + 5), null, JSON.stringify(v).slice(0, 160));
  assert.equal(parseMove({ ...makeSite({ lat: 10, lon: 20, seed: 1, now: at(0) }), public: "https://example.com/" }, uri, T0 + 5), null);
  const { public: __, ...hushR } = makeRatify({ chain: pub.chain, now: at(1) });
  assert.equal(parseRatify(hushR, T0 + 5), null);
  assert.equal(parseRatify({ ...makeRatify({ chain: quiet.chain, now: at(1) }), public: PUBLIC_URL }, T0 + 5), null);
});

test("on a public site, a move counts only while its maker's own repo vouches for it", () => {
  const site = propose(JASON, makeSite({ lat: 10, lon: 20, seed: 1, everyone: true, now: at(0) }));
  const a = propose(KIN, makeMove({ chain: site.chain, op: "p37_house_cluster", target: "SITE", seed: 2, now: at(1) }));
  const b = propose(CLAUDE, makeMove({ chain: a.chain, op: "path_network", seed: 3, now: at(2) }));
  const all = new Set();
  for (const m of [site, a, b]) vouch(m.chain.at(-1).did, m.chain, all);
  assert.deepEqual(vouchedChain(b.chain, all), b.chain);
  // A stranger makes up a move and says KIN made it: nothing in KIN's repo vouches for it.
  const forged = [...site.chain, { ...a.chain[1], op: "p21_four_story_limit" }];
  assert.deepEqual(vouchedChain(forged, all).map((e) => e.op), [SITE]);
  // Someone else's record carrying KIN's move doesn't vouch for it; KIN's own ratification does.
  const byOthers = vouch(CLAUDE, b.chain, vouch(JASON, site.chain));
  assert.deepEqual(vouchedChain(b.chain, byOthers).map((e) => e.op), [SITE]);
  const kinRatifies = vouch(KIN, ratify(KIN, b.chain).chain, byOthers);
  assert.deepEqual(vouchedChain(b.chain, kinRatifies), b.chain, "KIN took the move back but still carries it");
});

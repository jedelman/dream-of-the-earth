// Finding buildings on a fake network: public sites are found by anyone, mutuals-only sites only by mutuals, and a
// public building counts a move only while its maker's own repo vouches for it.
import test from "node:test";
import assert from "node:assert/strict";
import { makeSite, makeMove, makeRatify, parseMove, whatStands, MOVE, RATIFY, PUBLIC_URL, SITE } from "../web/js/builds.js";

const A = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", B = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb", C = "did:plc:cccccccccccccccccccccccc";
const S = "did:plc:ssssssssssssssssssssssss", H = "did:plc:hhhhhhhhhhhhhhhhhhhhhhhh", V = "did:plc:vvvvvvvvvvvvvvvvvvvvvvvv";
const M = "did:plc:mmmmmmmmmmmmmmmmmmmmmmmm", Y = "did:plc:yyyyyyyyyyyyyyyyyyyyyyyy";
const NOW = new Date(Date.now() - 3600e3), nowS = Date.now() / 1000;
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
let n = 0;
const tid = () => { let x = n++, s = ""; for (let i = 0; i < 11; i++) { s = B32[x % 32] + s; x = Math.floor(x / 32); } return `3m${s}`; };

const repo = new Map(); // "did collection rkey" -> value
const put = (did, collection, value) => { const rkey = tid(); repo.set(`${did} ${collection} ${rkey}`, value); return `at://${did}/${collection}/${rkey}`; };
const chainOf = (did, value) => parseMove(value, put(did, MOVE, value), nowS).chain;

// A public site near Norfolk: A stakes it, B adds a house cluster, C ratifies both.
const LAT = 36.85, LON = -76.29;
const pubSite = chainOf(A, makeSite({ lat: LAT, lon: LON, seed: 1, everyone: true, now: NOW }));
const pubMove = chainOf(B, makeMove({ chain: pubSite, op: "p37_house_cluster", target: "SITE", seed: 2, now: NOW }));
put(C, RATIFY, makeRatify({ chain: pubMove, now: NOW }));
// S makes up a move, says B made it, and ratifies it: B's repo holds no such move.
const forged = [...pubMove, { uri: `at://${B}/${MOVE}/3mzzzzzzzzzzz`, did: B, op: "p21_four_story_limit", target: "*", seed: 9 }];
put(S, RATIFY, makeRatify({ chain: forged, now: NOW }));
// H, whom Bluesky's moderation hides, builds on it too.
const hMove = chainOf(H, makeMove({ chain: pubMove, op: "path_network", seed: 3, now: NOW }));
put(C, RATIFY, makeRatify({ chain: hMove, now: NOW }));
// A mutuals-only site 1 km off: M (V's mutual) stakes it; Y (a stranger to V) stakes another.
const mSite = chainOf(M, makeSite({ lat: LAT + 0.01, lon: LON, seed: 4, now: NOW }));
const ySite = chainOf(Y, makeSite({ lat: LAT - 0.01, lon: LON, seed: 5, now: NOW }));

const profiles = { [H]: { labels: [{ val: "!hide" }] } };
const mutuals = new Set([M]);
const blocks = new Map(); // viewer -> Set of dids they block

globalThis.fetch = async (url) => {
  const u = new URL(url), q = u.searchParams;
  const json = (x) => new Response(JSON.stringify(x), { status: 200 });
  if (u.host === "constellation.microcosm.blue") {
    const [nsid, field] = q.get("source").split(/:(?=[^:]+$)/), subject = q.get("subject");
    const records = [...repo].map(([k, v]) => { const [did, collection, rkey] = k.split(" "); return { did, collection, rkey, v }; })
      .filter((r) => r.collection === nsid && r.v[field] === subject).map(({ did, collection, rkey }) => ({ did, collection, rkey }));
    return json({ records, cursor: null });
  }
  if (u.host === "plc.directory") return json({ service: [{ id: "#atproto_pds", serviceEndpoint: "https://pds.example.test" }] });
  if (u.host === "pds.example.test") {
    const v = repo.get(`${q.get("repo")} ${q.get("collection")} ${q.get("rkey")}`);
    return v ? json({ value: v }) : new Response("{}", { status: 400 });
  }
  if (u.pathname.endsWith("app.bsky.actor.getProfiles")) {
    return json({ profiles: q.getAll("actors").map((did) => ({ did, handle: `${did.slice(8, 11)}.test`, ...(profiles[did] || {}) })) });
  }
  if (u.pathname.endsWith("app.bsky.graph.getRelationships")) {
    return json({ relationships: q.getAll("others").map((did) => ({ did, following: mutuals.has(did) ? "x" : undefined, followedBy: mutuals.has(did) ? "x" : undefined, blocking: blocks.get(q.get("actor"))?.has(did) ? "x" : undefined })) });
  }
  throw new Error(`unexpected fetch ${url}`);
};
const { discoverBuilds, discoverPublicBuilds } = await import("../web/js/atproto.js");
const ops = (s) => s.built.map((e) => e.op);

test("the buildings page finds public sites only, with forged and hidden moves cut out", async () => {
  const got = await discoverPublicBuilds({ nowS });
  const sites = whatStands({ ...got, nowS });
  assert.equal(sites.length, 1, "only the public site");
  assert.equal(sites[0].root.public, true);
  assert.deepEqual(ops(sites[0]), [SITE, "p37_house_cluster"], "S's forgery and H's move don't stand");
  assert.equal(got.ratifies.find((r) => r.did === S).chain.length, 2, "S's ratification stops at what B really made");
  assert.ok(!got.moves.some((m) => m.chain.some((e) => e.did === H)), "H is hidden by moderation");
  assert.equal(got.names.get(B), "bbb.test", "public builders are named");
  assert.ok(got.moves.every((m) => repo.get(`${m.chain.at(-1).did} ${MOVE} ${m.uri.split("/").pop()}`)?.public === PUBLIC_URL));
});

test("in the game: a mutual's quiet site and anyone's public site, not a stranger's quiet one", async () => {
  const got = await discoverBuilds({ viewer: V, lat: LAT, lon: LON, radiusM: 3000, nowS });
  const roots = new Set(got.moves.map((m) => m.chain[0].uri));
  assert.ok(roots.has(pubSite[0].uri), "the public site");
  assert.ok(roots.has(mSite[0].uri), "the mutual's quiet site");
  assert.ok(!roots.has(ySite[0].uri), "not the stranger's quiet site");
  const signedOut = await discoverBuilds({ viewer: null, lat: LAT, lon: LON, radiusM: 3000, nowS });
  assert.deepEqual([...new Set(signedOut.moves.map((m) => m.chain[0].uri))], [pubSite[0].uri], "signed out: only public");
});

test("in the game, the viewer's own blocks still cut a public building", async () => {
  const W = "did:plc:wwwwwwwwwwwwwwwwwwwwwwww", X = "did:plc:xxxxxxxxxxxxxxxxxxxxxxxx";
  blocks.set(X, new Set([B]));
  const seesB = (got) => got.moves.some((m) => m.chain.some((e) => e.did === B));
  assert.ok(seesB(await discoverBuilds({ viewer: W, lat: LAT, lon: LON, radiusM: 3000, nowS })), "W hasn't blocked B");
  const x = await discoverBuilds({ viewer: X, lat: LAT, lon: LON, radiusM: 3000, nowS });
  assert.ok(!seesB(x), "X blocks B: the building stops below B's move");
  assert.deepEqual(ops(whatStands({ ...x, nowS }).find((s) => s.root.public)), [SITE], "C still ratified the site itself");
});

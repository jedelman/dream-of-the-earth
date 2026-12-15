// Tries building sites in the real game, headless: fake mutuals' records (records.mjs) served in place of
// Constellation, plc.directory, a PDS and Bluesky's AppView, and a stub sign-in (account-stub.js) whose writes stay in
// the page. Walks the loop: arrive, open the sheet, ratify, propose, then stake a site a kilometre north. Screenshots
// go to $OUT (default: this folder; they're gitignored). Usage: node scripts/try-builds/run.mjs [lat lon zoom]
// PUBLIC=1: the site is public and nobody in it is the viewer's mutual, and the new site is staked for everyone.
// SIGNEDOUT=1: nobody is signed in (only the arrival and the sheet).
// MINE=1: half the moves are the viewer's own, so their pattern book fills.
// RAISING=1: three people tended it in the last day (a barn raising): lanterns, and a bell.
// WEIRD=1: a twist stands, a sketch adds crystal and a Hull of the Heavens, and the player tries Levitation.
// Needs Playwright with its Chromium, and map tiles from AWS (through the session proxy, in a cloud sandbox).
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { createRequire } from "node:module";
import { makeRecords, JASON, KIN, CLAUDE, FERN } from "./records.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const HERE = path.dirname(new URL(import.meta.url).pathname), WEB = path.join(HERE, "../../web"), OUT = process.env.OUT || HERE;
const types = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".bin": "application/octet-stream" };
const srv = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, "http://x").pathname); if (u === "/") u = "/index.html";
  const f = u === "/js/account.js" ? path.join(HERE, "account-stub.js") : path.join(WEB, u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
}).listen(8766);
const [lat, lon] = [Number(process.argv[2] || 36.8705), Number(process.argv[3] || -76.2995)];
const PUB = !!process.env.PUBLIC, OUTSIDE = !!process.env.SIGNEDOUT, WEIRD = !!process.env.WEIRD;
const site = process.env.SITE ? process.env.SITE.split(",").map(Number) : [lat, lon]; // where the site is, if not where you stand
const upTo = process.env.UPTO ? (process.env.UPTO === "all" ? "all" : Number(process.env.UPTO)) : WEIRD ? 28 : undefined;
const { recs, place } = makeRecords({ lat: site[0], lon: site[1], everyone: PUB, ...(WEIRD ? { mods: ["m_twist", "m_crystal", "m_astral"] } : {}), ...(upTo ? { upTo } : {}), raising: !!process.env.RAISING, mine: !!process.env.MINE });
console.log("records", recs.length, place);
const HANDLES = { [JASON]: "jason.test", [KIN]: "kin.test", [CLAUDE]: "claude.test", [FERN]: "fern.test" };
const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" }, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx0 = await b.newContext(process.env.PHONE ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const ctx = ctx0;
if (process.env.AT) await ctx.clock.install({ time: new Date(process.env.AT) }); // the game's clock, from then on
const asked = { backlinks: 0, records: 0 };
await ctx.route("https://constellation.microcosm.blue/**", (r) => {
  const q = new URL(r.request().url()).searchParams, [nsid] = (q.get("source") || "").split(":");
  asked.backlinks++;
  if (q.get("subject") !== place) return json(r, { records: [] });
  return json(r, { records: recs.filter((x) => x.collection === nsid).reverse().map((x) => ({ did: x.did, collection: x.collection, rkey: x.rkey })) });
});
await ctx.route("https://plc.directory/**", (r) => { const did = decodeURIComponent(new URL(r.request().url()).pathname.slice(1)); return json(r, { id: did, service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: "https://pds.example.test" }] }); });
await ctx.route("https://pds.example.test/**", (r) => {
  const q = new URL(r.request().url()).searchParams, x = recs.find((y) => y.did === q.get("repo") && y.collection === q.get("collection") && y.rkey === q.get("rkey"));
  asked.records++;
  return x ? json(r, { uri: `at://${x.did}/${x.collection}/${x.rkey}`, cid: "bafy", value: x.value }) : r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"RecordNotFound"}' });
});
await ctx.route("https://public.api.bsky.app/**", (r) => {
  const u = new URL(r.request().url()), m = u.pathname.split("/").pop();
  if (m === "app.bsky.graph.getRelationships") return json(r, { actor: JASON, relationships: u.searchParams.getAll("others").map((d) => (PUB ? { did: d } : { did: d, following: `at://${JASON}/app.bsky.graph.follow/x`, followedBy: `at://${d}/app.bsky.graph.follow/y` })) });
  if (m === "app.bsky.actor.getProfiles") return json(r, { profiles: u.searchParams.getAll("actors").map((d) => ({ did: d, handle: HANDLES[d] || "someone.test", labels: [] })) });
  if (m === "com.atproto.identity.resolveHandle") return json(r, { did: JASON });
  return json(r, {});
});
// Every line the game logs (they fade from the screen in seconds).
await ctx.addInitScript(() => { window.__log = []; addEventListener("DOMContentLoaded", () => { const box = document.getElementById("log"); if (box) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) window.__log.push(n.textContent); }).observe(box, { childList: true }); }); });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" || /builds:/.test(m.text())) errs.push(m.text()); });
const shot = async (name) => { await p.screenshot({ path: `${OUT}/${name}.png` }); console.log("shot", name); };
await p.goto(`http://localhost:8766/?lat=${lat}&lon=${lon}&seed=11&heading=200&zoom=${process.argv[4] || 120}${OUTSIDE ? "&signedout" : ""}`);
await p.waitForTimeout(25000);
await shot("1-arrive");
if (process.env.LIVED) { // Lived in (AT=<an ISO time> to set the game's clock): who lives there, then stop
  console.log("residents:", JSON.stringify(await p.evaluate(() => window.__dream.residents)));
  console.log("errors:", errs.slice(0, 10)); await b.close(); srv.close(); process.exit(0);
}
console.log("asked", asked, "hud:", (await p.locator("#act").textContent().catch(() => "")).slice(0, 80), "log:", await p.evaluate(() => window.__log));
await p.keyboard.press("e"); await p.waitForTimeout(2500);
await p.evaluate(() => { const el = document.getElementById("sheet"); el.scrollTop = 0; });
await shot("2-sheet");
console.log("sheet:", (await p.locator("#sheet").innerText().catch(() => "")).slice(0, 900));
if (OUTSIDE) { console.log("errors:", errs.slice(0, 10)); await b.close(); srv.close(); process.exit(0); }
const ratify = p.locator("#sheet button", { hasText: "Ratify" }).first();
if (await ratify.count()) {
  await ratify.click();
  for (const ms of [250, 450, 450]) { await p.waitForTimeout(ms); await shot(`3-rising-${ms}`); } // what's new rises
  await p.waitForTimeout(2000); await shot("3-ratified"); console.log("after ratify:", (await p.locator("#sheet").innerText()).slice(0, 500));
}
const prop = p.locator("#sheet button", { hasText: "Propose the next pattern" });
if (await prop.count()) {
  await prop.click(); await p.waitForTimeout(3000);
  { const t = await p.locator("#sheet").innerText(); console.log("options:", t.slice(0, 700), "\nmarked new:", (t.match(/✦ not in your book yet/g) || []).length, "of", (t.match(/Try it/g) || []).length); }
  const tryIt = WEIRD ? p.locator("#sheet li", { hasText: "Levitation" }).locator("button", { hasText: "Try it" }) : p.locator("#sheet button", { hasText: "Try it" }).first();
  await tryIt.click(); await p.waitForTimeout(3000); await shot("4-preview");
  console.log("preview:", (await p.locator("#sheet").innerText()).slice(0, 400));
  await p.locator("#sheet button", { hasText: "Propose it" }).click(); await p.waitForTimeout(2500); await shot("5-proposed");
  console.log("after propose:", (await p.locator("#sheet").innerText()).slice(0, 500));
}
// Staking: somewhere a kilometre north, away from the site.
await p.goto(`http://localhost:8766/?lat=${lat + 0.009}&lon=${lon}&seed=11&heading=200&zoom=110`);
await p.waitForTimeout(20000);
if (process.env.PHONE) { await p.locator("#menubtn").click(); await p.waitForTimeout(500); } // on a phone the buttons fold under ☰
await p.locator("#me").click(); await p.waitForTimeout(800);
await p.locator("#sheet button", { hasText: "Build here" }).click(); await p.waitForTimeout(4000);
if (PUB) { await p.locator("#sheet button", { hasText: "Everyone" }).click(); await p.waitForTimeout(300); }
await shot("6-stake-sheet");
console.log("stake sheet:", (await p.locator("#sheet").innerText()).slice(0, 500));
await p.locator("#sheet button", { hasText: "Stake it" }).click(); await p.waitForTimeout(4000);
await shot("7-staked");
console.log("after stake:", (await p.locator("#sheet").innerText()).slice(0, 400));
console.log("writes:", JSON.stringify(await p.evaluate(() => window.__writes.map((w) => ({ c: w.collection, op: w.record.op, n: w.record.chain?.length, public: w.record.public })))), "removed:", await p.evaluate(() => window.__removed));
console.log("errors:", errs.slice(0, 10));
await b.close(); srv.close();

// Tries the public buildings page headless: two public sites and one mutuals-only site (records.mjs) served in place
// of Constellation, plc.directory, a PDS and Bluesky's AppView. Opens /buildings, then one building by its link, and
// shows its sketch. Screenshots go to $OUT. PHONE=1 for a phone's screen. EMPTY=1 for nobody having shared anything.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { createRequire } from "node:module";
import { makeRecords, JASON, KIN, CLAUDE } from "./records.mjs";
import { PUBLIC_URL } from "../../web/js/builds.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const HERE = path.dirname(new URL(import.meta.url).pathname), WEB = path.join(HERE, "../../web"), OUT = process.env.OUT || HERE;
const types = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
const srv = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (u === "/buildings") u = "/buildings.html"; // as Cloudflare's assets serve it
  const f = path.join(WEB, u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
}).listen(8767);
const EMPTY = !!process.env.EMPTY;
const recs = EMPTY ? [] : [
  ...makeRecords({ lat: 36.8705, lon: -76.2995, everyone: true }).recs, // Norfolk: built up to step 20, a sketch on top
  ...makeRecords({ lat: -33.87, lon: 151.21, side: 180, everyone: true, upTo: 6, seq: 9 }).recs, // Sydney: a smaller one
  ...makeRecords({ lat: 51.5, lon: -0.12 }).recs, // London: mutuals only, never on the page
];
const HANDLES = { [JASON]: "jason.test", [KIN]: "kin.test", [CLAUDE]: "claude.test" };
const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext(process.env.PHONE ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const asked = [];
await ctx.route("https://constellation.microcosm.blue/**", (r) => {
  const q = new URL(r.request().url()).searchParams, [nsid, field] = (q.get("source") || "").split(/:(?=[^:]+$)/);
  asked.push(`${field}=${q.get("subject")}`);
  return json(r, { records: recs.filter((x) => x.collection === nsid && x.value[field] === q.get("subject")).reverse().map((x) => ({ did: x.did, collection: x.collection, rkey: x.rkey })) });
});
await ctx.route("https://plc.directory/**", (r) => json(r, { service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: "https://pds.example.test" }] }));
await ctx.route("https://pds.example.test/**", (r) => {
  const q = new URL(r.request().url()).searchParams, x = recs.find((y) => y.did === q.get("repo") && y.collection === q.get("collection") && y.rkey === q.get("rkey"));
  return x ? json(r, { value: x.value }) : r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"RecordNotFound"}' });
});
await ctx.route("https://public.api.bsky.app/**", (r) => {
  const u = new URL(r.request().url());
  if (u.pathname.endsWith("getProfiles")) return json(r, { profiles: u.searchParams.getAll("actors").map((d) => ({ did: d, handle: HANDLES[d] || "someone.test", labels: [] })) });
  return json(r, {});
});
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text()); });
const shot = async (name, full = false) => { await p.screenshot({ path: `${OUT}/g-${name}.png`, fullPage: full }); console.log("shot", name); };
await p.goto("http://localhost:8767/buildings");
await p.waitForFunction(() => !/Looking/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
await p.waitForTimeout(4000);
console.log("status:", await p.locator("#status").innerText());
console.log("cards:", await p.locator(".card .t").allInnerTexts(), await p.locator(".card .m").allInnerTexts());
await shot("1-page");
await shot("1-page-full", true);
console.log("focus:", (await p.locator(".about").innerText().catch(() => "")).slice(0, 900));
if (!EMPTY) {
  const second = await p.locator(".card").nth(1).getAttribute("data-key");
  await p.goto(`http://localhost:8767/buildings#${second}`); await p.waitForTimeout(5000);
  console.log("by link:", await p.locator("#ftitle").innerText(), "|", await p.locator("#fmeta").innerText());
  await shot("2-by-link");
  await p.goto("http://localhost:8767/buildings"); await p.waitForTimeout(5000);
  const ghost = p.locator("#ghost");
  if (await ghost.isVisible()) { await ghost.click(); await p.waitForTimeout(1500); await shot("3-only-stands"); }
  await p.goto("http://localhost:8767/buildings#nothere"); await p.waitForTimeout(5000);
  console.log("missing:", await p.locator("#status").innerText(), "|", await p.locator("#msg").innerText());
}
console.log("asked:", [...new Set(asked)]);
console.log("errors:", errs.slice(0, 10));
await b.close(); srv.close();

// Tries the public buildings page headless: two public sites and one mutuals-only site (records.mjs) served in place
// of Constellation, plc.directory, a PDS and Bluesky's AppView. Opens /buildings, then one building by its link, and
// shows its sketch. Screenshots go to $OUT. PHONE=1 for a phone's screen. EMPTY=1 for nobody having shared anything.
// LIVED=n to see the nth building under its sky through a day. GROW=n to watch the nth building grow, with a screenshot of the stage every moment or so.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { createRequire } from "node:module";
import { makeRecords, JASON, KIN, CLAUDE, FERN } from "./records.mjs";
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
const EMPTY = !!process.env.EMPTY, WEIRD = !!process.env.WEIRD;
const recs = EMPTY ? [] : WEIRD ? [
  ...makeRecords({ lat: 36.8705, lon: -76.2995, everyone: true, mods: ["m_twist", "m_crystal", "m_astral"], upTo: "all" }).recs, // twisted crystal under a Hull
  ...makeRecords({ lat: -33.87, lon: 151.21, side: 180, everyone: true, upTo: 20, mods: ["m_hang"] }).recs, // a sketch of hanging it
  ...makeRecords({ lat: 35.68, lon: 139.69, everyone: true, upTo: "all", mods: ["m_levitate", "m_astral"] }).recs, // floating, and a Hull
] : [
  ...makeRecords({ lat: 36.8705, lon: -76.2995, everyone: true, raising: !!process.env.RAISING }).recs, // Norfolk: built up to step 20, a sketch on top (RAISING=1: a barn raising)
  ...makeRecords({ lat: -33.87, lon: 151.21, side: 180, everyone: true, upTo: 6, seq: 9 }).recs, // Sydney: a smaller one
  ...makeRecords({ lat: 51.5, lon: -0.12 }).recs, // London: mutuals only, never on the page
];
const HANDLES = { [JASON]: "jason.test", [KIN]: "kin.test", [CLAUDE]: "claude.test", [FERN]: "fern.test" };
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
  if (WEIRD) {
    await p.locator(".card").first().click(); await p.waitForTimeout(3000);
    console.log("heavens:", await p.locator("#heavens").isVisible(), await p.locator("#hullwords").innerText());
    await shot("4-hull-now");
    await p.locator("#when").fill("120"); await p.waitForTimeout(1500);
    console.log("when:", await p.locator("#whenText").innerText());
    await shot("5-hull-later");
    await p.locator("#spin").click(); await p.waitForTimeout(3000); await shot("6-spinning"); await p.locator("#spin").click();
    console.log("spun to:", await p.locator("#whenText").innerText());
    await p.locator("#now").click();
    for (let k = 0; k < 3; k++) {
      await p.locator(".card").nth(k).click(); await p.waitForTimeout(2500);
      console.log(`building ${k}:`, await p.locator("#ftitle").innerText(), "|", await p.locator("#fmeta").innerText());
      await p.locator(".stage").screenshot({ path: `${OUT}/w-${k}.png` });
      if (await p.locator("#ghost").isVisible()) { await p.locator("#ghost").click(); await p.waitForTimeout(2000); await p.locator(".stage").screenshot({ path: `${OUT}/w-${k}-sketch.png` }); }
    }
  }
  if (process.env.LIVED) {
    // Lived in: the building under its own sky, then run through a day ("A day in a minute").
    await p.locator(".card").nth(Number(process.env.LIVED) - 1).click(); await p.waitForTimeout(2500);
    console.log("sky:", await p.locator("#skyline").innerText());
    await p.locator(".stage").screenshot({ path: `${OUT}/sky-now.png` });
    await p.locator("#day").click();
    for (let k = 0; k < 8; k++) {
      await p.waitForTimeout(7000);
      console.log(`sky ${k}:`, await p.locator("#skyline").innerText());
      await p.locator(".stage").screenshot({ path: `${OUT}/sky-${k}.png` });
    }
    await p.locator("#daynow").click(); await p.waitForTimeout(500);
    console.log("back:", await p.locator("#skyline").innerText(), await p.locator("#daynow").isVisible());
  }
  if (process.env.GROW) {
    // Watch it grow: a building (GROW=n, the nth card) replays its moves, one pattern at a time.
    await p.locator(".card").nth(Number(process.env.GROW) - 1).click(); await p.waitForTimeout(2500);
    console.log("grow button:", await p.locator("#grow").isVisible(), await p.locator("#grow").innerText());
    await p.locator("#grow").click();
    const t0 = Date.now();
    for (let k = 0; k < 44 && Date.now() - t0 < 60000; k++) {
      await p.locator(".stage").screenshot({ path: `${OUT}/grow-${String(k).padStart(2, "0")}.png` });
      const cap = await p.locator("#stepcap").innerText().catch(() => "");
      const now = await p.locator(".about li.now").innerText().catch(() => "");
      console.log(`grow ${k} @${((Date.now() - t0) / 1000).toFixed(1)}s:`, cap.replace(/\n/g, " / "), "|", now.slice(0, 60));
      if (!(await p.locator("#stepcap").isVisible())) break;
    }
    console.log("after:", await p.locator("#grow").innerText(), await p.locator("#stepcap").isVisible());
  }
  const ghost = p.locator("#ghost");
  if (await ghost.isVisible()) { await ghost.click(); await p.waitForTimeout(1500); await shot("3-only-stands"); }
  await p.goto("http://localhost:8767/buildings#nothere"); await p.waitForTimeout(5000);
  console.log("missing:", await p.locator("#status").innerText(), "|", await p.locator("#msg").innerText());
}
console.log("asked:", [...new Set(asked)]);
console.log("errors:", errs.slice(0, 10));
await b.close(); srv.close();

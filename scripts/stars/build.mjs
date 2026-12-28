// Builds web/js/stardata.js: the stars you can see with your own eyes, from Wikidata (structured data under CC0:
// https://www.wikidata.org/wiki/Wikidata:Licensing). Run by hand: node scripts/stars/build.mjs [cache folder]
// It asks query.wikidata.org for everything with a visual magnitude under 5, keeps what has a Bright Star Catalogue
// number or a star's own letter (so no clusters, novae or galaxies), and makes one star of each double too close to split.
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { FIGURES } from "./figures.mjs";

const V = "wd:Q4892529", G = "wd:Q66659648", B = "wd:Q6746395";
const cache = process.argv[2] ?? null;
// curl, because it follows the machine's own proxy and certificates.
const ask = (q) => new Promise((ok, no) => execFile("curl", ["-sf", "-m", "50", "--retry", "2", "-A", "star-list-builder/1.0", "-H", "Accept: application/sparql-results+json", "--data-urlencode", `query=${q}`, "https://query.wikidata.org/sparql"], { maxBuffer: 1e9 }, (e, out) => (e ? no(e) : ok(JSON.parse(out).results.bindings))));
/** f over items, three at a time (the service's own limit is five). */
async function three(items, f) { const q = [...items], out = []; await Promise.all([0, 1, 2].map(async () => { while (q.length) out.push(...(await f(q.shift()))); })); return out; }
async function kept(name, get) {
  const f = cache && path.join(cache, `${name}.json`);
  if (f && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f));
  const rows = (await get()).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.value.replace(/^.*\/entity\//, "")])));
  if (f) fs.writeFileSync(f, JSON.stringify(rows));
  return rows;
}

const edges = ["-2.0", "1.0", "2.0", "2.6", "3.0", "3.5", "3.9", "4.2", "4.5", "4.8", "5.0"];
const lit = (band, spans) => () => three(spans, ([lo, hi]) => ask(`SELECT ?s ?ra ?dec ?mag WHERE { hint:Query hint:optimizer "None" . ?ms ps:P1215 ?mag . hint:Prior hint:rangeSafe true . FILTER(?mag >= ${lo} && ?mag < ${hi}) ?ms pq:P1227 ${band} . ?s p:P1215 ?ms ; wdt:P6257 ?ra ; wdt:P6258 ?dec . }`));
const spans = edges.slice(1).map((hi, i) => [edges[i], hi]);
const seen = await kept("magnitudes", lit(V, spans));
// Some have no visual magnitude there, only Gaia's green one, which is within a few tenths of it for most stars.
const green = await kept("green", lit(G, spans));
{ const have = new Set(seen.map((r) => r.s)); seen.push(...green.filter((r) => !have.has(r.s)).map((r) => ({ ...r, green: true }))); }
const ids = [...new Set(seen.map((r) => r.s))], chunks = [];
for (let i = 0; i < ids.length; i += 220) chunks.push(ids.slice(i, i + 220));
const facts = await kept("facts", () => three(chunks, (c) => ask(`SELECT ?s ?k ?v WHERE { VALUES ?s { ${c.map((i) => `wd:${i}`).join(" ")} } { ?s wdt:P3083 ?v . BIND("sim" AS ?k) } UNION { ?s wdt:P528 ?v . FILTER(STRSTARTS(?v, "HR ")) BIND("hr" AS ?k) } UNION { ?s p:P1215 ?m . ?m pq:P1227 ${B} ; ps:P1215 ?v . BIND("B" AS ?k) } }`)));

const items = new Map(ids.map((id) => [id, { id, mags: [], ra: 0, dec: 0, hr: null, sim: [], B: [] }]));
for (const r of seen) { const s = items.get(r.s); s.mags.push(+r.mag); s.green = !!r.green; s.ra = +r.ra; s.dec = +r.dec; }
for (const r of facts) { const s = items.get(r.s); if (r.k === "hr") s.hr = r.v; else if (r.k === "sim") s.sim.push(r.v); else s.B.push(+r.v); }

items.get("Q13102")?.sim.push("* alf Cru"); // Acrux as the eye sees it: the pair together, which has no number there of its own

const DEG = Math.PI / 180;
const vec = (s) => [Math.cos(s.dec * DEG) * Math.cos(s.ra * DEG), Math.cos(s.dec * DEG) * Math.sin(s.ra * DEG), Math.sin(s.dec * DEG)];
const apart = (a, b) => { const p = vec(a), q = vec(b); return Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) / DEG; };
// The middle of the magnitudes given (a variable star has several).
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s[(s.length - 1) >> 1]; };
const list = [...items.values()].filter((s) => s.hr || s.sim.some((n) => /^\* (\S+) [A-Z][A-Za-z]{2}\b/.test(n))).map((s) => {
  const mag = mid(s.mags), bv = s.B.length ? mid(s.B) - mag : null;
  // Green sees a red star brighter than the eye does, by about 0.28 of its B-V: put that back.
  return s.green && bv > 0 ? { ...s, mag: mag + 0.28 * (bv / 1.28), bv: bv / 1.28 } : { ...s, mag, bv };
}).filter((s) => s.mag < 5).sort((a, b) => a.mag - b.mag);
const stars = [];
let twins = 0;
for (const s of list) {
  const same = stars.find((o) => (s.hr && o.hr === s.hr) || apart(o, s) < 0.05);
  if (same) { same.sim.push(...s.sim); same.bv ??= s.bv; twins++; continue; } // a double, or an item's own components
  stars.push(s);
}
// A few items give a right ascension in hours where degrees belong: a star has a brighter self at fifteen times it.
const bad = stars.filter((s) => stars.some((o) => o !== s && Math.abs(o.dec - s.dec) < 0.05 && Math.abs(o.ra - s.ra * 15) < 0.3 && Math.abs(o.mag - s.mag) < 0.3));
for (const s of bad) stars.splice(stars.indexOf(s), 1);

const plain = (n) => n.replace(/^\*+\s*/, "").replace(/\s+/g, " ").replace(/ [A-C][a-c]?$/, "");
const byName = new Map();
stars.forEach((s, i) => s.sim.forEach((n) => { const p = plain(n); if (!byName.has(p)) byName.set(p, i); }));
const find = (letter, con) => {
  if (/^HR/.test(letter)) return stars.findIndex((s) => s.hr === letter.replace("HR", "HR "));
  const [l, c] = letter.includes(".") && /\.[A-Z]/.test(letter) ? letter.split(".") : [letter, con];
  const tries = [l, l.replace(/0\d$/, ""), `${l}01`, `${l}02`];
  for (const t of tries) if (byName.has(`${t} ${c}`)) return byName.get(`${t} ${c}`);
  throw new Error(`no star for ${letter} in ${con}`);
};
const missing = [];
const figures = FIGURES.map(([key, name, what, lines, names]) => {
  const at = (l) => { try { return find(l, key); } catch (e) { missing.push(e.message); return 0; } };
  const pairs = [];
  for (const run of lines) { const w = run.split(" ").map(at); for (let i = 1; i < w.length; i++) pairs.push([w[i - 1], w[i]]); }
  return { key, name, what, lines: pairs, named: Object.fromEntries(Object.entries(names).map(([l, n]) => [at(l), n])) };
});
if (missing.length) { console.error(missing.join("\n")); process.exitCode = 1; }

const n = (x) => Math.round(x * 100);
const out = `// Made by scripts/stars/build.mjs; don't edit by hand. The stars you can see with your own eyes, from Wikidata (CC0).
// Each star is four numbers, all in hundredths: right ascension and declination (degrees, J2000), visual magnitude, and
// B-V colour (blue below 0, white, yellow, orange-red past 1.5). Brightest first.
export const STARS = [${stars.map((s) => [n(s.ra), n(s.dec), n(s.mag), n(Math.max(-0.4, Math.min(2.2, s.bv ?? 0.6)))].join(",")).join(",")}];
// The constellations' figures: lines between stars, by their places in the list above.
export const FIGURES = [
${figures.map((f) => `  ${JSON.stringify(f)},`).join("\n")}
];
`;
if (!missing.length) fs.writeFileSync(new URL("../../web/js/stardata.js", import.meta.url), out);
console.log(`${ids.length} items, ${stars.length} stars (${twins} merged into neighbours, ${bad.length} with a bad place left out), ${figures.length} figures, ${out.length} bytes, ${stars.filter((s) => s.bv === null).length} without a colour`);
for (const f of figures) for (const [a, b] of f.lines) { const d = apart(stars[a], stars[b]); if (d > 17 || d < 0.05) console.log("long or empty line:", f.key, stars[a].sim[0], stars[b].sim[0], d.toFixed(1)); }

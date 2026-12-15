// The builder: building sites around you, what stands on each and what's sketched, and the sheet where you stake a
// site, propose the next pattern, and ratify someone else's sketch. Jason, 12-15: "Collaborative architecture - propose
// and ratify!" Records live in each player's own repo (builds.js), plans grow in street-smarts' engine (plan.js), and
// buildings.js draws them. Nothing here is stored anywhere but those repos. A site staked for everyone (Jason, 12-15:
// "allow buildings to be shared to publicly") is shown to anyone, signed in or not, and on the public buildings page.
import { h } from "./maker.js";
import { MOVE, RATIFY, SITE, SIDE_DEFAULT, PUBLIC_URL, makeSite, makeMove, makeRatify, parseMove, parseRatify, parseMoveUri, whatStands, canRatify, chainKeys, isPublic, OPS, MODS } from "./builds.js";
import { planner, freshPlan, M_PER_DEG } from "./plan.js";
import { discoverBuilds } from "./atproto.js";
import { MOON_S } from "./artifacts.js";
import { hullWords } from "./modulators.js";
import { barnRaising, namesText, newlyRaised, bookTally, BARN_S } from "./barn.js";

const hullText = (seed) => hullWords(seed, Date.now() / 1000);

const SIDES = [80, 120, 180, 240];
const rkeyOf = (uri) => String(uri).split("/").pop();

/**
 * hooks: { world(), viewer() (did of whoever's looking), me() (the signed-in did, or null), canBuild() (a promise),
 * here() -> { lat, lon, x, z, ground }, now() (seconds), say(text), chime(), signIn(), bell(n) (a barn raising's),
 * book() (your pattern book: { [op]: at }), raised({ [op]: at }) (patterns of yours that now stand) }. account: account.js's.
 */
export function makeBuilder({ buildings, maker, account, hooks }) {
  let found = { moves: [], ratifies: [], names: new Map() };
  const mineMoves = new Map(), mineRatifies = new Map(), gone = new Set(); // this session's writes (the index lags)
  let stands = [], busy = false, at = null;
  const shown = new Map(); // site key -> the sketch key shown over it, or "none" for just what stands
  let preview = null; // { site, chain, keys, grown } while choosing a pattern; { stake: { latE6, lonE6, side } } while staking
  const rung = new Set(); // barn raisings this phone has rung the bell for: site key and the day of the raising
  const BELL_M = 300; // within earshot

  const name = (did) => (did === hooks.me() ? "you" : found.names.get(did) ? `@${found.names.get(did)}` : "someone beyond your mutuals");
  /** Where a public building can be seen by anyone: the buildings page, opened at it. */
  const linkTo = (s) => `${PUBLIC_URL}#${s.root.key}`;
  async function shareLink(s, msg) {
    const url = linkTo(s);
    try {
      if (navigator.share) { await navigator.share({ title: "A building in the Dream of the Earth", url }); return; }
    } catch (e) { if (e?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); msg.textContent = `Link copied: ${url}`; } catch { msg.textContent = url; }
  }
  const allMoves = () => {
    const byUri = new Map(found.moves.filter((m) => !gone.has(m.uri)).map((m) => [m.uri, m]));
    for (const [uri, m] of mineMoves) if (!byUri.has(uri)) byUri.set(uri, m);
    return [...byUri.values()];
  };
  const allRatifies = () => {
    const byUri = new Map(found.ratifies.filter((r) => !gone.has(r.uri)).map((r) => [r.uri, r]));
    for (const [uri, r] of mineRatifies) if (!byUri.has(uri)) byUri.set(uri, r);
    return [...byUri.values()];
  };
  const siteOf = (key) => stands.find((s) => s.root.key === key) || null;
  const sketchShown = (s) => {
    const k = shown.get(s.root.key);
    if (k === "none") return null;
    return s.sketches.find((x) => x.key === k) || s.sketches[0] || null;
  };
  /** The chain a new proposal builds on: the sketch you're looking at, or what stands. */
  const chainShown = (s) => { const sk = sketchShown(s); return sk ? sk.chain : s.built.map(({ ratifiedBy, ratifiedAt, key, parent, ...e }) => e); };

  /** Work out what stands and draw it. */
  async function draw() {
    const nowS = hooks.now(), world = hooks.world();
    stands = whatStands({ moves: allMoves(), ratifies: allRatifies(), nowS });
    if (!world) return;
    if (!stands.length && !preview?.stake) { buildings.set([], world); return; }
    const P = await planner();
    const sites = [];
    const near = (s) => { const p = world.frame.toLocal(s.root.latE6 / 1e6, s.root.lonE6 / 1e6), q = hooks.here(); return Math.hypot(p.x - q.x, p.z - q.z); };
    // Your pattern book: a move of yours that stands is a pattern you've raised.
    const fresh = newlyRaised(stands, hooks.me(), hooks.book?.() ?? {});
    if (Object.keys(fresh).length) hooks.raised?.(fresh);
    for (const s of [...stands].sort((a, b) => near(a) - near(b))) {
      const builtKeys = s.built.map((e) => e.key), built = s.built.length ? P.grow(s.built, builtKeys) : null;
      // A barn raising: three or more have tended it today. Lanterns go up, and near it a bell rings, once a raising.
      const raising = s.built.length ? barnRaising(s, nowS) : null;
      if (raising && near(s) < BELL_M) {
        const day = `${s.root.key}:${Math.floor(Math.min(...s.tended.filter((t) => raising.includes(t.did)).map((t) => t.at)) / BARN_S)}`;
        if (!rung.has(day)) {
          rung.add(day);
          hooks.bell?.(raising.length);
          hooks.say(`A barn raising! ${namesText(raising.map(name))} have all tended this building today. The lanterns are up.`);
        }
      }
      const pv = preview?.site === s.root.key ? preview : null, sk = pv ? null : sketchShown(s);
      const over = pv ? pv.grown : sk ? P.grow(sk.chain, sk.keys) : null;
      sites.push({
        key: s.root.key, root: s.root, stands: built?.plan ?? null, sketch: over?.plan ?? null, standsMods: built?.mods ?? [], sketchMods: over?.mods ?? [],
        raising, sig: `${builtKeys.at(-1) ?? ""}|${pv ? `preview:${pv.keys.at(-1)}` : sk?.key ?? ""}|${raising?.join(",") ?? ""}`,
      });
    }
    if (preview?.stake) {
      const st = preview.stake;
      sites.unshift({ key: "stake-preview", root: { ...st, op: SITE }, stands: null, sketch: freshPlan(st.side), sig: `${st.latE6},${st.lonE6},${st.side}` });
    }
    buildings.set(sites, world);
  }

  /** Look again around (lat, lon). */
  async function refresh() {
    const viewer = hooks.viewer(), q = hooks.here(); // no viewer: public sites only
    if (!q || busy) return;
    busy = true;
    at = { lat: q.lat, lon: q.lon, t: hooks.now() };
    try {
      const got = await discoverBuilds({ viewer, lat: q.lat, lon: q.lon, nowS: hooks.now() });
      if (viewer !== hooks.viewer()) return;
      found = got;
      await draw();
    } catch (e) {
      console.warn("builds:", e.message);
    } finally {
      busy = false;
    }
  }

  async function write(collection, record) {
    if (!hooks.me()) throw new Error("Sign in first.");
    if (!(await hooks.canBuild())) throw new Error("This sign-in is from before building: sign in again to build.");
    return account.createBuild(collection, record);
  }
  /** Your older ratifications at a site that this one covers: they go, so records don't pile up. */
  async function prune(r) {
    const keys = chainKeys(r.chain), me = hooks.me();
    for (const old of allRatifies()) {
      if (old.did !== me || old.uri === r.uri || old.chain[0].uri !== r.chain[0].uri) continue;
      const ok = chainKeys(old.chain);
      if (ok.every((k, i) => keys[i] === k)) {
        try { await account.removeBuild(RATIFY, rkeyOf(old.uri)); } catch { /* gone already */ }
        gone.add(old.uri);
        mineRatifies.delete(old.uri);
      }
    }
  }
  async function ratify(chain) {
    const record = makeRatify({ chain });
    const r = await write(RATIFY, record), nowS = hooks.now();
    const parsed = { did: hooks.me(), uri: r.uri, ...parseRatify(record, nowS) };
    mineRatifies.set(r.uri, parsed);
    await prune(parsed);
    await draw();
    return parsed;
  }

  // ---- The sheets ----
  const msgEl = () => h("p", { class: "msg", role: "status" });
  const act = (label, cls, job, msg) => {
    const b = h("button", cls ? { class: cls } : {}, label);
    b.addEventListener("click", async () => {
      const was = b.textContent;
      b.disabled = true; b.textContent = "…"; msg.textContent = "";
      try { await job(); } catch (e) { msg.textContent = e.message || String(e); b.disabled = false; b.textContent = was; }
    });
    return b;
  };
  const close = () => { if (preview) { preview = null; draw(); } };
  const show = (kids) => maker.custom("build", kids, { onClose: close });

  async function siteSheet(key) {
    const s = siteOf(key);
    if (!s) return;
    if (preview) { preview = null; await draw(); }
    const P = await planner(), me = hooks.me(), msg = msgEl(), signedIn = !!me && hooks.viewer() === me;
    const builtGrown = s.built.length ? P.grow(s.built, s.built.map((e) => e.key)) : null;
    const title = (e) => P.info(e.op)?.title ?? e.op;
    const stood = s.built.slice(1).map((e, i) => h("li", {},
      h("span", { class: "who" }, title(e)),
      h("span", { class: "where" }, `by ${name(e.did)} · ratified by ${e.ratifiedBy.map(name).join(", ")}${builtGrown?.steps[i + 1]?.ok === false ? " · had nothing to work on" : ""}`)));
    const sk = sketchShown(s), raising = s.built.length ? barnRaising(s, hooks.now()) : null;
    const sketches = s.sketches.map((x) => {
      const what = x.ghosts.map((e) => (e.op === SITE ? "staking the site" : title(e)));
      const mine = parseMoveUri(x.uri)?.did === me && signedIn;
      return h("li", {},
        h("span", { class: "who" }, `${name(x.did)}: ${what.slice(-1)[0]}`),
        what.length > 1 ? h("span", { class: "what" }, `on top of ${what.slice(0, -1).join(", ")}`) : null,
        h("span", { class: "where" }, Math.ceil((x.since + MOON_S - hooks.now()) / 86400) <= 1 ? "fades within a day" : `fades in ${Math.ceil((x.since + MOON_S - hooks.now()) / 86400)} days`),
        h("div", { class: "row" },
          x === sk ? h("button", { disabled: true }, "Showing") : h("button", { onclick: async () => { shown.set(key, x.key); await draw(); siteSheet(key); } }, "Show"),
          signedIn && canRatify(me, x) ? act("Ratify", "go", async () => {
            await ratify(x.chain);
            hooks.chime();
            hooks.say(`You ratify ${name(x.did)}'s ${what.slice(-1)[0] === "staking the site" ? "site" : what.slice(-1)[0]}. It stands for a moon, and anyone can tend it for another.`);
            shown.delete(key);
            siteSheet(key);
          }, msg) : null,
          mine ? act("Take back", null, async () => {
            await account.removeBuild(MOVE, rkeyOf(x.uri));
            gone.add(x.uri); mineMoves.delete(x.uri); shown.delete(key);
            await draw();
            hooks.say("You take your sketch back.");
            siteSheet(key);
          }, msg) : null));
    });
    const tendable = s.built.some((e) => e.did !== me), open = !!s.root.public;
    show([
      h("h2", {}, s.built.length > 1 ? "A building" : s.built.length ? "A building site" : "A staked site"),
      h("p", { class: "small" }, `Staked by ${name(s.root.did)}, ${s.root.side} m across. ${s.built.length ? `${s.built.length - 1} pattern${s.built.length === 2 ? " stands" : "s stand"}.` : "Nobody else has ratified it yet, so it's a sketch."}${sk ? " The lavender glow is a sketch: what it would add or change." : ""}`),
      open ? h("p", { class: "small public" }, "Public: anyone can see this site and build on it, here and on the buildings page, with the handles of everyone who did.") : null,
      raising ? h("p", { class: "small public" }, `A barn raising: ${namesText(raising.map(name))} have all tended it today, so the lanterns are up, one colour for each.`) : null,
      open ? h("div", { class: "row" },
        act("Share", null, () => shareLink(s, msg), msg),
        h("a", { href: linkTo(s), target: "_blank", rel: "noopener" }, "See it on the buildings page")) : null,
      s.sketches.length ? h("h3", {}, `Sketches (${s.sketches.length})`) : null,
      s.sketches.length ? h("ul", { class: "builds" }, sketches) : null,
      stood.length ? h("details", { class: "builds" }, h("summary", {}, `What stands (${stood.length} pattern${stood.length === 1 ? "" : "s"})`), h("ul", { class: "builds" }, stood)) : null,
      sk && s.built.length ? h("button", { onclick: async () => { shown.set(key, "none"); await draw(); siteSheet(key); } }, "Show only what stands") : null,
      signedIn
        ? h("div", { class: "row" },
          act("Propose the next pattern", "go", () => proposeSheet(key), msg),
          tendable ? act("Tend what stands", null, async () => { await ratify(chainShownBuilt(s)); hooks.chime(); hooks.say("You tend the building: what others made here stands another moon."); siteSheet(key); }, msg) : null)
        : h("div", { class: "row" }, h("button", { class: "go", onclick: () => hooks.signIn() }, "Sign in to build")),
      msg,
      signedIn ? h("p", { class: "small" }, `Your pattern book: ${bookTally(hooks.book?.() ?? {}, OPS, MODS).words}. A pattern goes in it when a move of yours stands.`) : null,
      h("p", { class: "small" }, `Each move is one of Christopher Alexander's patterns from A Pattern Language, grown by street-smarts, or one of the impossible things, which bend the space the building stands in. A sketch is a ghost until someone other than its maker ratifies it; then it stands for a moon, and anyone can tend it for another. Where two sketches compete, the first ratified stands. ${open ? "Everyone's moves here are shown, except from people you've blocked or muted, and a move counts only while its maker's own repo holds it." : "Only your mutuals' moves are shown."}`),
    ]);
  }
  const chainShownBuilt = (s) => s.built.map(({ ratifiedBy, ratifiedAt, key, parent, ...e }) => e);

  async function proposeSheet(key) {
    const s = siteOf(key);
    if (!s) return;
    const P = await planner(), base = chainShown(s), grown = P.grow(base, chainKeys(base)), used = new Set(base.map((e) => e.op));
    const options = P.options(grown).sort((a, b) => used.has(a.op) - used.has(b.op)); // patterns not yet used here first
    const msg = msgEl();
    const book = hooks.book?.() ?? {};
    const item = (o) => h("li", {},
      h("span", { class: "who" }, o.title, book[o.op] == null ? h("span", { class: "new" }, " ✦ not in your book yet") : null),
      h("span", { class: "what" }, `${used.has(o.op) ? "Again: " : ""}${o.about}`),
      h("div", { class: "row" }, h("button", { class: "go", onclick: () => chooseSheet(key, base, o) }, "Try it")));
    const items = options.filter((o) => !o.impossible).map(item), weird = options.filter((o) => o.impossible).map(item);
    preview = null;
    await draw();
    show([
      h("h2", {}, "Propose the next pattern"),
      h("p", { class: "small" }, `On ${sketchShown(s) ? "the sketch you're looking at" : "what stands"}. These are the patterns that would change it.`),
      items.length ? h("ul", { class: "builds" }, items) : h("p", {}, "No pattern would change this any further."),
      weird.length ? h("h3", {}, "Impossible things") : null,
      weird.length ? h("p", { class: "small" }, "Not Alexander's: these bend the space the building stands in, and leave its plan as it is.") : null,
      weird.length ? h("ul", { class: "builds" }, weird) : null,
      h("div", { class: "row" }, h("button", { onclick: () => siteSheet(key) }, "Back")),
      msg,
    ]);
  }

  async function chooseSheet(key, base, o) {
    const P = await planner(), me = hooks.me();
    let seed = (Math.random() * 2 ** 32) >>> 0; // a player's choice, not the world: the record keeps it, so every phone grows the same
    const msg = msgEl(), outcome = h("p", { class: "small" });
    const tryIt = async () => {
      const chain = [...base, { uri: `at://${me}/${MOVE}/preview`, did: me, op: o.op, target: o.target, seed }];
      const keys = chainKeys(chain), g = P.grow(chain, keys);
      preview = { site: key, chain, keys, grown: g };
      outcome.textContent = !g.steps.at(-1).ok ? `It wouldn't do anything here: ${g.steps.at(-1).why}`
        : o.op === "m_astral" ? `The ghost shows what it would do. ${hullText(seed)}` : "The ghost shows what it would do.";
      await draw();
    };
    show([
      h("h2", {}, o.title),
      h("p", {}, o.about),
      isPublic(base) ? h("p", { class: "small public" }, "This site is public: your move and your handle will be shown to anyone, here and on the buildings page.") : null,
      o.source?.url ? h("p", { class: "small" }, h("a", { href: o.source.url, target: "_blank", rel: "noopener" }, o.source.display)) : null,
      outcome,
      h("div", { class: "row" },
        act("Propose it", "go", async () => {
          const record = makeMove({ chain: base, op: o.op, target: o.target, seed });
          const r = await write(MOVE, record), parsed = parseMove(record, r.uri, hooks.now());
          mineMoves.set(r.uri, { uri: r.uri, ...parsed });
          preview = null;
          shown.set(key, chainKeys(parsed.chain).at(-1));
          await draw();
          hooks.chime();
          hooks.say(`You sketch ${o.title} on the site. It's a ghost until someone else ratifies it.`);
          siteSheet(key);
        }, msg),
        h("button", { onclick: () => { seed = (Math.random() * 2 ** 32) >>> 0; tryIt(); } }, "↻ Another way"),
        h("button", { onclick: () => proposeSheet(key) }, "Back")),
      msg,
    ]);
    await tryIt();
  }

  async function stakeSheet() {
    const q = hooks.here();
    const msg = msgEl();
    let side = SIDE_DEFAULT, everyone = false;
    const corner = () => {
      const lat = q.lat - side / 2 / M_PER_DEG, lon = q.lon - side / 2 / (M_PER_DEG * Math.max(0.05, Math.cos((q.lat * Math.PI) / 180)));
      return { lat, lon, latE6: Math.round(lat * 1e6), lonE6: Math.round(lon * 1e6) };
    };
    const blocked = () => {
      if (q.ground < 0.5) return "You can't stake a site on water.";
      if (Math.abs(q.lat) > 84) return "The ground's too close to the pole to build on.";
      if (buildings.near(q.x, q.z, side + 120).some((n) => n.key !== "stake-preview")) return "There's a site too close to here already: build on it, or walk further off.";
      return null;
    };
    const paint = async () => { const c = corner(); preview = { stake: { latE6: c.latE6, lonE6: c.lonE6, side, uri: "preview" } }; await draw(); };
    const sizes = h("div", { class: "row" }, ...SIDES.map((n) => h("button", { onclick: async (e) => { side = n; for (const b of sizes.children) b.classList.toggle("on", b === e.currentTarget); await paint(); } }, `${n} m`)));
    sizes.children[SIDES.indexOf(side)].classList.add("on");
    const about = h("p", { class: "small" });
    const tell = () => {
      about.textContent = everyone
        ? "Everyone: anyone can see the site and build on it, in the game and on the public buildings page, with the handles of everyone who does. It's a sketch until someone else ratifies it, and fades after a moon unless someone tends it."
        : "Mutuals: the game shows it only to your mutuals. It's a sketch until a mutual ratifies it, and fades after a moon unless someone tends it. Either way it's a record in your Bluesky repo, public on the network.";
    };
    const whoSees = h("div", { class: "row", role: "radiogroup", "aria-label": "Who sees it" },
      ...[["Mutuals", false], ["Everyone", true]].map(([label, v]) => h("button", { role: "radio", "aria-checked": String(v === everyone), class: v === everyone ? "on" : "",
        onclick: (e) => { everyone = v; for (const b of whoSees.children) { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); } tell(); } }, label)));
    tell();
    show([
      h("h2", {}, "Stake a building site"),
      h("p", {}, "Four stakes and a rope, with you in the middle. Then anyone can propose patterns for it, one at a time, and what someone else ratifies stands."),
      sizes,
      h("h3", {}, "Who sees it"),
      whoSees,
      about,
      h("div", { class: "row" },
        act("Stake it", "go", async () => {
          const why = blocked();
          if (why) throw new Error(why);
          const c = corner(), record = makeSite({ lat: c.lat, lon: c.lon, side, everyone, seed: (Math.random() * 2 ** 32) >>> 0 });
          const r = await write(MOVE, record), parsed = parseMove(record, r.uri, hooks.now());
          mineMoves.set(r.uri, { uri: r.uri, ...parsed });
          preview = null;
          await draw();
          hooks.chime();
          hooks.say(`You drive four stakes into the ground and run a rope between them. The site is a sketch until someone else ratifies it.${everyone ? " It's open to everyone." : ""}`);
          siteSheet(chainKeys(parsed.chain)[0]);
        }, msg),
        h("button", { onclick: () => maker.close() }, "Cancel")),
      msg,
    ]);
    const why = blocked();
    if (why) msg.textContent = why;
    await paint();
  }

  return {
    refresh,
    redraw: draw,
    /** Whether it's time to look again: a minute since, or a kilometre moved. */
    due(q, nowS) { return !at || nowS - at.t > 60 || Math.hypot((q.lat - at.lat) * M_PER_DEG, (q.lon - at.lon) * M_PER_DEG * Math.cos((q.lat * Math.PI) / 180)) > 1000; },
    clear() { found = { moves: [], ratifies: [], names: new Map() }; mineMoves.clear(); mineRatifies.clear(); gone.clear(); shown.clear(); preview = null; at = null; draw(); },
    open: siteSheet,
    /** The sheet for here: the nearest site's, or staking one. */
    openHere() {
      const q = hooks.here(), n = buildings.near(q.x, q.z, 200).find((x) => x.key !== "stake-preview");
      return n ? siteSheet(n.key) : stakeSheet();
    },
    stake: stakeSheet,
    /** Sites in view, for the prompt: [{ key, x, z, metres, building }]. */
    near(x, z, r) { return buildings.near(x, z, r).filter((n) => n.key !== "stake-preview").map((n) => ({ ...n, building: (siteOf(n.key)?.built.length ?? 0) > 1 })); },
  };
}

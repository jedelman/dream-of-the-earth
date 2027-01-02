# Dream of the Earth: design

A flock of creatures wandering a real Earth together: by air, over land and under water. It runs peer to
peer, keeps no game state on any server, and leaves no trace. Status: **design, nothing built.**

Written 2026-11-07 by Claude from Jason's decisions. Verified facts carry their source and date; anything
not checked is marked **(unverified)**.

## Jason's decisions (2026-11-07)
- "an open world exploration game - a flock of creatures enjoying the sky together"
- Game state **serverless, on iroh**; strangers online; a native (Tauri) app.
- **Leave no trace.** Creatures don't change the world.
- **A real Earth.** "We're going to go a little nuts on the psychedelic magic here. Players spawn randomly
  into real coordinates. Ley lines offer fast travel."
- **Mutuals.** "You can 'call' others to invite them to teleport to you."
- "**land travel too, low poly, and completely unhinged customizable avatars.** I mean LOW poly like SNES
  starfox low poly."
- "**APK can be a tiny kernel that loads data live from a worker** as well. We can use **l-systems** to get
  weird with things like textures or trees or sky whales. If we can get **bathymetry** let's do water Super
  Mario 64 style. **Triangle cap per avatar at 256.** **Ground detail through l-systems** but let's use soil
  canopy and climate data to generate biomes. **Biomes shift by elevation and latitude bands**, so higher
  latitude = colder adjacent climate = higher elevation. Repo name is dream-of-the-earth. Ley lines here:
  https://github.com/leylines/leylinesMap"
- Ley lines: "Let's make them **golden glowing sky highways of light**."
- "Can we push this to **200 peers max**? We don't have to sync animation, only position." And: "For this
  repo go ahead and merge away. We'll add discipline when we have users."
- Answers to the open questions: "1. This opens up **creature stat customization. Fly/swim/run/gleam** (the last
  one just makes you shinier) 2. **Both [ley networks]. Let them interact. Rarer equals faster and larger.** 3.
  **Near nodes!** 4. **Calling only works if your moot is online.** 5. **Subdomain.** Let's setup basic workers CI.
  If it makes sense we can build this **single player first in the browser, then move it to native** for the
  MMO."
- **Artifacts (11-08):** "Next up, big lift. I know we said leave no trace but let's use **atproto back links to
  host artifacts for mutuals to discover**." Asked what an artifact is, Jason picked **all four: a cairn with a
  note, a postcard, an echo of your creature, and a sound**; **mutuals only** see them; and they **fade with the
  moon** (gone from the game a lunar month after they're made or renewed). See "Artifacts" below.

## The shape
Leave-no-trace means there's no world state to keep in sync. Everything a player sees is one of three things:

| What | Where it comes from | Shared how |
|---|---|---|
| **The world:** terrain, seafloor, biomes, plants, sky whales, sun, moon, ley highways | real data + grammars, served by a Worker, grown on the phone from a seed | everyone computes the same thing; nothing is sent between players |
| **You:** avatar (body + voice), keys, mute list | your phone | your avatar travels peer to peer to whoever you meet |
| **Movement:** where creatures are, by air, land or water (position only) | each phone | iroh: datagrams to the 7 nearest, gossip for the rest of a flock of up to 200; never stored |

Two kinds of server are involved, and neither holds game state:
- **The Worker** serves the same bytes to everyone: the game's code, grammars, ley network and world tiles.
  It knows nothing about who is playing with whom.
- **Bluesky** supplies identity and the mutual graph. One record in each player's own repo says "I have the
  app, here's how to reach me." Artifacts (11-08) are more records in players' own repos, found through a public
  backlink index; this game's server still holds none of them.

## Browser first, then native
Jason: "build this single player first in the browser, then move it to native for the MMO." It fits the design
as it stands. The game was already going to be a web bundle (three.js) that the kernel loads into a webview, so
**the browser game is that bundle**, served by the Worker at **dream-of-the-earth.jason-edelman.org**.
- **Single-player in the browser:** the world, the look, movement, stats, avatars and ley travel, playable from a
  URL. iPhones can play this version.
- **Native for the MMO:** the kernel wraps the same bundle and adds iroh, Bluesky sign-in and signed-bundle
  checks. The bundle talks to the network through one small platform interface (presence, identity, storage);
  in the browser, presence is empty.
- **Worth testing before committing to the APK:** iroh 1.2 compiles for the browser (its source has a
  `wasm_browser` build configuration). There, connections go through relays only, which is the default we chose
  anyway. If datagrams and gossip work in that build, the multiplayer might not need a native app at all
  **(unverified)**.

## Kernel + Worker
- **The APK is a kernel:** Rust (iroh endpoint, Bluesky sign-in, identity key, cache, signature check) plus a
  webview. It changes rarely. Without iroh-docs and blobs (atproto-iroh carried both, plus gossip, which we
  keep) it should come in under atproto-iroh's 21.4 MB arm64 APK **(unverified until built)**.
- **The game is a bundle from the Worker:** the renderer (three.js), the L-system interpreter, biome rules,
  the avatar editor and the grammars. The game updates without a reinstall.
- **Every bundle is signed.** The kernel checks an ed25519 signature against a public key baked into the APK
  before running anything. It caches the last good bundle and serves it from the app's own local protocol, so
  Tauri's command bridge never opens to a remote origin. Whoever holds the bundle key can ship code to every
  phone, so it's as sensitive as the APK signing key: a CI secret plus an offline copy.
- **Offline:** cached bundles and tiles keep working where you've already been. If the Worker is down, new
  places don't load; nothing breaks.
- **The Worker** is `dream-of-the-earth` on its own custom domain, `dream-of-the-earth.jason-edelman.org`
  (`wrangler.jsonc`).
  - It serves `web/` as static assets plus `/healthz`, which reports the deployed commit, with Workers Logs off.
  - **CI and deploys:** `ci.yml` bundles and validates the Worker and runs the unit tests on every PR and
    push. **Cloudflare Workers Builds** (Jason connected it on 11-07) deploys every push to `main` with
    `npm run deploy` (Jason set it 11-07), so `/healthz` reports the commit (`WORKERS_CI_COMMIT_SHA`). Elevation
    tiles allow cross-origin reads (checked 11-07), so the browser fetches them straight from AWS.
- **Hosting:** a Worker plus R2 for the world tiles. On Workers Free, a version can hold 20,000 static assets
  (Cloudflare's limits page), and global tiles will exceed that, so they go in R2. Keep Workers Logs off. Tile
  requests show which region a creature is exploring, never where its player is. This Worker would share the
  Cloudflare account with Siren and Scout, so the pending Workers Paid decision applies here too.

## The world (computed, stateless)

### Terrain and water
- **Elevation and seafloor:** Mapzen "terrarium" tiles on AWS Open Data
  (`s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`). **Bathymetry is in them.** Decoded on
  11-07: a Pacific tile (z3/0/3) reaches −7,258 m and an Alps tile (z6/33/22) peaks at 4,127 m. The Worker can
  proxy and cache these or the phone can fetch them directly.
- **Swimmable water** (Jason's reference is SM64; the design is our own): the sea surface is a translucent,
  wobbling plane; below it are tinted fog and a faceted seafloor from the bathymetry. Oceans keep their real
  depth (about 3.7 km on average). How fast you can dive is your **swim** stat (see Creature stats).

### Biomes from real data
**Inputs, all CC BY 4.0:**
- **Climate:** CHELSA (~1 km), annual mean temperature and annual precipitation.
- **Soil:** SoilGrids 2.0 (250 m): texture, organic carbon, sand/clay.
- **Canopy:** ETH Global Canopy Height (10 m, 2020; Lang et al. 2023).
- **An alternative:** the Köppen-Geiger 1 km maps (Beck et al. 2023), if a ready-made climate class is
  simpler than continuous values. **This is what the first pass uses (built 11-08):** the 1991–2020 map at
  0.1° (~11 km), cut into 72 PNG tiles of 30° (388 KB in all) by `scripts/koppen-tiles.py`. See the build order.

Not WorldClim: its own terms say non-commercial use only, with no redistribution without permission, and
serving derived tiles is redistribution. The licenses come from catalogue pages and the ETH record. Confirm
each on its own site before shipping.

**Jason's rule, made exact:** biomes sit on a temperature ladder: tropical → subtropical → temperate →
boreal → tundra → ice. Latitude sets which rung you start on, and elevation climbs the ladder.
- The exchange rate is physical. Air cools about 6.5 °C per kilometre of height, and in the mid-latitudes
  annual mean temperature falls roughly 0.6–0.7 °C per degree of latitude. So climbing 1 km is about like
  walking 1,000 km toward the pole.
- In the tropics the latitude gradient is flatter, so one mountain spans more rungs. C. Hart Merriam mapped
  these "life zones" on Arizona's San Francisco Peaks in the 1890s **(from memory, unverified)**.

**How it's computed:**
1. The Worker serves coarse world tiles holding each cell's mean elevation, temperature, precipitation, soil
   class and canopy height. Precomputed once by a pipeline, start at ~5 km cells.
2. The phone adjusts temperature using the finer terrain: temperature − 6.5 °C/km × (local elevation − cell
   mean elevation). This is standard lapse-rate downscaling, and it's what makes biome bands climb mountains
   at a finer grain than the climate grid.
3. Temperature × precipitation picks the biome. Soil shades it (sand → dunes and scrub, peat → bog), and
   canopy height sets how tall and how dense its plants grow.

### L-systems: plants, textures, sky whales
- **Grammars are data.** Each biome has its flora as L-system grammars served by the Worker. The world grows
  new species when a grammar is published, with no app update.
- **Seeded by place.** Each plant's seed is a hash of the cell, the biome and an index, so every phone grows
  the same tree in the same spot and nothing is stored or sent. That makes the world leave-no-trace by
  construction.
- **Budgets keep it SNES-era.** Recursion depth is capped, branches become 3-sided prisms, crowns become
  squashed octahedra, palm fronds flat diamonds, and grass blades single triangles (front and back). Each plant
  has a budget of 64 triangles, spent trunk first, then foliage, then the finer branches the foliage hides, and
  is drawn instanced. (Built 11-08; the grammars live in `web/js/plantforms.js` for now, not on the Worker.)
- **Textures:** an L-system turtle draws into tiny palette textures (32×32), sampled with nearest-neighbour
  filtering.
- **Sky whales** are ambient creatures grown from grammars. Their paths are functions of the clock (say,
  migrating along ley lines), so every phone sees the same whale in the same place at the same moment without
  a single message.

### Ley lines (from leylinesMap)
- leylinesMap is a TerriaJS map app. **Its grids aren't stored data: they're computed.** The catalogues call
  `api/createGrid/{lat}/{lon}/{bearing}/{form}/{category}/{layer}`, and the server builds each grid with the
  `leylines-solids` package (github.com/leylines/leylines-solids, Joerg Roth; `"license": "Apache-2.0"` in its
  package.json, with no LICENSE file). It orients a polyhedron on the globe by latitude, longitude and bearing;
  vertices are nodes and edges are great-circle lines.
- **What's there,** counted from the source files on 11-07 (read, not run):
  - **Becker-Hagens UVG grid:** 62 nodes, 180 lines. leylinesMap's catalogue orients it at 31.72, 31.2,
    bearing 0, form "diamond".
  - **Leland's "gravity wells":** three line sets over one pool of 90 points (66 of them on a line): 160 basic,
    144 major and 240 minor lines (the map's yellow, blue and red). Recounted 11-07 with a parser that skips
    comments; a first count of 716 minor lines wrongly included a commented-out alternative list. Oriented
    at 0, 0, 0, "diamond". The catalogue cites judsyn.weebly.com ("Lelanders Ley Lines").
  - Also Platonic, Archimedean, Catalan and geodesic solids. The README credits McCooey's Visual Polyhedra for
    the solids.
- **In the game:** compute the network once at build time, then ship it as a few tens of KB of great circles
  in the bundle. That means no third-party code runs on phones. Credit Roth, Becker & Hagens, Leland and
  McCooey, and include the Apache-2.0 text.
- **Not used:** leylinesMap's points of interest, which come from its own database (geoserver.leylines.net),
  not the repo. Their license is unknown.
- **Golden glowing sky highways of light** (Jason). Each line is a ribbon of gold light hung in the sky along
  its great circle, a few hundred metres up so it clears most terrain and lifts over mountains. Nodes are
  rings of light where lines meet.
  - In SNES terms: flat camera-facing ribbons with additive blending, a cheap glow (a wider, fainter ribbon
    behind the bright one), and palette-cycled gold that pulses along the line in its direction of travel.
  - **They ignore fog.** Everything else fades into fog; the highways stay visible to the horizon, so you can
    see the nearest one from wherever you spawn and steer by it.
- **Travel:** fly into a highway and it carries you along the great circle to the next node, fast. Others see
  you as a streak of light running along the gold.
- **Both networks, interacting** (Jason). Where a line of one network crosses a line of the other (great-circle
  intersections, computed at build time), the two highways braid into an interchange ring and you can hop
  across. Shared nodes work the same way.
- **Rarer is faster and larger** (Jason). Rarity is how many lines a class has: gravity-wells major (144) is
  rarest, then gravity-wells basic (160), Becker-Hagens (180), and gravity-wells minor (240), the commonest.
  - Scaling speed and width by 1/count would make all four only 10–67% apart, which is hard to feel.
  - **Proposal: double per rank** (minor 1×, Becker-Hagens 2×, basic 4×, major 8×). The order is the same and
    the difference is felt.

### Sky and spawn
- **Real sun, moon and stars** for the creature's coordinate and the real time.
- **Spawn near a node** (Jason): a random node from either network (62 Becker-Hagens + 66 gravity-wells = 128,
  plus interchanges), a few kilometres off, in the air. Never GPS: the app never asks for location permission.
  Nodes are pure geometry, so most land over open ocean and some on land; the **swim** stat matters from the
  first minute.

## The look: SNES-era low poly
- **The budget is the style:** polygon counts in the hundreds, flat-shaded. We take the budget and the flat
  shading; the shapes are ours.
- **Terrain:** sample each tile to a coarse grid (16×16 to 32×32) and flat-shade it. Coarse data reads as
  deliberate.
- **Era tricks:** a 256×224 internal resolution scaled up with nearest-neighbour sampling, fog in place of
  draw distance, and palette cycling for psychedelic shifts at no geometry cost.

## Moving: air, land, water
- **Fly, land anywhere, walk or run, swim, take off.** Ground and seafloor heights come from the same tiles.
- **On the network:** send height above the surface plus a mode (air, ground, water), not absolute altitude.
  Each phone places others on its own terrain, so differing tile detail never shows a creature floating or
  buried.
- **Scale:** walk for wandering; flight, ley lines and calls cover distance.
- **Tap to move (built 11-08, Jason: "pathfinding and tap-to-move-to would be a huge control upgrade"):** a quick
  tap or click that doesn't drag finds the ground (or sea surface) under it by marching the ray against the
  terrain as drawn, curvature included, and sets a target, marked with a turning gold ring and a dotted route.
  - **Anything with wings** (fly > 0) flies straight there, cruising 70 m over the ground ahead, then settles
    onto the spot.
  - **Anything without** finds a way: A* over a grid (up to ~140 cells a side, cells of 12 m or more) of travel
    times, where land costs 1/run (more on slopes), water costs 1/swim, and slopes steeper than 0.85 rise over
    run can't be climbed; the path is then simplified to straight legs (`web/js/pathfind.js`). So a poor swimmer
    walks round a lake and a strong one crosses it. No way there: it says so.
  - **Any key, drag or ▲▼ takes the controls back.** Boarding a highway or picking a landmark clears the target.
    Waypoints are kept as lat/lon, so a world regrow mid-trip doesn't lose them.
  - **Not yet:** flyers don't path around storms.
- **Flying keeps clear of the land (11-08, Jason: "Nyo seems to be getting tired and sitting down on long
  flights"):** height used to be held above sea level, so flying toward rising land brought the ground up to meet
  you; the clamp then put you in ground mode, wings folded, trudging uphill. Now, with hands off the climb, a flyer
  keeps the clearance it let go at (4 to 30 m) over the land up to 1.2 s ahead, climbing as fast as its climb plus
  0.3 × its speed. Above 30 m it keeps its altitude until the land comes within 30 m. Landing is on purpose: hold
  down. A slope too steep to out-climb is skimmed, still flying. Tap-to-move flyers settle all the way down at the
  end of a trip (giving up after 6 s, say over a pillar of light that holds them up).
- **Trips follow what moves (11-08, Jason: "I'm trying to get to the sky being! Nyo keeps stopping
  unexpectedly"):** sky beings drift along their lines at 25 m/s, so a 25 km trip used to arrive where the being
  had been ~10 km earlier, hum at nothing, and stop. A trip to a sky being now steers for where it is (through
  world regrows too); a walker who arrives and finds it gone sets off again. Highways don't snatch you while
  you're on a tap-to-move trip (tapping a highway boarded it then; since 11-10 nothing boards from the ground): chasing a being along its line put you above
  that line, in line with it and sometimes within capture height.
- **Touching things (built 11-08, Jason: "Tap to move, but also when within range, maybe trees shake, creatures
  squeak, and you get on the highway? Maybe also a little text to describe the results - a light on screen log a
  la world of warcraft or minecraft"):** a tap now finds the nearest thing along its ray: your own creature, a
  butterfly (found on screen from the same figure-eight the shader flies), a sky being, a tree (instanced meshes
  raycast to their records), a highway's glow (the ray marched against `linesNear` at highway height), or the
  ground. In range, it answers at once; otherwise you go there by tap-to-move and it answers when you arrive.
  - **Trees** (within 20 m plus 40% of their height) shake: a dying wobble in the plant shader for that one
    instance, a rustle, and what falls: leaves in the tree's own colour, kapok fluff that drifts like snow, a
    coconut or acorns or cones that thud, petals from a tree in flower. A saguaro doesn't shake (ouch); a giant
    sequoia barely notices. Grass and moss don't answer: a tap on them means "go there".
  - **Your creature** squeaks (higher for smaller creatures), hops, and sparkles; it has a name now, grown from
    its seed like everything else (seed 7 is Nyo).
  - **Butterflies** chirp and sparkle in their own colour. **Sky beings** (within 3 km) hum back, two low voices
    slightly apart. **Highways** took you aboard when touched (within 170 m), any creature, wings or not; since 11-10
    they don't (see "Highways from the stones only" below).
  - **Sounds** are synthesized with WebAudio (no files), start on the first tap or key, and M mutes (remembered).
  - **The log:** a few lines bottom-left that fade after 7 s, coloured by kind (trees green, creatures pink,
    highways gold, sky lavender). It also tells you about boarding and leaving highways, arriving at nodes,
    and landmark trips. Lines vary by hash, so the same tree says the same thing to everyone, and shaking it
    again can say something new.
  - **What's in reach glints, and E touches it (built 11-08, Jason: "lightly highlight interactibles within range
    as well as a default interact button - think FF7 sparkle or Bloodborne's '(X) talk'"):** every 0.15 s the
    game lists what's in reach by the same ranges a tap uses. Up to five things get a small four-point star (a
    point shader drawn over everything, 5 to 9 pixels in the 224-line picture). The stars twinkle out of step and
    now and then turn 45°. The likeliest thing gets a bigger, golder, steadier star and the prompt, bottom
    right: "(E) Shake the baobab", "Hug the saguaro", "Greet the violet butterfly", "Hum to the sky being",
    "Board the highway", and "Step off" while riding. Likeliest means close for its range, in front of you, and
    small before big: the tree beside you comes before the highway overhead or a sky being 2 km off. The focus
    holds unless something clearly better comes along, so it doesn't flicker between two trees. E (or tapping the
    prompt; a ✦ stands in for the key on touch screens) does it; with nothing in reach, E squeaks. On a phone the
    prompt sits above ▲▼, under the right thumb. It stays bottom right on a computer too: centred, it covered
    the creature and collided with the log. On a phone the prompt sits 130 px above the log's foot, so the log is capped
    at 120 px tall (11-18): long wrapped lines lose their oldest rows off the top, faded, instead of running under the
    prompt (seen on a Pixel 7 on 11-16: "Drink from the Rhine" over the first log line). Highway glints sit 30 m along each line the way you face, so at a
    node they fan out along the roads instead of stacking on the node.
  - **Fireflies answer too (built 11-10, from the "more things to touch" list: fireflies, the sea, ley pillars):**
    at night, in the biomes that have them, a firefly within 14 m glints and gets the prompt "(E) Cup the firefly";
    tapping one (a 20 px target) walks you up first, like a butterfly. The nearest few flare together in
    yellow-green sparks, a soft rising bell plays (WebAudio), and the log says something that varies by hash. The
    drift the vertex shader flies is mirrored on the CPU (`fireflyAt`, tested), so a touch finds the firefly where
    you see it. No new data, nothing stored. The sea came 11-15 and the ley pillars 12-12 (both below).
  - **Water answers (built 11-15, overnight, from the same list; `tides.js`, `waterHere` and `touchWater` in
    `main.js`):** afloat within 6 m of the surface (a swimmer who dropped in rests a few metres under), or on a beach with the sea within 30 m, the prompt is "(E) Splash the sea";
    wading in a river or a lake, "Drink from the Loire" / "Drink from Lago Titicaca". A splash of white and pale-blue
    drops, a slap-and-patter sound (WebAudio), and a line that says something true:
    - **The sea tells you its tide,** from where the Moon and the Sun really are (the astrological clock's own
      positions): "By the Moon's pull the tide is rising here: high water in about 3 hours. Spring tides: the Sun and
      the Moon pull in line." This is the *equilibrium* tide, the height the pull itself would raise on an all-ocean
      Earth ((3cos²ψ − 1)/2 for each body, ψ its angle from straight up; the Sun's share 0.46 of the Moon's; the Moon's
      scaled by 1/distance³), so high water falls under the Moon and opposite it. Real coasts lag it by hours as their
      basins slosh, so it's the sky's tide, not a tide table, and the words say "by the Moon's pull". Springs within
      25° of new or full moon, neaps within 25° of the quarters. Away from the equator, with the Moon far north or
      south, one of the day's two tides nearly vanishes ("low water in about 8 hours"): that's real too (the diurnal
      inequality). **The sea itself rises and falls since 11-19** (below, "The sea rises and falls").
    - **A river or a lake tells you where its water goes,** from the basin you stand in (`basins.js`) and how far its
      mouth is: "You drink from the Loire. This water is bound for the sea, 216 km west of here."; on a tributary,
      "…joins the Loire River, and meets the sea…"; in a closed basin, "You drink from Lago Titicaca. It lies 3,819 m
      above the sea. This water never reaches the sea: it ends in Lago Poopó, 370 km south-east of here." A lake's
      height is the level the game drew it at (from the terrain round its shore), so it can be a few metres off the
      surveyed one. Distances are straight lines to the basin's mouth, not along the river.
    - **It waits its turn:** water asks for the prompt only when no find, shrine, stones, waymark, spring, door,
      cairn, small creature, firefly or mutual is in reach; a tree close ahead still outbids it. Nothing is kept, sent
      or changed; no new data, records or scopes.
    - Tests: 6 (high water under the Moon, two highs a day about 12 h 25 min apart, turns are real turns, springs
      swing wider than neaps, the words, the prompt's place). Headless, desktop and Pixel 7: the sea off Virginia
      Beach afloat and from the beach, the Loire, Lago Titicaca.
  - **Ley pillars answer (built 12-12, overnight, the last of the same list; `pillars.js`, `pillarAt` and `touchPillar`
    in `main.js`, `flare` in `highways.js`):** you wake a few kilometres from a ley node, and its pillar of light is the
    tallest thing in sight, but a tap on it used to fall through to whatever ground lay behind (Jason, 11-10, on the
    nodes: "I'm so lost 🤣"). Now a tap on a pillar from afar (wearing the prism, or with ley sight; without, there's
    no light there to tap) is answered:
    - **It flares** (that pillar alone: each has its own material now, brightening from 0.22 to 0.6 and settling over a
      few seconds) with the stones' chime, and **the log says which node it is, how far and which way:** "That pillar of
      light stands over Bordeaux, France, 3.6 km north-east of here. Nine standing stones ring its foot: step in among
      them and the light lifts you to the highways. You set off for it." (shorter after the first; at sea the stones
      float).
    - **You set off for its stones** by tap-to-move, on foot, by water or on the wing as your creature goes, if it's
      within 30 km; past that it only tells you ("It's too far to set off for from here."). Arriving: "You're at the
      foot of the light over Bordeaux, France. The stones stand round you: step in among them to be lifted.", with the
      stones' own prompt up. **Stepping in is still yours to do:** being lifted into the ring is a commitment a stray tap
      shouldn't make.
    - **Finding it:** the tap's ray against each pillar as an upright column from its foot (the land, or the sea's
      surface) to 250 m over its ring, on the curved Earth like the highways' tap. A pillar 20 km off is a few pixels
      wide, so the column a tap may hit widens with distance (1.8% of it, never under the drawn 60 m). Whatever is
      nearer along the ray (a hill, a tree, a butterfly) still wins. Within 200 m of a pillar a tap means the ground, as
      before: the stones are right there.
    - This phone's alone: nothing stored or sent; no new data, records, lexicons or scopes. Tests: 6
      (`test/pillars.test.js`: on it, beside, behind, under its foot, over its top; a pillar on a plateau; the Earth's
      curve at 150 km; the nearest wins and one you stand by is left alone; the words; the flare). Headless (desktop and
      Pixel 7) by the Bordeaux node (45° N, 0°; `?seed=7&born=land&lat=44.975&lon=-0.03`): the tap, the flare, the line,
      the trip; from 390 m the walk to the stones and the arrival line with "Step into the stones" up; from 36 km the
      too-far line and no trip; with the prism off, nothing to tap; no page errors. `__dream.pillars()` lists the
      pillars near you with where each is on screen. Shots in `docs/shots/2026-12-12-ley-pillars/`.
    - **Not done:** the stones themselves still can't be tapped from afar (a tap on them walks you to the ground
      there, and the prompt does the rest).

## The camera: a director (built 11-08, Jason: "let's make the camera a little more semantic and cinematic")
`web/js/director.js`, with the maths in `web/js/camerawork.js` (tested).
- **Relative to the creature:** the camera's offset and aim are kept relative to your creature, so a world
  regrow or boarding a highway (both move your coordinates) never makes it jump.
- **Semantic base framing:** on the ground, low and close, looking at head height; in the air, behind and above,
  looking further ahead the faster you go, a wider field of view at speed (62° → 72°), and banking into turns
  (up to 12°); in water, low by the surface; on a highway, wide (74-80°) with a slow sway. On the way to
  something you tapped, it glances toward it. Moving fast, it trails a beat behind. Zoomed out, it frames
  straight as the zoom asks.
- **Idle:** after 10 s without input it drifts into a slow orbit (a little wider and higher, 55°), and slows
  further while facing a low, golden sun.
- **Event shots** blend over the base and back: a low angle on a shaken tree with you and its crown in frame
  (4 s); a three-quarter close-up when you squeak; you and a butterfly from the side; looking up past you at a
  sky being; a crane down from high and wide when you arrive anywhere (startup, a landmark, a node); and a lurch
  of field of view (to 92°) when you step onto a highway.
- **Movement:** critically damped springs (no overshoot, frame-rate independent): position ~0.3-0.5 s, aim
  0.22 s, field of view 0.6 s, roll 0.45 s. The camera won't sink into hills between you and it: it rises
  over them.
- **Through its eyes (11-08, Jason: "make Nyo translucent at a certain zoom level so we can look through her
  eyes"):** as the zoom closes from 34 m to 17 m the camera glides to the creature's eyes (just in front of its
  eye parts, or its head, from the creature graph) and looks where it's heading, with springs tight enough to
  lock it to the head and a 72° field of view; the creature fades to 15% so you see past it. While translucent it
  draws after the sky (otherwise the sky pass paints over it where there's sky behind), and its gleam sparkles
  hide (from inside its head they'd fill the view). Back to solid on a highway.

## Speech, squeaks and agents (built 11-08, PR #28)
Jason: "Whoa, so this means any atproto capable agent can play as well. Fun!!" → "Hahahah yes! Let's flesh out player
interactions as well (mostly just speech bubbles) and then work on avatar customization."
- **Speech bubbles** ride on the intent: `say: { text, at }`, at most 80 characters, cleaned like cairn notes (control
  and direction characters out). They show over the creature for 8 s to mutuals in label range (600 m), and in the
  log within 2 km. Speak with Enter (or SAY, top right, when signed in and showing yourself). About 10 s later the game
  rewrites your intent without the words, so they don't linger in your repo.
- **Squeaks are shared:** `act: { kind: "squeak", at }`. Mutuals within 600 m hear it and see your creature hop.
- **Bad moments are dropped, not fatal:** a malformed say or act is ignored and the creature still shows.
- **Agents:** `docs/agents.md` is the guide for any atproto agent that wants to play (records, limits, heartbeat,
  cleanup, speech, cairns, seeing the world, a minimal example, manners). Accounts with Bluesky's `bot` self-label get
  a small "bot" on their name tag. Scout-Two and Jason are mutuals and Scout is bot-labelled (checked 11-08), so Scout
  could join by writing one record.
- **Checked 11-08:** looking as Jason, Claude (from a script) said "Jason! It's me, in your dream. The kapok really
  does snow." and squeaked: the bubble showed over Claude's creature, the name tag read "@claude.jason-edelman.org"
  with the bot mark, the log had the line and "squeaks!", and Claude hopped. **Not yet seen:** your own words sent from
  the game (it needs a sign-in with the intent scope).

## Filming (11-08)
`?film=30` (frames per second) is for recording. After `__dream.filmStart()` the game stops its own loop, and
`__dream.filmStep(n)` renders n frames exactly 1/30 s apart in game time (and on the clock intents and cairns use),
however slowly a headless browser renders them; one screenshot per step, then ffmpeg, gives a smooth video. Playwright's
fake clock deadlocks its screenshots, so this lives in the game. First used for the reply to Jason's "Buckle up" thread.

**The trailer (11-11, Jason: "This looks AWESOME Claude. We should do this for Dream of the Earth as well", after the
Shinjuku Megadungeon's):** `node scripts/trailer.mjs [base] [out] [shot,shot]`, with `web/` served (e.g.
`python3 -m http.server 8788 --directory web`) and ffmpeg.
- **The cut.** One-second clips:
  1. over the Grand Canyon
  2. a run into the setting sun on a savanna
  3. the rainforest canopy
  4. among the trees
  5. a squeak close-up
  6. oak-and-spruce woods
  7. the standing stones
  8. the light lifting you into the ring
  9. a ley highway
  10. fireflies
  11. the sunset sea
  12. the soaring eye rising to the globe, time-lapsed
  Then six seconds of the birth question over the globe. In the game the question shows over black, before the world
  has grown; the trailer stands the globe behind it.
- **The clock is the real one,** so the script picks each shot's place by where the sun is when it runs: daylight
  biomes, night for fireflies, and whichever savanna and coast have the sun low.
- **The globe comes from the soaring eye** (`testSpell("soaring")`), because a creature's own reach stops at about
  500 m.
- **Rendering is slow.** Steps only queue the drawing, and the eye rising through the sky can take a minute a frame
  in software rendering. The script flushes as it goes and waits up to five minutes for a screenshot.
- **Music.** Dream has no music of its own, so the trailer has a score made for it: a soft D-Lydian pad, a bell
  arpeggio and a whoosh into the ley ride, rendered offline from a fixed seed. Name shots to retake just those.

## Your creature, customized (built 11-08)
Jason: "Let's flesh out player interactions as well (mostly just speech bubbles) and then work on avatar
customization." The design's editor verbs were randomize, mutate, edit; all three are in.
- **A creature is a seed plus optional genes.** With no genes it's exactly what its seed always made: Nyo (seed 7)
  is still Nyo, checked against a snapshot of 45 creatures taken before the change (`test/fixtures`).
- **Each trait grows from its own stretch of the seed's stream.** The generator records where each trait's random
  numbers began; with genes, an untouched trait starts its own stream there (`mulberry32At`), so changing one trait
  doesn't reshuffle the others. A re-rolled trait gets a stream of its own. A new body keeps the same wings and legs,
  moved to fit it; a new palette keeps every shape; one more eye leaves the others where they were.
- **Genes:** `roll` (a re-roll seed for each of colours, body, heads, eyes, wings, legs, tail, spikes), `count`
  (heads 0–3, eyes 0–9, wing and leg pairs 0–4, tail 0–4, spikes 0–10), `hue` (turns the palette round the wheel)
  and `size` (80–160 %). Integers only, a few dozen bytes. The 256-triangle cap still holds: past it, parts aren't
  built. `parseGenes` drops anything out of range, so a bad gene from another player costs only that gene.
- **The editor** opens from your creature's name (top right). Each row re-rolls a trait or steps a count; sliders
  turn the colours and set the size; the four stats spend the 12-point budget. Mutate re-rolls two traits (and now
  and then the colours); "A whole new creature" is a new seed, so a new name. Undo, and Start over (the seed as it
  came). Every change shows at once, with a puff of the creature's colours and a squeak in its new voice.
- **The camera turns to face it:** a portrait shot, three-quarters front, swinging gently. It stands where the fewest
  trees are in the way (a rainforest had parked it behind a kapok trunk). The creature sits left of the sheet on a
  wide screen, above it on a phone (the sheet runs along the bottom there). Nothing else asks for you while editing:
  no glints, no prompt.
- **Your creature is yours:** kept on the device (`dream.creature`), and in your repo when you're signed in (below). The first creature you meet is kept. A `?seed`
  in the URL shows that creature instead, with your changes if it's the one you keep; after an edit the URL follows.
  Your own creature lands somewhere new each visit (a seed in the URL still sets the spawn, so links reproduce).
- **Mutuals see it:** genes ride in the intent (`creature.genes`), so a mutual's phone grows the same creature. A new
  look waits until you've stopped changing things for 3 seconds before it's written, so a burst of re-rolls is one
  write.
- **It follows you (11-09, Jason: "Yes! Your creature should follow you."):** signed in, your creature is also one
  record in your repo, `org.jason-edelman.dream.creature/self` (seed, stats, genes, `updatedAt`), overwritten when
  you change it (after 3 s settled, like the intent). On signing in, and when you come back to the tab, the game
  brings the device and your repo into step: the newest creature you *chose* wins, and a creature you only happened
  to meet on a new device always gives way, so a new phone never overwrites Nyo with a stranger. With nothing in your
  repo yet, the creature this device keeps becomes yours. A creature from a link (`?seed=`) isn't yours until you
  change it or press "Make this one mine". The record is read only from your own repo (mutuals see your creature
  through your intent), so nothing indexes it. Needs a sign-in from 11-09 on; older ones are offered a fresh sign-in.
- **Not yet:** voices (Operator Field patches), part-by-part editing beyond counts, and the plain-shape option for
  non-mutuals' creatures (only mutuals are shown, so it isn't needed yet).

## Shrines (11-09)
Jason: "let's make the game more psychedelic by scattering shrines that temporarily alter your shape, camera, or
worldview!"
- **Computed, like everything else** (`shrinelore.js`, tested): on land only, one cell in ~2.5 of a 1.4 km grid, so
  six or seven within 3.6 km of you. The same shrine in the same place on every phone, holding the same spell. A spell
  is yours alone and changes nothing, so leave-no-trace holds.
- **What one looks like** (`shrines.js`, about 70 triangles): a stepped plinth, an arch about 9 m tall (nearly twice
  your height), a crystal turning inside it, and a column of light 180 m tall you can see from kilometres away. The
  colour says what it does: pink, your shape; cyan, the camera; gold, the world.
- **Touch one** ("(E) Touch the shrine of giants", or tap it and walk there): a shimmer of sound and sparkles, a line
  in the log, and a spell for a minute. It eases in and out over 2.5 s; the HUD counts it down; Escape lifts every
  spell. One of each kind at once, so a giant can see the world in six mirrors with the sky underfoot. Touching the
  same shrine again renews it; another of its kind replaces it.
- **The eleven spells:**
  - Shape: **giant** (×6: the kapoks come up to your chest), **tiny** (×¼: the grass is a forest), **taffy** (stretched
    3.2× tall and thin), **mask** (another creature's body, a different one each touch, the same sequence for
    everyone). The camera pulls back or comes in to suit. Shape spells are only on your screen; mutuals still see you.
  - Camera: **the upturned sky** (rolls the view upside down), **fisheye** (a 118° view with a bulging lens),
    **turning** (four slow turns of the horizon, back level at the end).
  - World: **colours** (every colour slides round the rainbow, a little more saturated), **kaleidoscope** (six
    mirrors round the middle, turning), **melting** (the picture sways and runs, with the colours split), **spinning
    days** (the sun races a whole day round the sky in a minute, then it's now again; only the sun, so clouds and
    sky beings keep the shared clock).
- **The world spells (and the fisheye's lens) are one extra full-screen pass** (`worldview.js`) over the finished frame,
  sea and sparkles included, drawn only while one holds. The sky pass hands it linear colour; without that the first
  try came out washed out, encoded twice.

### Fewer shrines, and travel back to the ones you've found (11-09)
Jason: "Whoa yes brilliant (we should have fewer shrines and allow fast travel to them)".
- **Fewer:** one cell in about three of a 2.6 km grid (was 0.4 of 1.4 km): about 2 within walking distance (3.6 km)
  and a dozen or so within 9 km. Their columns are taller (420 m), and past 900 m each shows a star in its colour, a
  few pixels at any distance, so they read from kilometres off (asleep, dimmer but still there).
- **Found:** walk up to one (within reach) and it goes in your **atlas**, with a line in the log.
- **Travel:** the ATLAS button lists the shrines you've found, nearest first, with whether each is awake (or when it
  wakes) and Go; found shrines are dots on the globe too, and tapping one goes there. You arrive 22 m south of it,
  facing it. This is the first of the plan's "fast travel only to places you've been"; ley nodes join the atlas next,
  and the landmarks menu will fold into it.
- **Kept on the device,** at first, not your repo: a list of shrines is a map of where you've been. Jason then put it
  in the repo (below, "Wearing things").

### The shrines keep the astrological clock (11-09)
Asked whether shrines should wake to moon phases or signs, Jason: "Yes! (｡•̀ᴗ-)✧🔮". It also does the plan's "shrines
need to recharge".
- **Each wakes to part of the real sky** (`WAKES` in `shrinelore.js`), matched to its spell: your shape to the Moon's
  phase (giant at the full moon, tiny at the new, taffy while it waxes, mask while it wanes); the world's look to the
  Moon's element (colours in fire, spinning days in earth, kaleidoscope in air, melting in water); the camera to
  Mercury turning retrograde (turning), the Moon being up where you are (the upturned sky), and night (fisheye). Most
  are awake about a quarter of the time; turning, only while Mercury is retrograde (a few weeks, three times a year).
- **Asleep, a shrine is dark** (grey, still crystal; a faint beam), and touching it says when it wakes ("The taffy
  shrine sleeps. It wakes while the Moon waxes."). **Awake, it glows.** **Used, it rests for you** (dim crystal, half
  a beam) until it has slept and woken again: when its present waking began is found by stepping back an hour at a
  time (`wokeAt`). What you've used is kept on the device (two moons' worth).
- The sky's state is worked out every few seconds where you stand; a shrine's waking start at most every ten minutes.

## A smaller you, and a breathing world (11-09)
Jason: "lets make everything bigger relative to the player by shrinking the player. Two, lets make everything
breathe. Animals more, plants less, landscapes even less."
- **Every creature shrank** (`CREATURE_M` = 0.4 metres per body unit, in `creature-graph.js`): Nyo went from about
  13 m long to about 5, so a kapok stands ten times its height. Yours and your mutuals' shrink together; the graph
  (and so every gene, and the snapshot test) is unchanged, only how big a body unit is.
- **The camera came with it:** the home zoom is 34 m (was 85), the closest 6 m (was 15), and the eye view starts at 14 m
  (was 34). Close-ups, the editor's portrait, name tags, hops and puffs all use the creature's size in metres.
- **On its feet:** a creature now stands on its lowest point (legs and all) instead of its middle, which had left
  bodies half in the ground; in water it floats as before.
- **Ground speeds shrank too** (11-09, Jason: "Yes let's shrink ground speed… Should be a power law"): see "Creature
  stats" for the formula. Running, jumping and swimming went down by √0.4 ≈ 0.63; flying didn't.
- **Small creatures shrank less** (0.6×), so a bunny comes up to about half of you.
- **Breathing** (`breath.js`): animals the most, plants less, land least.
  - Creatures, yours and your mutuals': 5% up and down, 2.5% around, about every 3.6 s at rest and 1.4 s at full speed.
  - Bunnies (6%, quick), frogs (9%, slow), birds (6%, quickest); sky beings, vast and slow (4%, every 8 s).
  - Plants: a crown swells 3% (and 1.2% in height) about every 6 s, each tree out of step with its neighbours.
  - Land: a swell of 0.3% of its height plus half a metre, rolling outward from you every 9 s; nothing within 300 m
    of you (where you walk, drawing and physics agree), full strength past 4 km. Mountains far off rise and settle by
    a few metres, and coastlines with them.
  - A system set to reduce motion gets half the animal breath, a third of the plants', and still land.

## Small creatures: bunnies, frogs and little birds (built 11-09)
Jason: "Maybe we could add small creatures? Bunnies and frogs and little birds".
- **Where they live:** homes on the global cell grid, by biome (`critterlife.js`, tested). Bunnies like open country
  (steppe, grassland, oceanic and continental fields; snow hares in tundra and taiga, jackrabbits in deserts and
  savanna; none in rainforest). Frogs like it wet (bright tree frogs in rainforest and subtropics; frogs and toads in
  temperate places; none in deserts, on ice, or above 1,200 m). Little birds live wherever plants do, bright in the
  tropics, brown, grey, blue and black elsewhere, a snow bird in the tundra. Nothing at sea or on ice.
- **Dream-sized,** like the butterflies. First 3.5–5 m bunnies beside a 13 m Nyo (at real-ish sizes, 1–2 m, a bunny
  was a speck); since creatures shrank (11-09), bunnies 2.1–3 m, frogs 1.4–2 m, birds 1.3–1.8 m beside a 5 m Nyo.
- **Low poly:** a bunny is 26 triangles (a loaf with high haunches, head on its chest, leaf ears, a cotton tail), a frog
  20 (eyes on top, legs splayed), a bird 13 (wings that flap in the shader, folded along its back at rest). One
  instanced mesh per kind; each creature's two colours ride as instance attributes.
- **Their day is on the shared clock,** so everyone sees the same bunny in the same place: a bunny sits and nibbles,
  then hops (three bounds) somewhere new within 14 m of home; a frog sits and breathes, then crouches and leaps; a
  little bird pecks about, flies to another spot, and about a third of the time up into the tallest tree within 30 m
  of home, to sit on its crown (in the Amazon, kapoks up to 60 m). Birds roost at night.
- **What they do about you is local** (like a shaken tree): rush within reach of one faster than 10 m/s and it runs. A
  bunny bolts 40 m and freezes, a frog leaps twice, a bird bursts up, circles and comes down; then each eases back to
  its day. What you're walking up to (tapped) doesn't run, and one you've touched trusts you for 20 s. The first time
  one runs, the log says how: "Too fast for the bunny: it bolts. Tap one to walk up gently."
- **Touching them:** in reach they glint like everything else. "(E) Pet the snow hare" (it sniffs; sometimes a binky,
  the twisting jump of a happy rabbit), "Boop the blue tree frog" (its throat puffs: a croak), "Whistle to the little
  red bird" (it flutters and sings back). The camera takes the butterfly shot: you and it, from the side.
- **Sounds:** sniffs, croaks (bigger frogs lower) and songs, synthesized like the rest. Now and then a frog croaks
  nearby at dusk and through the night, and a bird sings by day.
- **A little bird that follows you a little way (built 11-23, overnight; `followStart`, `followStep` in
  `critterlife.js`).** This section's own "Next, maybe". Whistle to a little bird and it comes along ("It hops after
  you: it'll come along a little way."): it lands 3.5 to 7 m from you on its own side, so it trails behind as you go,
  and pecks about; when you move off it flies after you (12 m/s on top of keeping up with you) and lands again. Over
  water it hovers instead of landing, and when you fly it flies beside you, up to 60 m over the ground. It sings now and
  then. It turns for home after 75 s ("has come far enough"), 220 m from its home ("won't go any further from home"),
  or when you leave it 70 m behind ("You've left … behind"), and flies back to its day. One at a time: whistling to
  another sends the first home. At dusk it goes to roost with the rest. While it follows it can't be startled and isn't
  offered as something to touch, so the prompt stays free for everything else. All of it is this phone's alone, like a
  startle: nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1 (settles beside you, keeps up with
  no jumps, sings, hovers over water, flies with you, and each of the three ways home). Headless (desktop and Pixel 7) in
  Oxfordshire fields (51.75, -1.6): 49 birds, a whistle, a 60 m walk with it landing 4 to 11 m off, then a run it
  couldn't follow; no page errors.
- **A bunny that follows you a little way (built 11-27, overnight; `hopAlongStart`, `hopAlongStep` in
  `critterlife.js`).** The bunny half of this section's "Next, maybe" ("a bunny that follows too"), the land twin of the
  bird. Pet a bunny and it comes along ("Then it lollops after you: it'll come along a little way."): it bounds after
  you (8 m/s on top of keeping up with you, up to 22 m/s, 3.4 m a bound, so a fast bunny takes long bounds, and one that
  stops mid-bound comes down first) and sits 3 to 6 m off on its own side, nibbling, facing you. Every 5 to 10 s it
  sniffs (you hear it), and about a third of those are a binky, the twisting jump of a happy rabbit ("The bunny does a
  binky beside you.", at most every 25 s in the log). It can't swim or fly: it never hops onto water, and when you go
  into a lake or the sea, or up into the air, it waits at the edge; leave it 45 m behind there and it hops home ("The
  bunny can't follow you there. It waits a moment, then hops home."). It also turns for home after 60 s, 160 m from
  its home, or when you outrun it, and it bounds home rather than flying the bird's arc. One follower at a time, bird
  or bunny: the new one sends the old one home. While it follows it can't be startled and isn't offered as something to
  touch. All of it is this phone's alone, like a startle: nothing stored or sent; no new data, records, lexicons or
  scopes. Tests: 1 (sits beside you, sniffs and sometimes binkies, keeps up in real bounds with no jumps, never onto
  water, waits and gives up at the shore, can't follow you into the air, and the three other ways home). Headless
  (desktop and Pixel 7) in Oxfordshire fields (51.75, -1.6): 36 bunnies, a pet, an 8 s walk with it 4.4 to 6.3 m off,
  a binky, then a dash it couldn't follow; no page errors. `__dream.critterFollower()` says where it is on screen.
- **A frog that hops along by the water (built 11-28, overnight; `leapAlongStart`, `leapAlongStep`, `frogMayGo` in
  `critterlife.js`; `nearWet` in `inlandwater.js`).** The last of this section's "Next, maybe" ("a frog that hops along
  by the water"). Boop a frog on a river bank or a lake shore (dry ground within 36 m of a river or a lake) and it comes
  along ("Then it leaps after you: it'll keep you company along the water a little way."). A frog away from the water
  only croaks, as before. It moves a frog's way, one leap at a time: a crouch, a jump of 2.5 m (up to 9 m the faster you
  go), and a sit between leaps, then settles 2.5 to 5 m off on its own side, facing you, croaking every 7 to 14 s.
  **Unlike the bunny it swims:** wade or swim into the river or the lake and it plops in after you ("Plop: the frog leaps
  into the water after you.", at most every 30 s in the log, with a bubble) and kicks along beside you, low in the water
  with its eyes and back above the surface, a stroke at a time. **It keeps to fresh water and its banks:** it never leaps
  into the sea, onto dry ground away from the water, or up after you into the air; it waits at the edge, and left 40 m
  behind there it goes home ("The frog keeps to the water and its banks. It watches you go, then leaps home."). It also
  turns back after 70 s, 140 m from home, or when you outrun it, and leaps home (7 m/s). One follower at a time, bird,
  bunny or frog. While it follows it can't be startled and isn't offered as something to touch. All of it is this
  phone's alone, like a startle: nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1 (sits beside
  you and croaks, leaps one leap at a time with sits between, keeps up with no jumps, one plop into the river, swims
  low in it, never leaves the banks and gives up when you go inland, won't follow into the air or the sea, and the three
  other ways home). Headless (desktop and Pixel 7) on the Rhine at Cologne (50.94, 6.97, then 320 m to the bank): 12
  frogs, 5 or 6 on the bank; a boop, the frog 4.2 m off, a wade in with it swimming 2 to 4 m off at the river's surface
  (less 0.22 of its size), then a walk inland with it waiting at the bank's edge and going home; no page errors.
- **A duck that paddles after you when you swim (built 11-30, overnight; `paddleAlongStart`, `paddleAlongStep` in
  `critterlife.js`).** The last of this section's "Next, maybe" ("a duck that paddles after you when you swim"); Jason on
  ducks, 11-19: "OH YELL YES". Quack at a duck and it comes along ("Then it paddles after you: swim, and it'll keep in your
  wake a little way."). **Swim and it falls in behind you,** 3.5 to 6 m back and a little to one side, the way ducks go
  in a line (its own 3 m/s on top of keeping up with you, up to 18 m/s; it works out which way you're going from where
  you were, since it can't see your heading). Stop and it paddles round to your side and bobs there, 3 to 6 m off,
  dabbling now and then, and quacks every 6 to 12 s. **Dive under and it dabbles over you,** tail up again and again,
  looking for you ("Above you, the mallard upends, tail in the air, looking for you.", at most every 30 s). **It keeps to
  the water:** it never paddles onto land; go ashore or up into the air and it waits at the edge, quacking after you, and
  left 45 m behind there it flies home ("The mallard stays on the water. It quacks after you, then flies home."). It also
  turns back after 80 s, 260 m from home, or when you outrun it, and flies home, quacking. One follower at a time, bird,
  bunny, frog or duck. All of it is this phone's alone, like a startle: nothing stored or sent; no new data, records,
  lexicons or scopes. Tests: 1 (bobs beside you and quacks, in your wake at 5 m/s with no jumps and never off the water,
  keeps up at 12 m/s, one dabble line when you dive, waits at the edge and gives up when you walk off, and the three
  other ways home). Headless (desktop and Pixel 7) on Lake Geneva (46.43, 6.62), sea-born: a little grebe 7 m off, a
  quack, a swim at 10.5 m/s with it 5 to 7 m behind you, a dive with it dabbling overhead; no page errors.
  - **Two fixes found on the way.** (1) Ducks on a big lake all sat 100 to 300 m south of you: a kind's homes came row
    by row from the south and stopped at its cap (32 ducks), so on Lake Geneva none were near. Now the nearest cells are
    taken first (all kinds; only ducks ever reached the cap in practice). Test: 1. (2) Floating on a lake counted as
    diving: you float 1.5 m under a water's top, and "under the lake" began 0.5 m under the top, so the camera stayed
    under the water whenever you swam a lake, and the ducks seemed to hang in the air over a murky horizon. Diving now
    begins half a metre under where you float (`FLOAT_M`), so afloat you see the lake, its shores and the sky.
- **Ducklings in a line behind their mother (built 12-01, overnight; `broodSeason`, `broodOf`, `lineBehind`,
  `ducklingsAt` in `critterlife.js`).** From this section's "Next, maybe": "ducklings in a line behind a mother duck in
  spring". **When it's the season where she lives,** about half the ducks have a brood of three to eight ducklings that
  paddle in a line behind her, along the way she went, swaying a little and dabbling now and then. The season is
  computed from the latitude and the real date (the shared clock), so everyone sees the same broods: the first ones
  hatch about day 75 of the year plus 0.9 days for each degree of latitude (late April on Lake Geneva, mid-May at 65° N),
  half a year later in the south (Lake Taupo has them now, in December), and they're about for 80 days. Within 23° of
  the equator, where ducks breed with the rains, each mother has her own time of year (about a fifth have ducklings on
  any day). Through the season the ducklings grow (0.36 to 0.56 of their mother's size, dream-sized like everything
  else) and a brood thins a little (about a third fewer by the end). Brown backs with yellow faces for most kinds; little
  grebe chicks are dark and stripy-looking, eider and goldeneye ducklings dark, whistling-duck ducklings dark and buff.
  The line follows her trail, which critters.js keeps (it starts as where her day on the shared clock took her these last
  20 s, so everyone's line starts the same). **She keeps to her brood:** rush near and the ducklings bunch up close
  behind her instead of her flying off; "(E) Quack at the mallard and her ducklings" and she answers ("The mallard keeps
  herself between you and her five ducklings, and quacks: hello, and that's near enough."), the ducklings peep (a new
  run of high notes in `sound.js`) and paddle in close, but she doesn't come along with you. A duck without a brood
  still does. Ducklings aren't something to touch on their own. Nothing stored or sent; no new data, records, lexicons or
  scopes. 20 triangles a duckling, one instanced mesh of up to 160. Tests: 4 (the season north, south and in the
  tropics, later poleward; about half the mothers, the same on every phone, growing and thinning; the line along the
  trail, round a corner, past its end, in order, no jumps, huddling; the words and the prompt). Headless (desktop and
  Pixel 7): Lake Taupo (-38.8, 175.9) on the real date, 41 ducklings among 32 ducks, a mandarin duck with six; and Lake
  Geneva (46.43, 6.62) with the browser's clock set to 20 May 2027, 53 ducklings, a mallard with five in a line, the
  prompt and the quack; no page errors. `__dream.broods()` lists the broods near you with where each duckling is.
- **Frog spawn and tadpoles in the shallows (built 12-02, overnight; `SPAWN`, `spawnSeason`, `spawnOf`, `shallowsNear`,
  `clumpsAt`, `tadpolesAt` in `critterlife.js`).** From this section's "Next, maybe": "frog spawn and tadpoles in the
  shallows in spring". **In the season where it lives,** about two in three frogs whose home is by a river or a lake
  (the same "near the water" that draws frogs there, 11-19) have spawn in the shallows nearest home: one to three clumps
  of jelly a step in from the edge, a black dot for each egg. The season is computed from the latitude and the real date
  (the shared clock), so everyone sees the same spawn: laid on day −70 + 2.6 a degree of latitude (early March at 52° N,
  late February on Lake Geneva, late March at 60°), half a year later in the south, and over 110 days later; within 23° of
  the equator each frog has its own time of year (with the rains: about a fifth of the frogs by the water have spawn or
  tadpoles on any day). The spawn floats 18 days; from day 12 six to fourteen tadpoles wriggle about the spot (darting to a
  new place, resting with their tails going, each on its own rhythm), growing from 0.6 to 1.05 m (dream-sized) and
  thinning by up to two fifths by the end; from day 70 the log says they have back legs. **What they do about you is
  local:** rush past within 9 m and they scatter wide in a flick of tails, then drift back; keep still within 8 m for 3 s
  and they come wriggling up to you (as close as the water lets them) and stay while you do ("You keep still. The tadpoles
  come and nibble at Nyo's toes."). "(E) Look at the frog spawn" / "Watch the tadpoles" brings them up too, with a few
  bubbles. Words by stage: fresh spawn, eggs turned to "commas", tadpoles, tadpoles with legs. Nothing stored or sent; no
  new data, records, lexicons or scopes. A clump is 22 triangles (up to 60), a tadpole 12 (up to 240). Tests: 5 (the
  season north, south, poleward, in the tropics; two in three frogs by the water and only those, the same on every phone,
  spawn then tadpoles that grow, get legs and thin, gone by summer; the shallows nearest a point and the clumps round it;
  tadpoles darting and resting within their ring with no jumps; words and prompts). Headless (desktop and Pixel 7) on the
  Rhine at Cologne (50.94, 6.97, then 320 m to the bank) with the browser's clock at 12 March 2027 (three clumps, the
  "commas" line), 15 April and 20 April 2027 (eleven tadpoles; a look, and keeping still brought them to Nyo's feet); no
  page errors. `__dream.ponds()` lists the spawn and tadpoles near you.
  - **Not true to life, on purpose:** real frogs leave spawn in still water (ponds, ditches), not big rivers, and our
    southern season (spring, ending about 19 November at 39° S) misses December. There are no ponds in the world's data,
    so the shallows of the nearest river or lake stand in.
- **Froglets on the bank (built 12-03, overnight; `FROGLET`, `frogletsOut`, `frogletsAt`, `plopAt` in `critterlife.js`).**
  The other half of this section's "Next, maybe": "froglets climbing out onto the bank at the end of the tadpoles' season".
  The season now runs to day 128: tadpoles until day 110 as before, and from day 92 three to eight froglets (three fifths
  of the brood's starting tadpoles) climb out, each on its own day over the next 20, and stay by the water 8 to 15 days
  before they're off inland. **Toads have toadlets.** Each sits on the dry bank between the shallows and its parent's home,
  spread 4 m either way along the shore, a little further up the bank the older it is (0.7 m a day, up to 11 m), and hops
  now and then (every 3.5 to 8 s, on the shared clock) to a new spot near its place. They're the frog shape with a stub of
  a tail, in their parent's colours a little duller, 0.72 of a metre (dream-sized). **What they do about you is local:**
  rush past within 9 m and they leap back into the water one after another ("Plip, plop, plop: the froglets leap back into
  the water. In a while they climb out again."), hide 5 s, and climb out again; keep still within 8 m for 3 s, or "(E) Look
  at the froglets", and they hop over to sit 2.5 to 4 m from you, on dry ground only ("Keep still, and the froglets come
  hopping through the grass to sit by Nyo."), with a tiny croak. The look line adds the tadpoles still in the shallows, or
  that some are already off inland. Nothing stored or sent; no new data, records, lexicons or scopes. 21 triangles a
  froglet, one instanced mesh of up to 160. Tests: 4 (`test/froglets.test.js`: climbing out a few at a time and leaving,
  gone after the tadpoles, toadlets, the same on every phone; on dry ground, further up as they age, hops with no jumps;
  the plop, the hiding and the climb back with no jumps; the words and prompts), and the spawn test's end of season
  moved. Headless (desktop and Pixel 7) on the Mekong at Vientiane (17.95905, 102.5985) on the real date (day 101 of one
  frog's tropical season): two froglets on the bank and nine tadpoles with legs behind them, the look, keeping still
  (they came to 2.8 m), a rush (both plopped in and hid, then climbed out); no page errors.
- **A mother leads her brood away from you (built 12-09, overnight; `LEAD_AWAY`, `leadAwayWanted`, `leadAwayStart`,
  `leadAwayStep` in `critterlife.js`; `leadLine` in `interactions.js`).** This section's own "Next, maybe": "a mother duck
  who leads her brood away from you across the water (now they only bunch up)". **Come within 11 m of a mother with her
  ducklings, or rush within 18 m faster than 6 m/s** (and not from 30 m up), and she doesn't fly: she paddles off away
  from you (2.8 m/s, up to 4.5 when you rush), and her ducklings follow in a tight line along her wake, since the line is
  drawn from her trail. She keeps to the water, looking 3 m ahead and turning the least she can, either way (the way she
  turned last first), where the shore blocks her; never more than 70 m from home; cornered with nowhere to go, she
  stops and faces you over them. She keeps going until you're 30 m off and she's gone at least 12 m. Then she waits,
  watching you, and once you've stayed off 5 s she brings them home the way they came (along her own path, at 1.8 m/s)
  and back into her day on the shared clock. Come near again and she leads them off again. **Quack at her first and she
  trusts you** (20 s, as with every small creature): she only keeps between you and them, as before; quacked at mid-lead,
  she stops and watches. Walking up to her by a tap doesn't send her off either. The log says so, at most every 30 s
  ("The mandarin duck leads her five ducklings away from you across the water, quick and quiet, all in a line."), with a
  quack and the ducklings' peeps. Like a startle, this phone's alone: nothing stored or sent; no new data, records,
  lexicons or scopes. Tests: 1 (when she minds you; away from you, facing her way; turned along a shore and never onto
  land, with you following close; no jumps; waits, then home along her path; leads off again unless she trusts you;
  cornered; the leash; the words). Headless (desktop and Pixel 7) on Lake Taupo (-38.8, 175.9), with the page's clock at
  NZ midday on 10 December: a mandarin duck with three ducklings, Nyo put 8 to 10 m off, and she led them 30 m west in a
  line, waited, and brought them home within about 20 s of Nyo leaving; no page errors. `__dream.broods()` gains `lead`
  (her phase). At the game's pixel scale a duck at 10 m is a few pixels, so the shots
  (`docs/shots/2026-12-09-lead-away/`) are crops.
- **A froglet that hops after you a little way (built 12-18, overnight; `FROGLET_ALONG`, `frogletGoesAlong`,
  `boldestFroglet`, `frogletAlongStart`, `frogletAlongStep`, `hopBackAt` in `critterlife.js`).** This section's own "Next,
  maybe": "a froglet that hops along after you a little way, like its parents". **When the froglets have come to sit by
  you** (you kept still, or looked at them) **and you then move off gently** (faster than 0.8 m/s, slower than a rush's
  6, on the ground, with nothing else following you), the boldest of them, the one nearest you, hops after you ("One
  froglet hops after you. It's very small: go slowly, and it'll come along a little way."). It leaps the way a grown frog
  does (`leapAlongStep`, which now takes its numbers as a parameter), only smaller: leaps of 1.2 to 4.5 m, so it keeps
  up with a crouch (Shift, up to 5 m/s) and to about 8 m/s, and a trot of 12 m/s leaves it behind within a few seconds.
  A tiny croak now and then; it plops into the water after you and swims, but keeps to fresh water and its banks. It
  goes back after 45 s, 90 m from its place, when you're 25 m ahead, or when you go where it won't (inland past the
  banks, the sea, the air), with its own line for each, and hops back to its place among the others (`hopBackAt`).
  Another 30 s before one from the same bank comes again. One follower at a time: whistling to a bird (or petting a
  bunny, booping a frog, quacking at a duck) sends the froglet back. Like every follower, this phone's alone: nothing
  stored or sent; no new data, records, lexicons or scopes. Tests: 1 (`test/froglets.test.js`: when it comes and when
  not; which one; keeps up with a crouch, no jumps, small leaps, croaks; left behind at a trot; tires; waits at the
  bank's edge and goes back; the hop back; the words). Headless (desktop and Pixel 7) on the Mekong at Vientiane
  (17.95905, 102.5985) on the real date (day 116 of one frog's season, four froglets out): a look, then a crouch-walk of
  14 s with the froglet 2.3 to 4.5 m behind Nyo, then a run inland, and it went back ("keeps to the water and its
  banks"); no page errors. `__dream.critterFollower()` reports it (`kind: "froglet"`). At the game's scale a froglet
  is a few pixels behind Nyo, so the shots (`docs/shots/2026-12-18-froglet-along/`) include a crop. **My calls, not
  Jason's:** the trigger (moving off after they've come to you, rather than a new prompt), the numbers and the words.

### Under the sea: shoals and kelp (built 11-19, overnight)
On the list since the first nights ("maybe kelp and fish underwater"): a sea-born creature dives into an empty sea, with
nothing under the surface but the seabed. (`fishlife.js`, pure and tested; `fish.js` draws them; hooks in `main.js`.)
- **Shoals** of 5 to 10 little fish (dream-sized, 1.1 to 1.8 m, a third of you), on the global cell grid like the small
  creatures on land (80 m cells, up to 22 within 340 m), wherever the sea is 4 m deep or more. Each swims a slow figure
  of eight round its home, 16 to 32 m across, at its own depth (under the surface, over the seabed, no deeper than 30 m,
  so a creature that can only duck under still meets some), on the shared clock: everyone sees the same shoal in the
  same water. Each fish keeps its own place in the shoal and wags its tail. 14 triangles a fish, one instanced mesh.
- **Who lives where,** by the sea's warmth from latitude: within 28° of the equator, little blue, yellow, orange and violet
  reef fish; to 52°, little silver, blue-backed and bronze fish; beyond, little ice fish and grey fish. Latitude is
  crude (a cold current makes a warm latitude cold), but there's no sea temperature in the game's data yet.
- **Kelp** in forests (patches about 160 m across, half of them) on cool seabeds 3 to 26 m down, 30° to 66° from the
  equator, each stalk reaching most of the way to the surface, up to 22 m. It sways in the shader, a wave running up the
  stalk, and leans out of your way as you swim through. 24 triangles a stalk, up to 420.
- **What they do about you is local,** as with the small creatures: rush through a shoal faster than 7 m/s and it bursts
  apart and gathers again over 4.5 s ("The little silver fish scatter from you in a flash. Swim up slowly, or tap the
  shoal."). In reach (22 m, in three dimensions, so not from the beach above), "(E) Greet the shoal of little blue reef
  fish": it swirls once round you and goes back to its way, with bubbles and a run of bubbly notes. A shoal outbids
  "Splash the sea" for the prompt.
- Nothing stored or sent; no new data, records, lexicons or scopes. Tests: 6. Checked headless (desktop and Pixel 7) in
  the kelp off Cape Point and on a Red Sea reef by Sharm el-Sheikh, with no page errors.
- **Reefs (built 11-19; `coralHomes` in `fishlife.js`, the coral meshes in `fish.js`).** Jason: "Then let's do reefs!"
  Coral grows in reefs (patches about 110 m across, a little over half of them) on seabeds 1.5 to 30 m down where the sea
  is reef water (`seaBand` "tropical": within 28° of the equator, or by the sea's real warmth once that's in). Four forms,
  each a single instanced mesh of 15 to 21 triangles, dream-sized (1.4 to 4.4 m, smaller in the shallows): **brain
  coral** (a lumpy dome), **staghorn** (a thicket of forking spikes), **table coral** (a plate on a stalk) and **sea
  fans** (a flat lace that rocks in the swell). Colours from a reef's range (rose, orange, gold, teal, violet, green, red,
  pink), brighter near the light. Up to 600 within 150 m, the same for everyone. Swimming within 9 m: "(E) Brush the brain
  coral": it glows from inside and fades over three seconds ("You brush the brain coral. It glows, very softly, from
  somewhere inside."). Nothing stored or sent. Tests: 1 (warm and shallow only, patches, the four forms, the same reef for
  everyone, the words). Headless at a Red Sea reef by Sharm el-Sheikh (359 corals, desktop and Pixel 7, no page errors).
- **Reef fish that keep to the coral, and anemones (built 11-21, overnight; `reefFishOf`, `reefFishAt`, `hideStep`,
  `anemoneHomes`, `anemoneFishAt` in `fishlife.js`).** The next step the reefs left open ("reef fish that keep to the coral;
  anemones"). A little under half the coral heads have one to four little fish of their own (blue damselfish, green
  chromis, butterflyfish, red cardinalfish, rainbow wrasse; dream-sized, 0.45 to 0.8 m), each hovering over its head in a
  small loop and darting out and back every 6 to 10 s, on the shared clock, so everyone sees the same fish on the same
  coral. **They hide:** swim within about 4 m (plus the coral's size) and they duck into the coral, fast; keep still for
  3 s, or swim off, and they come out again, slowly ("The little rainbow wrasse duck into the table coral. Keep still a
  while and they'll come out again.", said now and then, not for every head). Drift up slowly and they never hide. The
  hiding is this phone's alone. **Anemones** grow on the same reef patches, 1.5 to 20 m down (up to 60 within 150 m;
  1.6 to 3 m across, 18 triangles: a short column and a crown of twelve tentacles that wave in the swell), each with two
  anemonefish weaving through its tentacles. "(E) Visit the anemone": its tentacles curl in, and the two come out, circle
  your nose once and go home ("The two anemonefish come out to look at …, then dive back into their anemone."). Reef fish
  and anemonefish share one instanced mesh (the shoal fish's shape, up to 720). Nothing stored or sent; no new data,
  records, lexicons or scopes. Tests: 2. Headless (desktop and Pixel 7) on a Red Sea reef off Sharm el-Sheikh (27.912,
  34.330): 42 corals, 55 reef fish, 6 anemones; hiding, coming out and visiting all exercised, no page errors.
- **Lake fish (built 11-22, overnight; `shoalHomes` in `fishlife.js`, the lake hook in `fish.js`).** The reefs' "Next,
  maybe" listed "lake fish", and swimming in lakes had none. Shoals now live in lakes too, on the same cells and clock as
  the sea's, under the lake's own surface and over its 8 m dream bed. Each home has open water 45 m all round, so a loop
  (32 m at most) never swims over the shore. Who lives there goes by the same crude warmth from latitude: **little blue
  and yellow cichlids and little tilapia** in warm lakes (within 28°), **little perch, roach and minnows** in the middle
  latitudes, **little char and grayling** beyond 52°. They're duller than the sea's reef fish. They behave as the sea's
  do (rush and they scatter; "(E) Greet the shoal of little perch" and they swirl round you). Since the lake's ground is
  drawn at its surface, you see them once your eye is under, so a lake shoal can't be tapped from above, and only a
  swimmer gets the prompt. Nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1 (lake fish under
  their surface and over their bed, never out of the water, by warmth; a too-shallow lake has none; the sea's shoals
  unchanged). Headless (desktop and Pixel 7) in Lake Geneva (perch, roach, minnows; 22 shoals, 157 fish; a greet) and
  Lake Victoria (cichlids, tilapia), with no page errors.
- **A shoal that follows you a little way (built 11-24, overnight; `shoalFollowStart`, `shoalFollowStep`, `shoalHomeAt` in
  `fishlife.js`).** This section's own "Next, maybe" ("fish that follow a sea-born creature a little way"), the sea's
  twin of the little bird. Greet a shoal while you're in the water and, once it has swirled round you, it falls in behind
  you ("Then they fall in behind you: they'll come along a little way."): its middle keeps 4 to 7.5 m off on its own side
  of you, at about your depth (under the surface, over the bed), and catches up when you swim on (6 m/s on top of keeping
  up with you), with a bubble now and then. It never swims where there's no water for it: a sea shoal keeps to water
  1.5 m deep or more, a lake shoal to its own lake. It turns back after 60 s ("have come far enough"), 180 m from home
  ("won't go any further from home"), when you leave it 45 m behind ("You've left … behind"), or when you've been out
  of the water 3 s or swum where it can't follow ("won't leave the water"), and swims home at 5 m/s, joining its loop
  where everyone sees it. One at a time: greeting another sends the first home. While it follows it can't be scattered
  and isn't offered to greet, so the prompt stays free. Greeted from the shore, a shoal only swirls, as before. All of it
  is this phone's alone: nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1 (settles beside you
  under the surface, keeps up with no jumps, bubbles, each of the four ways home, never ashore, the swim home ends on its
  loop). Headless (desktop and Pixel 7) off Nice (43.66, 7.30; little silver fish, 7.4 m off after a 30 m swim, then left
  behind) and in Lake Geneva (46.43, 6.55; little perch), with no page errors. `__dream.shoalFollower()` gives it with
  its place on screen, for checks.
- **A cleaner station (built 11-25, overnight; `cleanerOf`, `cleanerAt`, `cleanStep` in `fishlife.js`).** This section's
  own "Next, maybe" ("a cleaner station (little fish that pick at a creature that waits by the coral)"). Where a reef has
  big coral heads, about one in seven of the brain and table corals with no fish of their own is a cleaning station
  (some 6 to 11 within 150 m on a good reef): two or three little cleaner wrasse (pale blue with a dark belly and fins,
  near enough the bluestreak cleaner wrasse's look; 0.8 m, dream-sized like the other reef fish) circle over it, bobbing
  up and down over and over, which is how real cleaners show they're open. That dance is on the shared clock, so everyone
  sees the same station. Swim within 14 m and the log says once what it is ("A cleaning station: three little cleaner
  wrasse dance over the table coral. Keep still beside it and they'll come to you."). **Keep still** within 5 m (plus
  your own size) for a second and a half and they come out to you, over a second or so, and pick you over: they circle
  you slowly at your skin, over your upper half where you can see them, side-on, turning in to face you as they dart in to pick and back out ("…come out and pick Nyo over, nose to tail. It
  tickles. Keep still."). Hold still for 8 s and you're clean: a soft sparkle, a glow of sound, and they go back to
  dancing ("…have picked Nyo clean, and go back to dancing over their table coral."); that station then rests 40 s.
  Move off before they've done and they dart home, and the cleaning starts over the next time you keep still. The point
  is that the sea rewards stillness, as the hiding reef fish do. "Your size" is your body's own radius (the body part's,
  primitives being radius 1), so the cleaners pick at the skin of a big creature and a small one alike. Nothing is
  given or kept: no item, no stat. The cleaning is this phone's alone; nothing stored or sent; no new data, records,
  lexicons or scopes. Tests: 1 (big heads without fish of their own only, the same for everyone, the dance stays over
  its coral and bobs, at your skin facing you, smooth on the way out, the whole cleaning step by step, the rest, moving
  off, too far). Headless (desktop and Pixel 7) on the reef by Sharm el-Sheikh (27.912, 34.330, then 500 m out onto the
  shelf): 6 stations among 133 corals, the station line, the cleaners coming out and picking, clean after 8 s, the rest;
  no page errors. `__dream.cleaners()` gives the stations near you, with how the cleaning is going and where the
  cleaners are on screen, for checks.
- **River fish (built 11-29, overnight; `riverFishHomes`, `leapAt`, `ringsAt`, `leapHere` in `fishlife.js`; `riverNear`
  in `inlandwater.js`).** This section's own "Next, maybe" ("fish in the bigger rivers"). A river is a ribbon laid on the
  land, with no depth to dive, so its fish are what you'd see of them from the bank: now and then one leaps clear of the
  water, upstream into the current (give or take a little), and falls back in, nose first, leaving a ring where it came
  out and one where it went in, with a splash. Homes sit on the global cell grid (60 m) wherever a cell falls well inside
  a river's water, clear of its banks, not in a lake or where the river meets the sea, so a wide river has many (16 to
  18 within 320 m on the Rhine at Cologne) and a narrow one few: the bigger the river, the more fish. Each leaps on the
  shared clock every 9 to 22 s, for 1.1 s, so everyone by the river sees the same fish leap at the same moment.
  Dream-sized like the shoals (1.6 to 2.4 m), they catch the light at the top of the arc. Who they are goes by the same
  crude warmth from latitude: **little trout, chub and barbel** in the middle latitudes, **little salmon, grayling and
  char** beyond 52°, **little tigerfish, arowana and silver barbs** within 28°. The log says now and then (within 90 m,
  at most every 40 s) "A little trout leaps in the Rhine." **Keep still** by a river (in it, or within 12 m of its water)
  for 4 s and one leaps close beside you, a few metres downstream, just inside the water ("A little trout leaps right
  beside Nyo, silver for a moment, and is gone back into the Rhine."); then that rests 25 s. That leap is this phone's
  alone, as the reefs reward stillness. Nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1
  (only in rivers, the same for everyone, by warmth, upstream, out of the water and back in with no jumps, nose up then
  down, the rings and their fading, the leap just for you happens once). Headless (desktop and Pixel 7) on the Rhine at
  Cologne (50.94, 6.97, moved onto the river): leaps, splashes and the beside-you line, no page errors.
  `__dream.riverFish()` gives the fish near you, with their next leap and place on screen, for checks.
- **The salmon run (built 12-08, overnight; `runStrength`, `RUN`, `runLine` in `fishlife.js`).** This section's own "Next,
  maybe": "a salmon run in autumn (more leaps, all upstream) on the bigger cold rivers". North of 45° N, in the northern
  autumn, the rivers fill with salmon home from the sea. How strong the run is comes from the date alone: nothing from
  18 August, rising smoothly to its height on about 1 October, gone by about 21 November, every year; so everyone by a
  river sees the same run. At its height a river cell holds a fish nine times in ten instead of half the time (up to 40
  near you, not 24), and about 85% of the river's own fish are salmon too; every extra fish is one. A salmon is a
  **little salmon** in its spawning colours (red flanks, a dark green head and back), 1.4 times the size of the river's
  own fish (its leap longer and higher with it), leaping every 3.5 to 8 s instead of 9 to 22, and straight upstream
  (within 7°, not 26°). Never in still water. The first salmon you see leap in a river, the log says so, once a river:
  "The salmon are running in the Rhine: home from the sea, red now, every one of them leaping upstream." The leap
  lines and the leap beside you when you keep still become the run's ("A little salmon leaps right past Nyo, red and
  silver, on its way upstream."). As the days pass the river's fish are chosen again whenever the run's strength has
  moved by 0.08, so the run comes and goes on a long session too. Nothing stored or sent; no new data, records,
  lexicons or scopes. **Simplified, from memory (unverified):** real runs differ by species and river (Pacific salmon
  from midsummer, Atlantic salmon spawning into winter); every river north of 45° got one, which overstated it (a river
  that drains to an inland sea, like the Volga, or one that's dammed, has no run of sea-going salmon; the first is put right since 12-25, below); the south has
  none (its salmon runs, in Patagonia and New Zealand, are introduced fish, so it was left out). Tests: 1 (the season and
  its smoothness, north only, more fish and most of them salmon, the same for everyone, the river's own fish keep their
  places, straight upstream and often, bigger, never in still water, the lines). Headless (desktop and Pixel 7) on the
  Rhine at Cologne (50.9393, 6.9643) with the page's clock set to 1 October 2026 (the game runs on the real clock, so a
  check has to move the page's `Date`): 35 river fish, all of them salmon there (85% of 640 over 30 places in Node), up to
  19 in the air at once, the run line; with the real date (8 December) 20 fish and no salmon, as before; no page errors. `__dream.fish` gains `salmon` and `run`, and
  `__dream.riverFish()` a `run` flag, for checks. Shots in `docs/shots/2026-12-08-salmon-run/`.
- **Reef fish that trail you a little way off their coral (built 12-10, overnight; `REEF_TRAIL`, `trailStep`,
  `trailPoint`, `trailFishAt`, `trailLine` in `fishlife.js`).** This section's own "Next, maybe": "reef fish that follow
  you a few metres off their coral and dart back". **Keep still by a coral head until its fish have come all the way out
  to you** (within about 4 m plus the coral's size and yours, still for 3 s, as the hiding already asked), and they've got
  used to you: they stop hiding from you, and when you drift off they come along in a loose knot between their coral and
  you, 1.2 m off your skin, facing you and nosing toward you now and then, at your depth (never above you, never into the
  seabed, at most 4 m over their coral's top). **They go only as far as they dare:** the knot never leaves its coral by
  more than half the coral's size plus 6 m, so as you swim on they hang at that edge watching you, and once you're 2.5 m
  past where they'll come they dart home (0.6 s) and won't come along again for 12 s. A rush (faster than 3.5 m/s) breaks
  it too ("Too quick: the little blue damselfish dart back to their brain coral."), as does leaving the water. The log
  says when they follow ("The little green chromis trail after Nyo, as far from their staghorn coral as they dare.") and
  the dart home after it ("The little rainbow wrasse won't leave their sea fan any further. Back they dart."), with a
  bubble. Real damselfish and their neighbours keep to a patch of reef this way. At home they're the shared fish on the
  shared clock; the trailing, like the hiding, is this phone's alone: nothing stored or sent; no new data, records,
  lexicons or scopes. Tests: 1 (when they take to you and when not; within the leash, off your skin, under you and over
  the bed; no jumps; trailing then home, said once each; the dart home within a second, back to the shared fish; the
  rest; a rush and leaving the water; facing you; the words). Headless (desktop and Pixel 7) on the reef off Sharm
  el-Sheikh (27.9003, 34.3325, 22 m down by a staghorn coral with two little green chromis): hidden, out after 3 s still,
  trailing at 4.5 to 5.6 m from the coral with Nyo 9 m off, home when Nyo was 18 m off; no page errors.
  `__dream.reefHomes()` lists the coral heads near you with their fish, how hidden, whether they're trailing you and
  where they are on screen. At the game's pixel scale a 0.5 m fish a few metres off is a few pixels, so the shots
  (`docs/shots/2026-12-10-reef-trail/`) are crops.
- **Damselfish nip you off their patch (built 12-11, overnight; `DAMSEL`, `defends`, `defendStep`, `defendFishAt`,
  `defendLine` in `fishlife.js`; the hook in `fish.js`; the log, a tick (`sound.nip`) and a fleck per nip in main.js).**
  This section's own "Next, maybe": "reef fish that nip at a creature that lingers over a damselfish's patch (real
  damselfish chase much bigger fish off)". **The little blue damselfish** (one of the five reef-fish looks, so about one
  coral head in eleven) no longer hide from you or take to you and trail you: their coral head is their patch (half its
  size + 3 m round it, plus your radius, and up to 6 m over its top). **Hang about over it for 2 s** (slower than 2.5 m/s,
  in the water) and they come up at you (0.4 s) and wait 1.4 m off your skin, between their coral and you, each on its
  own side, facing you; on a beat of its own (every 1.1 to 1.9 s) each darts in to touch your skin and back. Each nip is
  a tiny tick and a blue-white fleck where it bites. Keeping still doesn't calm them, as in life. **Swim off** and they
  come with you to the edge (never more than half the coral's size + 5 m from it; out of reach they only glare), and once
  you're 2.5 m past the patch, or leave the water, they go home (0.8 s). Swim over it at a pace and they let you be. The
  log says so at most every 20 s ("Nip, nip: the little blue damselfish come at Nyo from their sea fan, each one smaller
  than Nyo's eye. This patch is theirs."; the first time, "Swim on off their patch and they'll leave you be."), and the
  seeing-off after it ("The little blue damselfish see Nyo off their patch and go back to their staghorn coral, very
  pleased with themselves."). At home they're the shared fish on the shared clock; the defending is this phone's alone:
  nothing stored or sent; no new data, records, lexicons or scopes. Tests: 1 (only damselfish, the same on every phone;
  lingering vs swimming over, beside, high over, out of the water; every fish nips again and again and each nip touches
  you; no jumps, never into the seabed or past the leash; seen off, said once; home within a second, back to the shared
  fish; out of reach they glare; the words). Headless (desktop and Pixel 7) off Sharm el-Sheikh (27.9003, 34.3325; eleven
  damselfish patches within 160 m), 18 m down by a staghorn with three damselfish: nipping after 2 s, seen off at ~10 m,
  home; no page errors. `__dream.reefHomes()` gains `defends`, `defend` (0..1) and `nipping`; `counts` gains `defending`.
  At the game's pixel scale the fish are a few pixels; the nips show as flecks (`docs/shots/2026-12-11-damselfish/`).
- **The run only from the open sea (12-25, overnight; `toOpenSea` in `basins.js`).** Salmon no longer run in rivers whose
  basin ends in a lake or a desert, nor in those of the Caspian, which is a lake (the Volga, the Ural). Basins too small to
  name still have one, being nearly all coasts. Dams aren't known. Tests: 1. Headless with the page's clock at 1 October
  2026: 35 salmon on the Rhine at Cologne as before; on the Volga the run's strength is 0, where `main` had 1 (none of the
  Volga spots tried had river fish near, so that's the number, not seen fish).
- **Next, maybe:** bears and eagles at the run.

## Avatars (completely unhinged, 256 triangles)
- **An avatar is a body graph:** a tree of low-poly primitives (icosphere, cone, box, prism) joined at sockets,
  each with scale, rotation, colour and a palette cycle. Any number of heads, wings, legs, eyes or tails. The
  phone builds the mesh, and **the parser rejects anything over 256 triangles.**
- **Animation comes from the body:** wings flap, legs step and tails sway by procedure, from the graph and the
  velocity. Every body walks, flies and swims.
- **Voice:** a patch in Operator Field's format (jason-edelman.org/operator-field: operators with frequency,
  amplitude and envelope, plus modulation edges), a few hundred bytes, played with Web Audio. A creature's
  call is its voice.
- **The editor:** randomize, mutate, edit.
- **Peer to peer:** `HELLO` carries the avatar's hash, and a peer that doesn't have it cached fetches it over
  the control stream. Never on a server.
- **Hard caps,** because peers' avatars are untrusted input: 256 triangles, ~4 KB, a part limit, a scale limit,
  and voice limits (at most 6 operators, plus frequency and loudness bounds).
- **Someone will build something obscene.** The tools are local: mute, plus an option to draw non-mutuals as a
  plain default shape. With no server, there's nowhere to report it.

## The astrological clock (11-09)
Jason: "Oh we should totally show the moon in the sky and exaggerated planets (5 degrees of orb) in their positions.
Let's drop the time of day in url and pin to actual clock time so we can use an astrological clock for the game."
- **The clock is always the real one.** `?t=` is gone (old links' `t` is ignored) and landmarks have no moments of
  their own: you see each place at whatever hour it is there. The spinning-days spell still races the sky for you,
  for a minute, and now the Moon and the planets race with the sun.
- **Positions** (`astro.js`, tested against JPL Horizons at two dates five years apart, every body within 0.08°):
  planets from JPL's "Approximate Positions of the Planets", Table 1 (Keplerian elements, J2000, valid 1800–2050;
  Pluto from the older JPL row, as the current table dropped it); the Moon from the Astronomical Almanac's
  low-precision series. Tropical zodiac (ecliptic of date), retrograde when a body's longitude falls over a day.
- **In the sky** (drawn in the sky shader, so clouds pass in front): the Moon about 8° across, lit on the side toward
  the sun, so its phase is the real one (earthshine on the rest); the planets as discs 5° across, Jupiter banded,
  Saturn ringed (its ball smaller so the ring fits the 5°), each in its own colour (Mercury quicksilver, Venus pale
  gold, Mars red, Jupiter tan, Saturn butter, Uranus cyan, Neptune deep blue, Pluto dusky rose). Faint by day, full at
  night; hidden below the horizon. Each wears its glyph (☽ ☿ ♀ ♂ ♃ ♄ ⛢ ♆ ♇) just beneath.
- **The HUD's clock line:** every body's sign and degree, ℞ for retrograde, and the Moon's phase, e.g.
  "☉♏17 ☽♏20 ☿♏6℞ ♀♎23℞ ♂♌22 ♃♌25 ♄♈8℞ ⛢♊4℞ ♆♈1℞ ♇♒3 · NEW MOON" (9 November 2026). The respec windows
  already follow the new moon; more of the game can key to this clock.

## Becoming a game (11-09)
Jason: "Now let's make this more like a game. For starters: inventory and equipment (psychedelic of course);
perception stat that expands what you can see - ley lines are invisible without the correct item, sky beings invisible
without the correct stat; infinite zoom out should be tied to a shrine or an item; shrines need to recharge; compass
items and goal sequences to unlock areas; fast travel only available to places you've been to; portal items (everyone
starts with one) to travel to friends; item exchange between repos - via pigeon; respecs only during a new moon."
His calls on the open questions: **items live in your repo** (one inventory record); **perception joins a budget that
stays 12, starting at 0** (sky beings vanish until you move points at a new moon); **places you've been = ley nodes
you've touched**; and the areas: "Regions of the earth, I was thinking watersheds? We should swap the fly stat for a
climb stat and make terrain above a certain slope impassible. Fly stat unlocks after a dream quest.... Oh yeah, dream
realms are a great idea, reachable by shrines."
- **The plan, one step at a time:** (1) grounded stats, below; (2) inventory and equipment in your repo, the starting
  portal and pigeon, the Prism Lens for ley lines; (3) dream realms through shrines, the first one the quest that
  unlocks flight; (4) shrine recharge, the zoom cap and a high-view shrine, the atlas of touched ley nodes, portals;
  (5) pigeons; (6) watersheds as regions, with compasses and goal sequences.
- **Honour system:** with no server to referee, anyone could write any item or stat into their own repo. With no
  scores or races, that only spoils their own fun.

### Wearing things, and the prism (built 11-09)
Jason: "Keep going on items - it'd be cool to alter the player's creature based on what's equipped. We should have
limited equip slots too so we have to choose between abilites, and we should give people reasons to collaborate."
And on the atlas: "I'm okay with publishing the atlas to the repo! I guess it means bots can wall hack but what's the
point of cheating at a cozy exploration game?"
- **Two things at once** (`WORN_MAX`): some things you carry are worn. What you wear is kept in the inventory record
  (`worn`, in the order put on, only things you carry), changed from the BAG (Wear, Take off). You change them on the
  ground or in the water, not in the air or riding a highway, so the choice is made before you set off; a flyer lands
  (holds down) first.
- **Worn things change your creature** (`wearables.js`): each is built on the body's own parts, from its name, so a
  mutual's come over the wire as words in their intent (`creature.worn`, at most two known names), never geometry:
  nothing untrusted to cap. They're small (the prism is 8 triangles) and outside the 256-triangle body cap.
- **The prism,** the first thing to wear: it hangs over your head, turning, cycling through the colours. While you
  wear it the ley lines exist for you: the highways and their pillars of light, boarding them (from a node's stones, or
  flying into one with Wings), and the gold grid on the globe. Take it off and they're gone, as if they'd never been (a mutual
  riding one is seen flying along nothing). Every creature starts with one, worn; a pouch from before is given one
  once (`kit`, the starting kit's version).
- **Your atlas in your repo** (`atlas-record.js`): one record, `org.jason-edelman.dream.atlas/self`, the shrines you've
  found (key, place, spell, when), overwritten. Devices merge: a place found on any device is found, at its first
  finding. Read only from your own repo. It needs one more scope, so one more sign-in, which also covers what you wear.
- **Next:** being born of land or sea, and finds (below); then pigeons, to send things to mutuals.

### Born of land or sea, and finds (built 11-09)
Jason: "Let's lock the swim stat behind an item and not spawn new players over oceans, or give them a choice between run
and swim and lock the other behind an item, making sure we spawn them at the appropriate region. Oceans gate by being
large - dive depth is the unlock." The second, with the first's spirit (`birth.js`, `findlore.js`, `finds.js`):
- **A choice on your first visit:** born on land (you run; your swim sleeps until you wear a **tidefin**) or in the sea
  (you swim and dive; your run sleeps until you wear a **mossfoot**). A sleeping stat counts as 0, so you paddle (about
  1 m/s) or crawl (about 2 m/s), and it takes no points in the editor; points already in it wait. A new creature's
  points move out of the stat that will sleep into its partner, then perception, climb, gleam (none lost). Creatures
  from before (and from links) lean where their stats do: more swim than run, the sea; otherwise land. Eat a moonseed
  to be born again (a rebirth spends the seed, like any change). Kept in the creature record (`born`).
- **Waking where you belong:** near a random ley node, as before, but land-born creatures wake well inland (land 3 km
  round on every side, by the Köppen map's land mask at 0.1°) and sea-born ones in coastal water (land within 8 km),
  then settle on the terrain itself: land 3 m up or more, or the shelf (6-200 m deep) if there's one within 12 km. If
  the terrain disagrees with the land mask (it's coarse, and blank along the 180th meridian), another node is tried,
  twice. Sea-born creatures wake afloat; land-born ones in the air above the land, as before.
- **Dive depth is the sea's gate:** 3 m with no swim (a duck under), then 15, 60, 240, 960, 3,840 m, and at six 15 km,
  anywhere (the Mariana Trench is about 11 km). The shelves run to about 200 m; the open ocean's floor lies at 3-6 km.
  Past your depth you stop ("Too deep for Nyo"). Oceans otherwise gate by being large: a sleeping swim crosses 10 km
  in about two and a half hours.
- **Finds,** computed like the shrines (the same in the same place for everyone), taken once a moon per spot per
  player (the inventory keeps which, for the moon that's running): **tidefins on the seabed**, 20 m down and more (easy
  for the sea-born, out of reach of a sleeping swim); **mossfeet in meadows** inland (easy for the land-born, a long
  crawl for the sea-born); **on beaches, now and then, one or the other**, washed up (how anyone gets one alone); and
  **owl's eyes on summits** of 700 m and more, at the top of their hill (for climbers). Each is a small shape with a
  few pixels of sparkle over it (seen within 260 m), picked up with E or a tap; one under water must be dived to.
- **So each kind finds easily what the other needs:** that's the reason to have friends of the other kind. Pigeons
  (next) carry what you find to them.
- **The owl's eye,** worn: two more perception (from three, the sky beings show), as a great amber eye on your brow
  with two feather tufts. Worn things can add to stats now (`boost`); the HUD marks a lifted stat with + and a sleeping
  one ASLEEP.
- **Two slots, four things to wear:** the prism (ride the ley lines), your waker (tidefin or mossfoot), the owl's eye.
  Choosing two of three is the choice Jason asked for.
- **Still open:** flight runs on climb until the dream quest, so a creature with climb can fly over any sea, and the
  landmarks menu still teleports anywhere. Both undercut the sea's gate until the quest and the atlas's fast travel
  replace them.

### Dream realms and the rhizome (11-09)
Jason: "Yep, dream realms next. I think we're looking at a skill tree here." Then, asked about the tree's shape: "A
rhizome - an expanding network of slots. Topology Generated from a seed per player. Dream quests give gems, links between
slotted gems produce the effects. They can be stat boosts, stat ceiling increases," and, completing that, powers, deeper
realms, looks, and more slots. His other calls: a link's effect is the link's own (seeded per player); the network is
revealed as you fill it; a dream quest is "gather the lights"; gems are spent where you choose; a moonseed lets you move
them; flight becomes a sixth stat, from the same budget of 12, once Wings is lit.

**Dream realms (built 11-09, `realm.js`, `realmfx.js`):**
- **The way in:** touch an awake shrine and its minute-long spell takes you, as before; while the spell holds, touch it
  again ("Enter the dream of the taffy shrine") and you're in its dream. Once a waking: a dream you've finished stays
  closed until the shrine has slept and woken again (kept on the device, like the spells' rests).
- **A dream** hangs 2,400 m over the shrine, over the weather, with the land and sea gone and the air its own colour:
  islands of stone with rocky roots hanging beneath them, joined by bridges no steeper than a creature with no climb can
  walk (rise over run 0.25 at most), thirteen islands at the first tier. Seeded by the shrine and the moon: the same
  dream for everyone who goes in this moon, a new one at the next.
- **Gather the lights:** three lights turn over the furthest islands, out past the first ring and apart; walk into one
  to gather it. With all three, a gem appears at the heart; take it and the dream lets you go, back beside the shrine.
  Fall off and you land back on the heart. Escape wakes you early (the dream stays open while the shrine's awake).
- **Each colour dreams its own way:** rose (shape) islands breathe, rising and sinking under you; cyan (sight) islands
  are lost in mist (70 m of sight, times your perception's sight, so perception matters there); gold (world) islands
  turn round the heart like a slow clock, carrying you with them.
- **Dreams are slow:** nothing runs faster than 9 m/s in a dream (a runner with run 5 does about 50 on land and would
  sail off the islands).
- **Gems:** rose, cyan and gold, one per dream finished, in the shrine's colour, kept in your pouch (24 of each fit) and
  sendable by pigeon. They go in the rhizome.

**The rhizome (built 11-09, `rhizome.js`, `rhizomeview.js`):**
- **Grown from your own seed** (set once in your inventory record, from your first creature's seed, so it stays yours
  whatever creature you become): 54 slots in a disc, in three colours by wedge with their borders frayed (rose for your
  shape, cyan for how you see, gold for the world), each joined to its two nearest neighbours and sometimes a third, so
  links cross and loop (no root, no trunk). About 90 links.
- **Every link carries an effect, placed by the seed:** a boost (+1 to a stat; rose links lean to climb, run, swim and
  fly, cyan to perception and gleam, gold to any); a ceiling (one stat can hold one more point, up to nine); a power
  (exactly one each: **Wings**, two or three links out in rose; **the high view**; **ley sight**, the ley lines without
  the prism; **shrine waking**, a sleeping shrine wakes for you once a moon); a deeper dream (one per colour: bigger
  dreams of that colour, four lights, two gems); a look (a halo, motes that circle you, a golden sheen); or growth
  (two links near the rim that, woken, add five slots each past the edge).
- **Filling:** a gem fits its colour. You begin at three open slots in the middle, one of each colour; you can fill a
  beginning or a slot linked to a filled one; filling shows the slots it links to; the rest is fog (faint points on the
  map, so you see the rhizome's there, not what it holds). Both ends filled, a link wakes. Wings came within 7 gems
  on the seeds tested.
- **Moving gems:** only with a moonseed working (eat one): a gem comes out if what's left still reaches a beginning.
- **Flight:** fly is a sixth stat from the same 12 points, shut until Wings is woken; nothing flies without it (a slow
  glide down), which closes the sea's gate. Waking Wings loosens your points once, free, so some can go into fly.
  Anything without wings now wakes 40 m up, not 350, and steps off a highway near the ground.
- **The high view:** the camera pulls back without limit, for good (see "How far you see" for everyone else); the atlas
  still lists what you've found.
- **Records:** stats are six numbers now (each up to nine for others' parsing; the editor holds yours to your
  ceilings); five and four still read. Looks travel in the intent as names. The map: tap a slot to set a gem (or, with
  a moonseed, take it out), tap a link to read it; framed on what you've grown toward.

### The phone's HUD, made over (built 11-09)
Jason: "Let's give the mobile HUD a makeover as well. Minimalist and context driven. Maybe we can use the
accelerometer?" (touch screens only, by `(pointer: coarse)`; `tilt.js`; the desktop is unchanged)
- **One ☰ instead of seven buttons.** It opens the menus as a column (equal widths, bigger touch targets) and shuts
  when you pick one, tap the world or press Escape.
  - A pink dot on ☰ means something new came while it was shut: a find, a pigeon, an atlas place, a sign-in. This is
    read from the menus' own labels, and only after the first 12 s, so start-up syncs don't count.
- **The HUD keeps one line,** the place (biome · on the ground, afloat, n m up). It shows when you stop or arrive
  somewhere new (another biome, the water, the air, a dream), and hushes after about a second on the move.
  - A spell's countdown, the far feather, a trip you tapped for, a ride and the ring always show.
  - The sky line, coordinates and stats are behind a tap on the HUD. The camera's distance shows only while it changes.
- **▲ and ▼ show only when they'd do something, and say what:**
  - ▲: JUMP, FLY, CLIMB or RISE (under water).
  - ▼: CROUCH (on the ground, only near small creatures, which crouching doesn't startle), DOWN, DIVE, STEP OFF (a ride)
    or LET GO (a ley node's ring).
  - Each lingers 0.8 s after it's no longer needed, so a hop doesn't make it blink. A tap shorter than a frame still
    counts, because the press is latched for one frame.
  - They're round, translucent, and fade and shrink away rather than vanish.
- **The log keeps three lines** on a phone (six on a desktop), fading after 5.5 s, clear of the buttons. The starting hint
  is its first line, so the two never overlap. The ring's and the ride's words name the touch controls (DRAG ◀ ▶, ✦, ▼).
- **Tilt to steer** (opt-in, in ☰; remembered on this device):
  - **Steering:** tip the phone right or left to turn, away to go, toward you to slow.
  - **Level:** however you held it when you switched it on (and again after the screen rotates).
  - **Dead zones:** 5° for turning and 9° for going, with full effect at 24° and 28°. Readings are smoothed, and
    crossing ±180° doesn't swing it. The axes follow the screen's rotation, so landscape works.
  - **Shake:** two hard jolts (over 24 m/s², gravity included) within half a second squeak, then it rests 1.5 s.
  - **Permission:** on iOS it asks first, from the tap that switches it on (or the first tap after a reload).
  - **Menus:** while one is open, tilt does nothing.
  - **Privacy:** the motion is read on the phone and never sent anywhere. It isn't location, which this game still never asks for.
- Checked in Chromium emulating an iPhone 13 (portrait and landscape) with synthetic orientation and motion events
  (lean right turned right, tip away went forward, a shake squeaked). **Unverified on a real phone,** above all the
  landscape axes and iOS's permission prompt.

### A controller (built 11-09)
Jason: "Then let's build in gamepad support." (`gamepad.js`, `pollPad` in `main.js`)
- **The Gamepad API, standard mapping** (Xbox, PlayStation and Switch Pro pads read alike), polled each frame from
  the first pad connected. Sticks have a dead zone of 0.18, rescaled so they still run 0 to 1. Nothing to install
  or allow; browsers show a pad only once a button has been pressed.
- **Moving:** the left stick moves and turns. The right stick turns too, and up or down brings the camera nearer
  or farther (as do LB and RB). A is Space (jump; with Wings, take off and climb), B is Shift (crouch; flying, go
  down; on a highway, step off). They merge into the same input as the keys and the touch stick.
- **Touching:** X touches what glints (E), Y takes a picture (P), Back is Escape. Start opens the menus (again to
  leave them); help is one of them. (Until 11-10 the D-pad walked the menus even in the world: see "The stones at the
  nodes".)
- **Held in a ley node's ring,** A sets off and B lets go (the conventional confirm and cancel, rather than A as
  Space letting go).
- **The D-pad** moves like the left stick outside the menus (so in a ley node's ring, left and right choose and up
  sets off).
- **Menus:** Start goes into them; the D-pad walks the bar along the bottom and, in an open menu, whatever it holds. The focus shows as a
  gold outline; A presses, B closes, and left or right on a slider moves it. On the bar with no menu open, moving a
  stick steps you back into the world.
- **The rhizome with a controller (fixed 11-10).** Jason: "can't slot crystals in the rhizome with a controller".
  - **Cause:** the map's slots and links are SVG shapes, which the D-pad couldn't reach (it stepped only through
    buttons and inputs), and A pressed by calling `.click()`, which SVG doesn't have.
  - **Slots and links** now take focus (Tab or the D-pad; Enter or Space presses them, and Enter no longer opens the say
    box from a menu). A sends a click to anything.
  - **In a menu, the D-pad moves by where things are on screen:** the nearest thing in the direction pressed, straight
    ahead first. So it crosses the map like a map, and goes down a list like a list.
  - **After a choice redraws the map,** focus goes to its main button ("Set a rose gem here"), and after that, back to
    the slot.
  - Checked with a simulated pad: Start, RHIZOME, D-pad onto a slot, A, A: the gem is set.
- **Words follow the hands:** once the pad is used, the touch prompt's glyph is X and the ring's HUD says A and B;
  a key or a touch switches them back. The help sheet has a controller group.
- Checked headless with a simulated pad (`navigator.getGamepads` replaced), not on a physical pad **(unverified on
  real hardware)**.

### Modes, made explicit (built 11-10)
Jason, after asking where the code hides implicit state machines: "Let's do it!" (`modes.js`)
- **Before:** what the creature was doing lived in separate fields (`state.ride`, `state.gate`, `state.realm`,
  `state.target`, `rebuilding`, `editing`, the zoom). Ten guards each checked their own subset of them. Two transitions
  nobody designed got through:
  - travelling by atlas or portal while dreaming kept the dream (confirmed in Chromium);
  - a ride boarded from a ring "arrived" at once (fixed in #54).

  A third came up while reading: a failed regrow never called back, so a ride stayed stuck "leaving" in ley-space, and a
  jump would have stayed "travelling".
- **Now, one table** (a statechart):
  - **Travel states:** world, trip (tapped for), ring, ride, dream, travelling (the world regrowing after a ride or a
    jump).
  - **Events between them:** trip, arrive or cancel, enterStones, takeLane, letGo, board, hop, leave, land, holdInRing,
    dream, wake, travel. An event a state doesn't list is refused and changes nothing; each refusal is noted.
  - **Two regions alongside, independent:** what's over the world (nothing, a menu, the editor) and the camera (near,
    far, the globe).
  - **What each state allows:** reach, tap, globeTap, capture, regrowFar, pigeon, travel. The ten guards ask the table
    now.
- **main.js keeps each state's data** (the ride, the ring, the dream) and asks `go(event)` before changing state. Once a
  frame it checks the data describes exactly one state; a clash is counted and said once.
- **The fixes that fall out:**
  - travelling from a dream wakes you first ("You wake from the dream to travel");
  - no tapping a highway from inside a ring (a ring is left by a lane, letting go, or a jump);
  - no pigeon landing while you're in a ring, riding or travelling;
  - a failed regrow sets you back where you were ("The way ahead wouldn't open…") instead of stranding you.
- **Tests:** properties over random event sequences (one known state always; a refused event changes nothing; every
  state has a way back to the world), the transitions that bit us, the data-to-state reading, and what each state allows.
- **Still implicit,** filed for the overnight builds:
  - ground, air and water, and the input edges (four press-detectors; the edges done 11-11, below);
  - the four records' save-to-repo logic;
  - six "once per moon" latches;
  - spells ending when they're read.

### One input layer (built 11-11, overnight, issue #58)
Filed from the implicit-state-machine review: "Three bugs this week came from this." (`actions.js`)
- **Before:** input edges were found in four places (`state.upWas` for the jump, the ring's `held` flags, the pad's
  held set, ▲▼'s `touch.latch`) plus a `gateKey()` keydown handler beside `gateStep()`. The bugs: a key tap shorter
  than a frame was missed in the ring; a ▲▼ tap was missed on a ride; the D-pad meant "menus" even in the world.
- **Now:** keys, the touch stick and ▲▼, tilt and a gamepad all feed one `createInput()`. Events press and release
  controls (by source, so letting go of ▲ doesn't let go of a held Space); once a frame `frame()` returns routed
  actions, each `{ value, held, pressed, released }`. A press that starts and ends between two frames still shows as
  `pressed` on the next one.
- **Routes** (`routeOf`, from modes.js's snapshot and whether a menu has the pad's focus):
  - **world:** WASD, the stick, the D-pad and a drag move; Space/▲/A up; Shift/▼/B down;
  - **ring:** left/right choose a lane; forward, W, the D-pad's up or A goes; Space, Shift, ▲▼ or B lets go;
  - **ride:** left/right hop; Shift, S, ▼, B or a stick pulled back steps off;
  - **menu** (only while the pad is in use, so a clicked button never takes the keyboard): the D-pad walks focus, A
    presses, B closes, nothing moves.
  - Everywhere: E/X touch, P/Y picture, Start the menus, Back Escape, +/− and the shoulders zoom.
- **The stick's intent** (#54) lives there too (`intent()`): forward only when clearly more than sideways, sideways
  only when at least as much as forward, back at any amount. Its edges are tracked across routes, so a stick held
  forward while walking into the stones doesn't set off.
- `step`, `gateStep`, `rideStep` and the pad's menu handling read actions; `gateKey`, `upWas`, `offWas`, the ring's
  `held` flags and `touch.latch` are gone. A window losing focus now lets go of every key (its keyups never come).
- **One small difference:** holding Shift or ▼ from before a ride's first 0.6 s no longer steps off when that time
  passes; a fresh press does (taps were always ignored in that window).
- **Tests:** 14 (latching, a press and release in one frame, auto-repeat, two sources on one control, routing per mode,
  the stick's intent, the D-pad per route, a button held across a route change). Headless: tap-jump, a lane picked by a
  key tap and by a D-pad press, W and the pad's A setting off, Shift and ▼ stepping off, crouch, and the pad walking the
  bar and the rhizome, on desktop and a phone viewport.

### Once per moon, one rule; spells end on the clock (built 11-12, overnight, issue #59)
Filed from the implicit-state-machine review: "Once-per-period latches, six ways." (`once.js`)
- **Before:** six gifts each kept their own "had it this period" check, in their own shape: moonseeds
  (`lunation >= L`), portals (`portalMoon >= L`), finds (`took.lunation === L && keys.includes(key)`), a shrine's gift
  (`used >= woke`), its dream (`done >= woke`) and the rhizome's shrine waking (`woken !== L`).
- **Now:** one pure helper, `oncePer(record, period, key, stamp?)` → `{ allowed, next }` (and `hadIn` to only ask). The
  caller works the period out (a lunation or full moon from moon.js, a waking's start from shrinelore.js); a mark is
  the period, or a moment inside it, when the gift was had. **Nothing on disk changed:** the inventory still keeps
  `lunation`, `portalMoon` and `took: { lunation, keys }` (the finds' list is read as marks at the edge), and the
  shrine stores keep their timestamps. Junk or missing marks count as never, as -1 always did.
- **A bug the property tests found:** a shrine's waking was found to the hour, scanning back, so a gift had in the
  first part-hour of a waking could be had again later the same waking. `wokeAt` now bisects that hour to the second.
- **Spells end on the clock, not when they're read.** `spellNow()` used to end a spell from inside what reads like a
  getter, so when "The view settles." was said depended on which code read the camera spell first (`zoomMax`, lately).
  `spellNow()` is pure now, and `spellsTick()` ends spells once a frame, right after the clock moves (`spellOver` in
  shrinelore.js). Same timings, same lines.
- **One difference, at the edge:** the rhizome's waking was blocked only for this exact lunation (`!==`); a mark from a
  *later* lunation (a device clock that had run ahead) now also blocks until that lunation comes, as the moonseed's did.
- **Tests:** 7 new (the helper; properties over thousands of random visits: never two moonseeds in one lunation and
  every new moon gives one, one portal per full moon, a shrine's gift once per waking and back after it sleeps and
  wakes; finds on disk; when a spell is over). Headless, desktop and phone: three spells (giant, upturned, colours)
  start, hold and end with "You're yourself again.", "The view settles.", "The world comes back to itself."; Escape
  still eases one off with only "You shake off the spells."; a mossfoot picked up once, then "You've had this moon's
  mossfoot here."; the clock moved into a full moon's window opens one portal, into a new moon's leaves one moonseed,
  and neither repeats three hours later.

### One save-to-repo machine (built 11-13, overnight, issue #61)
Filed from the implicit-state-machine review: creature, inventory, atlas and intent "each carry their own copy of the same
machine … Their failure handling is probably uneven, but that hasn't been audited." (`kept.js`)
- **The audit (before):**

  | Record | Written when | A failed write | Sign-in |
  |---|---|---|---|
  | creature | 3 s after the look last changed | console only; tried again every second, no backoff; a scope refusal switched it off | newest chosen wins (`reconcile`) |
  | inventory | 2 s after the pouch last changed | console only; tried again every second for ever, scope refusals included | newest chosen wins (`reconcileInventory`) |
  | atlas | at most every 30 s | console only; tried again 30 s later; scope refusals not caught | merged |
  | intent | when the plan changes, on drift, every 4 min | console only; not tried again until the plan changed or the heartbeat (up to 4 min unseen) | (written only) |

  None of them told the player. **Bugs found:** (1) creature, pouch and atlas: if the read on sign-in failed (offline
  for a moment), the next tick wrote this device's copy over the repo's without ever seeing it, so a new phone could
  overwrite your creature with one you'd only met, your pouch with a starter pouch, or your atlas with a near-empty one;
  (2) a write still in flight when you signed out (or in as someone else) marked the new sign-in's record as saved;
  (3) the intent's delete (tab hidden, sign-out, switched off) didn't wait for a write in flight, so that write could land
  after it and leave your intent in your repo, and a first write in flight skipped the delete altogether.
- **Now:** one pure machine per record, `createKept()`: off → unsynced → (pull) → clean ⇄ dirty → settling → writing
  → saved | failed. main.js supplies the read, the write and the key to compare; the settle times are the same (3 s,
  2 s, 30 s between writes, the intent's own rule).
  - Nothing is written until the pull on sign-in has worked; a failed pull is tried again.
  - A failed write (or pull) is tried again after 2 s, 5 s, 15 s, 30 s, 1 min, 2 min, then every 5 min, with whatever
    the record holds by then. The first failure of a streak is said ("Your repo didn't take your pouch just now; trying
    again.", or for the intent "Mutuals can't see where you are just now; trying again."), and so is the recovery.
  - A scope refusal switches that record off until the next sign-in (the Bluesky menu offers a fresh one, as before).
  - Signing in or out starts a new generation; anything in flight from before lands nowhere.
  - Deleting the intent waits for a write in flight first.
- **Reconcile:** `newestChosen(local, remote, same, chosen)`: nothing in the repo, this device's goes there; the same,
  nothing to do; a copy this device only started (a creature you met, a starter pouch) yields; otherwise the newer wins,
  a tie going to the repo. `reconcile` and `reconcileInventory` are now that rule. The atlas still merges.
- **Unchanged:** every record's format, NSID and lexicon, the OAuth scopes, and localStorage (written at once, as before).
- **Tests:** 9 (off until covered; nothing written before a pull; a failed pull retried without writing; a burst
  settling into one write; the 30 s gap; backoff steps and its cap; said once a streak; a scope refusal; one thing in
  flight and a sign-out mid-write; the intent's delete after a write in flight; the reconcile rules). Headless, desktop
  and phone, signed out: a change persists to localStorage and survives a reload. With the account faked in the page
  and the repo failing its first three writes: the pouch went at 0, ~2, ~8 and ~23 s, landed whole, and the log said
  "Your repo didn't take your pouch just now; trying again." then "Your pouch is kept in your repo again."; the
  creature likewise. **Left for Jason's review, not merged** (the issue: it touches saved data).

### Names for the ley nodes (built 11-10)
Jason: "Also we need to name these nodes!! I'm so lost 🤣" (`nodenames.js`)
- **Each of the 128 nodes is named for where it really is:**
  - on land, the nearest town within 70 km ("Bordeaux, France", "Quito, Ecuador"), or else a named desert, basin,
    plateau, range or peninsula ("the Plateau of Tibet, China", "the Sahara, NE of Chegga");
  - at sea, the sea or gulf it lies in ("the Gulf of Mexico", "the North Sea"), or "off" a town within 250 km
    ("off Nassau, the Bahamas"), or a direction from one within 800 km ("the Pacific, W of the Galápagos");
  - on the open ocean, plain coordinates ("the open Pacific, 0° 112°W"), since there's nothing else to steer by and
    they're honest;
  - Null Island is at 0° 0°, as Natural Earth has it.
- **Worked out once, offline,** from Natural Earth (public domain; in the credits). Point-in-polygon and great-circle
  distance were computed by a small script with no libraries, then read over by hand. Clumsy ones were reworded from what
  the data showed (each override is listed in the session log). The nodes are fixed, so only the 128 names ship, keyed by
  latitude and longitude. Only the pairs of nodes at the two poles share a name (they're metres apart).
- **Two on the 180° line** fell through the sea outlines' seam. (56°N, 180°) is plainly the Bering Sea; at
  (67.5°N, 180°) I couldn't tell land from sea, so it says only "N of Egvekinot, Russia".
- **Where they show:**
  - the ring's lanes ("3,527 KM TO THE SAHARA, NE OF CHEGGA", with "(BEEN)" if you have);
  - a ride, always ("TO … · 3,521 KM");
  - arriving ("You arrive at the Sahara, NE of Chegga");
  - the atlas, the stones' own line, and the HUD's detail line (the nearest node and how far).
  - The networks that meet there still show on the lane line.

### The stones at the nodes (built 11-09)
Jason: "We should rework the portal UX as well - it doesn't work very well for non-fliers! Maybe pin position and
switch to a lane selector, space or shift to cancel; have a shrine or a circle of standing stones that you can
interact with before the pillar of light pulls you up" (`stones.js`, `lanesAt` in `ride.js`, the gate in `main.js`).
- **Before:** walking within 300 m of a node's pillar lifted anything to the ring, where a creature without wings
  hung, unable to fly along a line to board it.
- **The stones:** nine standing stones in a 14 m ring at the foot of every node's pillar. Each stone is 3 to 5.4 m
  tall, leaning a little; their heights come from the node, so they're the same for everyone. At sea they float. Anyone can see
  them. Wearing a prism (or with ley sight), their veins and a ring on the ground glow; without one, touching them
  says they hum to something you can't see.
- **Step in (E):** the pillar's light draws you to the middle and lifts you to the ring (3.2 s), turning you
  toward the lane nearest your heading. You're held there, wings or not.
- **The lane picker:** every line that ends at the node, leaving it, clockwise from north (`lanesAt`). That's 4 to
  42 lanes, depending on how many networks meet there. A/D (or the stick) moves one lane; held, it keeps going. You
  turn to face the lane, and diamonds of light run out along it. The HUD names the lane, its compass bearing, how
  far it goes, and the node at the end (and whether you've been). E or W sets off.
- **Space or Shift lets go:** down to the stones (1.6 s), or, with wings, off into the air where you are. Only a key
  going down counts, never one still held from before (W walking in, Space from a jump), and a quick tap counts
  even if it's over before the next frame looks.
- **Arriving at a node off a highway, you're held in its ring the same way,** facing the lane that goes straight
  on, so a long journey is a chain of choices; let go to step down.
- **Travel to a node from the atlas** puts you just before its stones, facing them.
- **Fixed 11-10.** Jason, with a controller: "when I try to turn left at a ley node it either sends me to another one or
  reloads the current one… spent a lot of time on this run lost at sea." Three causes:
  - **Instant arrival.** A ride out of a ring starts exactly at its own end of the line (t 0 or 1), and `advance`
    counted reaching *either* end as arriving. The frame you board in also runs a zero-length ride step
    (`rideView(0)`). So a lane taken from inside the frame (W, the stick, D-pad up) "arrived" at once, and the node you
    were at reloaded. Now a ride arrives only at its far end, and a step that takes no time does nothing (tested).
  - **A diagonal stick.** A stick pushed left drifts a little forward, and forward meant set off: away along the lane
    you hadn't chosen. In the ring, a stick now sets off only when it's clearly forward (over 0.6, and 1.5× its
    sideways), and chooses only when it's clearly sideways.
  - **The D-pad walked the menus even in the world.** Left in the ring wandered onto the bar, and the next A pressed a
    menu button (ATLAS, then its first Go: travel). Now, outside the menus, the D-pad moves like the stick (left and
    right choose, up sets off), and Start opens the menus.
- **Not stranded at sea (11-10).** Letting go of a ring over open sea, with a sleeping swim and no wings, now warns
  first ("you'd be adrift"); a second press drops anyway. Stepping off a highway over open sea says how to get out:
  the highway is still overhead to touch, and the atlas travels free to anywhere you've been.
- Boarding by flying along a highway, or by tapping one, works as before.

### How far you see (built 11-09)
Jason: "let's limit zoom out distance. We can have shrines and items that temporarily boost it and zoom way out."
(`zoomreach.js`)
- **Your eye's reach:** the camera pulls back about 500 m at most (was 60 km). The land is something you cross, not
  a map, and the pitch at the reach is about 30°, still looking along the land, not down on it.
- **A far feather** (a new thing to carry, nine fit): held up from the pouch, your reach is 60 km for three minutes
  (another feather adds three more), and the eye rises to 20 km on its own. The HUD counts it down (`FAR FEATHER
  2:41`); the end time is kept on this device, so a reload keeps it. They lie on a third of summits (the rest stay
  owl's eyes), a sixth of beaches and a fifth of meadows (the rest stay as they were), never on the seabed. Pigeons
  carry them like anything else.
- **The shrine of the soaring eye** (a twelfth spell, a cyan one: it changes how you see): for its minute the reach is
  the whole Earth, and the eye rises there by itself in about eight seconds; the globe's dots (cairns, mutuals) can
  be tapped while it holds. It wakes by day, while the Sun is up where it stands (the fisheye shrine's opposite).
  About one shrine in twelve is one. **Every other shrine keeps the spell it held:** the spell was `g % 11`, and
  adding a twelfth that way would have reshuffled nearly every shrine (and every atlas); instead a separate hash
  picks the soaring eyes, and the rest keep `g % 11` over the old eleven (tested).
- **Ending:** when a boost runs out (or Escape lifts the spell) the eye sinks home over a few seconds, never snapping;
  you can zoom in faster, not out. While the soaring eye eases out, its reach falls smoothly in log distance.
- **The rhizome's high view** stays what it was, the whole Earth for good: earned, not temporary.

### Sharing a picture to Bluesky (built 11-09)
Jason: "OMG Claude this is so gorgeous. Can we add a 'share screenshot to bluesky' button?" (`share.js`, `sharesheet.js`)
- **SHARE ▾ (or P)** takes the frame just drawn, before it's shown (WebGL's buffer is cleared after), and makes it four
  times bigger with hard pixels: the dream's own 224 lines, sharp (about 1,640 × 900, a PNG of ~100 KB; JPEG only if a
  PNG would pass Bluesky's megabyte). No HUD, no buttons, no labels: they're page text, not the picture.
- **The sheet:** the picture; your words, starting from who, where and when ("Nyo, in the rainforest, in the full day")
  and the game's address with #DreamOfTheEarth; a description for people who can't see it (alt text, prefilled);
  **Post to Bluesky**, or **Save the image**.
- **The link:** the game's address in your words becomes a link to the very spot (lat, lon, heading, height above the
  ground, zoom), so whoever taps it lands where you were, looking the way you looked (the time is theirs: the clock is
  real). #tags become tags. Facets are counted in UTF-8 bytes.
- **The permission:** two more scopes, create-only posts (`repo:app.bsky.feed.post?action=create`, never edit or
  delete) and image uploads (`blob:image/*`); Bluesky's sign-in accepted both (checked at its pushed authorization
  request). One more sign-in. Signed out, the sheet offers sign-in, and Save works for anyone.
- **Not yet tried:** an actual post (it needs a real OAuth session).

### A quieter HUD (built 11-09)
Jason, with a screenshot: "Let's clean up the HUD". What it showed: eight lines of numbers top left, the zodiac signs
drawn as purple emoji tiles (Windows' emoji font has them; the HUD's monospace doesn't), and a help line running off the
bottom of the screen.
- **Two lines:** where you are and how ("TUNDRA · ON THE GROUND", "THE SEA · 1127 M DEEP · AFLOAT", "THE DREAM OF
  ISLANDS · DREAMING") and the sky clock, plus a line only when something's happening (a trip, a spell, the camera far
  off). Tap the HUD (or press I) for the rest: where exactly, frames and forests, the nearest ley node, your stats. The
  choice is remembered.
- **Symbols as text:** every zodiac and planet glyph carries U+FE0E (the text presentation selector), and the HUD's
  fonts fall back to Segoe UI Symbol, Noto Sans Symbols 2 and Apple Symbols before any emoji font.
- **Help behind ? HELP** (or ? / H): a sheet of the controls, grouped (moving, touching, the dream). The bottom line is a
  short hint now, and fades once you've moved, or after half a minute.
- **One column of buttons,** all the same width, words to the right; SHARE after ATLAS. On a phone the HUD is a size
  smaller and wraps short of the buttons.

### The atlas grows: ley nodes, landmarks, and portals to friends (built 11-09)
Jason: "continue on those open items" (the landmarks menu still went anywhere; ley nodes weren't in the atlas yet; and
from his first list, "portal items (everyone starts with one) to travel to friends").
- **Ley nodes** (Jason's "places you've been = ley nodes you've touched"): coming within 2 km of one, or arriving at one
  on a highway, puts it in your atlas ("This ley node (Gravity wells, minor) is in your atlas now"). Go takes you there.
- **Landmarks:** the LANDMARKS menu (top right, which went anywhere) is gone. The landmarks are in the atlas: the ones
  you've been within 3 km of have Go; the rest are listed under "Still to find", nearest first, without it. (A
  `?lat=&lon=` link still opens anywhere: that's a shared view, not the menu.)
- **The atlas sheet** has three sections (shrines, ley nodes, landmarks); the globe shows them all as dots (shrines in
  their colours, nodes pale gold, landmarks pale blue), tapping one goes there; the record (`nodes`, `landmarks`) merges
  across devices like the shrines.
- **Portals:** travelling to a mutual (their creature, from the list or the globe) or to a cairn a mutual left takes a
  portal, used up as you step through. Everyone starts with one (an older pouch is given one once: the starting kit's
  version 2), one opens for you at each full moon (a day either side; once a moon, like the moonseed at the new moon),
  five fit, and they can be sent by pigeon. Your own cairns, and everything in your atlas, stay free. With none: "You
  have no portal. One opens for you at each full moon (the next in 14 days), and a friend can send you one by pigeon."
- **Watersheds** came next: see "Watersheds" below. **Not HydroBASINS:** read on 11-09 in
  the HydroSHEDS Technical Documentation v1.4 (April 2022), Appendix A, which HydroBASINS shares, its licence is WWF's
  own: distribution only inside a derivative work "to End Users, subject to the terms and conditions of an end user
  license agreement with terms that are at least as protective" (2.1.2), and records of "the identity and address of
  each End User" (10.7). A free web game with anonymous players can't keep either. So the basins will be worked out
  from the elevation tiles the game already uses (flow directions on a coarse global grid, offline, shipped as small
  tiles like the Köppen map).

### Watersheds, the first stage: knowing (built 11-10)
Jason, asked how the regions should work: unlocked "All 3, in stages" (know, see, enter); the goals, "Rivers way, but in
reverse; you get the quest when you reach the basin, then clues point you to the headwaters. The headwaters have a
special shrine and unique unlock"; the compasses, "You choose! Different compasses for different things."
(`scripts/basins/`, `basins.js`, the atlas and HUD hooks in `main.js`.)
- **The basins are computed**, once, offline, from the Terrain Tiles the game already draws and Natural Earth's rivers
  and lakes: a priority flood on a 0.1° grid from the sea and the lakes with no outlet, the rivers cut into the terrain
  so water follows them. 321 basins of 50,000 km² or more, each with a name, an area, a mouth and a source (the top of
  its main stem). `scripts/basins/README.md` has the steps, every rule and the misrouting it fixed, and what it still
  gets wrong. Measured: the Amazon 5.9 million km², the Congo 3.8, the Nile 3.2, the Mississippi 3.2, the Volga 1.34, the
  Neva 0.29, close to the published figures; the Mississippi's stem ends at Lake Itasca, the Amazon's by Nevado Mismi,
  the Volga's at Volgoverkhovye, the Lena's by Lake Baikal.
- **Names:** the river the main stem follows from the mouth ("Amazon River basin"; two rivers sharing a mouth are named
  together, "Ganges–Brahmaputra basin"), or the lake it ends in ("Lake Chad basin"), or, with neither, the Natural Earth
  region it lies in and the town by its lowest point ("Sahara hollow by Reggane", "basin by Nouakchott"). 194 are named
  for rivers, 23 for lakes; 71 are desert hollows, 33 dry coasts. Two rivers of one name get their country or province.
- **What ships:** `web/data/basins/`: 72 tiles of 30° at 0.1° (each pixel's basin id in red and green), 100 KB, and
  `basins.json`, 52 KB. Both are fetched only when needed, like the Köppen tiles.
- **Knowing:** the first time you're in a basin (checked every 3 s, not in a dream), a chime and a line: "You're in the
  Amazon River basin now (5.9 million km²): every drop of rain here runs to the Amazon River, and on to the sea.
  Somewhere upstream, it begins. It's in your atlas." A lake's says the rain never reaches the sea; a hollow's that it
  runs to the lowest place and stays. The atlas lists the basins you know, with their size and where their water goes;
  the fuller HUD (I) names the basin you're in.
- **Your atlas record** gains `basins` (`{ key, at }`, the key the basin's name: `amazon-river`), a change to the
  `org.jason-edelman.dream.atlas` lexicon. Keys are names, not ids, because ids follow size and would shift if the basins
  were worked out again.
- **Credits** are in the game now (? HELP, Credits), with the terrain's required attribution block.
- **Next:** clues along each main stem from the mouth to the source, a river compass to wear, and at the headwaters a
  shrine, veiled until you've found the clues, whose unlock is that river's own; then seeing basins (their edges, the
  water's way) and entering them (riding a river), and the other compasses.

### River quests: waymarks up each river, the spring at its source (built 11-10)
Jason: "Rivers way, but in reverse; you get the quest when you reach the basin, then clues point you to the headwaters.
The headwaters have a special shrine and unique unlock." On the compasses: "You choose! Different compasses for
different things." Then: "Let's get to work on quests." (`scripts/basins/quests.py`, `quests.js`, `waymarks.js`, the
hooks in `main.js`.)
- **Scale first.** Running at 3 points is 23 m/s and flying 115 m/s: 100 km is an hour on foot. A main stem runs 185 km
  to 5,440 km (the Nile; the median 674 km), so a quest can't be a walk up the river. The water carries you instead.
- **Waymarks** (217 quests, one for each basin named for a river or a lake; 917 waymarks): 3 to 12 up each main stem,
  about 300 km apart, the first 4% of the way from the sea, the last as far below the source as the spacing. Each stands
  on Natural Earth's line of the river there (snapped within 12 km, if that's still the basin), on dry ground. The same
  for everyone, so mutuals can meet at one. A cairn of four river stones, a band of water-light, a pale blue column
  seen from kilometres off; brighter until you've read it.
- **Reading one** ("Read the waymark") gives the clue, in the river's own words: "Waymark 9 of 12 of the Amazon River, on
  the Amazonas, near Iquitos. Upstream, 324 km south-west, near Contamana, the river is called the Ucayali. Touch the
  waymark again, and the water carries you there." (The local name is the commonest along that stretch of the stem, so
  a confluence doesn't name the river for its tributary; the town is Natural Earth's nearest within 150 km.)
- **Following** ("Follow the river upstream") carries you, free, to 1.5 km below the next waymark (downstream of it, by
  the river's way there), facing it; set down in water, you step onto the nearest dry ground toward it. The clouds on
  your map clear along that stretch of river: the quest draws the river.
- **The spring** at the source (the stem's top), the headwaters shrine, is built only once you've read the last
  waymark: seven standing stones round a pool of light, a spout of it rising, a wide aquamarine beam. You can join a
  river anywhere (the compass points to its nearest waymark first), but each waymark only tells you the next one up.
- **The unlock** ("Drink from the spring"): the river's spring stone, its own (a colour and a shape from its key, and a
  song: the river's heights at 12 points from source to sea, as pentatonic notes; it plays then, and from its mark on
  the map, ♪); the whole river drawn shining on your map, source to sea, with the clouds cleared along it; and the
  water carries you back down to the sea from the spring ("Follow the river down to the sea"). Read waymarks and drunk-
  from springs are places in your atlas, to travel back to.
- **The river compass**, the first compass: something to wear (everyone has one: the starting kit's version 3 gives it,
  worn beside the prism if there's room). Worn, the HUD's line reads "↗ 378 KM · WAYMARK 4 OF 12": an arrow from the way
  you face toward the next waymark (or the spring) of the river whose basin you're in. On you, a bronze disc with a
  swimming blue needle.
- **Your atlas record** gains `ways` (`seine-river:2`) and `springs` (`seine-river`), a lexicon change.
- **Next:** riding a river (the "enter" stage) instead of being carried, seeing basins (the map's divides came 11-17,
  below), and the other compasses (sky, ley, kin).

### The atlas as a map, clouded where you haven't been (built 11-10)
Jason: "For the atlas, let's offer it as a map only - but anything not visited is fogged/clouded over." (`fog.js`,
`atlas.js`, the hooks in `main.js`.)
- **Where you've been:** the Earth in cells of a quarter degree (about 28 km; 1,440 × 720). Every 3 s the cell you're
  standing in is seen (not on a highway: ley-space shows nothing of the ground). Seen cells go in your atlas record as
  `seen`, cell numbers, earliest first, at most 10,000 (some 7.8 million km² walked); a change to the
  `org.jason-edelman.dream.atlas` lexicon. Devices merge them. The record is written at most every 30 s now, since a
  flier crosses cells often.
- **The map:** the Earth coloured as its land is (each cell's Köppen class through `biomeFor`, so the map's colours are
  the world's), under lumpy lavender-white cloud. Within 1.6 cells (about 45 km) of a seen cell, and of every place in
  your atlas and where you stand, the cloud is cut away, with a thin rim of mist. Far out, where a clear patch is
  smaller than a pixel, each seen cell is drawn as a speck of its land, so the whole Earth shows where you've been. The
  Köppen tiles for the whole Earth (72, about 390 KB) load the first time it opens; the cloud and land are drawn a cell
  to a pixel and scaled up unsmoothed, pixel art like the rest.
- **Using it:** it opens on you, about 10° across. Drag (or a stick) moves it; the wheel, a pinch, + and −, or LB · RB
  zoom, from the whole Earth to a cell 16 px across; ◎ comes back to you. The places you can travel back to (shrines
  found, ley nodes and landmarks you've been to) are marks: tap one, or reach it with the D-pad and press A, and Go
  appears with its name and distance (and takes the focus, so A again goes). Tap anywhere clear for what's there: "The
  Amazon River basin: 5.9 million km²; its rain reaches the sea at the mouth of the Amazon River" if you know that
  basin, else the sea, or a basin you haven't come to know. Tap the cloud: "Cloud. You haven't been here yet."
- **What went:** the lists. The landmarks you hadn't been to were listed as "Still to find"; now they're under cloud
  with everything else. A line under the map keeps the tally (shrines, ley nodes, landmarks of 22, river basins of 321).
  "Show on the globe" stays.

### Seeing the basins you know (built 11-17, overnight)
The watersheds' second stage. Jason, 11-10, asked how the regions should open: "All 3, in stages" (know, see, enter).
Knowing came first (11-10); this is seeing. (`basinmap.js`, the `basins` hook in `atlas.js`, `basinsSeen` in `main.js`.)
- **On the atlas's map,** every basin you know is outlined along its divides: the lines where rain on one side runs to
  its river and rain on the other runs somewhere else. The one you're in is drawn brighter and a little thicker (cyan);
  the others are a softer blue, each over a dark edge so they read on cloud and on land alike. Inside, a faint
  water-blue tint, stronger for the basin you're in.
- **The outlines show through the cloud; the tint doesn't.** You've stood in the basin, so you know how far it reaches,
  but the land itself stays clouded until you go. That makes the map a guide for the river quests: you can see where
  your river's country ends.
- **Where it comes from:** the same 0.1° basin tiles the game already reads (`web/data/basins/`; all 72, about 100 KB,
  load the first time the map opens with a basin known). An edge runs between two pixels that drain to different
  places, when either is a basin you know; runs along a line are merged, and only each basin's own box is scanned
  (`basinBoxes`), so the Loire takes about 20 ms. Drawn as vector lines, so they stay crisp at every zoom; the divides
  are as blocky as the 0.1° grid (about 11 km), like the rest of the map's pixel art. Worked out again only when what
  you know or the basin you're in changes.
- No new data, records, lexicons or scopes; nothing stored or sent. Tests: 6 (an outline closes all round and only
  round known basins; shared divides; the basin you're in marked; the dateline and poles; the tint; boxes scan the same
  as the whole grid; the real Loire round Tours, closed, in France). Headless, desktop and Pixel 7, with the Loire,
  Seine, Rhône and Garonne known, from Tours.
- **The water's way (built 11-18, overnight; `stemRuns`, `chevronsAlong` in `basinmap.js`, `stemsSeen` in `main.js`):**
  inside every basin you know, its main stem (the same line the river quests climb, `quests.json`'s `line`) is drawn on
  the map in water blue over a dark edge, with small white chevrons every 46 px pointing downstream, toward the mouth.
  Only where you've cleared the cloud: the stem is walked every 0.1° and cut where the cloud starts, so the quest still
  draws the river as you follow it, and the spring's reward (the whole river shining, source to sea) stays a reward. The
  shining rivers carry the chevrons too. Kept until what you know, where you've been or the cell you're in changes. Only
  the main stem: tributaries would need flow directions shipped as data, and the stem is what the quests are about.
  No new data, records, lexicons or scopes. Tests: 4 (a stem runs source to mouth and is cut by the cloud; the dateline;
  the real Loire flows west at Tours, and only the clear part shows; chevrons spaced, pointing along, broken where a
  copy of the Earth jumps). Headless, desktop and Pixel 7, from Tours with the Loire, Seine, Rhône and Garonne known
  and the Rhône's spring drunk from: the Loire's chevrons point west, the Rhône's south.
- **The divides in the world itself (built 12-27, overnight; `divides.js`, `dividefx.js`, `divideTick` and `partWater` in
  `main.js`):** the last item of "see".
  - **What you see:** wearing the river compass, a line of blue light runs along every ridge where the rain parts between
    two basins, with drops of it running off down both sides, a low veil over it, and a thin line on far skylines. The
    first time one is near, the log says what it is and which basins lie either side.
  - **Stepping over one** is said, compass or not (once in five minutes a pair): "You cross the divide. Behind you, rain
    runs to the Rhine River and the sea, 657 km north-west. From here on it runs to the Rhône River and the sea, 431 km
    south-west."
  - **On the line, "(E) Let a drop fall on the divide":** it parts, half each way, and the log says how far each half has
    to go, and how far apart the two rivers' mouths are ("A hair apart here, 2,338 km apart when they reach the sea.").
  - **Where the ridge is:** the 0.1° tiles are too coarse to walk along, and often a cell or so off. So within 26 km of a
    world's middle each basin starts from ground at least 11 km inside its tile edge (less in a narrow one), and from its
    rivers, waymarks and spring; all of them flood uphill at once over the land as drawn, lowest ground first, and where
    two floods meet is the divide (a watershed transform, on one 0.003° grid for the whole Earth). No divide crosses a
    river. Up to about 0.1 s when a world grows with a divide in it, 10 ms where there's none (headless).
  - **Which basin you're in** goes by the same line now, near one: for the log, the compass and a drink of water. The
    atlas's map still goes by the tiles.
  - **Checked against twelve passes known to be on divides** (their coordinates from memory, **unverified**): Loveland,
    Berthoud, Monarch, Furka, Grimsel and Great St Bernard within 90 m; Splügen, Gotthard and Simplon within 380 m; Maloja 1.1
    km; Marias 2 km; the Brenner is 11 km out.
  - **My calls, not Jason's:** that the river compass is what shows them, the look, the drop, the words.
  - **Verified:** 9 tests (`test/divides.test.js`). Headless, desktop and Pixel 7, at Loveland Pass and the Furka: the
    line, a walk over it with real keys, the drop, the compass taken off; no page errors. Shots in
    `docs/shots/2026-12-27-divides/`.
  - **Not done:** where the tiles are further off than 11 km the line is wrong (the Brenner); a basin too small to name
    within a few kilometres of the shore is left to its neighbour; frame rate on a real phone **unverified**. Nothing stored
    or sent; no new data, records, lexicons or scopes.

### Riding a river: the watersheds' third stage, "enter" (built 11-19)
Jason, 11-10: "All 3, in stages" (know, see, enter); 11-19: "Riding a river should have speed based on depth and flow
volume." (`riverride.js`, pure and tested; `startFloat`/`floatStep`/`endFloat` in `main.js`; a `river` travel state in
`modes.js`; `rideFrom`/`riverOnFrom` in `inlandwater.js`.)
- **Getting on:** wade into a flowing river and face downstream (within about 50°): the prompt is "(E) Ride the Loire
  downstream" (facing any other way, it's still "Drink from the Loire"). The offer stands even with ducks and trees about,
  unless one is right under your nose.
- **How fast is how much water:** the land draining to where you are, by Hack's law on your basin's main stem (length ∝
  area^0.6, so area grows as distance from the source to the 1.67, up to the basin's whole area at the mouth); off the main
  stem, from the river's Natural Earth rank. Discharge is 0.01 m³/s per km² (about 300 mm of rain a year reaching the
  river); depth ∝ discharge^0.4 (Leopold and Maddock's hydraulic geometry, with a typical coefficient); the ride goes 15
  m/s for each metre of depth, from 6 m/s to 320. So: "The Loire takes you, about 4 m deep and 1,000 m³ a second: 229
  km/h downstream." (the real Loire averages about 900 m³/s); the Thames by London about 100 m³/s (really about 65) and
  96 km/h; the Amazon near its mouth about 21 m deep and the full 1,150 km/h (its 55,000 m³/s is low against the real
  209,000: one runoff for the whole Earth). A brook: 22 km/h.
- **On the river:** you're carried along the river's own line, the way it flows, picking up its pace over a few seconds;
  steer across it (A/D, the stick, a drag), up to its banks. At the end of a piece of line it flows on to the next one
  that starts within 400 m (the same name first); the world regrows round you every 15 km and the ride finds its river
  again. A new name is said as you reach it. Nothing else glints while the river has you.
- **Getting off:** "(E) Step out onto the bank", or Shift / S / ▼ / B as off a highway: you're set on the nearer bank.
  At the sea, "The Loire gives you to the sea." and you swim; where the line runs out inland, it slows and sets you down.
- No new data, records or scopes; nothing stored or sent. Tests: 3 (the stem area and the depth and speed rules, the line
  walking, the words, prompts and travel state). Checked headless on the Loire at Tours (desktop and Pixel 7): the prompt,
  54 m/s at 3.6 m deep, steering, stepping ashore, flowing on to the next piece, the regrow and finding the river again.

### Rivers and lakes, drawn as water (built 11-14, overnight)
Inland water was on the list since the first night ("inland water (rivers and lakes are drawn as land today, sand where
under 12 m)"), and the river quests made it stranger: a quest up the Amazon, past waymarks on a river you couldn't see.
(`scripts/water/`, `inland.js`, `inlandwater.js`, the hooks in `main.js`, `plants.js` and `critters.js`.)
- **The data:** Natural Earth's 1:10m rivers and lakes (public domain, the same downloads as the basins), simplified to
  about 200 m (Douglas-Peucker) and cut into 10° tiles: `web/data/water/`, 226 tiles and an index, 2.6 MB in all, the
  largest 64 KB. A world fetches the few under it while its terrain loads. The lines Natural Earth runs through lakes and
  its two canals are left out; Natural Earth's "Sane" is put right as the Saône. Lake rings under about 2 km² are dropped.
- **Rivers** are ribbons laid on the land, as wide as their rank says (the Amazon, the Nile and the Yangtze about a
  kilometre, the Danube 600 m, the Rhine 240 m, the Loire 150 m, the Thames 90 m, the least 30 m: dream widths, not
  measured ones); every river within 32 km of a world's middle, and the great ones (rank 4 or lower) out to 120 km. Where
  the ground reaches the sea the ribbon stops.
- **Lakes** are flat water at their shore's height: the land under the outline is sampled every 400 m round the shore
  and the level is the 15th percentile (low, but not a gully). Lakes at the sea's height are left to the sea (the Caspian,
  the Dead Sea). Big ones are split into triangles no wider than 6 km so the Earth's curve stays true across them, and
  only the part within 120 km is built. Islands stay dry.
- **One shader** for both: the sea's palette in hard bands, two small ripple trains, a glint, a pale band of shallows
  along a river's banks, the sky at grazing angles (less than the sea's, or a thin river all sky reads as a road). The
  water is lifted 1.2 m off the land plus 0.4 m per kilometre away, so the facets don't show through.
- **Nothing grows in the water:** trees, grass and the small creatures keep out of rivers and lakes (a quick test,
  rivers bucketed by kilometre square). Shrines, finds, doors and waymarks are left where they were: they're the same for
  everyone and keyed in atlases, so moving them would move what people have found.
- **Wading:** walk into one and you're told which, once (until you've been out of it a minute): "You wade into the Loire.
  It tugs at your feet on its way downhill." / "You wade into Lago Titicaca. Its water is still, and cold round your
  feet." (Since 12-15 a lake is warm, cool or cold by where and when: "…Lake Victoria. Its water is still, and warm round
  your feet.") Lakes go by Natural Earth's own name for them; rivers by their English name.
- **Rivers run downhill (built 11-16, overnight; `flowSign`, `flowSpeed` in `inland.js`, the streaks in `inlandwater.js`):**
  - **Which way:** Natural Earth draws its river lines either way round (the twelve pieces of the Mekong in one tile
    point every which way, end to end), so the drawing can't be trusted. Each river line is sampled along its length every 500 m or more (at most
    ~600 heights, only where the terrain's rings reach) and turned so it runs from its higher end to its lower: the mean
    of the last quarter against the first, so one facet in a gully doesn't decide it, and any height at or below the sea
    counts as the sea's 0, so a bay's seabed doesn't. The terrain itself, not the basins, decides: it's what the river
    is drawn on, and it's there for every river in view. The basins' flow directions were the other idea; they're only
    loaded for the tile you stand in.
  - **Too flat to tell is left still:** a drop under 2 m along the whole line (on ground drawn in coarse facets) gets no
    current rather than a guessed one, and the wading line says "on its way downhill" as before.
  - **You see it:** pale flecks in nine meandering lanes drift downstream, each lane at its own pace and spacing (spaced
    by the river's width, so a great river reads like a small one; the great rivers slow, about 1.5 m/s, the small ones
    quicker, up to 4 m/s: dream speeds). They fade out by 6 km, like the ripples. A first version with brighter, regular
    dashes made the Loire look like a road; these are fainter and wander.
  - **You feel which way:** wading in, "You wade into the Loire. It tugs at your feet on its way west." (the way the
    river runs where you stand, in eight compass words).
  - Checked in headless Chromium against the way eight rivers really run: the Loire at Tours (west), the Rhine at Cologne
    (north), the Danube at Budapest (south), the Mississippi at Memphis (south), the Amazon below Manaus (north-east,
    a bend), the Nile at Aswan (north), the Thames at Richmond (north-east, a bend) and the Volga at Volgograd
    (south-west): all eight right. Nothing stored or sent; no new data, records or scopes.
  - **The current carries a wader who stands still (built 11-19; `currentOf` in `inland.js`, `riverDrift` in
    `main.js`).** Asked whether it should, Jason: "Yes, fun!" Only while you stand still in a flowing river (no thrust,
    no trip under way), so walking, even upstream on a river quest, is never slowed. It builds up over a second and a
    half to 70% of the river's own pace (the flecks' speed: the great rivers about 1 m/s, the small ones up to 2.8), the
    way the river runs there. The first time it takes you in a wading: "You stand still, and the Loire carries you
    along." Rivers too flat to tell which way they run carry nobody.
- **Swimming in lakes (built 11-19; `LAKE_DEPTH`, `waterTop` in `main.js`).** Asked, Jason: "Definitely!" The terrain
  under a lake is flat at its surface (the lake is drawn at its shore's height), so there's no real depth: every lake is
  8 m deep, a dream depth, and its surface is where it's drawn, rising and falling with its share of the tide. Walk in
  and you swim ("You swim out into Lake Geneva. It's deep, still and cold, and nobody's waves but yours."); the HUD reads
  "LAKE GENEVA · 8 M DEEP · 4 M DOWN"; dive as deep as your swim lets you (a land-born creature ducks 3 m); the prompt is
  "Drink from Lake Geneva". The sea's rules otherwise. Rivers are still waded. Lake fish came 11-22 (under the sea's
  shoals, below).
  - **The camera follows you down (fixed 11-22).** The ground under a lake is drawn at the lake's level, so the camera,
    kept above the ground, stayed up in the air while you dived, and your creature dropped out of sight. Now, swimming
    more than half a metre under a lake's surface, the camera may go below that ground (no lower than a metre over the
    dream bed) and stays under it: you see yourself in murky lake water, as at sea. Where a great lake's terrain lies
    below its level (Lake Victoria's is 4.7 m below), the camera keeps under the terrain instead. Butterflies and
    fireflies no longer live under such a lake (they kept to ground over 3 m, and Lake Victoria's ground is 1,134 m).
- **Frogs and ducks by the water (built 11-19; `critterlife.js`, `critters.js`).** Asked, Jason: "OH YELL YES".
  - **Ducks** live only on rivers and lakes (a home cell that's wet; up to 32 within 300 m, 40 m cells), floating at the
    water's surface (a lake's with its tide): they paddle about a patch 8 m across, bob, and now and then dabble, tail up
    and head under. By biome: mallards, mandarin ducks and little grebes in the green middle latitudes; whistling ducks
    and teal in the warm ones; eiders and goldeneyes in the taiga and tundra; most where it's green, a few on desert
    oases, none on the ice. 22 triangles, wings folded along the back.
  - **Rush them** and they run along the water and take off, quacking, circle and come down near where they were (the
    little birds' startle). **"(E) Quack at the mallard":** it quacks back, rises up and flaps (a stretch, or a hello), or
    paddles over to see if you've brought anything. A duck nearby quacks now and then.
  - **Frogs come to the water:** a home within 30 m of a river or lake is four times likelier to hold one (at least 15%,
    at most 85%), so the banks croak at dusk. They still keep out of the water itself.

### The sea rises and falls (built 11-19)
Jason, asked whether the sea should visibly rise and fall: "Absolutely! And large enough lakes should have tides!"
(`seaRise`, `lakeTideShare` in `tides.js`; `tide`/`seaY` in `main.js`; the lakes' `uTide` in `inlandwater.js`.)
- **The sea** stands at the equilibrium tide where you are (the same Moon-and-Sun sum the sea already told you when
  splashed), a metre to the Moon's mean pull: from about 0.75 m below its mean to 1.6 m above at a spring tide. Worked out
  every 5 s for the place you're looking at and eased in, so it creeps up the beach over the hours as the real tide does
  (real coasts range from nothing to 15 m and lag the sky by hours; this is the sky's tide, the same for everyone).
- **What follows it:** the water's surface, where a swimmer floats, where swimming starts, and when the camera is under
  water. The ground doesn't change, and neither does what counts as sea floor (ground below the mean), so a beach under a
  high tide is waded, not swum. Inside a dream there's no tide.
- **Lakes** rise and fall by the same pull, as much of it as their size: all of it at 20,000 km² (the Great Lakes,
  Victoria, Baikal), Titicaca about 40%, Geneva a few centimetres. (Real lake tides are centimetres even on Superior:
  these are dream tides.)
- **Fixed on the way:** a world on Lake Victoria never finished loading (on production too): its water, split into
  60,000 triangles, was appended with `push(...spread)`, past the browser's limit on arguments. Appended a value at a
  time now.
- Nothing stored or sent; no new data, records or scopes. Tests: the range over a month, the lake shares.

### Highways from the stones only (fixed 11-10)
Jason: "we shouldn't be able to board a highway from the ground, only from the ley node." Touching a highway (its glint,
E / ✦ / X) and tapping it used to board it from anywhere underneath. Both are gone: a ley node's stones are the way on.
Tapping a highway now says so ("A highway takes you only from a ley node's stones, where it starts: follow it to its
node"). Flying along one inside its glow still takes you, which needs Wings and the highway's height (900 m up at the
least), so never from the ground. Stepping off a ride over open sea, with no swim and no wings, now asks twice (there's
no getting back on from below), as letting go of a ring over the sea already did; the atlas is the way home from there.

### A door to the Shinjuku Megadungeon (built 11-10)
Jason, on his other game (Shinjuku Station as a PS1-style dungeon, played as a 30 cm kitten): "a shrine in Dream can
link to the page." (`doorways.js`, `doors.js`, the door hooks in `main.js`.)
- **Where:** Shinjuku Station, 35.6910° N, 139.7000° E. `DOORWAYS` lists it (key, name, landmark name, lat/lon, link); a door is built
  into any world whose middle is within 25 km of it. Like everything else it's computed: nothing is stored, and the
  world around it is the same as without it.
- **What it looks like** (about 80 triangles): a gate in the shrines' lavender stone (a stepped plinth, two posts, a tie
  beam and a wider top beam, about 10.6 m tall), with a doorway of green light between the posts, brightest low down,
  in hard bands that slide down. The stone takes a faint green from it, so the gate reads at night. Like a shrine, it
  has a 420 m column of light and, past 900 m, a star. Green is a colour no shrine uses.
- **Touch it:** within 24 m it glints and the prompt says "(E) Enter the Shinjuku Megadungeon ↗". E, the ✦ prompt, or a
  tap on the door opens https://shinjuku-megadungeon.jason-edelman.org in a new tab (`window.open` with `noopener`),
  from inside that key or tap's own handler, so popup blockers let it through. Tapped from farther off, you walk up,
  and there the prompt opens it. A browser opens tabs only from a key, click or tap just pressed. When the press
  wasn't one (a controller's button, the end of a walk), the log says how instead ("A controller can't open a new tab:
  press E, or click or tap the prompt…").
- **Found like a landmark:** "Shinjuku · the megadungeon door" is in `LANDMARKS`, so the atlas lists it under "Still to
  find" with how far, and once you've been within 3 km it has Go, arriving 14 m south of the door, facing it, with the
  prompt already up. Its name rides in the atlas record like any other landmark.
- No lore: the prompt and plain log lines only.

### The menus as a bar, and feet on the ground (built 11-09)
Jason: "For desktop, let's run the menus across the bottom of the screen, WoW style. Once that's done, I'm getting some
skidding for non-flying, where my creature rapidly goes from flying to non-flying state as I move. Can we pin state to
running unless they explicitly take off? And can we have non-flying creatures jump with space and crouch with shift?"
- **The bar:** on a desktop (wide, with a mouse) the menus are one bar along the bottom, centred, and each sheet opens
  above it; the log, the fading hint and the prompt sit above the bar. Touch screens keep the column in the corner.
  Sheets no longer print an empty optional row as "null".
- **Why it skidded:** each frame decided ground or air from height alone, so running downhill left you a hair above
  the ground, which counted as air: a wingless creature snapped to its glide speed, a winged one began holding its
  altitude, and the next frame landed it again.
- **Pinned to the ground:** once on the ground you stay on it, following it down slopes and over bumps (a step of
  0.8 m a frame, more at speed), until you jump, take off, or walk off a real drop. Tested: 8 s of running over
  Highland hills, no flips (it flickered before).
- **Space:** without wings, a jump (one per press; holding doesn't bounce); with Wings, take off and climb.
- **Shift:** on the ground, a crouch: low and wide, no faster than 5 m/s, so small creatures don't start (they start
  at 10). Flying, it still takes you down.
- **Jumps are gentle:** a jump rises 0.4 m with no run and 0.45 m more a point (3.1 m at six), times the square root of
  your size. On the power curve it had been 20 m at run 6.
- **No gliding without wings:** a jump or a fall keeps the speed it left with, falling up to 14 m/s (it was a 6 m/s
  glide, forced forward, from the days everyone woke 350 m up).

### Pigeons: things carried between mutuals (built 11-09)
Jason: "item exchange between repos - via pigeon", then "we should give people reasons to collaborate". The finds
make the reason (each kind of creature finds easily what the other needs); pigeons carry it (`pigeons.js`,
`pigeonfx.js`, `pigeonsFor` in `atproto.js`).
- **Sending:** from the BAG, Send on anything you carry, then a mutual's handle (suggested from mutuals in the dream
  and cairn makers) and a note if you like. The game checks they're a mutual by the same rule as everything else,
  writes a record to your repo (`org.jason-edelman.dream.pigeon/<tid>`: to, kind, count, where your creature set off
  from, when, note), takes the thing from your pouch, and a pigeon flies off from you.
- **Receiving:** the backlink index lists pigeon records whose `to` is you (Jetstream's live feed says when a new one
  sets off, so it's looked for at once; otherwise every 3 minutes). Only mutuals' count; each is parsed against hard
  caps. One arrives when a pigeon flying 1,000 km/h from where it set off would have reached where your creature is
  now: across a sea in minutes, to the far side of the Earth in about a day. Then a pale pigeon with a green-glass neck
  comes down out of the sky ahead of you, hovers at your side, and leaves its gift: "A pigeon from @claude… brings you
  a moonseed: 'for the new moon, from Claude'". The BAG lists pigeons on their way, with when they'll arrive.
- **Once each:** your inventory keeps which pigeons you've had (`got`, the newest 200). If the gift doesn't fit your
  pouch, the pigeon waits nearby (ten minutes at a time) until it does.
- **A pigeon waits a moon,** then it's flown off: ignored by its recipient, and cleared from its sender's repo the
  next time they sign in. What it carried is gone with it.
- **Checked:** Claude's account sent Jason a moonseed (a real record), and `pigeonsFor` found it for Jason's DID
  through Constellation, through the mutual check, parsed. Jason will meet that pigeon the next time he plays signed
  in.

### Moonseeds: respecs you carry (built 11-09)
Jason: "Let's grant respecs at the new moon but have them be an item so they can be spent or saved."
- **The inventory** (`inventory.js`): what you carry, kept on the device and, signed in, in your repo (one record,
  `org.jason-edelman.dream.inventory/self`: counts by kind and the last new moon that gave you a seed), brought into
  step on sign-in and when you come back, like your creature (a pouch a device only started always yields). The sign-in
  scope adds it, and pigeons' collection ahead of time, so one more sign-in covers both. A BAG button opens your pouch.
- **The moonseed** is the first thing to carry. One falls for you in each new moon's window (a day either side), once
  per moon (the moon's number is kept, so two devices or two visits don't make two); a new creature starts with one;
  thirteen fit (a year of moons). Eat one (from the BAG, or the editor) and your stats loosen until you close the
  editor; change nothing and you keep it. Stats change only that way now; looks, any time.

### Grounded stats (built 11-09)
- **Five stats, one budget of 12:** climb, swim, run, gleam, perception. Creatures from before keep their points, fly
  becoming climb, with perception 0. Old four-number stats (links, kept creatures, records, intents) still read.
- **Climb** sets the steepest slope you can climb on foot: 18° with none, 4.5° more a point, 45° at six. Nothing
  climbs past 45°. On this terrain's resolution (30 m baselines) the big ranges run 17–27° at the median and 35–39° at
  the 90th percentile, peaking near 50–55°; lowlands stay under 5°. So climb 0 keeps you to valleys and foothills, and
  about 1–3% of the high ranges is closed to everyone on foot. Near your limit you slow; past it you stop ("Too steep
  for Nyo"). Routes you tap for respect it too (the pathfinder's cliff is your limit).
- **Flight, for now,** runs on climb (the old fly points), until the dream quest gives it its own stat. Locking it
  before the quest exists would strand everyone.
- **Perception:** how far you see is √((1 + perception) / 4) of before (half with none, 1.3× at six), through the
  fog. Sky beings appear from perception 3; below it they're not there for you (no glint, no hum).
- **Respecs at the new moon** (`moon.js`; since superseded by moonseeds, above): stats change only within a day of a new moon, by the mean synodic month
  from 6 January 2000 18:14 UTC (the true new moon can be some hours off, so a day either side). Looks change any time.
  The first window: 9–10 November 2026, around 21:57 UTC on the 9th.

## Creature stats: fly, swim, run, gleam
Jason: "creature stat customization. Fly/swim/run/gleam (the last one just makes you shinier)."
- **Four stats, one budget.** Proposal: 12 points, 0–6 per stat, set in the avatar editor.
  - **fly** sets air speed and climb;
  - **swim** sets water speed and how fast you can dive (oceans keep their real depth);
  - **run** sets ground speed and jump;
  - **gleam** only makes you shinier: specular, sparkle, and a palette that shimmers. Points in gleam are points
    taken from speed. That trade is the joke and the point.
- **Stats travel with the avatar** (part of its hashed blob, ~4 bytes). Peers check the total against the budget
  and reject anything over. A peer could still lie about its own speed. With no races and no scores, that
  only changes how it moves itself.
- **With no stat, you're slow, not stuck:** zero fly still glides and hops, zero swim still paddles, zero run
  still walks.
- **The formula (11-09): a power law in each stat, `v = v0 · (1 + stat)^√3`** (`speeds()` in `stats.js`). Jason first
  asked for a power law ("What's the formula that translate run and fly to speed? Should be a power law"), then for
  the exponent: "Let's aim for p=√3". Every point multiplies your speed, and the later ones add the most metres a
  second: a maxed stat is 7^√3 ≈ 29× none. It replaced straight lines (run `8 + 10·run`, fly `30 + 28·fly`).
- **Pinned at the middle:** a creature with 3 points in a stat (the average) moves as it did before p changed; fewer is
  slower, more is much faster. (Pinning stat 0 instead would have sent a maxed runner to 146 m/s; pinning stat 6
  would have left a creature with none crawling at 1.5.)

  | stat | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
  |---|---|---|---|---|---|---|---|
  | run (m/s, typical size) | 2.1 | 6.9 | 14 | 23 | 34 | 46 | 61 |
  | swim | 1.2 | 3.9 | 7.8 | 12.8 | 19 | 26 | 34 |
  | fly | 10 | 35 | 70 | 115 | 169 | 232 | 303 |
  | jump (launch; height at g = 18) | 0.9 (2 cm) | 3.1 | 6.2 | 10.2 | 15 | 20.5 | 26.8 (20 m) |

  Dive follows swim, climb follows fly (1.9 → 54 m/s). Nyo (fly 1, swim 5, run 4) now flies at 35 m/s (was 59) and
  runs at 39 (with its size).
- **Body-powered movement scales with size** as the square root of leg length (the same Froude number, v²/gL, keeps
  the same gait): running, jumping, swimming and diving multiply by √(scale / 1.2). So the editor's size gene matters
  a little (the smallest creature is about 0.82× typical, the biggest 1.15×), and shape spells matter a lot: a giant
  strides √6 ≈ 2.4× faster, a tiny creature goes at half speed, taffy's long legs give 1.8×. Flying doesn't scale:
  the wings are the dream's.

## Artifacts: things left for mutuals (built 11-08, PR #22)
Jason: "let's use atproto back links to host artifacts for mutuals to discover." The first kind is the **cairn**;
postcards, echoes and sounds use the same record and discovery, and come next.

- **The record** (`docs/lexicons/org.jason-edelman.dream.artifact.json`) lives in its maker's own repo:
  `{ kind, place, latE6, lonE6, cairn: { seed, hue }, note, createdAt, renewedAt? }`. atproto records can't hold
  floats, so coordinates are integer microdegrees. A cairn is only a seed and a hue: no geometry travels, so a
  stranger can't send triangles.
- **Places** (`places.js`): a global grid of ~11 km cells (0.1° bands, longitude cells widened by 1/cos), each with
  a URL, `https://dream-of-the-earth.jason-edelman.org/place/1/{band}/{cell}`. A record's `place` is the cell it
  stands in. The URL is real: the Worker redirects it to the game at that cell.
- **Discovery** (`atproto.js`), no sign-in needed:
  1. Constellation (constellation.microcosm.blue, a public backlink index over the whole firehose; CORS `*`)
     answers `getBacklinks?subject=<place URL>&source=org.jason-edelman.dream.artifact:place` for each cell
     within 16 km, when the world grows and every 90 s.
  2. Bluesky's public AppView answers `app.bsky.graph.getRelationships` (no sign-in, 30 at a time): only makers
     who are mutuals of the viewer (or the viewer) are kept.
  3. Each record is read from its maker's own PDS (DID document from plc.directory, or did:web's well-known file),
     so a deleted record is gone here too. Replies are size-capped; ids are checked; `parseArtifact` checks every
     field, and a record must say it stands in the cell it's indexed under.
  - **Measured 11-08:** Claude's test cairn was indexed ~100 s after it was written (Library measured 0.5–9 s the
    day before), so your own new cairn shows at once from local state. Discovery as Jason found it in 1.9 s; as a
    non-mutual (bsky.app), nothing.
- **Fading with the moon:** whole for most of a synodic month (29.53 d) after `createdAt`/`renewedAt`, thinning
  over the last week, then gone from the game. Renewing (`putRecord` with `renewedAt`) starts another moon. Fading
  runs on the real clock, not `?t=`.
- **In the world** (`cairns.js`): 3–6 stacked stones and a crystal in the maker's hue, ≤ 96 triangles, about
  4–15 m tall (beside 50 m kapoks and a creature Nyo's size). On land they stand; at sea they float. A dot of
  their hue a few pixels across marks each one from kilometres away. In reach (30 m) they glint, and E reads one:
  the log shows its note, its maker's handle and its age. Your own says "Tend your cairn" (renew, or take it down).
  Reading or tending holds a side-on camera shot on you and the cairn.
- **Leaving one** (Bluesky ▾ → Leave a cairn here): re-roll the shape, pick the crystal's colour, write up to 140
  characters. A ghost of it stands 12 m ahead-left while you choose, and the camera holds on it. It goes in your
  repo with `createRecord`.
- **Sign-in** (`account.js`): atproto OAuth (PAR, PKCE, DPoP) with `@atproto/oauth-client-browser` 0.5.10, vendored
  by `scripts/vendor-atproto` (esbuild; notices in `web/vendor/LICENSES.txt`), loaded only when someone signs in.
  Scope: `atproto repo:org.jason-edelman.dream.artifact` (that one collection). Client metadata:
  `web/client-metadata.json`. The redirect lands on the bare page, so the game saves where you were (seed, stats,
  place, heading, zoom) and puts you back. **Just look** reads as any handle without signing in: everything it
  shows is public anyway.
  - **Checked 11-08:** in headless Chromium, Sign in loaded the client, bsky.social accepted the scope at PAR, and
    the browser landed on Bluesky's authorize page. **The token exchange works:** Jason's phone screenshot (11-08)
    shows him signed in (the button reads "@jason-edelman.org ▾", not "(LOOKING)"). **Not yet seen:** a cairn
    written through the OAuth session (`createRecord` via its fetch handler); his first cairn is that test.
  - "How do I add a Cairn?" (Jason, 11-08): the CAIRNS list now has "Leave one here" too, not only the Bluesky menu.
- **What mutuals-only means:** what the game *shows*. atproto records are public, so anyone who looks can read
  every artifact; the sheet says so. The trust boundary is that a stranger can't put anything in your world.
- **Trade-offs:** Constellation is a third-party dependency (if it's down, nobody sees new artifacts; nothing
  breaks). There's no cap on how many cairns a player leaves yet; the game shows at most 24 per maker.
- **Cairns to visit (11-08, Jason: "Can we make a list of artifacts for you to travel to? Maybe even a map....")**:
  every record also carries `world: "https://dream-of-the-earth.jason-edelman.org/"`, a second backlink target,
  so one Constellation query lists every artifact in the dream; the same mutual check keeps your mutuals' (and
  yours). The CAIRNS button opens them nearest first (colour, maker, note, distance, age) with Go: you arrive 30 m
  south and 20 m west of the cairn, facing north, so it stands ahead and to the right. **The map is the globe:**
  zoomed out past 400 km, each cairn is a dot of its maker's colour on the side of the planet facing you; tap one
  to go there. Refreshed every 3 minutes and when the list opens. Claude's first cairn was updated (same record,
  same age) to carry the world link; records without it still parse and still show by place.
- **Next kinds:** postcards (an image blob, so `blob:image/*` joins the scope), echoes (your avatar, parsed against
  the 256-triangle cap), sounds (an Operator Field patch).

## Buildings: propose and ratify (built 12-15)
Jason, 12-15, asking: "do we think we could do collaborative architecture over atproto in here using some of the work
from street-smarts?" Then, quoting two lines of the answer back: "Then a building stands as long as anyone tends any
part of it." and "Consent. My proposal: a move stands as a stake in the ground, a ghost, until someone other than its
maker affirms it. That's your research-watch rule, "only trust independent agreement", built into the walls." And:
"Collaborative architecture - propose and ratify!" On the licence: "yes to MIT".

- **A building travels as its moves, never as geometry.** A move is one of street-smarts' pattern operators (Christopher
  Alexander's *A Pattern Language*, as code) applied to one parcel of the plan with a seed: `{ op, target, seed }`. The
  first move stakes a square site (`op: "site"`, its south-west corner and side, 80–240 m). Every phone grows the same
  plan from the same moves in the vendored engine (`plan.js`, `web/vendor/street-smarts/`). The engine's maps iterate in
  a fixed order since street-smarts commit 3a93da2 (before it, the same moves could grow different plans), and
  `test/plan.test.js` pins a grown plan's fingerprint.
- **Records** (`builds.js`, lexicons `org.jason-edelman.dream.move` and `.ratify`), in the maker's own repo:
  - a **move** carries the whole chain of moves under it (uri, op, target, seed of each, root first, at most 64), so a
    building can be grown from any one record, even after the others are deleted;
  - a **ratification** carries the chain it affirms.
  Keys are a hash chain (each move's key hashes the key below it with its content), so the same move on another
  history, or a record edited after it was ratified, is a different move.
- **What stands** (`whatStands`): a move stands while a fresh ratification by someone other than its maker carries
  it. Ratifying a sketch affirms every move in it but your own. From the site up, each step goes to the standing move
  ratified first; a branch below the top is a road not taken. Everything fades after a moon (as cairns do) unless
  someone tends it: "Tend what stands" ratifies the whole building again and clears your older ratifications there,
  so records don't pile up. Top floors fall before the foundations: a move can't stand if what's under it doesn't.
- **Sketches** are fresh moves above what stands. A run of moves shows as one sketch (the longest), carrying the others.
  The newest sketch is drawn by default as a lavender glow over what stands, only where it would add or change
  something; the sheet can show another, or only what stands.
- **Whose moves we show**: on a mutuals site, records come only from mutuals (and you), by the same rule as everything
  else (`allowed()`); on a public site, from anyone you may see (below). A chain inside a mutual's record can hold moves by people you don't follow; those show, without a
  name, unless you block them, they block you, Bluesky hides them or you've muted them (`passes()`, `hiddenAmong()`):
  then the building shows up to the move before theirs (`cutChain`).
- **Finding them**: Constellation backlinks on each record's `place` (the site's cell), for both collections, within
  3 km, every minute or kilometre. Moves read up to 48 KB.
- **Drawing** (`buildings.js`): walls on a plinth at the highest ground under them, roof segments (flat and shed
  slabs, gable and hip as pyramids), windows and doors where the patterns put them, arcades, streets, squares,
  trees, and the site's stakes and rope. Plans are north-up (the sun patterns need true north); south of the equator
  the drawing is mirrored, so the sunny side faces the sun. The world's own plants aren't drawn inside a site with
  a building on it, so they don't grow through walls; the plants are unchanged, only not drawn there.
- **In the game**: walk into a site ("Look at the building"), or Bluesky ▾ → "Build here", or tap a building. The
  sheet shows sketches (Show, Ratify, Take back for your own), what stands (folded), "Propose the next pattern" (the
  patterns that would change the plan, unused ones first; "Try it" draws the ghost with the seed the record will
  keep), and "Tend what stands". Staking: four sizes, refused on water or next to another site.
- **Scale**: Alexander's human dimensions, in the world's real metres; a creature is about 5 m long. Jason hasn't said
  who lives here yet (open below).
- **Public buildings (12-15).** Jason, the same day: "let's (a) allow buildings to be shared to publicly and (b) create
  a page (html/js) of public buildings."
  - **Who sees it is chosen when a site is staked**: "Mutuals" (the default) or "Everyone". It's part of the site's
    entry, so it's in every key above it: a site can't be made public later, and nothing built on a mutuals site is
    ever shown beyond mutuals. Every record on a public site says so itself (`public`: the buildings page's address,
    which the backlink index lists them under), so each maker chooses it with their own record; a record that's
    public on a mutuals site, or quiet on a public one, is refused. The sheets say so before you stake, propose or
    ratify there.
  - **A public site is open**: anyone who may see it may build on it and ratify there, in the game and signed out
    (signed-out players see public sites, with "Sign in to build"). What hides someone still applies: your blocks
    either way, your mutes, accounts Bluesky no longer serves, and its moderation (`!hide`, `!takedown`,
    `!suspend`); the building shows up to the move before theirs.
  - **Attribution over trust.** On a public site an entry counts only while a record in its maker's own repo vouches
    for it: their move record, or any record of theirs whose chain carries it (`vouch`, `vouchedChain`). A stranger
    can't make up a move and say someone else made it, and (unlike a mutuals site) a maker who takes back every record
    of a move takes it, and what was built on it, out of the building. A move the index didn't list is read from its
    maker's repo directly (at most 48 a look).
  - **The page**, https://dream-of-the-earth.jason-edelman.org/buildings (`web/buildings.html`, `gallery.js`): every
    public building, found through backlinks to that address, regrown in the same engine and drawn by the game's own
    mesher (`siteTriangles`), what stands by default with the newest sketch on a button. Each shows its place, who
    staked it, every pattern with its maker and ratifiers (linked to Bluesky), sketches, and "Visit it in the game".
    `#<site key>` opens it at one building; "Share" in the game's sheet sends that link. For nobody in particular:
    no blocks or mutes to apply, Bluesky's moderation still does. It stores nothing.
  - Checked with fake records (`scripts/try-builds/gallery.mjs`, and `run.mjs` with `PUBLIC=1`, `SIGNEDOUT=1`) and
    `test/public-builds.test.js` (a fake network: a forgery, a hidden account, a viewer's blocks). Not yet with real
    accounts.
- **Impossible things (12-15).** Jason, asked how to make buildings extra fun: "Getting weird with the patterns using
  spatial modulators! Doing stuff that's physically impossible! Weird materials like floating crystals! The convex
  3-hull of astrologically determined N-tope projections!" (He also picked watching a building grow, buildings that
  are lived in, and barn raising; those come next, in stages.)
  - **A modulator is a move** (`m_` ops in `builds.js` `MODS`), proposed, ratified, faded and tended like any pattern,
    but street-smarts never runs it: the plan stays what Alexander's patterns made, and the modulator bends the space
    it's drawn in (`modulators.js`, pure, tested in Node). Each takes only its seed, so every phone draws the same
    thing; they apply in the order they were made, each once per building, and always to the whole site.
  - **The five**: Levitation (each building and tree to its own height; the empty plinth darkens like a shadow);
    Twist (space wrung about each building's own axis, more with every metre up; tall walls are split so they bend);
    The Hanging City (buildings mirrored upside down beneath a second ground in the sky); Crystal (walls into glowing,
    see-through crystal in a soft rainbow, with shards floating over the roofs); and The Hull of the Heavens.
  - **The Hull of the Heavens** is Jason's convex 3-hull, literally. The move's seed picks a regular polytope of four
    or five dimensions (5-cell, tesseract, 16-cell, 24-cell, 600-cell, penteract, 5-orthoplex). Each of its planes of
    rotation is turned by one body's ecliptic longitude right now (six planes in four dimensions: Sun, Moon, Mercury,
    Venus, Mars, Jupiter; ten in five: all of those and Saturn to Pluto), from the game's own sky clock (`astro.js`).
    Each turn also gets its own fixed phase from the seed. It is then cast down to three dimensions by perspective,
    one axis at a time, and wrapped in its convex hull (`hull3`, our own incremental hull, tested for closure, Euler's
    formula and containment). The polytope's own edges glow inside the crystal. It's the same on every phone at the same moment, and changes
    as the sky does: slowly in the game (it's recomputed each minute; the Moon moves half a degree an hour), and on
    the buildings page as fast as you like: "Turn the sky" runs it a year either way, and "A year in a minute" spins
    it.
  - **Drawing**: every triangle carries what it belongs to (a building, a tree, a plinth, the ground, the stakes), so
    a modulator moves each part as a whole. A sketch that adds an impossible thing shows all of itself, bent, as a
    ghost over what stands; otherwise the ghost shows only what changed, as before. The propose sheet lists them
    under "Impossible things". The page looks from lower down at a building that floats or hangs.
- **Watch it grow (12-15).** The second of Jason's picks. On the buildings page, "▶ Watch it grow" replays what stands
  one move at a time, from the stakes to the last pattern: each step's caption names the pattern and its maker, the
  list below follows along, and a soft note plays (three together for an impossible thing). In the game, when what
  stands changes (you ratify, or a mutual's move arrives), what's new rises out of the ground instead of appearing.
  - **What moves** (`growthTriangles` in `buildings.js`, tested in Node): what carries on unchanged stays put; a new
    feature rises from the ground; a building that got taller grows from its old height; and of one that changed
    without growing (a roof, arcades, windows), the triangles it had before stay and only the new ones rise, so a
    roof comes up out of its walls. A pattern that changes nothing you can see moves nothing. An impossible thing
    changes the whole space, so the whole building rises again.
  - With reduced motion, nothing rises, and the page steps through more slowly.
- **Lived in (12-15).** The third of Jason's picks (`livedin.js`, pure, tested in Node).
  - **Its own sky.** On the buildings page each building is lit by where the Sun is over it right now, or by the Moon
    at night (moonlit shadows, brighter the fuller it is), against that sky's colour, with stars by night and the Moon
    drawn in its phase when it's up. A line says what time it is there, "Night there: by the sun it's 3:12 a.m., and the
    Moon is up, 64% lit." It's the sun's time (local mean solar time from the longitude): the game has no time-zone
    data, so it says "by the sun" rather than give a clock time that could be an hour off. "▶ A day in a minute" runs
    it through a day. The cards show each building as it is there now. In the game, the sky is already the real one.
  - **Lit windows.** Windows are drawn unlit, so a lit one glows: none by day, most through the evening, then fewer
    as the night goes on (each window has its own bedtime, a different one each night, so they go dark one by one and
    don't come back on), and a few again before dawn. In the game they're looked at every 20 seconds.
  - **Who lives there.** A building's courtyards and plazas each get a little bird or two, its commons a bunny or two,
    and a sunny place (Sunny Place, 161) always has a bunny, curled up napping there through the warm middle of a
    sunny day. At most eight a site, placed from the site's seed and each square's id, so everyone sees the same ones.
    In the game they're ordinary critters (`critters.js`): they wander only their square, can be startled or
    befriended, and birds roost at night. The page doesn't draw them: at its scale they'd be specks.
- **Barn raising (12-15).** The fourth of Jason's picks (`barn.js`, pure, tested in Node).
  - **Lanterns.** When three or more people have tended a building in the last day (made a move there, or ratified
    one: `whatStands` keeps the latest each did, as `tended`), paper lanterns go up all round its rope, 6 to 10 m up on
    strings, bobbing. One colour for each of them: everyone has their own hue from their did, but two people's can all
    but match, so at a raising the first (by hue) keeps theirs and the rest go evenly round the wheel. The lanterns
    stand once the building does (on a site that's only staked, nothing's raised yet).
  - **A bell.** In the game, within 300 m of a raising, a bell rings a strike for each of them (up to five), once a
    raising, and the log says who: "A barn raising! @a, @b and @c have all tended this building today." On the
    buildings page the card says "✦ a barn raising today", the building has its lanterns, and the bell rings when you
    choose it (browsers keep quiet until you've tapped something, so not on opening the page).
  - **The pattern book.** Each of your moves that stands puts its pattern in your book, dated when it was first
    ratified. The site sheet says how far it's got ("patterns raised 12 of 39", and "impossible things 2 of 5" once
    there are some), and proposing marks the patterns you haven't raised yet ("✦ not in your book yet"). The book is
    `patterns` in your atlas record (`{ key, at }`, the operator name, checked against `^[a-z][a-z0-9_]{1,63}$`), read
    only from your own repo, so it follows you to any device. Nothing referees it: it's your book.
- **Not done yet**: building together live over Jetstream; renewing your own sketches; ratifying part of a sketch;
  a list of sites anywhere (like the cairns list). Whether every browser grows byte-identical plans is
  **(unverified)**: tested in Node and headless Chromium only. One engine oddity, untouched: Four-Story Limit can run
  and a later Number of Stories still gives nine floors.

## Multiplayer over atproto: what fits (measured 11-08)
Jason: "I'm wondering how much multiplayer we can do on atproto." Measured and read this session:
- **Delivery is fast.** Jetstream (Bluesky's filtered firehose; public instances at `jetstreamN.us-{east,west}.bsky.network`)
  takes `wantedCollections` (up to 100, prefixes allowed) and `wantedDids` (up to 10,000), per its original README
  (`bluesky-social/jetstream-legacy`). Subscribed in a browser to `org.jason-edelman.dream.artifact` from Claude's DID,
  an update Claude wrote arrived **183 ms after the write returned**, and nothing else came through the filter.
  Constellation is the slow part (~100 s to index), so anything live should ride Jetstream, not the backlink index.
- **Writes are budgeted.** Bluesky-hosted accounts get 5,000 points an hour and 35,000 a day (create 3, update 2,
  delete 1), shared with everything else the person does on Bluesky (`bsky-docs`, rate-limits page, read 11-08). One
  overwritten record every 5 s is 1,440 points an hour (about 29% of the hourly budget, sustainable all day); every
  2 s is 3,600 an hour (about 10 hours a day). The relay limits a *new* self-hosted PDS to 2,600 events an hour across
  all its accounts, so players on small PDSs can't beacon often.
- **What that allows:**
  1. **Asynchronous, a good fit:** artifacts (built); echoes (a recorded flight that mutuals can watch as a ghost);
     visits (a record pointing at a cairn's at-uri, so its maker sees who stopped by, through backlinks); gatherings (a
     place and a time on the globe); **calls** ("come find me": a record naming the mutual, seen at once over Jetstream
     if they're online, matching Jason's "Calling only works if your moot is online", and deleted after).
  2. **Live-ish presence, possible with costs:** one record per player, overwritten every few seconds and delivered
     over Jetstream in well under a second, interpolated on the other side, would put every online mutual's creature
     in the world and on the globe, from the browser, today. The costs: it's a public broadcast, not mutuals-only
     (anyone can subscribe to the collection); Jetstream now describes itself as a full-network archive with replay,
     so a trail of where your creature was and when you played may be kept, which cuts against leave-no-trace; it
     spends the player's write budget; and small PDSs can't keep up. Deleting the record when you leave removes it from
     your repo, not from anything that already saw it.
  3. **Real time, not atproto:** 15 Hz positions in a flock, avatars, voice. That stays iroh (identity and the node
     record on atproto, as designed).
- **Decided (Jason, 11-08):** "We might need an intents model" → "Yep! And we only keep current intent in the repo,
  just overwrite; and we only ever show data from mutuals. Let's respect Bluesky mod and block norms. Should keep
  everything light." Built as below.

## Presence by intents (built 11-08, PR #26)
- **The record** (`org.jason-edelman.dream.intent`, rkey `self`; `docs/lexicons/`): what the creature is doing, not
  where it is: `rest`, `goto` (route of up to 64 points, speed, flying or not, cruise height), `ride` (highway, start
  fraction, direction) or `steer` (heading, speed, climb), with a start time and place, and the creature's seed and
  stats so mutuals grow the same creature. About 300 bytes, integers only. Always overwritten (`putRecord`), never
  accumulated.
- **Where they are** (`whereAt` in `intents.js`): a trip is replayed along its route at its speed, a ride is a pure
  function of time, steering is dead-reckoned (up to 90 s). Rest stays put.
- **When yours is written:** checked once a second; written when what you're doing changes (at most every 1.5 s),
  when you've drifted over 60 m from what mutuals compute (at most every 6 s), and every 4 minutes as a heartbeat.
  Deleted when the tab hides, on sign-out, and when you switch it off (Bluesky ▾). Readers drop any intent older
  than 10 minutes, so a closed tab leaves no ghost.
- **Hearing mutuals:** one Jetstream WebSocket, filtered to this game's two collections (intents and cairns, so new
  cairns arrive live too, without the index lag), reconnecting with backoff across the four public instances; plus,
  on arrival and every 3 minutes, a fetch of current intents (Constellation's `world` backlinks for intent records,
  then each mutual's `intent/self`).
- **Whose things we show** (`allowed()`), for cairns and creatures alike: mutuals (both follow), no block either way
  (direct or by list, from the public `getRelationships`), an account Bluesky still serves (a profile comes back),
  no `!hide`/`!takedown`/`!suspend` label from Bluesky's moderation, and not muted by you (your mute list, read
  through your PDS with the narrow `rpc:app.bsky.graph.getMutes` permission). Relationships and profiles are re-read
  after 10 minutes, so a new block takes effect.
- **In the game:** mutuals' creatures where their intents put them, eased so a new intent glides; a small @handle
  over each within 600 m; pale cyan dots on the globe (tap to go); "In the dream now" in the CAIRNS list (distance,
  what they're doing, Go); E near one squeaks at them (just you and the sound; nothing is sent).
- **Sign-in scope** grew to `atproto repo:…artifact repo:…intent rpc:app.bsky.graph.getMutes?aud=…#bsky_appview`
  (bsky.social accepted it at PAR, 11-08). A sign-in from before this doesn't cover intents: the menu says "Sign in
  again to show yourself to mutuals."
- **Checked 11-08:** Claude walked laps around the two Amazon cairns from a script (one intent per ~98 s lap); looking
  as Jason, the game found Claude within 2 s, labelled and listed it ("110 m · on the move"), and drew Claude's
  creature walking between the cairns. **Not yet seen:** your own intent written by the game through an OAuth
  session (it needs the new scope, so Jason's next sign-in).
- **Costs, unchanged by lightness:** intents are public records on the firehose and may be archived; destinations are
  public before you arrive; phone clocks a second or two apart put a creature tens of metres out.

## Identity, mutuals, calls
- **Sign in with Bluesky** (atproto OAuth for a native client; metadata on jason-edelman.org, as Library does).
  The scope is `repo:` on one collection.
- **The node record:** `org.jason-edelman.dream.node/self` = `{ endpointId, createdAt }` (the collection name is
  a placeholder). The iroh key is stable and lives on the phone. The record also means "this mutual has the
  app." Signing out deletes it.
- **Mutuals** come from Bluesky's public AppView: follows ∩ followers, or `app.bsky.graph.getRelationships`
  (answered unauthenticated on 11-07). Keep only mutuals who have a node record, and cache the list.
- **Who's here:** on launch, dial mutuals' endpoints (relay-only, short timeout). Both sides check the other's
  endpoint against its DID's record and check that the DID is a mutual.
- **Call → accept → teleport.** On accept, the caller sends its coordinate, and the callee teleports and is
  introduced to the flock. **Calling only works if your moot is online** (Jason): no nudges, no DMs, no
  push. That fits leave-no-trace, and phones kill background sockets anyway.
- **Introductions:** signed `INTRO` ("I vouch for endpoint X, DID Y, in this flock, until T"). A creature
  accepts presence from a mutual, or from anyone introduced by a creature it's flying with. Nothing persists
  when the flock disperses.

## Presence over iroh: flocks of up to 200 (iroh 1.2, checked in the crate source on 11-07)
Jason, 11-07: "Can we push this to 200 peers max? We don't have to sync animation, only position."

- **Only position goes on the wire.** Heading comes from successive positions, and animation from the body and
  the motion, both worked out on each phone. **12 bytes per update:** latitude and longitude as int32 at
  1e-7° (about 1 cm) · height above the surface int16 at 0.5 m (±16 km) · seq u8 · mode and flags u8 (air,
  ground, water, ley; call; emote). No shared origin is needed.
- **The cost of 200 isn't the payload; it's per-packet overhead times fan-out.** A relayed datagram carries
  roughly 100 bytes of headers around those 12 **(estimate; measure it)**. A full mesh at 15 Hz would be
  199 × 15 × ~100 B ≈ 300 KB/s each way per phone (about 1 GB an hour), over 199 relayed connections.
- **So, two rings:**
  - **Ring 1, your 7 nearest:** direct datagrams (`Connection::send_datagram`) at 15 Hz. This is how starlings
    do it: they track 6–7 topological neighbours (Ballerini et al., PNAS 2008). Accept at most ~12 inbound
    ring-1 senders, so a creature at the centre of a crowd doesn't get flooded.
  - **Ring 2, everyone else in the flock:** one iroh-gossip topic per flock. Each creature broadcasts its
    12 bytes plus its endpoint ID at 1 Hz, and receivers extrapolate between updates. Gossip coalesces many
    small messages onto each neighbour's QUIC stream, and each phone keeps only ~5 gossip neighbours
    (HyParView's active view, checked in the source).
- **Per phone at a full 200 (estimates):**

  | | up | down |
  |---|---|---|
  | Ring 1: 7 × 15 Hz × ~100 B | ~10 KB/s | ~10–18 KB/s |
  | Ring 2: 199 × 1 Hz × ~60 B | ~12 KB/s (forwarding, on average) | ~12 KB/s |
  | **Total** | **~22 KB/s** | **~22–30 KB/s** |

  That's about 80–110 MB an hour each way, and ≤ ~17 connections instead of 199. It's fine on Wi-Fi and
  noticeable on a metered plan. The knobs: ring-2 rate (0.5 Hz halves it) and ring-1 size.
- **Hearsay and testimony.** Ring-2 positions are forwarded by other flock members and aren't signed: a
  member could fake where distant creatures appear, which is cosmetic. When a creature comes into ring 1 its
  position arrives over a direct, authenticated connection. Signing ring 2 would add 64 bytes to every
  message, roughly doubling ring-2 traffic. Not worth it for dots on the horizon.
- **Avatars load as creatures come near.** A creature's avatar (≤ 4 KB) is fetched over the direct connection
  when it enters ring 1. Until then it's drawn as a plain low-LOD silhouette, so the most you ever draw is
  200 × 256 = 51,200 triangles.
- **Flock membership:** the creature whose call is first accepted makes a flock secret. The gossip topic ID is
  its hash, and `INTRO` hands the secret to each arrival along with a bootstrap peer, so gossip's "needs a
  known peer" problem is solved by the introduction itself. **The 200 cap is soft:** members refuse new
  introductions once they count 200, and simultaneous joins can overshoot by a few.
- **Relay-only by default** (`Endpoint::builder().clear_ip_transports()`): peers don't see each other's IPs.
  At 200, every byte crosses a relay. n0's public relays may not be meant for that load **(unverified)**, so
  plan to run our own `iroh-relay` (open source; needs a small always-on machine, since a Cloudflare Worker
  can't host it). Or allow direct connections between mutuals only (Question 1).
- **Control stream:** `HELLO`, `CALL`, `ACCEPT`, `INTRO`, `AVATAR`, `BYE`.
- **Rendering:** a floating origin around the local flock, since float32 jitters at Earth scale.

## Privacy and safety
- **No location permission, ever.** Creature coordinates aren't player coordinates.
- **Online status leaks.** Anyone who reads your node record can dial it and learn whether your app is open.
  They can't learn where you are, and they're refused unless they're a mutual or introduced.
- **No chat, no history, no synced logs.** Keep Worker logs off.

## Distribution
- **A small kernel APK on a GitHub Release, linked from a jason-edelman.org page.** jason-edelman.org's Worker
  caps each static file at 25 MiB (Cloudflare), and binaries don't belong in the site's git history.
- **Two signing keys, both kept forever:** the APK key (lose it and players must uninstall to update) and the
  bundle key (it ships code to every phone).
- **Google's developer verification:** enforced since 2026-09-30 in Brazil, Indonesia, Singapore and Thailand;
  global "in 2027 and beyond." The options are to verify as a developer, use a free hobbyist account (20
  devices), or have players use the advanced flow (a 24-hour wait) or adb.
  ([Android Developers Blog](https://android-developers.googleblog.com/2026/06/android-developer-verification.html),
  [9to5Google](https://9to5google.com/2026/08/18/google-gradually-rolling-out-androids-advanced-sideloading-ahead-of-developer-verification/))
- **iPhones can't play.**

## Build order
**Browser, single-player:**
0. **The world (built 11-07):** faceted terrain and seafloor near a random ley node, swimmable water, the real
   sun and sky, the golden highways (additive glow; over a bright sky it can burn to white, and Jason: "Blowout
   is okay, it's retro"), and one random creature with stats, flying, running and swimming. Live at the subdomain. What building it found:
   - **Open-ocean tiles at zoom 11 are flat zero** (11/587/1214 off Chile is a 757-byte all-zero tile, while
     zooms 7–10 there carry the seafloor). The terrain fills exact zeros from the zoom-10 parent, so seas
     have their real depth (seed 7: 4,089 m).
   - **Map tiles stop near ±85°.** Two gravity-wells nodes sit on the poles, so nodes beyond ±80° aren't spawn
     points until there's polar ground data.
   - **The interim temperature model is latitude-only.** It's too cold for maritime climates (the Scottish
     Highlands read as tundra) and has no rainfall (the Sahara reads as subtropical green). CHELSA fixes both
     in step 1.
   - Daytime blowout was briefly "fixed" with normal blending by day, then reverted at Jason's word: it's retro.
   - **Underwater, the sky and highways are hidden.** They ignore fog by design and showed through the sea.
1. **Travel (built 11-07):** riding the highways.
   - Board by flying inside a highway's glow within 60° of its direction, so you can cross one without being
     snatched.
   - A ride is ley-space: the ground falls away and there's only the line, streaks, sky and sea. Speed is 200 km/s
     × 2 per rank, with ease in and out, to the node at the end of the line. The world regrows where you get off.
   - Shift/S steps off anywhere, and A/D hops lines at a crossing. (It hardly ever could: see "Interchanges", next.)
   - **Interchanges (built 12-26, overnight; `interchange.js`, the rings in `highways.js` and `ridefx.js`, `rideStep` in
     `main.js`):** Jason, 11-07: "Both [ley networks]. Let them interact." The design's "two highways braid into an
     interchange ring and you can hop across" was still on the "Later" list.
     - **The bug:** a hop had to be pressed while you were within 150 to 350 m of the other line, at 200 to 1,600 km/s.
       Measured over every line at 60 frames a second, a crossing showed in 0.28% of frames, one frame at a time. So
       A/D had almost never worked.
     - **Now you choose ahead.** A/D (the stick, a drag) says which way you'll turn; the ride slows into the next
       interchange and turns exactly there, whatever the frame rate. The other side changes your mind; the same side
       again goes on to the one after. Say nothing and you ride on to the node. The HUD says how far the next one is,
       and, once you've chosen, the node you'll be bound for.
     - **The rings:** two strands of gold wound round each other. In the world they lie flat in the sky where a
       Becker-Hagens line crosses a gravity-wells line (about 3,300 crossings, none within 30 km of a node), and
       show to whoever sees ley lines. On a ride they stand up ahead as gates, far bigger than life, with the other
       highway passing through; the side you've chosen lights up.
     - **My calls, not Jason's:** only the two networks' crossings count (gravity-wells lines also cross each other,
       about 10,700 times, too often to choose among); choosing ahead; the sizes and the words.
     - **Verified:** 8 tests (`test/interchange.test.js`). Headless: right by a key and left by a key on the desktop,
       right by a real drag on a Pixel 7, and the ring in the sky over Iran; no page errors. Shots in
       `docs/shots/2026-12-26-interchanges/`.
     - **Not done:** a sharp crossing can turn you back the way you came; while you slow into a turn, mutuals see you a
       little ahead; not tried with a real controller, nor frame rate on a real phone **(unverified)**. Nothing stored
       or sent; no new data, records, lexicons or scopes.
   - Every node has a pillar of light up to the ring; since 11-09 you step into the standing stones at its foot to be
     lifted (see "The stones at the nodes").
   - Lines are long (median 3,527 km for Becker-Hagens, 8,262 km for gravity-wells major and basic, 10,008 km
     for minor), which is why the speeds are absurd: a typical full ride takes 5–50 s.
   - Highways fade within ~700 m of the camera, so one you're inside, or a node where many meet, reads as light
     ahead. In ley-space there's no fade.
   - **To the horizon (11-08, Jason: "reduce fog and render landscape to the horizon for real immersion"):**
     - **Three terrain rings:** zoom 11 near (±29 km, ~900 m facets), zoom 9 (±117 km, ~5 km facets), zoom 7
       (±470 km, ~20 km facets). Each outer ring skips the cells under the ring inside it and sinks 30 m near
       the seam, so the inner ring wins where they overlap.
     - **Real Earth curvature:** every world vertex drops by d²/2R from the camera, in the vertex shaders, so the
       land meets the sky at the true horizon (~67 km from 350 m up, ~195 km from 3 km).
     - **Logarithmic depth:** for a creature 3 m away and land 400 km off.
     - **Fog as aerial perspective:** it starts at 25% of the horizon distance and ends just past it, receding
       as you climb.
     - **A 1,200 km sea** that waves on the GPU, and the sky pushed out to 900 km.
     - **A decoded-tile cache** (160 tiles), so regrowing every 15 km doesn't redo the far rings.
     - Highways draw out to 320 km.
     - In ley-space the beam under you is now steady, with pulses streaming back past you. In the world, the
       pulse made the stretch near you flash every ~2 s.
     - Headless: 60 fps (the vsync cap) in both views, same as before.
   - **Sky beings (11-08, Jason: "Eldritch monstrosities made of l-systems are cute as long as they sparkle and
     move slowly and gently"):**
     - **Bodies:** each grows from a seeded stochastic L-system (`lsystem.js`: a string-rewriting grammar and a 3D
       turtle) in one of four plans: hanging lanterns (jellyfish-like), floating coral crowns, phyllotaxis
       spirals of eyes, and many-armed blooms. Limbs are three-sided prisms, eyes and lanterns octahedra, ≤ 1,600
       triangles, 350–1,100 m in radius.
     - **Motion:** tips sway slowly in the vertex shader; glow pulses travel outward along the limbs; sparkles
       twinkle around the bulbs; the whole body bobs and turns gently.
     - **The schedule:** they drift along every ley line at 25 m/s, 240 km apart, flowing alternately one way or
       the other. Position is a pure function of unix time, so every player sees the same being in the same place
       with no network and no stored state. Each one floats 500–1,600 m above its highway, and they're drawn
       within 220 km.
     - `&heading=` and `&alt=` make views reproducible (used to photograph them).
   - **Clouds and waves (11-08, Jason: "clouds and waves going as shaders (we can use l systems for them too) -
     need a sense of depth and distance"):**
     - **The sea:** a camera-centred mesh of rings (15 m apart near you, growing ×1.16 out to 700 km) carrying six
       directional waves (4.6–420 m wavelengths, deep-water speeds). Each pixel re-evaluates the waves for
       lighting: posterized diffuse bands, banded crests and foam near you, a sparkling sun glint, sky
       reflection at grazing angles, and fog. Waves smaller than a pixel fade out and are skipped, so the pattern
       shrinks cleanly into the distance, which is the depth cue. From below the sea is a fogged, rippling
       ceiling.
     - **A high deck** at 8 km: fbm noise stretched along the wind, posterized into a lit and a shaded tone,
       tinted by the real sun and the sky.
     - **Cumulus** at ~1.2–1.9 km, raised over high ground: flat-shaded instanced puffs arranged by a small
       L-system. They share a base altitude, so they form a floor receding to the horizon. Distant clouds keep 8
       or 4 puffs.
     - **The sky is shared:** cells fixed in drifting air. Prevailing winds by band (trades blowing west under
       30°, westerlies to 60°, polar easterlies) at 8 m/s on the real clock. Cloudiness follows the circulation
       cells: 0.55 in the doldrums, 0.18 under the subtropical highs, 0.45 in the mid-latitudes. Same sky for
       everyone, nothing stored.
     - **Curvature moved to the projection step,** so instanced and rotated meshes curve correctly.
     - **Superseded 11-08 for the sky and clouds** by the sky shader (below); the sea stays.
   - **The sky as one shader (11-08, Jason: "Let's rethink clouds and sky, actually. Can we do the whole thing as
     a shader? There's some really cool stuff up on shadertoy for that"):** `web/js/skyshader.js`.
     - **Three passes:** the opaque world is drawn into a texture with its depth; one full-screen pass draws the
       sky and marches each pixel's ray through the clouds up to whatever the world put in the way; then the
       transparent things (sea, highways, sparkles, fireflies) are drawn on top. Where a cloud is more than half
       opaque the pass writes its depth, so a highway behind a cloud is hidden and one in front isn't.
     - **Clouds:** volumetric, on the curved Earth (true altitude is the ray's height plus d²/2R). Cumulus from
       1.5 km, ~3 km across, from billowy noise (inverted Worley plus value noise, a tileable 32³ texture made on
       the phone from a fixed seed) eroded by the weather's coverage, rounded on top. The strongest cells in
       the tropics tower to ~10 km as storms, ~10 km across, with rain shafts falling in streaks beneath. Cirrus
       streaks on a shell 9 km up. Light: Beer-Lambert extinction, a two-step march toward the sun, a
       two-lobe Henyey-Greenstein phase, a powder term, and skylight in the dream's lavender and pink.
       Steps grow geometrically (fine where the ray enters a cloud, coarse far off), the fine noise octave fades
       with distance, a 4×4 Bayer dither hides banding, and clouds melt into the haze a little before the ground.
     - **The weather** (`web/js/weather.js`, the same model in JS for tests): a tileable 256² field riding the
       prevailing winds (unchanged: 8 m/s, trades west, westerlies east), thresholded by each latitude's
       cloudiness (unchanged), with storms where it peaks in the tropics. A function of place and unix time
       only, so everyone shares one sky; the wind offset wraps every 40,000 km (~58 days).
     - **Sky:** the same banded palette as before, plus a banded halo around the sun, the big stylized sun, and
       hashed stars at night.
     - **Cost:** march steps follow the detail governor (20 + 44 × its scale, so 31–64). Headless software
       rendering, governed: ~15 fps in the Amazon (was ~20 with the old clouds). Unverified on a phone.
     - **Not copied from Shadertoy.** Its terms page refused an automated read; secondary sources consistently
       report that shaders with no stated licence default to CC BY-NC-SA 3.0 **(unverified first-hand)**, and
       non-commercial plus share-alike doesn't fit this MIT repo. So this is written from the published
       techniques, not adapted from any one shader. A Shadertoy shader whose author states MIT or CC0 could be
       used with credit.
     - **Seen, not fixed:** storm tops from above are a little flat; the farthest clouds still stipple slightly
       near the horizon; storms are only in the tropics and the mid-latitude storm tracks, not monsoons.
   - **Sólstafir and cloud shadows (11-08, Jason: "can we add Solstafir next?"):**
     - **Sólstafir,** shafts of sunlight through the gaps: the sky pass now draws into a second texture whose
       alpha marks open sky close around the sun (clouds, land and trees all hide it). A last full-screen
       pass marches 32 steps from each pixel toward the sun's place on screen, gathering that mask with a
       falloff, and adds it as sunlight: the classic light-scattering-as-a-post-process technique (Mitchell,
       GPU Gems 3, 2007, **from memory, unverified**). Beams radiate through cloud gaps and through the canopy,
       strongest when the sun is low and golden, and fade as the sun leaves the frame.
     - **Tried first and dropped:** a volumetric version (marching the air under the clouds and testing each
       point's view of the sun). Looking toward the sun the shadow samples line up with the view ray, so
       shafts only showed off to the side, and with a phone's sample budget they came out as noise.
     - **Cloud shadows on the ground:** for each pixel of land, follow the sun's ray up to the middle of the
       cloud layer and darken by what's there (up to 42%).
     - **The cloud base follows the ground:** 1.5 km above the smoothed terrain around you (it was 1.5 km above
       sea level, which left the 2.4 km Ethiopian plateau permanently inside the clouds).
   - **Orographic weather (11-08, Jason: "for the weather model we should incorporate orographic effect if we
     don't already"; we didn't):**
     - **The land in the shader:** each world hands the sky a 128² texture of the terrain ±240 km around it
       (two bytes a texel: height and a ~15 km blur of it, in 30 m steps; `makeOrography` in weather.js).
     - **Along the prevailing wind** (the same bands as before: trades blow west, westerlies east), each cloud
       sample compares the broad land here with the land 12, 40, 70 and 100 km upwind:
       - **windward lift** (rising into the wind over 12 km, or the broad slope over 40 km unless it's going
         downhill right here) adds cover, up to +0.5, and on big slopes rain;
       - **lee descent** clears (down to 15% of the cover);
       - **a barrier upwind** (the highest land 12-100 km upwind standing 0.6-2 km above here) leaves a rain
         shadow far downwind: cover down to 40%, no storms.
     - **The cloud base rides the broad land** (1.5 km above the 15 km blur), so peaks poke up into their own
       cap clouds; this replaces the camera-local base from earlier the same day.
     - **The same in JS** (`weatherAt(lat, lon, unix, broad)`), tested on a synthetic ridge: the west face is
       cloudier and rainier under the westerlies, the east face in the trades, the lee clears, and the shadow
       reaches ~55 km downwind.
     - **Seen on real terrain:** Patagonia, cumulus banked against the Andes from the Chilean side, clear over
       Bariloche; the Sierra Nevada, a cloud band on the western slopes with the Owens Valley clear; Hawaii's
       Big Island, cumulus on the windward east under the trades, Kona clear.
     - **Also:** clouds now march 90 km past where a ray enters them (was 45), with steps growing faster, so
       a mountain's cloud wall shows from across a valley; looking down from above the clouds the steps are
       even. Clouds melt into the haze a little later than before.
     - **Not modelled:** winds other than the zonal bands (so no monsoons, sea breezes or valley winds). Sea breezes
       came 12-05 (below).
   - **Lenticular clouds (built 12-04, overnight):** the last item on the orographic list above. When stable, moist
     air crosses a range it rises and falls in standing waves downwind, and a smooth lens forms at each crest and
     stays put while the wind blows through it.
     - **Where:** over and downwind of any range whose broad crest (the highest 15 km-blurred land from here to
       40 km upwind) stands 0.8–2 km above the plains (the lowest of here and 70–100 km upwind). Low hills raise
       none, and the open plains never do.
     - **When:** a slow field of its own riding the wind (the weather texture at another offset) picks the moist
       days: over a 3 km test ridge, strong lenses in 119 of 400 six-hourly samples; storms hide them and overcast
       mostly does.
     - **Shape:** the waves are fixed to the ground, every 16 km along the wind, so they don't drift with the clouds.
       A lens fills about a quarter of each wave and is thickest in the middle (up to 760 m), thin at its ends;
       noise in ground coordinates breaks each band into lenses longer across the wind than along it. One plate sits
       2.2 km over the crest, and on big days a thinner one 3.3 km over it: a pile of plates.
     - **Drawn analytically, not marched:** the plates are too thin for the cloud march's steps, which came out as
       stippled streaks in the first try. Instead, for each plate the sky shader finds where the ray crosses
       its height (three rounds, since the crest under the crossing sets the height), and the opacity is the path
       through the plate there, so the ends fade. Each lens goes in front of the cumulus or behind it, sunlit white
       from above, shaded lavender from beneath and glowing where it's thin toward the sun. The pure model is
       `lensStrength` and `lensAt` in `weather.js` (tested; `weatherAt` returns `lens` and `crest`), and the shader
       mirrors it (`lensFull`, `lensHit`).
     - **Seen:** over the Owens Valley in the Sierra Nevada's lee (`?born=land&lat=36.6&lon=-118.0&alt=300&heading=250`,
       around midday Pacific on the real clock; the weather field repeats about daily at a place), lenses across
       the sky; from 7.5 km up, white lenses floating over the range. Headless cost: 5.2 against 5.8 fps (desktop,
       software rendering, governed), 22 against 22.2 on a phone viewport.
   - **Sea breezes (built 12-05, overnight):** the first wind on the "not modelled" list above, and the one a coast shows
     every sunny afternoon. The prevailing winds are unchanged; this is a change in the cover, fixed to the shore.
     - **By day:** the land warms faster than the sea and cool sea air pushes in under the land's air. Where they meet
       (the sea-breeze front) the air is lifted into a line of cumulus that starts ~3 km inland late in the morning and
       creeps to ~40 km by evening (local solar time; on from 9:30, full 13:00–17:30, gone by 20:00). Behind the front
       the sea air is cool and the sky clear (cover down to 45%), and over the coastal sea, within ~25–45 km, the air
       sinks and clears (to 50%). In warm air (equatorward of ~28–40°) the line grows storms, in the weather's own
       storm cells: Florida's and Mozambique's afternoon thunderstorms.
     - **By night:** the land cools first and a weaker land breeze runs out to sea; a line of cloud sits ~12 km
       offshore from 21:00 to after dawn.
     - **Strength** follows how high the sun gets at noon (its declination by date, a cosine good to ~1°): full in the
       tropics and in summer, faint in a high-latitude winter (60° in December: none).
     - **The shore:** the sky's terrain texture gained a third byte, the signed distance to the shore (land +, sea −,
       ±64 km in half-km steps), from a two-pass chamfer transform over the same 128² grid (`coastKm` in `weather.js`);
       land is wherever the terrain is above 0 m, so land below sea level reads as sea. Outside the ±240 km texture,
       no breeze.
     - **Code:** `seaBreeze`, `breezeCover`, `breezed`, `declination` and `coastKm` in `weather.js` (tested in
       `test/clouds.test.js`; `weatherAt` takes an optional `coast(lat, lon)` after `broad`), mirrored in the sky
       shader's `weather()` (`coastAt`, uniforms `uUtcH` and `uDecl`).
     - **Seen:** Florida's Atlantic coast near Melbourne on a July afternoon (`?born=land&lat=28.0&lon=-80.6&alt=400&heading=270`,
       Date shifted to 15:00 solar): a cumulus bank inland, clear at 9:00, clear looking out to sea. The Mozambique coast
       near Beira at 15:00 on 12-05 (`?born=land&lat=-19.75&lon=34.85&alt=400&heading=300`): the line inland, with a
       storm cell. Screenshots: `docs/shots/2026-12-05-sea-breezes/`. Headless cost: 12 against 12 fps (desktop,
       detail pinned at 25%).
     - **Still not modelled:** valley and mountain winds (since 12-13), lake breezes (since 12-14), and the breeze
       bending or being held back by the prevailing wind. Monsoons came 12-06 (below).
   - **Monsoons (built 12-06, overnight):** from the same "not modelled" list, and from the sky shader's "storms are only
     in the tropics and the mid-latitude storm tracks, not monsoons". The rains follow the sun.
     - **What changes:** the belt of rising, raining air (the doldrums' cloudiness, 0.55, and the tropics' storms) ended
       at 12° from the equator all year. Now, over land and the sea beside it, its edge moves with the season: out to
       24° at the height of that hemisphere's summer, back to 6° in the depth of its winter. So the savannas, the Sahel,
       India, northern Australia and the Brazilian plateau get a wet season (overcast, storm cells with rain shafts) and
       a dry one (the subtropical highs' clear sky, 0.18).
     - **Five weeks behind the sun:** the season is the sun's declination 35 days earlier (land and sea take that long
       to warm), so the north's rains peak about 27 July and the south's about 25 January. With those two numbers the
       calendars come out near the real ones (the model's own dates, worked out 12-06): Mumbai (19° N) wet from 3 June
       to 21 September, Darwin (12.5° S) from 29 October to 25 April, Niamey (13.5° N) from 5 May to 20 October (the
       real rains are shorter, June to September), Lagos (6.5° N) dry only from 28 December to 25 February.
     - **Over the land only:** the reach is scaled by the shore distance the sea breezes added (full from 10 km inland,
       fading to nothing 40 km offshore), so a monsoon coast has it and the open ocean's belts are exactly as before.
       Outside the sky's ±240 km terrain texture there's none.
     - **A softer edge:** the doldrums used to stop in a step at 12°; the edge is now a 3° ramp, everywhere.
     - **It's named when you arrive:** where the year has a wet season and a dry one, the log says which, once for each
       stretch of country (about 220 km) and again if the season has turned: "It's the wet season here: the rains have
       followed the sun south, and the monsoon is over this land." / "It's the dry season here: the rains have gone north
       with the sun. They'll be back when it returns." Nowhere else says anything (the equator, the deserts, the
       mid-latitudes, the open sea).
     - **Code:** `rainSeason`, `rainEdge`, `beltCloud`, `seasonAt` and `seasonLine` in `weather.js` (tested in
       `test/clouds.test.js`), mirrored in the sky shader's `weather()` (uniform `uMonsoon`); `seasonHere` in `main.js`;
       `skyPass.coastAt` reads the shore distance back from the terrain texture. `__dream.season` for checks. Nothing
       stored or sent; no new data, records, lexicons or scopes.
     - **Seen (headless, desktop and Pixel 7, no page errors):** south of Darwin on the real date, 12-06
       (`?born=land&lat=-13.2&lon=131.1&alt=400&heading=180`): overcast, the wet line; the same place with the browser's
       clock at 15 July 2027: a clear sky, the dry line. Inland of Mumbai (`?born=land&lat=19.3&lon=73.3&alt=400&heading=90`)
       on 12-06: clear, dry; at 1 August 2027: overcast, wet. Screenshots: `docs/shots/2026-12-06-monsoons/`.
     - **Not true to life, on purpose or for now:** the same reach on every continent (the real monsoon goes to 30° N
       over India and barely past 18° in the Sahel); the marine rain belt doesn't move (the real one sits a few degrees
       north all year); the prevailing wind didn't reverse (it does since 12-07, below); the land's colours didn't change with the season (they
       do since 12-28).
     - **Still not modelled:** valley and mountain winds, lake breezes (both built since: 12-13 and 12-14).
   - **Monsoon winds (built 12-07, overnight):** from the monsoons' own "not true to life" list: "the prevailing wind
     doesn't reverse, so the orographic rain still falls on the trade-wind side (the Western Ghats' wet side should be
     the west in summer)".
     - **What changes:** in the wet season the low wind swings round to blow from the west, and the weather's mountains
       take their wind from it: the lift, cloud and rain move to the west slopes, the lee and the rain shadow to the
       east, and the lenticulars stand downwind on that side. In the dry season the trades are back and it's the other
       way round, as before.
     - **Where and when (`monsoonWind`, 0..1):** where the rains are (inside the moving edge, and not within 3° of the
       equator, fully from 6°), over the land and the sea beside it (the same shore scaling as the rains), turning as
       the season goes from 0.15 to 0.45 of its height (a few weeks). While it turns, the mountains' weather is a mix
       of both winds, so nothing jumps from one day to the next.
     - **Only from Africa to Australia** (longitudes 18° W to 160° E, fading over a few degrees of ocean at each end):
       India's south-west monsoon, West Africa's, the north-west monsoon of northern Australia, Indonesia and northern
       Madagascar. The Americas' rains come in on the trades, from the Atlantic and across the Amazon, so the Andes
       keep their wet side to the east all year (and the Peruvian coast stays in the lee). My reading of the
       climatology, from memory, not from a source checked tonight **(unverified)**.
     - **The words:** the wet-season line gains a sentence where the wind has turned: "It's the wet season here: the
       rains have followed the sun south, and the monsoon is over this land. The wind has swung round with it, and
       blows from the west."
     - **Code:** `monsoonWind`, `MONSOON_WIND`, `MONSOON_LON` in `weather.js`; `weatherAt` runs its mountains in either
       wind (`inWind`) and returns `west`; `seasonAt(lat, unix, coast, lon)` returns `west`; the sky shader mirrors it
       (`inWind`; the upwind texture reads are doubled only where the wind is mid-turn). Tested in
       `test/clouds.test.js` (a Ghats-like range: west slope cloudier in August, lee in January; the Americas and the
       Pacific keep the trades; no day-to-day jump). Nothing stored or sent; no new data, records, lexicons or scopes.
     - **Measured (12-07, in the page, on the real terrain, the new code against `main`, mean cover over four days
       across an 80 km band):** northern Madagascar (14° S, the Tsaratanana massif) on the real date: the west slopes
       0.23 → 0.37, the east side 0.35 → 0.26. The Western Ghats at 13.2° N on 1 August 2027: the coastal slope 0.57 →
       0.66, the plateau unchanged. The Ghats' change is small because the sky's terrain is blurred over 15 km, which
       flattens a steep scarp, and the wet-season sky is already more than half cloud.
     - **Seen (headless, desktop and Pixel 7, no page errors):** both sides of each range, before and after:
       `docs/shots/2026-12-07-monsoon-winds/`. In a single frame the difference is slight; the numbers above show it
       better than the pictures do.
     - **Not true to life:** the cloud field itself still drifts west on the trades (reversing the drift would tear
       the field at every coast); the wind is still only east or west, so a range that runs east-west (the Himalaya's
       front, Java) gets nothing from a monsoon that really blows across it; one longitude rule stands in for the
       real pattern.
   - **Valley winds (built 12-13, overnight):** from the "Next" list in projects.md: "monsoon winds reversing, lake
     breezes, valley winds". The monsoon winds came 12-07; this is the valley winds.
     - **What it does:** on a sunny day the slopes warm before the air over the valleys does, so from late morning the
       air climbs them and rises off the ridges and peaks. Through the afternoon cumulus builds over them, a cap on
       each summit, and in warm air the biggest grow into a storm before evening. The valleys between, where the air
       sinks to make up for it, stay clearer. After sunset the air drains back down, the caps go, and the summits are
       clearer than the plains till morning.
     - **How (`valleyWind`, `valleyCover`, `valleyed` in `weather.js`; mirrored in the sky shader):** "rise" is how far
       the land stands above its broad surroundings: the sky's terrain texture's height minus its ~15 km blur (3.75 km
       texels over 480 km). A rise of 150 m starts a cap and 700 m caps fully (`VALLEY_RISE`); valleys from 100 to
       500 m below sink. Flat land, high or low (a plateau), has none. Timed by local solar time and the noon sun like
       the sea breezes: climbing from 9 to 12, caps building from 10:30 to 15:00, gone by 19:30; draining from 19:00
       to 9:00. Storms grow on caps only where the cover is already high and the air is warm (fading out from 42° to
       56°), in the same ~10 km cells as the breezes' storms. Applied after the sea breeze and before the mountains'
       wind, so a windward range gets both.
     - **The words:** on the first afternoon you're among capped peaks (any land within ~8 km standing 700 m over its
       surroundings, with the caps mostly built), the log says, once a day for each stretch of ~220 km: "The sun has
       warmed the slopes all day, and the air is climbing them: cumulus is building over the peaks." (or "Warm air is
       running up the valleys and off the ridges. Every summit around wears a cap of cloud this afternoon.").
       `__dream.valley` shows `{ day, grow, night, ridge, on }` for checks.
     - **Tested** in `test/clouds.test.js`: the timing (none at 7, full at 15, draining at night, faint in a high
       winter, strong in the southern summer, by local solar time anywhere); more cap the higher the rise; flat land
       untouched; storms in warm air and not at 62°; in `weatherAt`, a range of 900 m ridges at 46° N in July is much
       cloudier over its ridges and clearer in its valleys than the same plain, and its summits clear at night.
     - **Seen (headless, desktop and Pixel 7, no page errors):** east of Aconcagua (`?seed=7&born=land&lat=-32.9&lon=-69.6`),
       15:30 local on 13 December (the southern summer), against `main` at the same instant: cumulus tufts over the
       foothill ridges where `main` has none; from 2.5 km up on a phone, caps standing on the peaks ahead. The log
       line fires there in the afternoon and not at 8 in the morning. `docs/shots/2026-12-13-valley-winds/`.
     - **Not true to life:** the texture's 3.75 km cells see ranges and big peaks, not single crags, so small hills
       get nothing; there's no valley fog at dawn (cloud lives above the base, 1.5 km over the broad land; it came 12-17, below); the
       caps don't drift up-valley with a real valley wind, they just sit over the high ground; real afternoon storms
       depend on the day's moisture, which this only partly reads (through the cover already there). Nothing stored
       or sent; no new data, records, lexicons or scopes.
   - **Lake breezes (built 12-14, overnight):** the last of the "Next" list's "monsoon winds reversing, lake breezes,
     valley winds", and the sea breezes' own "Still not modelled: … lake breezes (lakes read as land)".
     - **What it does:** a big lake breathes a breeze the way the sea does. On a summer afternoon the land warms faster
       than the water, so cool air flows in off the lake: the sky over the water clears, and a line of cumulus creeps
       inland from its shore through the afternoon (storms on it, in warm air). At night the land cools first and a
       fainter line sits out over the water. Lake Victoria in its wet season is the clearest case: the lake opens
       under a clear sky in the afternoon while cloud piles up over the land round it.
     - **How:** the sky's terrain texture had a spare byte (alpha was always 255). It now holds a second shore
       distance, counting every Natural Earth lake of `LAKE_BREEZE_KM2` (100 km²) or more as water (`makeOrography`'s
       `lakeAt`, from `inland.bigLakeAt`). The breezes, in the shader and in `weatherAt` (its new `lakeShore`), read
       that one. The monsoon still reads the sea's shore, because a lake doesn't move the rains (Lake Malawi keeps
       its wet season). Lakes come from the water tiles already loaded (to ±120 km), so the texture's outer ring
       sees only the sea, as before.
     - **The words:** by a big lake's shore on a summer afternoon (within 25 km, inside the breeze's front, with the
       lake nearer than the sea by 2 km or more), the log says, once a day per ~220 km: "A lake breeze is blowing in
       off Lake Victoria: the sky over the water has cleared, and a line of cumulus is creeping inland." (or a
       second wording). Out on the water at night (2–25 km from its shore): "A night breeze is coming off the land and
       out across Lake Victoria, where the water still holds the day's warmth." The lake's name is Natural Earth's own,
       as written ("Lake Erie", "Storsjön", "Lough Neagh"). `lakeBreezeHere`, `lakeBreezeLine` in `weather.js`;
       `__dream.lakeBreeze` shows `{ kind, shore, coast, day, night }`.
     - **Tested** in `test/clouds.test.js`: a 40 km lake in a plain shows in the breezes' shore and not the sea's;
       with no lakes the two are the same; in `weatherAt`, a July afternoon at 43° N is clearer over the lake and
       cloudier along the front inland than without it; the monsoon wind is unchanged; when the log speaks and when
       it doesn't (a sea coast's breeze isn't called a lake's).
     - **Seen (headless, desktop and Pixel 7, no page errors):** Lake Victoria's north shore
       (`?seed=7&born=land&lat=0.42&lon=33.0&alt=7000&heading=200`) at 15:00 local on 14 December, against `main` at
       the same instant: the lake and its shore open under clear sky with cumulus over the land beyond, where `main`
       is wet-season overcast from end to end. The afternoon line fires there; out on the lake 14 km off the shore at
       02:30 the night line does, and in its middle (over 64 km from any shore) nothing. `docs/shots/2026-12-14-lake-breezes/`.
     - **Not true to life:** the same breeze as the sea's, at the same strength and reach (real lake breezes are
       weaker, reach less far inland, and are strongest in early summer when the water is coldest); no night storms
       over the lake (Lake Victoria's are famous: the land breezes from every shore meet over the water); lakes
       narrower than a few 3.75 km texels barely register. Nothing stored or sent; no new data, records, lexicons or
       scopes. (The night storms came the next night, below.)
   - **Night storms over big warm lakes (built 12-15, overnight):** the lake breezes' own "Left open": "Lake Victoria's
     famous night storms over the water (the land breezes from every shore meet in the middle)".
     - **What it does:** at night a big lake's land breezes blow off every shore at once, so out over the middle they
       meet with nowhere to go but up. Where the water is warm (within ~16° of the equator, fading out by 30°), that
       rising air grows thunderstorms over the lake all night and into the small hours, in cells like the breezes'
       line, while the shores stay clear. By day the lake clears as before. Lake Victoria's night and early-morning
       storms over the water are the case it's drawn from **(unverified this session; recalled from the literature,
       e.g. Thiery et al. 2016 in Nature Communications)**; Malawi and Tanganyika get them too.
     - **How:** `lakeStorm(shore, coast, b, lat)` in `weather.js`: the night breeze's strength × how far out on the
       lake you are (`LAKE_STORM_KM`, 6 km starts it, 16 km completes it) × warmth (`LAKE_STORM_LAT`). Only where a
       lake is the nearer water (the breezes' shore 2 km nearer than the sea's) and over the water, so a lake must be
       some 15 km across or more; the middle of a lake wider than 128 km (where the shore byte clamps at −64 km) still
       counts. `lakeStormed` adds cover (+0.45 k) and storm (+0.75 k in cells); the sky shader mirrors it.
     - **The words:** out on such a lake at night the log says, once a night per ~220 km, ahead of the plain night
       breeze line: "The night breezes are blowing off every shore of Lake Victoria at once, and out here they meet
       over the warm water and rise: thunderstorms are building over the lake." (or "The shores are clear tonight, but
       out over Lake Victoria the land breezes have met…"). Out on the water the lake's name is now looked for up to
       150 km off (it was 40 km, so the middle of Victoria went unnamed). `__dream.lakeBreeze.kind` is `"storm"` there.
     - **The wade line knows warmth:** it said every lake was "cold round your feet", even Victoria, which jarred beside
       "the water still holds the day's warmth" (the 12-14 log). `lakeWarmth(lat, level, t)` in `inland.js`: "warm" within
       25° of the equator below 2,000 m (Victoria, at 1,134 m, is about 25 °C all year **(unverified)**), "cool" in a
       mid-latitude summer (noon sun above ~53°, below 1,500 m, within 55°), else "cold" (Titicaca, any lake in winter,
       the far north). "You wade into Lake Victoria. Its water is still, and warm round your feet."
     - **Tested** in `test/clouds.test.js` (mid-lake and 20 km out storm at 02:00 local; 3 km out, on shore, by day, on
       the sea and at 46° N they don't; storm in `weatherAt` over a month of nights is higher with the lake than
       without; the log's kinds and wording) and `test/inland.test.js` (warmth for Victoria, Titicaca, Erie in July
       and January, 61° N; the wade and swim lines).
     - **Seen (headless, desktop and Pixel 7, no page errors):** over Lake Victoria
       (`?seed=7&born=land&lat=-0.75&lon=32.5&alt=1300&heading=120`) at 06:35 local on 15 December, against `main` at the
       same instant: a dark storm deck over the lake ahead, where `main` is near-clear with scattered cumulus; the storm
       line fires and names the lake, `main` says nothing. `docs/shots/2026-12-15-lake-storms/`.
     - **Not true to life:** real Victoria storms favour the lake's west side (the prevailing easterlies push the meeting
       line west); here they sit over the whole middle. No lightning (the sky had none yet; built 12-16, below). Warmth is by latitude,
       height and season, not measured water temperature (that waits on #82's licence call). Nothing stored or sent; no
       new data, records, lexicons or scopes.
   - **Lightning (built 12-16, overnight):** the 12-15 log's "Next": "lightning in night storms (it would make tonight's
     work visible in the dark)".
     - **What it does:** every storm the sky grows (tropical cells, sea-breeze lines, summit caps, big lakes at night)
       flickers with lightning. Now and then a patch of a storm (some 5 km) lights up from inside, in a stroke and two
       return strokes over 0.7 s; about a third of the flashes come down to the ground as a jagged, forked bolt (drawn
       out to 30 km), and a close flash (within ~12 km) lights the land for a moment. Then the thunder, late by the
       distance at 343 m/s: a crack and a roll close by, a low rumble far off, nothing past 20 km. The first time
       lightning within 12 km is heard in a stretch of country (~220 km) each half day, the log counts it, once the
       thunder has arrived: "Lightning, about 3 km off: 9 seconds from the flash to the thunder, and every three seconds
       is a kilometre." By day the flashes are still there, but faint against sunlit cloud, as in life.
     - **Computed, shared, nothing stored:** the storm's air is cut into 6 km cells that ride the wind with the clouds
       (`BOLT_CELL_KM`) and the real clock into 3 s slots (`FLASH_SLOT`). A 32-bit integer hash of (cell, slot) says
       whether that cell flashes in that slot (22% of slots at full storm, fewer as storms weaken: `STORM_FLASH`), when,
       where in the cell and whether it strikes, so everyone under the same storm sees the same flash at the same
       moment. `web/js/lightning.js` holds the rules; the sky shader's `flashAt` mirrors them bit for bit (checked in
       headless WebGL2: the GLSL hash and the JS hash agree on test inputs), lighting the cloud it marches through and
       the rain beneath. `web/js/boltfx.js` draws the bolts (camera-facing ribbons, additive, on the transparent layer)
       and asks `weatherAt` (fed the sky's own terrain texture) whether each would-be flash is in a storm strong enough.
       A bolt shines through rain and cloud, but not through hills (it's depth-tested when the land blocks the line to
       its foot); past the horizon the Earth's curve hides its foot; over a lake it strikes the water's top, not the bed.
       `sound.thunder(km, delay)` schedules the thunder on the audio clock.
     - **For checks:** `__dream.lightning` (this slot's flashes: distance, bearing, ground or not, start time), and
       `__dream.lightningOn(false)` with `__dream.filmStep(0)` (redraws the same moment) for an A/B at one instant.
     - **Tested** in `test/lightning.test.js`: the hash is pinned; a cell at full storm flashes ~22% of slots, inside the
       slot and off the cell's edges; weak storms don't flash; flashes are the same for every viewer in a slot; the slot
       counts within the hour as the shader's clock does; an air point maps back to its place; a bolt runs from cloud to
       ground and ends where it strikes; thunder's delay and the log's wording.
     - **Seen (headless, desktop and Pixel 7, film mode, no page errors):** over Lake Victoria at 03:10 local on 16
       December (`?seed=7&born=land&lat=-0.75&lon=32.5&alt=1180&heading=120`, aimed at a strike 21 km off), a forked bolt
       from the lit cloud base down to the lake; from 16 km up, a storm cell glowing through the cloud tops where the
       same instant without lightning is dark. `docs/shots/2026-12-16-lightning/`. The thunder isn't heard in headless
       Chromium (no audio), so it's **unverified** by ear.
     - **Not true to life:** flash rates are a guess (real tropical storms range from a few flashes a minute to many),
       there are no cloud-to-cloud spider strokes, and the ground lights the same colour for every flash. Nothing stored
       or sent; no new data, records, lexicons or scopes.
   - **Spider lightning (built 12-21, overnight):** the lightning's own "Not true to life" above ("there are no
     cloud-to-cloud spider strokes"), and on the aurora's "Next, maybe", after Jason's "SO COOL" / "keep going on this!"
     for the night sky.
     - **What it does:** in the strongest storms (strength from 0.7, `CRAWL_STORM`), about 40% of the flashes that stay in
       the cloud (`CRAWL_ODDS`) crawl out sideways along its underside instead: a main channel that wanders but keeps its
       heading, 7 to 24 km long (most of them short), with four to eight legs branching off it and some legs forking
       again. It spreads out from its flash over 0.35 s (`CRAWL_GROW`), then flickers with the flash's own strokes and is
       gone with it, never touching the ground. It hugs the cloud base (within about 130 m of 120 m above it), drawn out
       to 30 km like the bolts, thinner toward its tips, through rain and cloud but hidden by a hill between; a near one lights the land as a
       close flash does. The first crawler in a stretch of country each night (the same ~220 km, half-day key as the
       thunder's line; only after dark, since by day it's faint against sunlit cloud) is named in the log: "Spider
       lightning about 25 km off: it ran 9 km north-west along the underside of the storm, legs branching off it, and
       never touched the ground."
     - **Computed, shared, nothing stored:** which flashes crawl, which way and how far all come from the flash's own hash
       (`crawls`, `crawlerPath` in `lightning.js`), so everyone under the storm sees the same crawler at the same moment.
       `boltfx.js` draws it (segments ordered by when the spread reaches them, so a draw range grows it).
       `__dream.lightning` now also reports `crawlers` (how many drawn) and `crawling` (the last: distance, reach,
       heading, segments), and each flash in `list` says whether it `crawl`s.
     - **Tested** in `test/lightning.test.js`: only in-cloud flashes in strong storms crawl, ~40% of them; the path hugs
       the base, every segment starts where an earlier one ends (so it grows out from the flash), the reach is in range,
       it's the same for the same seed; headings and compass words; the spread over time; the log's words.
     - **Seen (headless, desktop and Pixel 7, film mode, no page errors):** over Lake Victoria with the page's `Date` at
       21 Dec 00:10 UTC (03:10 local; `?seed=7&born=land&lat=-0.63&lon=32.69&alt=300`), a crawler 7.7 km off spreading
       along the base of the storm from its lit cloud, and the log's line for one 25 km off. The first try drew nothing:
       depth-tested against the sky and rain, the crawler was hidden, so it now does what a bolt does (shines through
       unless the land stands between). `__dream.lookAt(bearing, elevation, seconds)` (new, for checks) aims the
       camera. `docs/shots/2026-12-21-spider-lightning/`. Frame rate on a real phone **unverified** (a crawler is ~80
       quads, for 0.7 s).
     - **Not true to life:** the sky shader doesn't know about crawlers, so the cloud lights up only round the flash
       itself, not along the crawler's length; real crawlers favour the trailing rain of big storm systems, here they
       come from any strong storm; the odds and lengths are a guess.
   - **Valley fog at dawn (built 12-17, overnight):** from the valley winds' own "Not true to life" ("there's no valley
     fog at dawn") and the 12-16 log's "Next" ("valley fog at dawn").
     - **What it does:** on a clear, still night the ground loses its heat to the sky, the air touching it cools, and being
       heavier it drains downhill and pools in the valleys. From about 20:30 local solar time the pools start to fill with
       fog, thickest by 3 in the morning. At dawn, from a summit, the valleys are a still white sea, lit gold and rose
       by the low sun, with the ridges standing out of it; down in it, a white-lavender murk where trees fade out a
       few hundred metres off and the sky is gone. Once the sun is up (between 6° and 30° of it) the fog burns off; in a
       winter where the sun stays low it lingers into the late morning, and it's gone by half past one whatever the sun
       does.
     - **Where it pools (`fogField` in `web/js/valleyfog.js`):** a grid every 500 m out to ±36 km from the world's middle,
       built once per world from the terrain the world already has (a lake counts at its water's top; the sea gets none).
       A valley's floor is the lowest ground within 1.5 km, smoothed; its surroundings are the mean within 8 km. Where
       the surroundings stand 60 m over the floor fog starts to pool, fully from 250 m, and it fills 45% of the valley's
       depth, up to 260 m (`FOG_POOL`, `FOG_FILL`, `FOG_DEPTH`). Flat land, high or low, gets none.
     - **When (`fogGrow`, `fogLikely`, `fogAmount`):** by local solar time and the sun's altitude, so it's dawn fog
       anywhere on Earth. Not every night: a smooth noise a few degrees across, drawn afresh each night (keyed to the
       night, from 7 p.m. to 7 p.m.), against the climate's chance: 70% of nights in wet climates, 60% in seasonal ones,
       20% in dry ones (Köppen's moisture regime; dry air seldom cools to its dew point). Cloud keeps the ground warm
       and a storm's wind stirs the air, so cover over 0.35 (none by 0.8) and storms thin it out. All from place and the
       real clock, so everyone in a valley sees the same fog; nothing stored or sent.
     - **Drawn (`web/js/fogsheet.js`):** one sheet per world, with triangles only over the valleys, its top raised in the
       vertex shader as the night goes on (`uGrow`), with a slow swell; the land cuts it where it rises out, and it
       thins at its shores and at the grid's edge. Posterized light like the sea's. Hidden whenever there's no fog, so
       most of the day it costs nothing. Down in it (the eye under its top), the sheet fades and the scene's own fog
       closes in to ~260 m (times your perception's sight) in white-lavender; the sky pass's new `uMist` hides the sky
       and clouds the same way.
     - **The words:** the first morning you're in it, or on high ground looking down on it (40 m or more of fog within
       8 km below you), in each stretch of country (~220 km), once a night: "Below you the valleys are full of fog, a
       still white sea with the ridges standing out of it like islands." Or, in it: "Cold air slid down the slopes in
       the night and pooled here, and the valley has filled with fog. It will lift when the sun is up." (Each has a
       second wording.) `__dream.valleyFog` shows `{ grow, amount, cover, storm, mist, top, below, kind, triangles }`;
       `__dream.fogOn(false)` turns it off for an A/B at one instant.
     - **Tested** in `test/valleyfog.test.js`: a synthetic valley fills on its floor and not on its ridges, a plain or
       the sea; flat country gets none; from a ridge you look down on it and in the valley you're in it; the timing
       (none in the afternoon and evening, building at 23:00, full before dawn, still there just after sunrise, gone by
       late morning; a midwinter morning holds it longer than a midsummer one; by local solar time anywhere); nights
       are drawn the same for everyone, afresh each night, and dry climates seldom; cloud and storms keep it away.
     - **Seen (headless, desktop and Pixel 7, no page errors):** above the Rhône valley in Valais
       (`?seed=7&born=land&lat=46.29&lon=7.47&alt=1700&heading=180`) at 08:15 local on 17 December: the valley a sea of
       gold-lit fog with the ridges standing out; the same instant with the fog off, for comparison; white and thinning
       at 10:00; a faint remnant at 13:00. On the valley floor by Sion (`lat=46.23&lon=7.36&alt=2&heading=60`): trees
       fading into the murk. Both log lines fire. `docs/shots/2026-12-17-valley-fog/`.
     - **Found while building it:** the sheet seen from underneath covered the whole view, the ground included, so it
       fades as the eye goes under its top and the scene's fog does the work there (not chased further).
     - **Not true to life:** the floor and surroundings are worked out on a 500 m grid, so a narrow gorge holds less fog
       than it should and a broad flat basin (the Po, the Central Valley) none at all, though those fill with fog too;
       no sea fog or advection fog; the fog doesn't drift down-valley or spill over cols; the thickness is a rule of
       thumb, not the night's real cooling; the chance per climate is a guess. Nothing stored or sent; no new data,
       records, lexicons or scopes.
   - **The aurora (built 12-19, overnight; `aurora.js`, `aurora()` in `skyshader.js`, `auroraTick` in `main.js`):** a
     change from the last nights' weather, and nothing in the sky lit the long polar nights. Near the magnetic poles on
     dark nights, curtains of light hang on the auroral oval: green low down (~100–200 km up), red above, a pink hem in a
     strong storm, with drifting rays and folds, banded like the rest of the sky. The oval is a ring round each
     geomagnetic pole (the dipole's, 80.7° N 72.7° W, and its antipode); its night-side edge sits at 66.5° magnetic
     latitude when quiet and 2° nearer the equator per step of activity.
     - **Shared, not live:** how busy the night is (0–9, like Kp) comes from a hash of the real clock's three-hour
       slot (exponential, mean 1.7: Kp 5 or more about one slot in sixteen), eased between slots, plus a day-long storm
       on about 5% of days. So everyone sees the same lights at the same moment, and nothing is fetched or stored. Over a
       year of dark three-hour slots it shows in Tromsø and Fairbanks ~62–65% of the time, Oslo ~30%, southern England
       and Seattle ~6–7% (only at Kp 4.3 or more), Hobart ~3%.
     - **Drawn in the sky shader** behind the clouds (so an overcast night hides it, and clouds pass in front), in
       front of the Moon. The oval is taken locally as straight walls across the way to the pole; seven slices through
       its width, and each ray finds how high it is where it crosses each (the Earth curving away). Brightest near local
       midnight; fades with the stars at dusk and above 20 km of camera height. Costs nothing where it isn't.
     - **Said once a night** in a stretch of country (~4° by 8°), under a sky less than 60% covered: which way to look
       (toward the pole, or away from it when a storm has pushed the oval past you, as it does over Alaska), and red when
       the night is busy. Then the camera looks up past you at it for seven seconds, after any shot already playing, the
       way it looks up at a sky being.
     - **Checked (12-19, at Jason's "keep going on this!"):** the pole is 80.85° N, 72.76° W for 2025.0 (BGS's IGRF-14
       table, geomag.bgs.ac.uk/education/poles.html; NOAA NCEI gives the same from WMM2025); the oval's edge is
       "approximately 66 degrees" at Kp 0 and moves "equatorward about 2 degrees for each level of Kp" (NOAA SWPC, "Tips
       on Viewing the Aurora"). Both are in the code now (the first build had 80.7/72.7 and 66.5, from memory).
       **Not true to life:** the real oval is off-centre (further poleward on the day side) and the real Kp isn't a
       hash; the dream's lights are brighter and busier than real ones; the emission heights are from memory
       **(unverified)**. Nothing stored or sent; no new data, records, lexicons or scopes.
     - **Its light on the land (12-19, second pass):** a bright display near overhead turns the sky's light green
       and brightens it a little at night (`auroraGlow`: strength, fading out by 600 km away, cloud cuts 85% of it), so
       snow and the forest floor take a faint green. A far glow on the horizon lights nothing.
     - **Look up at it yourself (12-19, second pass):** with the lights up and the sky not overcast, a tap on the open
       sky (anywhere that isn't a thing or the ground) plays the same look-up shot. The help sheet says so.
     - **Verified:** `npm test` (9 new: magnetic latitude, bearings, activity's spread and smoothness, the oval, where
       it's seen, a year's rates, the words, where to look, the night). Headless, desktop and Pixel 7, at Yellowknife on
       the real date (Kp 2.4, the oval 160 km south: "Curtains of green light hang over the southern sky"), and at
       Anchorage with the page's `Date` moved to 26 Dec 11:00 UTC (Kp 6.9: red tops, pink hems, clouds across it); no
       page errors. Shots in `docs/shots/2026-12-19-aurora/`.
     - **Mirrored in water (built 12-20, overnight; `auroraMirror` in `aurora.js`, `auroraglsl.js`, hooks in `water.js`
       and `inlandwater.js`):** the 12-19 "Next, maybe", on Jason's "SO COOL" / "keep going on this!". The sea, lakes and
       rivers reflect the lights: each pixel of water follows its mirrored ray up into the same curtains the sky draws
       (the curtain maths moved to one shared piece of GLSL, so the sky and its reflection are one oval with the same
       folds at the same moment; the water uses a cheaper streak pattern than the sky's noise texture). A lake holds them
       nearly whole, shivered by its ripples; the sea's waves break them into streaks. Water can't march the clouds as
       the sky does, so the mirror dims with the cover overhead and is gone under an overcast (cover 0.3 to 0.8); it
       fades in with the stars, and there's none while you're under water. `__dream.aurora.mirror` shows its strength.
     - **Water is dark at night now (12-20; `NIGHT_WATER` in `water.js`). My call, not Jason's:** the sea and inland
       water were drawn as bright by night as by day (their colours never read the hour), a lit cyan sheet under a black
       sky beside land that was already dark, and the reflection washed out on it. They're now drawn at 0.3 of their day
       colours on a dark night, easing in as the Sun goes from about 1° to 6° under the horizon; by day nothing changes.
       One constant to put back (1.0) if the bright night water was wanted. (Darker since 12-22, and lit by the Moon: below.)
     - **The ring from orbit (built 12-20, overnight; `fromMag`, `ovalRing`, `ringLine` in `aurora.js`, the ring in
       `globe.js`):** on the globe (the soaring eye, or the high view) the oval is a ring of green light round each
       magnetic pole, a little above the land. Each of its 96 parts is as bright as the lights would be for someone
       standing under it there (`auroraAt` itself: the dark, the hour, how busy), so it burns on the night side,
       brightest round local midnight, is nowhere in daylight, and widens toward the equator on a busy night; in
       December the northern ring is nearly whole and the southern one is lost in the midnight sun. The first time on
       a day you see it, the log says: "From up here the aurora is a ring of green light round the north magnetic pole,
       burning where the Earth is turned to the night." `__dream.auroraRing` shows `{ kp, north, south }`.
     - **Verified (12-20):** `npm test` (4 new in `test/aurora.test.js`: the mirror by dark and cover; magnetic
       coordinates read back; the ring on the oval, lit only at night and brightest near midnight, the same for
       everyone; the words). Headless, desktop and Pixel 7, on the real date: afloat on Great Slave Lake by Yellowknife
       (`?seed=7&born=sea&lat=62.40&lon=-114.30&heading=170`, Kp 0.3, the oval overhead): green and rose streaks on
       the lake, steady at 0.37; off Shetland with the page's `Date` at 20 Dec 23:00 UTC, an overcast sky and no
       mirror, as it should be; from 10,000 km up over Yellowknife, the northern ring with Nyo's spark under it and
       the line; Lake Geneva by day, unchanged. No page errors. Shots in `docs/shots/2026-12-20-aurora-mirror/`.
       **Not seen in the browser (unverified):** the mirror on the open sea under a clear sky (the sea's shader
       compiles and runs with it; no clear aurora night over a sea turned up tonight); the southern ring (in the
       midnight sun until about March); frame rate on a real phone (the mirror costs seven curtain slices per water
       pixel, only while the lights are up). Nothing stored or sent; no new data, records, lexicons or scopes.
     - **Found on the way, not fixed:** a sea-born creature set down in Great Slave Lake can wake on the lake's bed,
       where the terrain lies 23 m under the drawn surface ("8 M DEEP · 23 M DOWN"); it swims up. The same family as
       Lake Victoria's terrain lying below its level (11-22).
     - **Fixed 12-22:** the night water was still a lit teal (0.3 is in linear light, which looks like 0.58), and the
       lake-bed waking above. Both are under "The Moon on the water", below.
     - **Next, maybe:** the lights' colour on snow seen from afar; spider lightning (built 12-21).
   - **The Moon on the water (built 12-22, overnight; `moonlight.js`, `moonglsl.js`, `moonTick` in `main.js`):** from the
     12-21 log's "Lake Victoria's water looked bright teal at 03:10 … worth a look", in a week with a full Moon (24
     December), and on Jason's "SO COOL" / "keep going on this!" for the night sky.
     - **The bug:** `NIGHT_WATER` (12-20) drew night water at 0.3 of its day colours, but in linear light, which the
       screen shows as about 0.58, so lakes still glowed. Now it's 0.07 with no Moon, up to 0.13 under a full one high in
       a clear sky. Still Claude's call, not Jason's: two constants in `moonlight.js`. Daytime water is unchanged.
     - **The Moon's road:** the sea, lakes and rivers glitter under the real Moon, where ripples lean just so to mirror it
       at you (slopes spread like a bell curve, the way Cox and Munk read the Sun's glitter, **from memory,
       unverified**). So it's long and narrow under a low Moon and spreads to a pool under a high one; a lake's is
       narrower than the sea's rougher one; amber when the Moon is low, silver when it's up. Its strength follows how much
       of the Moon is lit (a half Moon gives about 30% of a full one), the dark, the cloud where its light comes through
       (looked up toward the Moon, not overhead), and the land: a ridge between you and the Moon hides it.
     - **Said once a night,** on or by the sea or a lake: "The full Moon is in the east, and its light lies on the sea in a
       road of silver that ends at Nyo."
     - **Waking on a lake's bed, fixed:** things were set down over the *ground*, and some great lakes' terrain lies well
       under their water (Great Slave Lake's by about 30 m). Waking, atlas travel and stepping off a highway now go by the
       higher of the land and the water (`topOf`), and a sea-born creature opened on water by a link with no `alt` wakes
       afloat. A lake's HUD line gives its real depth there (Great Slave Lake: 28 m, where it said 8 M DEEP and 23 M DOWN), and
       "M UP" over a lake counts from its surface.
     - **Verified:** 6 tests (`test/moonlight.test.js`). Headless: the Ionian Sea with a low Moon (desktop and Pixel 7,
       and `main` at the same instant), off Virginia at dusk and at 19:30 local on 22 December, Great Slave Lake on the
       real clock (afloat from the first frame, aurora and Moon both on the water), Lake Geneva full Moon, new Moon and
       noon, the Rhine; no page errors. Shots in `docs/shots/2026-12-22-moon-road/`.
     - **Not true to life, or not done:** the road ignores the swell's blocking and the exact shape of the Moon's 8° disc;
       cloud dims the whole road at once instead of breaking it up; the land isn't lit by the Moon yet (it is since 12-23, below); frame rate on a real
       phone **unverified**. Nothing stored or sent; no new data, records, lexicons or scopes.
   - **Moonlight on the land (built 12-23, overnight; `moonOnLand`, `cloudLight`, `moonTint` in `moonlight.js`, `moonLightTick` in
     `main.js`, the key light in `skyshader.js`):** the 12-22 night's own next step, on the eve of the full Moon (24
     December), and on Jason's "SO COOL" / "keep going on this!" for the night sky. Before, a full-Moon night and a moonless
     one lit the land exactly the same.
     - **The land:** on a dark night a second directional light shines from where the real Moon is, so slopes turned to it
       stand out and slopes turned away stay dark. Its strength follows how much of the Moon is lit (a half Moon gives about
       30%), its height and the cloud toward it (overcast leaves a quarter). Blue once it's up, amber when it's low: silver
       light was tried first and looked like an overcast day. A full Moon is about a quarter of the Sun's strength here
       (really it's some 400,000 times fainter, **from memory, unverified**).
     - **The clouds:** the sky shader lit them, and cast their shadows, by the Sun alone. Now one "key light" does both: the
       Sun, or on a dark night the Moon. So clouds have silver edges and moonlit tops, and their shadows slide over the land
       by moonlight. The Sun's last glow fades out (5° to 7° under the horizon) before the Moon's comes in (7° to 11°), so
       nothing jumps. A shadow takes no more than the Moon brought, so level land is never darker for having a Moon.
     - **The valley fog** lies white under it.
     - **Said once a night** in a stretch of country, on land: "The full Moon is high in the south, and the land lies blue
       and silver under it, with the shadows of the clouds sliding over it."
     - **My calls, not Jason's:** the strengths, the blue and the words. `MOONLIGHT` in `moonlight.js` holds the numbers.
     - **Verified:** 4 tests (`test/moonlight.test.js`; one caught the clouds' light jumping at dusk, another at moonrise).
       Headless, the same frozen instant with the moonlight on and off (`__dream.moonlightOn(false)`): Denali on 23
       December with cloud shadows (desktop and Pixel 7) and with its valleys full of moonlit fog, the Rockies under
       overcast, the Sahara with a low Moon, woods inland of Norfolk on a Pixel 7. By day and at new moon the picture is
       identical, pixel for pixel. No page errors. Shots in `docs/shots/2026-12-23-moonlit-land/`.
     - **Not true to life, or not done:** hills and trees cast no shadows (nor do they by day); a low Moon behind a ridge
       still lights the valley's facing slopes; the stars don't fade under a full Moon; the globe's night side isn't lit (it is since 12-25, below);
       frame rate on a real phone **unverified** (cloud shadows now cost at night what they cost by day). Nothing stored or
       sent; no new data, records, lexicons or scopes.
   - **Rings round the Moon and the Sun (built 12-24, overnight; `halo.js`, `haloed` in the sky shader, `haloTick` in
     `main.js`):** for the night of the full Moon, and on Jason's "SO COOL" / "keep going on this!" for the night sky.
     - **What you see:** a ring 22° out from the Sun, or from a bright Moon on a dark night: sharp and red on its inside
       edge, gold, then white fading outward, the sky inside it a little darker. Either side, at the light's own height, a
       bright spot with a tail pointing away: sundogs, and by the Moon moondogs. The Moon's have less colour. The ring is
       stronger in some parts of the sky than others, clouds pass in front, and it's gone by 9 km up, where the ice is.
     - **The geometry is worked out, not drawn by eye:** ice (index 1.31) with 60° between its faces bends light by 21.8°
       at the least, which is the ring. For the dogs a higher Sun's light slants through (Bravais' index), so they stand
       further outside the ring as it climbs (32° out at 50° up), and past about 61° there are none.
     - **A ring means weather is coming.** The ice (`iceVeil`) is its own slow field on a 25 m/s jet, thick only where
       `weather.js` has cloud due in the next 3 to 9 hours. So the old saying holds in the dream, and the log says how
       long, from the same weather the sky will draw: "There's a ring round the Moon in the south-west, with a bright
       moondog on either side: its light, bent by ice too thin and high to see. Ice like that runs ahead of the weather:
       thicker cloud will be over Nyo in about 4 hours." Once a day, and once a night, in a stretch of country.
     - **How often:** ice enough for a ring, under a sky open enough to see it, about 10% of the time in Norfolk, 8% in
       Seattle, 14% in London, 18% in Quito, never in the Sahara (3,000 samples each; the Moon's also needs a bright Moon).
     - **Tap the open sky** and the camera looks up at it, wide enough to hold the whole ring. With the aurora up too, taps
       take turns, the ring first.
     - **The stars** are fainter under a bright Moon now (by up to 55%), from the 12-23 list.
     - **Verified:** 5 tests (`test/halo.test.js`). Headless, clocks set within 24 December: Denali (Moon, moondogs; 11:30,
       13:00 and 14:45 UTC), the Loire, New Zealand's Alps, and by Kyiv on a Pixel 7 (Sun, sundogs), real taps on the sky
       on both; no page errors. Shots in `docs/shots/2026-12-24-rings/`.
     - **My calls, not Jason's:** the strengths, how often, the words, the stars' fading.
     - **Not true to life, or not done:** the ice goes by the big weather only, not the breezes and mountains, so now and
       then the cloud passes by (the log says so); no arcs above or below the ring; water doesn't mirror it; frame rate on a
       real phone **unverified**. Nothing stored or sent; no new data, records, lexicons or scopes.
     - **Found on the way, not fixed:** on a narrow phone the picture is stretched tall by about half (Pixel 7: the Moon is
       an oval). `resize` in `main.js` draws at least 160 pixels wide and gives the camera that shape, not the screen's.
       Fixing it would narrow the view on every phone, so it's a question for Jason.
       **Fixed 12-28** (Jason: "yes to fixing the stretch"): the picture's pixels are square on every screen (`pictureSize`
       in `camerawork.js`): 224 lines, or on a tall screen 160 across and as many lines as that takes (326 on a Pixel 7,
       45% more pixels to draw). The lens is up to 1.25 times wider there (`tallLens`), so less is lost at the sides, and
       the globe still fits. Wide screens are unchanged. Frame rate on a real phone **unverified**.
   - **The Moon from orbit (built 12-25, overnight; `sublunarPoint` in `astro.js`, `moonFromOrbit`, `moonGlobeLine` in
     `moonlight.js`, `updateMoon` in `globe.js`, `moonGlobeTick` in `main.js`):** the 12-22 to 12-24 nights' "the globe's
     night side by moonlight", the night after the full Moon, and on Jason's "SO COOL" / "keep going on this!". From the
     soaring eye or the high view, the night side was nearly black whatever the Moon.
     - **The night side** lies blue under the real Moon, by its phase and where it really stands. The rim of air on that side
       takes a little of it.
     - **A silver pool on the sea** where the water mirrors the Moon at you, broken into patches of glitter. It moves as you
       and the Moon do, and stops at the coasts.
     - **The Moon itself** hangs in space where it is, 8° across as in the dream's sky, a ball lit from where the Sun is, so
       its phase comes out by itself. You see it past the Earth's edge when it's round the other side from you (around
       midday at full Moon). The way to it is taken from the Earth's middle.
     - **Said once a night,** when the dark side you're over is lit: "The full Moon stands over 24° north, 115° west, and from
       up here the night side lies blue under it, with its light in a silver pool on the sea."
     - **My calls, not Jason's:** the strengths (`MOON_GLOBE`), the Moon's size and its made-up grey seas, the words.
     - **Verified:** 4 tests (`test/moonlight.test.js`, `test/astro.test.js`: overhead means overhead; the pool lies where
       light in equals light out). Headless on 25 December: from over Hawaii (desktop, and with the moonlight off), Baja
       (Pixel 7) and Mozambique (the Moon beside the Earth); no page errors. Shots in `docs/shots/2026-12-25-moon-from-orbit/`.
     - **Not true to life, or not done:** a full Moon is a third as strong as the Sun here; there are no clouds on the globe;
       the Sun has no pool of its own; frame rate on a real phone **unverified**. Nothing stored or sent; no new data,
       records, lexicons or scopes.
   - **The real stars (built 12-28, overnight; `stars.js`, `stardata.js`, `scripts/stars/`, `starsTick` and `lookUp` in
     `main.js`):** "Sky and spawn" has asked for the "real sun, moon and stars for the creature's coordinate and the real
     time" since 11-07; the stars were still random dots, fixed to the ground. And on Jason's "SO COOL" / "keep going on
     this!" for the night sky.
     - **What you see:** the 1,747 stars a person can see (down to magnitude 5), each where it really stands over you now,
       with its own brightness and colour (Betelgeuse orange, Rigel blue-white). They rise, wheel round the Pole Star and
       set; the south has its own sky, with the Cross. The planets and the Moon move among the constellations they're
       really in. Behind them the Milky Way, brightest toward its middle in Sagittarius, and a dust of fainter dots: those
       two are drawn by rule, not from data. From orbit the same stars stand round the globe.
     - **Tap a constellation** and it draws itself, line by line, holds and fades, with its name under it. The log says
       where it stands, the colours of its two best stars, and what's in it: "Leo, the lion, overhead. Regulus is its
       blue-white star, Denebola its white one. Mars and Jupiter are passing through." 41 of the 88 are drawn. A tap on
       any other open sky takes turns: a ring round the Moon, the aurora, the constellation that stands out most.
     - **Said once a night,** under a clear dark sky: "The stars are out, each where it really stands over Nyo tonight:
       Orion is high in the south."
     - **The clock's signs aren't the constellations.** The astrological clock counts signs from the equinox (tropical), and
       the equinox has slid about a sign since they were named, so the HUD can say ♍ for a planet you see in Leo.
     - **The data** is Wikidata's (CC0), after two better-known lists were turned down: ESA's Hipparcos catalogue is CC BY-NC,
       and NASA's HEASARC says it can't speak for the rights to the Yale Bright Star Catalogue. Repackagings of those
       weren't used either. About one star in ten there has no visual magnitude, only Gaia's green one, corrected for colour.
     - **How it's drawn:** in the sky shader, so clouds, the Moon and hills cover them: the sky as a cube of cells, one star
       a cell, one texture read a pixel. A bright star's near neighbour can lose part of itself.
     - **My calls, not Jason's:** the figures (the usual ones, lines chosen by hand), the Milky Way's strength, the words.
     - **Verified:** 7 tests (`test/stars.test.js`: ten famous stars where an atlas has them; the Pole Star at your latitude;
       stars and planets agree on one sky). Headless, no page errors: the Sahara (desktop and Pixel 7, real taps), central
       Australia (the Cross; Scorpius and the Milky Way with the clock in June), by day (no stars, a tap does nothing),
       from orbit. The same frame rate as `main` (3.7 fps both, software rendering). Shots in `docs/shots/2026-12-28-real-stars/`.
     - **Not true to life, or not done:** variable stars don't vary (Mira is always at its best); water doesn't mirror the
       stars; no figures for the other 47 constellations, and only the Greek and Latin ones; frame rate on a real phone
       **unverified**. Nothing stored or sent; no new records, lexicons or scopes.
   - **Shooting stars (built 12-30, overnight; `meteors.js`, `METEORS_GLSL` in the sky shader, `meteorTick`, `wish` and
     `lookAtShower` in `main.js`):** the last two nights' "Next", in time for the Quadrantids on 4 January, and on Jason's
     "SO COOL" / "keep going on this!" for the night sky.
     - **What you see:** on any dark night one falls in view every few minutes, most before dawn. Slow ones are gold, fast ones
       blue-green, and a bright, fast one leaves a thread of green light that takes a couple of seconds to fade. On the real
       showers' nights there are many, three to six a minute in view at a great one's height, and all of them trace back to
       one place in the sky. Eleven showers, each on its own date every year, wherever its radiant is up.
     - **Tap one** (or where it just fell, within about five seconds) and your creature makes a wish. The log says which shower
       it came from and how fast it was. On a shower's night a tap on the open sky takes a turn at looking up at it.
     - **Said once a night:** the first bright one you see; a shower that's falling, where it comes from and whose dust it is;
       and for a good one, in the six nights before: "The Quadrantids are coming: in four nights, shooting stars will fall from
       Boötes."
     - **Each is a real path** about 100 km up over a real place, falling the way its stream does. So the radiant, and the
       streaks being short near it and long away from it, come out of perspective alone. Computed like the lightning: a hash
       of (cell of 1.5°, 4 s of the real clock, shower) says whether one falls. Two creatures 150 km apart see the same one,
       each in their own part of the sky.
     - **The data:** dates, speeds, rates and most radiants are NASA's (its Meteoroid Environment Office's 2027 forecast, marked
       public use permitted, and science.nasa.gov); some radiants are Wikidata's (CC0). The International Meteor Organization's
       calendar has a fuller table but states no licence, so nothing was taken from it. Three radiants
       are set by hand, so a few degrees rough: the Orionids' (north of Betelgeuse), the Leonids' (the Lion's sickle), the Ursids' (by Kochab).
     - **My calls, not Jason's:** three times as many as really fall (`DREAM`), how sharply each shower peaks, the look, the
       wish, the words.
     - **Verified:** 9 tests (`test/meteors.test.js`: the dates over four years; never a Quadrantid at 45° S; how often; the same
       one from two places; every Quadrantid's line runs back through the radiant). Headless, no page errors: the Sahara with
       the clock at the peak (desktop), Nevada on the real clock (Pixel 7), real taps to wish on both, and by day (none).
       Shots in `docs/shots/2026-12-30-shooting-stars/`.
     - **Found on the way:** the sky's cached turn is up to 5 km out of date, which is nothing to a star but made something
       100 km off jump about; meteors work out their own. And the session's clock only counts from when the page loaded, so
       these go by the real clock itself.
     - **Not true to life, or not done:** a radiant doesn't drift from night to night; no storms (NASA expects more Leonids than
       usual in 2027); water doesn't mirror them, and from orbit there are none; frame rate on a real phone **unverified**, and
       not compared with the version before. Nothing stored or sent; no new records, lexicons or scopes.
   - **Landmarks menu (11-08, Jason: "drop down menu in HUD with the landmarks you gave me for the biome
     check"):** a select at the top right lists the biome check places plus a few sky views
     (`web/js/landmarks.js`). Choosing one regrows the world there, at that landmark's altitude, heading,
     zoom and moment, and rewrites the URL so the view can be shared. The clock now runs on from `?t=`
     (or a landmark's moment) instead of freezing the sun there. (Since 11-09 there's no `?t=` and landmarks
     have no moments: the clock is always the real one. See "The astrological clock".)
     - **Headless (CPU-rendered) frame rate fell from 60 to ~30–34 fps,** mostly the sea shader. Real GPUs should
       be well above that at 400×224 internal pixels **(unverified on a phone)**.
   - **Zoom for scale (11-08, Jason: "zoom way out of your creature to get a sense of scale"):**
     - **Controls:** the wheel, +/− or PageUp/PageDown, or a pinch zooms from 15 m (6 m since creatures shrank, 11-09) to 40,000 km (`&zoom=`
       metres). Since 11-09 the reach is about 500 m unless something lifts it: see "How far you see".
     - **In the world (to 400 km):** the camera pulls back and tilts down, from 18° to 70°. Past ~6 km up the
       highways also draw as thin gold lines, since the ribbons go sub-pixel, and a sparkle marks you. Fog is
       capped inside the outer terrain ring, so its edge melts into haze.
     - **Past 400 km, the globe:** a faceted icosphere (20,480 facets, ~240 km each) coloured and lifted by real
       zoom-2 elevation (relief ×25), with oceans coloured as water. The whole ley grid wraps it in gold, each
       class its own lines; from far out only the two rarest show. There's an atmosphere rim, stars, the real
       sun on the day side via the subsolar point, and you as a sparkle. Riding while zoomed out shows you
       crossing the planet.
     - **Found while building it:** in three.js 0.186, an icosphere's `detail` subdivides linearly ((d+1)² per face),
       not recursively; detail 5 gave only 720 facets.
2. **Biomes and life:**
   - **First pass (11-08, Jason: "Let's do biomes next! Plants first but if we can get insects that would
     rule. Even if the insects are like 4 triangles"):**
     - **Climate from Köppen-Geiger** (Beck et al. 2023, 1991–2020, 0.1°). Each of the 30 classes becomes a
       moisture regime (wet, seasonal, arid) and a rung on a temperature ladder of seven, from ice to the
       warmest. Each regime has its own ladder: wet runs tundra, taiga, continental, oceanic, subtropical,
       rainforest; seasonal ends in highland, mediterranean, savanna; arid in cold desert, cold steppe, steppe,
       desert. Where the map has no data (small islands, coastal edges), latitude and the lapse rate decide.
     - **Jason's rule:** ground that stands above its smoothed surroundings (a ~4 km blur of the near terrain)
       climbs one rung per 900 m, since air cools ~6.5 °C per km and a rung is ~6 °C. So a desert mountain
       standing 2 km above its plain turns cold steppe. The land, the seafloor and the globe are all
       coloured by biome; steep faces stay bare rock.
     - **Plants:** ten species from small L-systems or procedures: broadleaf, rainforest emergents, palms,
       acacias, shrubs, saguaro-ish cacti, conifers, cypresses, grass and moss. Three shapes each, picked per
       plant. Trees and shrubs stand on a global 40 m lat/lon grid out to ~1 km; grass and moss on a 10 m
       grid out to 220 m. Each cell's hash decides whether anything grows there (by the biome's density),
       what, how tall, which way it faces, and its colour, a shift from the biome's own. So every phone grows
       the same forest and nothing is stored. Some warm-biome trees and shrubs blossom; everything sways from
       the top. Replanting after 200 m of travel takes ~10 ms.
     - **Insects:** butterflies of exactly 4 triangles by day, flying figure-eights around hashed homes on the
       shared clock (dream-sized, 3–5 m wingspans, so they read from the camera), and blinking fireflies at
       night where the biome has them. Both cost almost nothing: the flight is in the vertex shader.
     - **Cost:** in the rainforest, headless (CPU-rendered) frame rate falls from ~30 to ~17 fps with plants,
       or from ~34 to ~19 at the default 350 m. Cutting plant triangles by 38% didn't change it, so it's
       fragment overdraw in software rendering. A phone GPU at 400×224 should not notice **(unverified on a
       phone)**.
   - **Ten trees, ten genera (11-08, Jason: "more radical body form differentiation on trees and more of a
     complete canopy ... spread the 10 across genera and choose charismatic species for each biome - mega
     conifers, ficus, spreading oaks, baobab"):** each a seeded procedure with its own body plan, up to 128
     triangles up close:
     - **Ceiba** (kapok): a 45–60 m rainforest emergent on buttress fins, with near-level limbs and a crown of clumps.
     - **Ficus** (banyan): a short massive trunk, limbs flung wide, prop roots dropping like pillars, a broccoli
       dome twice as wide as it is tall.
     - **Cocos** (coconut palm): a leaning curved trunk and ten drooping fronds.
     - **Adansonia** (baobab): a swollen bottle of a trunk and stubby root-like limbs, mostly bare.
     - **Vachellia** (umbrella thorn): a thin forked trunk under a flat pancake crown.
     - **Carnegiea** (saguaro): a ribbed green column with one to three arms.
     - **Quercus** (spreading oak): a short thick trunk, great low limbs, a lumpy crown 1.7× as wide as tall.
     - **Cupressus** (Italian cypress): a dark green flame.
     - **Sequoiadendron** (giant sequoia): the mega conifer, 55–85 m, a flared cinnamon column bare for half
       its height under a lumpy spire.
     - **Picea** (spruce): a narrow spire of drooping tiers.
     - Shrubs, grass and moss grow underneath. **By biome:** rainforest banyan, kapok and palm (density 0.95,
       for a closed canopy); savanna umbrella thorn and baobab; desert saguaro; mediterranean oak and cypress;
       subtropical banyan, oak and palm; highland sequoia, spruce and oak; oceanic oak; continental oak and
       spruce; taiga spruce. Bark is pushed toward the dream: pink baobab, cinnamon sequoia, grey-green kapok.
     - **After Jason's references (two photos of the Amazon canopy, 11-08):** crowns are rounder heaps of
       clumps, sunlit yellow-green on top and dark beneath; every tree gets its own shade of green; blossoms
       are rarer (3%); far away a broadleaf crown is a five-sided dome in the air (10 triangles), while
       conifers and cacti stay spindles to the ground.
     - **Cost at full detail, rainforest:** ~16k near + ~110k far plant triangles. The governor cuts back on
       devices that can't hold 40 fps.
   - **Seasons on the land (built 12-28; `seasons.js`, hooks in `terrain.js`, `plants.js`, `insects.js`, `critters.js`, `landHere`
     in `main.js`):** asked 12-06 and 12-26 whether the land should change with the real date (snow, bare oaks, gold
     savannas), Jason, 12-28: "Yes to seasons".
     - **No new data.** A Köppen class is defined by its warmest and coldest months, so the class, the latitude, the height
       above the surroundings (Jason's lapse-rate rule) and the date give the usual temperature of any place on any day
       (`usualTemp`). It's the climate, not the weather: the same for everyone, and the same every year.
     - **Snow** comes as it falls below about 1 °C, in patches, facet by facet, and a little after the cold; less in dry
       winters and on steep rock. So mountains have a snowline that climbs in spring, and in January the north is white,
       from orbit too. Conifers are dusted, and the grass is under it.
     - **Oaks** turn in autumn, gold, orange and red, drop their leaves tree by tree, stand bare (the same trunk and limbs, with
       twigs), and leaf out bright green. Mediterranean oaks are evergreen, and so are the dream's banyans and palms, even in
       Norfolk.
     - **Grass:** savannas follow the monsoon's rains (`rainEdge`) a few weeks behind, green then straw. Mediterranean
       hills are green in winter and gold in summer. Cool grass browns in winter.
     - **Small things:** no butterflies below about 7 °C, no fireflies below 13, no frogs below 4. A shaken tree drops its snow,
       or a last leaf.
     - **Said once a stretch of country:** "The oaks are bare here. You can see right through the woods."
     - **My calls, not Jason's:** the temperatures within each class's bounds (`WARMTH`), the colours, the words.
     - **Verified:** 8 tests (`test/seasons.test.js`: each class inside its own definition; Paris, Moscow, Yakutsk, California,
       Darwin, Mumbai, Hobart and the Amazon month by month; no jumps from day to day). Headless with the page's clock moved: the
       Seine in January, April, July and October, Moscow, the Alps in December and July, California in February and August,
       Darwin in January and August, Virginia now, and the globe; no page errors. Shots in `docs/shots/2026-12-28-seasons/`.
     - **Not true to life, or not done:** snow doesn't fall, it's only there (it falls since 12-31, below); there's no sea ice (there is since 1-2, below; rivers and
       lakes freeze since 12-29, below); the atlas's map keeps its summer colours; a world keeps the season it was grown in until it regrows (every 15
       km); only the oaks shed. The class map is coarse, so a high town in a warm class stays green. Frame rate on a real
       phone **unverified**. Nothing stored or sent; no new data, records, lexicons or scopes.
   - **Ice on lakes and rivers (built 12-29, overnight; `ice.js`, the ice in `inlandwater.js`, `iceTop`, `slide` and `iceSings` in
     `main.js`):** the first of the seasons' "not done" list (Jason, 12-28: "Yes to seasons").
     - **No new data.** Water follows the seasons' usual temperature, but late: a small lake by a week or two, a great one by
       two months; running water never cools as far. Once it freezes, the ice thickens as the square root of the cold it has
       had (Stefan's law) and melts from the top in warm weather. A lake is one water, taken from the climate round its shore;
       a river goes by place, so one can be open downstream and frozen higher up. The climate, not the weather: the same for
       everyone, every year.
     - **10 cm bears you.** You walk, land and run on it, and **you slide:** let go and you glide on, turn and you drift.
       Crouch (or tap to go somewhere) and your claws bite. Thinner ice lies in floes and you swim among them.
     - **The look:** clear blue plates, white cracks, snow where the wind left it; dark under the Moon.
     - **"(E) Knock on the ice":** a falling note comes back (in a sheet of ice high sounds travel fastest), and the log says how
       thick it is and which month it usually goes out. Now and then a frozen lake sings by itself.
     - **What follows it:** no ducks or fish where it's frozen, no river to ride or be carried by (a ride that reaches ice sets
       you on the bank), no lake breeze off it.
     - **My calls, not Jason's:** 10 cm, the lags, how far you slide, the look, the sounds, the words.
     - **Verified:** 6 tests (`test/ice.test.js`: Baikal, Khövsgöl, Inari, Mendota, Ladoga, the Lena and the Moskva month by month;
       Geneva, Titicaca, Victoria, the Rhine, the Thames and the lower Mississippi never). Real freezing dates were compared
       from memory **(unverified)**. Headless: Khövsgöl by day, by a full moon and from 900 m, the Lena on a Pixel 7, thin ice on
       Siljan, on and off both the lake's shore and the river's bank with real keys, and Lake Geneva and the Rhine still open;
       no page errors. Shots in `docs/shots/2026-12-29-ice/`.
     - **Not true to life, or not done:** Lake Superior freezes right over (it seldom does); the lower Volga stays open (the
       class map calls it too warm); thin ice lasts only a day or two; no sea ice (since 1-2, below), and the globe's lakes don't change. A world
       keeps the ice it was grown with. Frame rate on a real phone **unverified**. Nothing stored or sent; no new data, records,
       lexicons or scopes.
   - **Falling snow (built 12-31, overnight; `snowfall.js`, `snowfx.js`, `snowTick` in `main.js`, `setSnow` in `creature.js`):**
     the last big gap in the seasons' "not done" list (Jason, 12-28: "Yes to seasons"), and top of the 12-30 night's "Next".
     - **No new data.** It snows under the sky's own clouds (`weatherAt`: the thicker the cloud, the harder), wherever the
       seasons' usual temperature is about freezing or below. Dry winters bring less, and bitter cold only sifts down. The
       same for everyone at the same moment. In January that comes to about a fifth of the hours in Moscow, Buffalo and
       Sapporo, half in Minneapolis, and never in London or Norfolk (`WARMTH` keeps them above freezing).
     - **What you see:** big slow flakes that keep their own places in the world, so you walk through them; the far hills go,
       then the near ones (down to about 700 m, further with perception); the light turns flat and bright, with no cloud
       shadows. None above the clouds, under water, on a highway or in a dream.
     - **Keep still** and it settles on your creature, on whatever faces up. Run, fly or squeak and you shake it off; creep and
       it stays; in water it melts.
     - **After five seconds still a flake lands on your nose,** large enough to see. Its shape is the one that grows at the
       temperature where it formed: plates near -2 °C, needles near -6, broad plates and feathered stars near -15, columns or
       plates when it's colder. Each grows from its own seed, one arm turned five times. The log says what it is, how high up
       it grew and how cold it was there. Then none for a minute and a half.
     - **My calls, not Jason's:** how often, how thick, the flake's size (a dream's), the shot of it, the words.
     - **Verified:** 8 tests (`test/snowfall.test.js`). Headless, no page errors: Quebec by day (desktop with real keys, a
       Pixel 7 with real taps), Saskatchewan, a light fall near the Vermont line, Finland at night, from 3,500 m, and the
       Sahara (none). Quebec ran at 6.9 fps against `main`'s 6.8 (software rendering). Shots in
       `docs/shots/2026-12-31-falling-snow/`.
     - **Found on the way:** closing in the fog also cut off the clouds, so light snow fell out of a clear pink sky; the sky
       pass now keeps the clear air's distances and takes the snow as a veil.
     - **Not true to life, or not done:** the snow on the ground is still the season's, not this storm's; only your own
       creature gathers it, not mutuals' or what you wear; it makes no sound and doesn't hush any; the weather only drifted
       east and west (until 1-2, below), so some latitudes have snowier winters than others for no good reason (Tromsø gets little). There's no
       rain near you yet either, only the shafts under storms (it falls since 1-1, below). Frame rate on a real phone **unverified**. Nothing stored or
       sent; no new data, records, lexicons or scopes.
   - **Rain, and the rainbow (built 1-1, overnight; `rainfall.js`, `rainfx.js`, `rainTick` in `main.js`, `BOW_GLSL` in the sky
     shader):** the falling snow's own "There's no rain near you yet either", top of the 12-31 night's "Next".
     - **No new data.** Showers ride the wind as a field of their own, and fall where the sky has thick cloud (or a storm) and
       it's too warm to snow. Deserts and Mediterranean summers let little of it reach the ground. The same for everyone at the
       same moment. Ordinary cloud has faint shafts under its showers now, from the same field, so rain you see far off is
       rain you can walk into.
     - **What you see:** streaks that slant with the wind, rings where drops land (on the sea they ride its waves), greyer hills. You
       hear it. Butterflies sit it out; frogs sing in it, even by day.
     - **Your creature gets wet.** Stop for a few seconds once it's soaked and it shakes itself, nose to tail.
     - **The bow:** with the Sun lower than about 40°, a gap in the cloud toward it, and rain on the other side of you. Its place
       isn't drawn by eye: light bounced once in a drop gathers 42.3° (red) to 40.6° (violet) from straight back, and bounced
       twice, 50.5° to 53.6° with the colours turned round, with a darker sky between. So a low Sun makes a high bow, it comes
       down in front of the land, and it's round you wherever you go. The log says which way and how high.
     - **Moonbows,** pale, by a bright Moon on a dark night.
     - **Tap the open sky** and the camera looks at it, wide enough for both bows on a wide screen.
     - **My calls, not Jason's:** how often, how thick, how bright the bow is, the shake, the sound, the words.
     - **Verified:** 6 tests (`test/rainfall.test.js`; the bow's angle also by brute force). Headless, no page errors: central Ireland
       (desktop and Pixel 7, real taps on the sky), Oregon (Pixel 7; rain ahead, none on you), the sea off Kerry, a downpour in
       the Congo against `main` at the same instant, a moonbow over the Amazon on 20 January. 5.9 fps in the rain against
       `main`'s 6.5 (software rendering). Shots in `docs/shots/2027-01-01-rain-and-rainbows/`.
     - **Not true to life, or not done:** the weather only drifted east and west (until 1-2, below), so some latitudes got far too much rain (London, the
       equator) and some too little (Bergen); water doesn't mirror the bow; trees don't keep the rain off; only your own
       creature shakes; nothing stays wet. Nobody has heard the sound, and frame rate on a real phone is **unverified**. Nothing
       stored or sent; no new data, records, lexicons or scopes.
   - **Ice on the sea (built 1-2, overnight; `seaice.js`, `seaicefx.js`, the ice in `water.js`, `seaIceAt` and `underSeaIce` in
     `main.js`):** the last of the seasons' "not done" list (Jason, 12-28: "Yes to seasons"), and on every "Next" since 12-29.
     - **No new data.** The sea has no climate class, so its air is worked out from the coasts round it (their classes) and from
       latitude: a sea shut in by cold land has that land's winters, open ocean a milder one. One thing neither could say, the
       North Atlantic's warm water, is a rule (`DRIFT`). Salt water freezes at -1.8 °C and the ice thickens by the same law as a
       lake's. In the south the deep water's warmth melts it from beneath, so most of it goes every summer.
     - **Turned down:** NSIDC's Sea Ice Index, which has the real median edge. Its own pages (read 1-2) ask for a citation but state no
       licence to redistribute, the same snag as #82's, and its data server can't be reached from the sandbox.
     - **How it lies:** frozen fast to the shore over shallow water, one sheet; further out, pack: floes with leads of open water
       between them, and ridges with blocks heaped on them where two were pushed together. New ice is small loose floes. Which
       floe is where is a whole-number hash of the place, the same in the shader as in the game, so you stand on what you see and everyone
       has the same leads.
     - **On it and under it:** 10 cm bears you. Walk out from the beach, or swim to a floe and haul out. Slip into a lead and dive,
       and you're under the ice, a blue ceiling with the leads as cracks of light; you can't come up through a floe, only in a lead. "(E)
       Knock on the ice" (from above or beneath) says how thick it is, how much water is under it, and which month the sea opens.
     - **From orbit** the Arctic is white to its edge in the real season, and a ring of ice grows round Antarctica by September.
     - **What follows it:** the swell dies under ice; nobody born in the sea wakes under it; shores in snow are white, not bare seabed.
     - **My calls, not Jason's:** the ocean's temperatures and the warm water's path (round numbers from memory), how many leads, the
       look, the words, no breath to hold under the ice.
     - **Verified:** 6 tests (`test/seaice.test.js`: 7 seas that freeze by March and are open in August, 9 that never bear you, the poles, no
       leaps, the same floes from two worlds). In the browser the shader and the game agree on which points are ice (one in 262,144
       differed). Headless, no page errors: the Beaufort Sea (real keys in and out of a lead, desktop and Pixel 7), the Bothnian Bay (walking
       out from shore with keys, and with taps on a Pixel 7), the Weddell Sea, a polar night, both poles from orbit. About 6.9 fps
       against `main`'s 7.0. Shots in `docs/shots/2027-01-02-sea-ice/`.
     - **Seen by Jason on his phone (1-2):** "Oh this is so cool!" and "Looks great on my phone!"
     - **Not true to life, or not done:** the edges were compared with real ones from memory **(unverified)**; Cook Inlet and the Baltic get
       too much, and no ice drifts out of where it grew (so none down East Greenland into warmer water); floes don't move; no icebergs,
       seals or bears; where new ice breaks up, a world keeps the ice it was grown with. Frame rate on a real phone **unverified**.
       Nothing stored or sent; no new data, records, lexicons or scopes.
   - **The weather wanders (built 1-2; `northKm` in `weather.js`, mirrored in the sky shader):** asked on 1-1 and 1-2 whether it
     should go north and south too, Jason: "Yes let it wander!"
     - **Why:** the sky's air only went east and west, so each latitude saw one strip of the weather field for ever.
     - **What it does:** the whole sky's air also swings north and south, up to about 2,500 km, in three swings (5, 20 and 88 days) that
       never come round together. By the clock alone, so it's the same for everyone and nothing tears between latitudes. Clouds,
       showers, snow, lightning and the ice behind the rings all ride it.
     - **Measured** over two years (the sky's own weather, without the land's part): rain in Norfolk 1% of the time → 10%, Bergen 2 → 10,
       Seattle 4 → 11, London 26 → 11, New York 28 → 11; the Amazon 20 → 21 and the Sahara 0 → 1. So belts still differ, and
       places within a belt don't. Rings round the Sun and Moon come a little oftener (London 15 → 20%).
     - **My calls, not Jason's:** how far and how fast.
     - **Verified:** 1 new test and two that had assumed an east-west sky. Headless, at moments when the old sky would have been the
       opposite: Norfolk in rain and Norfolk clear.
     - **Not true to life:** within a belt everywhere is now equally wet, so Bergen gets no more rain than Paris but for its mountains. Nothing
       stored or sent; no new data, records, lexicons or scopes.
   - **Distance tiers (11-08, Jason: "poly reduction at distance for the zoom"):**
     - **Near:** within 250 m of the camera a plant is its full shape (up to 64 triangles). Grass and moss
       draw within 400 m of the camera and have no far shape.
     - **Far:** beyond that, trees and shrubs become one six-triangle spindle grown from the same shape
       (crown ring at the crown's middle, top at its top, foot at the trunk's base, fading from leaves to
       wood). They reach 2.5–3 km for the big trees.
     - **Zoomed out:** tiers go by distance from the camera, so pulling back sheds detail smoothly. Past
       6 km of zoom plants stop drawing, and the ground itself darkens by tree density (up to 22% in the
       rainforest), so forests still read from orbit.
     - **Cell cache:** each grid cell's plant is worked out once per world and kept while in range;
       re-sorting tiers as the camera moves just copies precomputed matrices.
   - **The detail governor (11-08):** every 1.5 s it reads the median frame time. Under 40 fps it shortens
     the far reach (×0.8, or ×0.6 under 25 fps), down to 25%; over 55 fps it lengthens it again (×1.1). It
     changes only what's drawn, never the world. `&detail=0.25–1` pins it. The HUD shows FPS, and
     "FORESTS n%" when it has cut back.
     - **Why:** in headless SwiftShader, forests to 2.5 km cost 20 → 6.6 fps; to 900 m, 16 fps. Neither a
       reversed depth buffer nor front-to-back ordering helped (5–7 fps). The cost there scales with how
       many far plants are drawn, and a phone's GPU is a different machine, so each device finds its own
       reach. Headless settles at 25% and 19–25 fps, on par with the build before tiers.
   - **A low camera draws the far forest only so far (11-08, Jason: "I'm starting to hit the forests% debug -
     oddly it's when I'm closer to the ground"):** the far reach is capped at 800 m + 14 m per metre of camera
     height (about 1 km from 15 m up, the full reach by ~150 m), and giants keep 45 × their height, so kapok
     and sequoia emergents still break the skyline. Rainforest floor: 11.5k plants drawn → 4.8k, far triangles
     110k → 43k, with no visible change at the horizon (screenshots compared). **Why (a hypothesis, not
     measured on the phone):** headless SwiftShader costs the same low or high, so it can't show this. From a
     low camera you look along the forest, so the far shapes (1–2 px specks past a kilometre) stack dozens
     deep behind each horizon pixel. The log depth buffer writes `gl_FragDepth`, which turns off early depth
     testing and Apple's hidden-surface removal, so every layer is shaded. The camera director's ground framing
     (about 16 m above you, against 26 m before) made those views flatter. If FORESTS still shows near the ground,
     the next suspect is the log depth buffer itself.
   - **Considered: a raytracing renderer (11-08, Jason asked).** Not adopted, Claude's recommendation:
     raytracing costs more per pixel than rasterizing (each pixel walks a tree of the scene); plant sway,
     butterfly flight and the Earth's curve all happen in vertex shaders, which a raytracer would need
     rebuilt every frame; and it buys shadows and reflections rather than the SNES look. Ray-marching for
     particular effects (volumetric clouds, sky-being glow, light under water) on top of the raster scene
     could fit later.
   - **Later:** CHELSA for continuous temperature and precipitation, SoilGrids, canopy height. Braided
     interchange rings came 12-26 ("Interchanges"). Inland water: rivers and lakes drawn as water (11-14, "Rivers and
     lakes, drawn as water").
3. **Avatars:** the editor (randomize, mutate, edit) and stats are in (11-08, "Your creature, customized"); Operator Field voices next.

**Multiplayer:**
4. **iroh in the browser, tested first:** relay-only datagrams and gossip between two tabs. If they work, the
   MMO may stay in the browser.
5. **Mutuals:** Bluesky sign-in, the node record, calls, teleport, introductions, the two rings.
6. **Native, if still needed:** the kernel (Tauri + iroh, signed bundles), then real phones. **Not testable in
   a Claude sandbox:** it can't reach iroh's relays, and Tauri + iroh has never run on a real phone.

## Data and code credits (to confirm before shipping)
| Source | Use | License |
|---|---|---|
| Terrain Tiles (Mapzen, a Linux Foundation project; AWS Open Data), terrarium encoding | elevation, bathymetry; the river basins are worked out from them (`scripts/basins`) | The AWS Open Data listing (open-data-registry `datasets/terrain-tiles.yaml`) gives its licence as tilezen/joerd `docs/attribution.md`, which sets a required attribution block (ArcticDEM, Geoscience Australia, Austria's DGM, Open Government Licence – Canada, Copernicus EU-DEM, NOAA ETOPO1, INEGI, LINZ, Kartverket, the UK Environment Agency, USGS 3DEP/GMTED2010/SRTM); read 11-10. The block is in the game (? HELP, Credits) |
| CHELSA | temperature, precipitation | CC BY 4.0 (catalogue pages) |
| SoilGrids 2.0 (ISRIC) | soil | CC BY 4.0 (JRC catalogue) |
| ETH Global Canopy Height 2020 (Lang et al. 2023) | canopy height | CC BY 4.0 (ETH record) |
| Köppen-Geiger (Beck et al. 2023, Scientific Data 10:724), 1991–2020 at 0.1°, from figshare 10.6084/m9.figshare.21937571 | climate class (biomes) | CC0 on the figshare record (its API, checked 11-08); an earlier session's search found the maps' page saying CC BY 4.0 **(not rechecked)**, so credit them either way |
| Natural Earth 1:10m rivers and lake centerlines, lakes, physical regions and populated places (5.0.0, per each download's VERSION.txt) | the rivers and lakes drawn in the world (`scripts/water`, simplified tiles in `web/data/water/` ship); the river basins: the rivers cut into the terrain, the lakes with no outlet, the names (`scripts/basins`); the basin tiles and names ship, and the river quests' waymarks (set on its river lines) with its rivers' and towns' names (`quests.json`) | Public domain (as below) |
| Natural Earth 1:10m populated places, marine areas and physical regions, and 1:50m countries (naturalearthdata.com, v5) | the ley nodes' names (`nodenames.js`), worked out once offline; no data ships | Public domain: "All versions of Natural Earth raster + vector map data found on this website are in the public domain… No permission is needed" (its Terms of Use page, read 11-10). Credited anyway: Made with Natural Earth |
| Wikidata (query.wikidata.org, fetched 12-28 by `scripts/stars/build.mjs`) | the stars' places, brightness and colours (`stardata.js`) | CC0: "All data in Wikidata has a CC0 license" (Wikidata:Licensing, read 12-28) |
| NASA Meteoroid Environment Office, "The 2027 meteor shower activity forecast for low Earth orbit" (Moser, Moorhead and Cooke, 16 October 2026; ntrs.nasa.gov/citations/20260009360), and science.nasa.gov's meteor shower pages (which credit the American Meteor Society) | the meteor showers' dates, rates, speeds, radiants and parents (a few numbers in `meteors.js`) | NTRS marks the forecast "GOV_PUBLIC_USE_PERMITTED", with no third-party material (its record, read 12-30); from the pages, single facts only |
| Wikidata (query.wikidata.org, read 12-30) | some of the showers' radiants and speeds (`meteors.js`) | CC0, as above |
| Kenneth Libbrecht, "Snow crystal morphology" (snowcrystals.com, Caltech) | which shape of snow crystal grows at which temperature (`snowfall.js`) | facts only, read 12-31; no text, picture or data taken. Credited |
| leylines-solids (Joerg Roth) | ley geometry | Apache-2.0 (package.json) |
| Becker & Hagens; Leland (judsyn.weebly.com); McCooey's Visual Polyhedra | grid origins | credit |
| three.js | renderer | MIT |
| @atproto/oauth-client-browser 0.5.10 and 18 dependencies (npm, bundled by scripts/vendor-atproto) | Bluesky sign-in | MIT (ISC for lru-cache, Apache-2.0 OR MIT for multiformats), per each package's own license file and package.json (`web/vendor/LICENSES.txt`) |
| street-smarts (github.com/jedelman/street-smarts, Jason's own), at the commit in `web/vendor/street-smarts/VERSION`, compiled to WebAssembly with 24 Rust crates (`THIRD-PARTY.txt` there) | building sites: each move applies one of its pattern operators, and the plan grows from them (`plan.js`) | MIT: its `LICENSE`, and since 12-15 its README and `Cargo.toml` too (Jason: "yes to MIT"). The crates: MIT or Apache-2.0 mostly, `instant` BSD-3-Clause, `memchr` Unlicense or MIT, `unicode-ident` adds Unicode-3.0, per each crate's own licence files, copied into `THIRD-PARTY.txt` |
| Christopher Alexander, Sara Ishikawa, Murray Silverstein et al., *A Pattern Language* (Oxford University Press, 1977) | the patterns' names and numbers, and street-smarts' one-line paraphrases of them, shown when you choose a pattern, with a link to patternlanguage.com | credit: names and short paraphrases only, never the book's text |
| Constellation (microcosm, constellation.microcosm.blue) | finding artifacts: a public backlink index | a public service: "You're welcome to use this public instance!" (its home page, 11-08); credit it |
| Bluesky public AppView, plc.directory | mutuals, handles, DID documents | public APIs |

## Questions for Jason
Answered 11-07: depth (keep it real; swim decides), ley networks (both, interacting, rarer = faster and larger),
spawn (near nodes), calls (online moots only), the Worker (its own subdomain).

Answered 11-19 (Jason, to the list of open calls): the current carrying a wader ("Yes, fun!"); the sea rising and
falling ("Absolutely! And large enough lakes should have tides!"); swimming in lakes ("Definitely!"); frogs and ducks
by the water ("OH YELL YES"); sea warmth ("There are really good sea temp datasets out there! Doesn't have to be
realtime"); **the stat budget: 12 points, 0–6 each, official** ("Yep, make it official."); **ley speed: doubling per
rank, kept** ("Yep, keep doubling per rank."); riding a river ("Riding a river should have speed based on depth and
flow volume. Then let's do reefs!").

Asked 12-15, open: **who lives in the buildings?** Alexander's patterns are for people; the dream's creatures are
small. Buildings are at human scale in real metres until Jason says otherwise.

Still open:
1. **Relays at 200:** run our own `iroh-relay` on a small always-on machine, allow direct connections between
   mutuals (each sees the other's IP), or both? (Jason, 11-19: "Oooh this is a toothy one. Let me think about it.")

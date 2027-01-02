# Dream of the Earth

A flock of creatures wandering a real Earth together, by air, over land and under water. SNES-era low poly,
psychedelic, with golden ley highways of light for fast travel. Your mutuals on Bluesky can call you to
wherever they are.

It runs peer to peer over [iroh](https://github.com/n0-computer/iroh) and leaves no trace: there's no world
state on any server. The world is grown on each phone from real elevation, seafloor, climate, soil and canopy
data, and creatures' movements pass directly between players.

**Status:** single-player in the browser: **https://dream-of-the-earth.jason-edelman.org**. You spawn near a
random ley node on the real Earth as a random creature with random stats. Terrain and seafloor come from real
elevation data and run out to the real, curved horizon, under that place's real sun, with golden ley highways
in the sky. Fly, run and swim with WASD/arrows, Space (up) and Shift (down); on touch, drag and use the ▲▼
buttons. Tap or click anything to go to it: flyers fly straight over, walkers find a way round lakes and
cliffs. When you get there it answers: trees shake and drop things, your creature squeaks, butterflies chirp,
and sky beings hum, all told in a little log. M mutes the sounds. The camera
frames what you're doing: low on the ground, banking in the air, a crane down when you arrive somewhere, a low
angle on a tree you shook, and a slow orbit when you sit still. The design is in
[`docs/design.md`](docs/design.md).

**Zoom:** the mouse wheel, +/−, or a pinch takes the camera from just behind you out to the whole planet: hills,
ranges, coastlines, then a low-poly globe wrapped in the golden ley grid, with you as a sparkle on it. At night the
real Moon lights its dark side and lays a silver pool on the sea; look past the Earth's edge and the Moon hangs there itself.

**Sky and sea:** shader waves with foam and a sparkling sun glint. The sky is one shader: volumetric cumulus that
tower into storms with rain shafts beneath them, cirrus streaks, a banded sun and stars, ray-marched over the
curved Earth, with sólstafir (shafts of sunlight through the gaps) and cloud shadows on the land. The weather
rides real-ish prevailing winds on the real clock and feels the land: clouds bank up on windward slopes and
rain shadows stretch downwind of mountains (and in a monsoon's wet season the wind swings round to the west, so the rain changes sides), and on some days smooth lenticular clouds stand still in the waves over
and behind a range. On sunny afternoons a line of cumulus forms a little inland of every coast and creeps inland
as the day goes on, with the coastal sea clear; at night a fainter line sits just offshore. Among mountains on a summer afternoon the air climbs the slopes and every summit wears a cap of cumulus (storms, in warm air), with the valleys between clear; at night the summits clear. Big lakes breathe breezes too: on a summer afternoon the sky over the water clears and cumulus builds inland from the shore. Over the tropical
continents the rains follow the sun: a wet season of overcast and storms in summer, a clear dry season in winter
(India, the Sahel, northern Australia), and the log tells you which you've arrived in. Storms flicker with lightning,
some of it striking the ground, and the thunder comes late by the distance (three seconds a kilometre). In the strongest storms some flashes never come down: they crawl out sideways along the cloud base, spider lightning branching across many kilometres of sky. On clear, still nights the cold air drains into the valleys, and by dawn they're full of fog: from a summit, a white sea with the ridges standing out of it; down in it, a murk where trees fade a few hundred metres off. It burns off once the sun is up. Near the magnetic poles on dark nights the aurora hangs in the sky: green curtains that fold and ripple, red above them on busy nights, which spread further south when the sun is stormy (a log line tells you which way to look, and the camera looks up). The sea, lakes and rivers mirror it, and from orbit it's a ring of green light round each magnetic pole, on the night side. Water is dark at night, and when the real Moon is up its light lies on the sea, lakes and rivers in a road of glitter, amber when it's low and silver when it's high. It lights the land too: slopes turned to it stand out blue and silver, the clouds have bright edges, and their shadows slide over the ground by moonlight. Some days and moonlit nights a ring stands round the Sun or the Moon, with a bright spot either side: thin ice high up, running ahead of cloud, and the log says how many hours off it is (tap the open sky to look). Everyone shares the same sky, flashes, fog, rings and aurora included.

**Stars:** the night sky is the real one, for where your creature stands and the real time: every star you could see with
your own eyes, in its own colour, turning round the pole, with the Milky Way behind. Tap a constellation and it draws
itself, and the log tells you which planets are passing through. Shooting stars fall, a few on any dark night and many on the
real showers' nights (the Quadrantids in January, the Perseids in August, the Geminids in December), all from one place in the
sky. Tap one before it fades and your creature makes a wish.

**Landmarks:** the menu at the top right carries you to a place in every biome (and a few sky views), at a
moment with good light.

**Seasons:** the land follows the real date. In January the north lies under snow and the oaks stand bare; they leaf out in
spring and turn in autumn. Savannas go green with the rains and straw without them, and Mediterranean hills are green in
winter and gold in summer.
In the cold, lakes and rivers freeze: walk out onto one, run and let go to slide, and knock on the ice (E) to hear it answer.
The sea freezes too, where it's cold enough: walk out from the shore, hop from floe to floe, or slip into a gap between them and swim under
the ice. From orbit the white spreads and shrinks with the real season.

And it snows, under thick cloud wherever it's cold enough: the hills go, and it settles on you if you keep still. Now and then
a flake lands on your creature's nose, big enough to see its shape, and the log tells you how cold it was where it grew.

Where it's warmer it rains. Stop a moment when you're soaked and your creature shakes itself dry. When the Sun is low in a gap of the
cloud and there's rain on the other side of you, look for the rainbow (tap the open sky); by a bright Moon, a moonbow.

**Biomes:** the land is coloured by its real climate (the Köppen-Geiger map), and ground that rises above its
surroundings turns colder, one step per 900 m. Ten charismatic trees, each its own genus and body plan, grow
where they belong, the same on every phone: kapok and banyan over the rainforest, baobab and umbrella thorn on
the savanna, saguaro in the desert, spreading oaks, cypress flames, giant sequoias and spruce spires. Butterflies of four triangles fly by day, and
fireflies blink at night. Bunnies, frogs and little birds go about their day; whistle to a little bird, or pet a
bunny, and it comes along a little way (a bunny waits at the water's edge: it can't swim). Boop a frog on a river
bank or a lake shore and it leaps along with you, and swims after you, but it won't leave the water and its banks.

**Under the sea:** shoals of little fish swim slow loops at their own depths (reef fish in the tropics, silver and
bronze ones in cooler water, ice fish near the poles), and kelp forests sway on cool, shallow seabeds, leaning out of
your way. Coral reefs grow on warm ones: brain coral, staghorn, table coral and sea fans, glowing
when you brush them. Rush through a shoal and it scatters; swim up gently and greet it, and it swirls round you, then follows you a little way.
Little fish live on the coral heads and duck inside when you come close; keep still and they come out again, and
once they're used to you they trail after you a few metres off their coral before darting home.
Not the little blue damselfish: their coral is their patch, and if you hang about over it they come up and nip at
you, over and over, until you swim off it.
Anemones sway among the coral, each with two anemonefish that come out to look at you when you visit.
Here and there a big coral head is a cleaning station, with little cleaner wrasse bobbing over it: keep still
beside one and they come and pick you over, nose to tail.
Lakes have fish too: dive into one to meet perch, roach and minnows, cichlids and tilapia in warm lakes, char and
grayling in cold ones. In the rivers, now and then a fish leaps clear of the water, upstream, and falls back with a
splash and a ring (trout, chub and barbel; salmon, grayling and char in the north; tigerfish and arowana in the
tropics). Keep still by a river a while and one leaps right beside you. In the northern autumn (mid-August to
mid-November, at its height in early October), the rivers north of 45° fill with salmon home from the sea: more fish,
bigger, red with the run, leaping often and all of them upstream.

**Tides and currents:** the sea rises and falls with the real Moon and Sun, and so do the great lakes. Stand still in a
river and its current carries you downstream. Face downstream in a river and it will carry you, as fast as it is deep, all the way to the sea. Walk into a lake and you swim. Ducks paddle on rivers and lakes, and
frogs croak along the banks. Quack at a duck and it paddles after you when you swim, keeping in your wake. In the breeding season (late spring in the north, half a year later in the south) about half the mother ducks have a line of ducklings paddling behind them; come too close and she leads them away across the water, and brings them back once you hang back. In early spring there's frog spawn in the shallows by the frogs that live along rivers and lakes, then tadpoles that dart off when you rush by and come wriggling up when you keep still. At the season's end the tadpoles turn into froglets (toadlets, for toads) that climb out onto the bank: rush past and they plop back into the water; keep still and they hop over to sit by you. Then walk off slowly and the boldest one hops after you a little way.

**Watersheds:** every bit of land drains somewhere. The first time you're in one of 321 river basins (worked out from
the terrain and Natural Earth's rivers, `scripts/basins`), you know it: its name, its size, where its rain goes. It goes in
your atlas. Then the quest: waymarks stand up each river from near the sea, each telling you the next (and the
water carries you up to it), and at the source a spring wakes, with the river's own spring stone. A river compass,
worn, points the way, and shows the divides: blue light along the ridges where the rain parts between two basins. Step over
one and you're told where the rain goes now; stand on it and let a drop fall, and half of it runs off each way.

**Rivers and lakes** are water now (Natural Earth's, `scripts/water`): ribbons down the valleys, lakes flat at their
shore's height. Rivers run downhill: flecks drift down them, and wading in, you're told its name and which way it
runs.
Touch the water (E): the sea tells you its tide, by where the Moon and the Sun really are; a river or a lake tells
you where its water is going. Tap a ley node's pillar of light from afar and it flares, tells you which node it
stands over and how far which way, and (within 30 km) you set off for the stones at its foot.

**Your atlas** is a map of where you've been: the Earth in its climate's colours, under cloud everywhere else. The
shrines, ley nodes and landmarks you've found are marked on it, to tap and travel back to. The river basins you know
are outlined on it, even under the cloud: blue lines along the divides where the rain parts, the one you're in brightest. Inside, wherever you've been, each
basin's river is drawn with small chevrons pointing the way its water runs to the sea.

**Sky beings:** sparkling eldritch things grown from L-systems drift slowly along every ley line, and everyone
sees the same one in the same place at the same moment.

**Ley highways:** step into the standing stones at a node (or, with Wings, fly along a highway inside its glow) and it carries you
into ley-space at absurd speed, 200 km/s on the commonest lines up to 1,600 km/s on the rarest, to the node at
its end. Shift or S steps off anywhere. Where the two ley networks cross, their highways braid
into a ring of light: press A or D on the way there and you turn left or right onto the other line. Every node has a
ring of standing stones under its pillar of light: step in and press E, and the light lifts you, wings or not, to
choose a lane (A/D, then E or W; Space or Shift lets go).

**On a phone,** ☰ holds the menus, ▲▼ appear when they'd do something (and say what), and the HUD keeps quiet
while you move. Tilt to steer is in ☰: tip the phone to turn, away to go; a shake squeaks.

**A controller** works too (any pad in the browser's standard mapping): the left stick moves, A jumps, B crouches,
X touches what glints, Y takes a picture, the D-pad moves like the stick, and Start opens the menus (the D-pad walks
them, A presses, B closes).

URL parameters make any spawn reproducible: `?seed=42` (creature, stats and spawn), `&stats=6,2,2,2`
(climb, swim, run, gleam, perception; 12 points, 0–6 each; the old four still read), `&lat=…&lon=…` (spawn somewhere specific), `&heading=` (degrees from north), `&alt=` (metres up), `&zoom=` (camera distance in
metres, up to 40,000,000), `&ride=N` (start out riding highway N, 0–723), and `&detail=` (0.25–1: pin how far
forests reach; otherwise each device finds its own, and the HUD shows its FPS). There's no time parameter: the clock is
always the real one, so the sun, the Moon and the planets are where they really are (the game's astrological clock).

## Develop
```bash
npm ci
npm run dev     # wrangler dev: the Worker plus web/ on localhost
npm test        # unit tests for the pure modules (ley geometry, sun, creatures, stats, biomes, plants)
npm run check   # bundle and validate the Worker without deploying
```
No build step: `web/` is plain ES modules with three.js vendored in `web/vendor/`. CI (`.github/workflows/ci.yml`)
runs the check and the tests on every PR and push. Deploys are Cloudflare Workers Builds, connected to this
repo: every push to `main` runs `npm run deploy` (set 2026-11-07), and `/healthz` reports the deployed commit
(`WORKERS_CI_COMMIT_SHA`).

MIT licensed. Third-party data and code credits are listed in the design doc.

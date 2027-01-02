// What happens when you reach something you tapped: ranges, names and the
// lines the log shows. Pure, so Node can test it. Variety comes from hashes, so
// the same tree answers the same way for everyone.
import { hash2 } from "./plantforms.js";
import { BEARS_CM } from "./ice.js";

/** How close you need to be (metres) before a tapped thing answers. */
export const RANGE = { building: 110, tree: 20, butterfly: 30, firefly: 14, being: 3000, artifact: 30, critter: 26, shoal: 22, coral: 9, anemone: 9, shrine: 24, find: 7, stones: 24, door: 24, waymark: 24, divide: 9 };

export const TREE_NAMES = {
  ceiba: "kapok", ficus: "banyan", cocos: "coconut palm", adansonia: "baobab", vachellia: "umbrella thorn",
  carnegiea: "saguaro", quercus: "oak", cupressus: "cypress", sequoiadendron: "giant sequoia", picea: "spruce",
  shrub: "shrub", grass: "grass", moss: "moss",
};

const pickOf = (list, h) => list[h % list.length];

// What falls out of each tree when you shake it (the bursts use the same keys).
export const TREE_LINES = {
  ceiba: ["Kapok fluff drifts down like snow.", "Silky seeds float off on the wind."],
  ficus: ["Figs patter onto the roots.", "A bat drops out, offended, and flaps away."],
  cocos: ["A coconut thuds down beside you.", "The fronds clatter like applause."],
  adansonia: ["Dry pods rattle in the baobab.", "The baobab creaks, very old and unbothered."],
  vachellia: ["Thorns rattle; a seed pod twirls down.", "A weaver bird scolds you from the crown."],
  carnegiea: ["The saguaro does not shake. Ouch.", "You hug the saguaro. Regret is instant."],
  quercus: ["Acorns drop. Leaves spin down.", "A squirrel chatters at you, outraged."],
  cupressus: ["The cypress sways, solemn as a candle flame.", "A breath of resin. The cypress hardly moves."],
  sequoiadendron: ["You push the giant sequoia. It has stood a thousand years; it doesn't notice.", "Somewhere far above, a cone lets go."],
  picea: ["Needles shower down, smelling of resin.", "A cone bounces off your head."],
  shrub: ["The shrub rustles. Something small scurries out.", "Berries wobble. Nothing falls."],
  grass: ["The grass hisses and settles."],
  moss: ["The moss is soft. Nothing happens, gently."],
};

/** The log line for shaking a tree. n counts shakes, so a second shake can say something else. */
export function treeLine(species, seed, blossom = false, n = 0, { bare = false, snowy = false } = {}) {
  const name = TREE_NAMES[species] ?? species;
  if (snowy && species !== "sequoiadendron") return pickOf([`You shake the ${name}. The snow on it comes down all at once, mostly on you.`, `Snow slides off the ${name} with a soft thump.`], hash2(seed, n, 31));
  if (bare) return pickOf([`You shake the bare ${name}. Twigs click together. It's asleep until spring.`, `The bare ${name} creaks. One last leaf lets go.`], hash2(seed, n, 31));
  if (blossom && species !== "carnegiea") return `You shake the ${name}. Petals scatter everywhere.`;
  const what = pickOf(TREE_LINES[species] ?? ["It rustles."], hash2(seed, n, 31));
  return species === "carnegiea" || species === "sequoiadendron" ? what : `You shake the ${name}. ${what}`;
}

const HUES = [[0.03, "red"], [0.1, "orange"], [0.17, "golden"], [0.3, "lime"], [0.5, "teal"], [0.66, "blue"], [0.8, "violet"], [0.97, "pink"], [1.01, "red"]];
const hueName = (hue) => HUES.find(([h]) => hue < h)[1];
// Small creatures answering a gentle touch, and running from a rush. A binky is the twisting jump of a happy rabbit.
const CRITTER_LINES = {
  bunny: (n, me) => [`The ${n} sniffs ${me}'s nose and decides you're all right.`, `The ${n} does a little twisting jump. That's a binky: it's happy.`, `The ${n} flicks its ears at you and goes back to nibbling.`, `The ${n} leans into the pat, eyes half shut.`],
  frog: (n) => [`The ${n} puffs out its throat: ribbit.`, `The ${n} blinks at you, very slowly.`, `Boop. The ${n} croaks, unbothered.`, `The ${n} sits up a little taller, pleased.`],
  duck: (n, me) => [`The ${n} quacks back at ${me}, twice, very firmly.`, `The ${n} rises up on the water and flaps its wings at you: a stretch, or a hello.`, `The ${n} paddles over to see if you've brought anything.`, `The ${n} dabbles, tail up, then comes up quacking.`],
  bird: (n) => [`The ${n} sings three notes back.`, `The ${n} tilts its head, then answers.`, `The ${n} hops closer to listen, and trills.`, `The ${n} fluffs up and sings a little louder.`],
};
// A mother duck with her brood (12-01) quacks back, and her ducklings answer; she keeps to them, so doesn't come along.
const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];
export function broodLine(name, n, me, seed, k = 0) {
  const many = COUNT[n] ?? String(n);
  return pickOf([
    `The ${name} quacks back at ${me}, low and firm. Behind her, ${many} ducklings peep and paddle in close.`,
    `The ${name} keeps herself between you and her ${many} ducklings, and quacks: hello, and that's near enough.`,
    `${many[0].toUpperCase()}${many.slice(1)} ducklings bunch up behind the ${name}, peeping. She quacks once, and they settle.`,
    `The ${name} turns her ${many} ducklings round in a little circle and quacks at you over their heads.`,
  ], hash2(seed, k, 53));
}
// A mother leading her brood away from you across the water (12-09).
export function leadLine(name, n, seed, k = 0) {
  const many = COUNT[n] ?? String(n);
  return pickOf([
    `The ${name} leads her ${many} ducklings away from you across the water, quick and quiet, all in a line.`,
    `The ${name} paddles off with her ${many} ducklings strung out behind her. Hang back, and she'll bring them round again.`,
    `Too close for the ${name}: she turns, and ${many} ducklings turn after her, peeping, away over the water.`,
  ], hash2(seed, k, 89));
}
// Frog spawn and tadpoles in the shallows (12-02). what: "look" (you looked: they come to you), "still" (you kept still by
// them and they came), "scatter" (a rush sent them darting).
export function spawnLine(sp, me, seed, k = 0, what = "look") {
  const many = COUNT[sp.n] ?? "a crowd of";
  if (what === "scatter") return pickOf(["The tadpoles scatter in a flick of tails.", "Tadpoles dart off every way, then drift back."], hash2(seed, k, 59));
  if (what === "still") return pickOf([`You keep still. The tadpoles come and nibble at ${me}'s toes.`, `Keep still, and ${many} tadpoles come wriggling round ${me}.`], hash2(seed, k, 61));
  if (sp.name === "frog spawn") return sp.egg < 0.5
    ? pickOf(["Frog spawn: a clump of jelly in the shallows, a black dot for each egg.", "Frog spawn floats in the shallows, cool and wobbly. Every dot is a tadpole to be."], hash2(seed, k, 67))
    : pickOf(["The frog spawn's dots have grown into commas. Something in there twitches.", "In the jelly the eggs are little curled tadpoles now. Any day."], hash2(seed, k, 67));
  return sp.legs
    ? pickOf([`${many[0].toUpperCase()}${many.slice(1)} tadpoles come wriggling up to ${me}. Some have back legs now.`, `The tadpoles crowd round. The biggest have little back legs, nearly frogs.`], hash2(seed, k, 71))
    : pickOf([`${many[0].toUpperCase()}${many.slice(1)} tadpoles come wriggling up to look at ${me}.`, `The tadpoles crowd round ${me}, all tails, then go back to nibbling the weed.`], hash2(seed, k, 71));
}
// Froglets (toadlets) on the bank at the end of the tadpoles' season (12-03). sp: { name ("froglets" or "toadlets"), froglets
// (how many, or the list), n (tadpoles still in the water), off (some are heading inland) }. what: "look", "still" (you
// kept still and they came), "plop" (a rush sent them back into the water).
export function frogletLine(sp, me, seed, k = 0, what = "look") {
  const name = sp.name === "toadlets" ? "toadlets" : "froglets", one = name.slice(0, -1);
  const n = Array.isArray(sp.froglets) ? sp.froglets.length : sp.froglets ?? 0, many = COUNT[n] ?? "a crowd of", Many = `${many[0].toUpperCase()}${many.slice(1)}`;
  if (what === "plop") return pickOf([`Plip, plop, plop: the ${name} leap back into the water. In a while they climb out again.`, `Every one of the ${name} dives back into the shallows at once.`], hash2(seed, k, 73));
  if (what === "still") return pickOf([`You keep still. A ${one} hops up to ${me}, then another.`, `Keep still, and the ${name} come hopping through the grass to sit by ${me}.`], hash2(seed, k, 79));
  const line = pickOf([
    `${Many} ${name} have climbed out onto the bank, their tails nearly gone. One hops toward ${me}.`,
    `${name[0].toUpperCase()}${name.slice(1)}: the tadpoles' time is over, and ${many} of them sit blinking on the bank, tails shrinking to stubs.`,
    `${Many} ${name} sit in a row at the water's edge and look up at ${me}. Not long ago they were tadpoles.`,
  ], hash2(seed, k, 83));
  return line + (sp.n ? " Behind them a few tadpoles are still in the shallows." : sp.off ? ` Some are already hopping off inland, to be ${name === "toadlets" ? "toads" : "frogs"}.` : "");
}
export function critterLine(kind, name, me, seed, n = 0) {
  return pickOf(CRITTER_LINES[kind](name, me), hash2(seed, n, 47));
}
const FLED = { duck: (n) => `The ${n} runs along the water and takes off, quacking.`, bunny: (n) => `Too fast for the ${n}: it bolts.`, frog: (n) => `The ${n} leaps away from you.`, bird: (n) => `The ${n} takes off in a flurry.` };
// A little bird you whistle to (11-23) or a bunny you pet (11-27) comes along a little way, and says when it turns for home.
const FOLLOW_LINES = {
  start: () => "It hops after you: it'll come along a little way.",
  tired: (n) => `The ${n} has come far enough. It sings once more and flies home.`,
  home: (n) => `The ${n} won't go any further from home. It flies back.`,
  lost: (n) => `You've left the ${n} behind. It flies home.`,
};
const HOP_LINES = {
  start: () => "Then it lollops after you: it'll come along a little way.",
  tired: (n) => `The ${n} has come far enough. It sits up, sniffs the air, and hops home.`,
  home: (n) => `The ${n} won't go any further from home. It bounds back.`,
  lost: (n) => `You've left the ${n} behind. It hops home.`,
  shore: (n) => `The ${n} can't follow you there. It waits a moment, then hops home.`,
};
// A frog you boop on a bank (11-28) leaps along by the water, and swims after you, but keeps to fresh water and its banks.
const LEAP_LINES = {
  start: () => "Then it leaps after you: it'll keep you company along the water a little way.",
  tired: (n) => `The ${n} has come far enough. It croaks once and leaps back home.`,
  home: (n) => `The ${n} won't go any further from home. It leaps back.`,
  lost: (n) => `You've left the ${n} behind. It leaps home.`,
  stay: (n) => `The ${n} keeps to the water and its banks. It watches you go, then leaps home.`,
};
// A duck you quack at (11-30) paddles after you when you swim, in your wake, but keeps to the water.
const PADDLE_LINES = {
  start: () => "Then it paddles after you: swim, and it'll keep in your wake a little way.",
  tired: (n) => `The ${n} has come far enough. It quacks goodbye and flies home.`,
  home: (n) => `The ${n} won't go any further from home. It runs along the water and flies back.`,
  lost: (n) => `You've left the ${n} behind. It flies home.`,
  shore: (n) => `The ${n} stays on the water. It quacks after you, then flies home.`,
};
// A froglet that has come to sit by you hops after you when you move off gently (12-18). It's small: go slowly.
const FROGLET_LINES = {
  start: (n) => `One ${n} hops after you. It's very small: go slowly, and it'll come along a little way.`,
  tired: (n) => `The ${n} has come far enough. It blinks at you and hops back to the bank.`,
  home: (n) => `The ${n} won't go any further from its bank. It hops back to the others.`,
  lost: (n) => `Too quick for the ${n}: it sits a moment, then hops back to its bank.`,
  stay: (n) => `The ${n} keeps to the water and its banks. It watches you go, then hops back.`,
};
/** A follower's news: "start", or why it went home ("tired", "home", "lost"; for a bunny or a duck "shore"; for a frog "stay"). */
export const followLine = (what, name, kind = "bird") => (kind === "bunny" ? HOP_LINES : kind === "frog" ? LEAP_LINES : kind === "froglet" ? FROGLET_LINES : kind === "duck" ? PADDLE_LINES : FOLLOW_LINES)[what](name);
/** Running from you. The first time, a hint: tap one, and you'll walk up gently. */
export const fledLine = (kind, name, first) => FLED[kind](name) + (first ? " Tap one to walk up gently." : "");
export function butterflyLine(hue, seed, n = 0) {
  const c = hueName(hue);
  return pickOf([`The ${c} butterfly squeaks and loops around you.`, `A ${c} butterfly squeaks hello and lands on your nose.`, `The ${c} butterfly squeaks, then pretends it didn't.`], hash2(seed, n, 41));
}
export function fireflyLine(seed, n = 0) {
  return pickOf(["You cup your wings around a firefly. It blinks inside, steady as a heartbeat.", "The fireflies near you all flash at once, then go back to their own time.", "A firefly lands on your nose and glows there, very proud.", "A few fireflies drift in close and blink in step with you."], hash2(seed, n, 43));
}

// ---- Touching water (11-15): the sea, a river, a lake ----
/** A river or lake as the prompt and the log name it: "the Loire", "Lago Titicaca", "the river", "the lake". */
export const waterName = (w) => (w.water === "lake" ? w.name || (w.reservoir ? "the reservoir" : "the lake") : w.name ? `the ${w.name}` : "the river");
const SPLASHES = ["You splash the sea. It splashes back.", "You slap the water. Salt spray, everywhere.", "You scoop up the sea and let it run through your claws.", "You splash about. A wave lifts you, sets you down."];
/** Splashing the sea: a splash, then what the tide is doing (tides.js's sentence). */
export const seaLine = (tide, n = 0) => `${pickOf(SPLASHES, hash2(n, 5, 83))} ${tide}`;
/**
 * Drinking from a river or lake, and where that water is going. w: { water: "river" | "lake", name, reservoir, level
 * (a lake's height, m) }; basin: basins.js's basin here or null; far: "215 km west" to the basin's mouth, or "".
 */
export function drinkLine(w, basin, far = "") {
  const here = waterName(w), bare = (n) => (n || "").toLowerCase().replace(/\b(river|rio|río|rivière|fleuve)\b/g, "").trim(), same = (a, b) => !!bare(a) && bare(a) === bare(b); // "Loire" is the "Loire River"
  const head = `You drink from ${here}.${w.water === "lake" && w.level > 1 ? ` It lies ${Math.round(w.level).toLocaleString("en")} m above the sea.` : ""}`;
  const away = far ? `, ${far} of here` : "";
  if (!basin) return `${head} ${w.water === "lake" ? "Cold, and very still." : "Cold, and in a hurry."}`;
  if (basin.kind === "river") {
    if (w.water === "river" && same(w.name, basin.river)) return `${head} This water is bound for the sea${away}.`;
    return `${head} This water ${w.water === "lake" ? "leaves by" : "joins"} the ${basin.river}, and meets the sea${away}.`;
  }
  if (basin.kind === "lake") {
    if (w.water === "lake" && same(w.name, basin.lake)) return `${head} This water never reaches the sea: every river round here ends in it.`;
    return `${head} This water never reaches the sea: it ends in ${basin.lake}${away}.`;
  }
  if (basin.kind === "hollow") return `${head} This water never reaches the sea: it runs to the lowest ground and stays.`;
  return `${head} This water hasn't far to go: it runs straight to the sea.`;
}
/** Water asks for the prompt only when nothing you'd have come for is in reach: trees and butterflies it can outbid, a find or a shrine never. */
const WATER_WAITS = new Set(["find", "shrine", "stones", "door", "waymark", "spring", "artifact", "critter", "shoal", "coral", "anemone", "mutual", "firefly", "building"]);
export const waterAsks = (cands) => !cands.some((c) => WATER_WAITS.has(c.kind));
export function beingLine(seed, n = 0) {
  return pickOf(["The sky being hums, low and slow, and the air shimmers.", "Something vast hums back at you. Your feathers tingle.", "The sky being turns one of its many eyes toward you, and hums."], hash2(seed, n, 51));
}
export function selfLine(name, n = 0) {
  return pickOf([`${name} squeaks!`, `${name} squeaks, very pleased with itself.`, `${name} lets out a tiny squeak.`, `${name} squeaks at the sky.`], hash2(n, 7, 61));
}
export const highwayLine = (cls, km) => `You step onto the ${cls} highway. ${Math.round(km).toLocaleString("en")} km to the next node.`;

// Every creature has a name, grown from its seed like everything else.
const SYL = ["mi", "bo", "zu", "ka", "lo", "pi", "ny", "ree", "fa", "o", "ul", "quo", "shi", "va", "pom", "tik", "ash", "ella", "nu", "bri"];
export function creatureName(seed) {
  const h = hash2(seed | 0, 3, 71);
  const n = 2 + (h % 2);
  let s = "";
  for (let k = 0; k < n; k++) s += SYL[hash2(h, k, 72) % SYL.length];
  return s[0].toUpperCase() + s.slice(1);
}

// ---- What's in reach: the prompt and its focus ----
// Everything in reach glints; the one you're most likely after gets the prompt,
// "(E) Shake the baobab", and the interact button does it.

/** The prompt's words for a thing in reach: { kind, species?, hue? }. */
export function promptFor(c) {
  if (c.kind === "tree") {
    if (c.species === "carnegiea") return "Hug the saguaro";
    if (c.species === "sequoiadendron") return "Push the giant sequoia";
    if (c.species === "shrub") return "Rustle the shrub";
    return `Shake the ${TREE_NAMES[c.species] ?? c.species}`;
  }
  if (c.kind === "butterfly") return `Greet the ${hueName(c.hue)} butterfly`;
  if (c.kind === "firefly") return "Cup the firefly";
  if (c.kind === "water") return c.ice >= BEARS_CM ? "Knock on the ice" : c.water === "sea" ? "Splash the sea" : `Drink from ${waterName(c)}`;
  if (c.kind === "find") return `Pick up the ${c.name}`;
  if (c.kind === "shrine" && c.dream) return `Enter the dream of ${c.name}`;
  if (c.kind === "shrine" && c.wake) return `Wake ${c.name}`;
  if (c.kind === "shrine") return c.state === "asleep" ? `${c.name[0].toUpperCase()}${c.name.slice(1)} sleeps` : c.state === "resting" ? `${c.name[0].toUpperCase()}${c.name.slice(1)} rests` : `Touch ${c.name}`;
  if (c.kind === "critter" && c.species === "spawn") return c.name === "frog spawn" ? "Look at the frog spawn" : c.name === "tadpoles" ? "Watch the tadpoles" : `Look at the ${c.name}`;
  if (c.kind === "critter") return c.species === "bunny" ? `Pet the ${c.name}` : c.species === "frog" ? `Boop the ${c.name}` : c.species === "duck" ? (c.brood ? `Quack at the ${c.name} and her ducklings` : `Quack at the ${c.name}`) : `Whistle to the ${c.name}`;
  if (c.kind === "shoal") return `Greet the shoal of ${c.name}`;
  if (c.kind === "coral") return `Brush the ${c.name}`;
  if (c.kind === "anemone") return "Visit the anemone";
  if (c.kind === "being") return "Hum to the sky being";
  if (c.kind === "stones") return "Step into the stones";
  if (c.kind === "divide") return "Let a drop fall on the divide";
  if (c.kind === "waymark") return c.read ? "Follow the river upstream" : "Read the waymark";
  if (c.kind === "spring") return c.done ? "Follow the river down to the sea" : "Drink from the spring";
  if (c.kind === "door") return `Enter ${c.name} \u2197`; // ↗: it opens in a new tab
  if (c.kind === "lane") return "Set off along this lane";
  if (c.kind === "ride") return "Step off";
  if (c.kind === "rideriver") return c.name ? `Ride the ${c.name} downstream` : "Ride the river downstream";
  if (c.kind === "ashore") return "Step out onto the bank";
  if (c.kind === "artifact") return c.own ? "Tend your cairn" : c.handle ? `Read @${c.handle}'s cairn` : "Read the cairn";
  if (c.kind === "building") return c.built ? "Look at the building" : "Look at the building site";
  return "Squeak";
}

// Small things close at hand come before big things far off: beside a tree, with a
// sky being on the horizon, the tree is what you meant.
const BIAS = { building: 0.3, find: -0.12, stones: -0.2, door: -0.2, waymark: -0.2, spring: -0.2, shrine: -0.08, artifact: -0.05, critter: -0.02, shoal: -0.02, coral: 0.02, anemone: -0.04, butterfly: 0, firefly: 0, tree: 0.05, being: 0.4, water: 0.45, rideriver: 0.1, divide: -0.1 };

/**
 * How much a thing in reach wants the prompt (lower wins). c: { kind, d, range, facing, species? },
 * facing being the cosine between your heading and the way to it (1 straight ahead).
 */
export function focusScore(c) {
  const bias = (BIAS[c.kind] ?? 0.5) + (c.kind === "tree" && c.species === "shrub" ? 0.2 : 0);
  return c.d / c.range + 0.35 * (1 - (c.facing ?? 1)) + bias;
}

/**
 * The thing that gets the prompt, or null. It sticks to the current one (by key)
 * unless another is clearly better, so the prompt doesn't flicker between two trees.
 */
export function chooseFocus(cands, currentKey = null, hold = 0.15) {
  let best = null, bestS = Infinity, cur = null, curS = Infinity;
  for (const c of cands) {
    const s = focusScore(c);
    if (s < bestS) { best = c; bestS = s; }
    if (c.key === currentKey) { cur = c; curS = s; }
  }
  return cur && curS <= bestS + hold ? cur : best;
}

/** The few things that glint: the best-scoring n, focus first. */
export function glinting(cands, focus, n = 5) {
  const rest = cands.filter((c) => c !== focus).sort((a, b) => focusScore(a) - focusScore(b));
  return (focus ? [focus, ...rest] : rest).slice(0, n);
}

// ---- Artifacts ----
/** How long ago, in words: "today", "yesterday", "3 days ago". */
export function ago(sinceS, nowS) {
  const d = Math.floor((nowS - sinceS) / 86400);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}
/** The log line for reading a cairn: its note, who left it and when; or, with no note, that someone did. */
export function cairnLine(a, nowS, fade = 1) {
  const who = a.handle ? `@${a.handle}` : "someone", when = ago(a.since, nowS);
  const tail = fade < 1 ? " It's fading with the moon." : "";
  return a.note ? `\u201c${a.note}\u201d \u2014 ${who}, ${when}.${tail}` : `${who} left a cairn here ${when}.${tail}`;
}

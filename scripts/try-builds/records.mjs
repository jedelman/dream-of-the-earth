// Fake records at a site: KIN staked it; KIN and CLAUDE took turns; each ratified the other's moves up to step
// `upTo` ("all": every move); CLAUDE's sketch of the rest waits for someone else. `everyone`: the site is public. `mods`:
// impossible moves made after the patterns. `raising`: all of it two hours ago, and FERN ratifies too, so three people
// have tended it today: a barn raising. `mine`: JASON made the moves CLAUDE would have (his pattern book fills).
import fs from "node:fs";
import * as m from "../../web/vendor/street-smarts/street_smarts_web.js";
import { makePlanner } from "../../web/js/plan.js";
import { makeSite, makeMove, makeRatify, parseMove, chainKeys, MOVE, RATIFY } from "../../web/js/builds.js";
m.initSync({ module: fs.readFileSync(new URL("../../web/vendor/street-smarts/street_smarts_web_bg.wasm", import.meta.url)) });
const P = makePlanner(m);
export const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa", KIN = "did:plc:cccccccccccccccccccccccc", CLAUDE = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb";
export const FERN = "did:plc:ffffffffffffffffffffffff";
const SEQ = ["p29_density_rings@SITE","p37_house_cluster@SITE","path_network","p53_main_gateways","p95_building_complex@BLOCK","p21_four_story_limit","p108_connected_buildings","p96_number_of_stories","p107_wings_of_light","p117_sheltering_roof","p118_roof_garden","p119_arcades","p127_intimacy_gradient","p197_thick_walls","p116_cascade_of_roofs","p129_common_areas_at_the_heart","p130_entrance_room","p131_the_flow_through_rooms","p133_staircase_as_a_stage","p221_natural_doors_and_windows","p110_main_entrance","p102_family_of_entrances","p160_building_edge","p161_sunny_place","p126_something_roughly_in_the_middle","p172_garden_growing_wild","p171_tree_places"];
const B32 = "234567abcdefghijklmnopqrstuvwxyz"; let n = 0;
const tid = () => { let x = n++, s = ""; for (let i = 0; i < 11; i++) { s = B32[x % 32] + s; x = Math.floor(x / 32); } return `3m${s}`; };
export function makeRecords({ lat, lon, side = 120, upTo = 20, everyone = false, seq = SEQ.length, mods = [], raising = false, mine = false, now = new Date(Date.now() - (raising ? 7200e3 : 86400e3)) }) {
  const recs = []; // { did, collection, rkey, value }
  const put = (did, collection, value) => { const rkey = tid(); recs.push({ did, collection, rkey, value }); return `at://${did}/${collection}/${rkey}`; };
  const swLat = lat - side / 2 / 111320, swLon = lon - side / 2 / (111320 * Math.cos(lat * Math.PI / 180));
  const site = makeSite({ lat: swLat, lon: swLon, side, seed: 7, everyone, now });
  let chain = parseMove(site, put(KIN, MOVE, site), now / 1000 + 10).chain;
  let g = P.grow(chain, chainKeys(chain));
  const chains = [chain];
  [...SEQ.slice(0, seq), ...mods].forEach((s, i) => {
    let [op, t = "*"] = s.split("@");
    if (t === "BLOCK") t = g.plan.parcels.find((p) => /^BLOCK_/.test(p.spec ?? "") || /^BLOCK_/.test(p.id)).id;
    const v = makeMove({ chain, op, target: t, seed: 7 + i, now }), who = i % 2 ? KIN : mine ? JASON : CLAUDE;
    chain = parseMove(v, put(who, MOVE, v), now / 1000 + 10).chain;
    g = P.grow(chain, chainKeys(chain));
    chains.push(chain);
  });
  for (const who of raising ? [KIN, CLAUDE, FERN] : [KIN, CLAUDE]) put(who, RATIFY, makeRatify({ chain: chains[upTo === "all" ? chains.length - 1 : upTo], now }));
  return { recs, place: site.place };
}

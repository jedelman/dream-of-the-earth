// Test stub for web/js/account.js, used only by scripts/try-builds/run.mjs (never served by the game): signed in as
// JASON (or nobody, with ?signedout), writes kept in window.__writes.
const JASON = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";
const listeners = new Set();
window.__writes = []; window.__removed = [];
let did = null, n = 0;
const B32 = "234567abcdefghijklmnopqrstuvwxyz";
const tid = () => { let x = Date.now() * 1000 + n++, s = ""; for (let i = 0; i < 13; i++) { s = B32[x % 32] + s; x = Math.floor(x / 32); } return s; };
export const isReturning = () => false;
export const takeReturn = () => null;
export const SCOPE = "", POST_SCOPE = "", IMAGE_SCOPE = "", PIGEON_NSID = "org.jason-edelman.dream.pigeon";
const no = async () => false;
export const account = new Proxy({
  get did() { return did; },
  onChange(fn) { listeners.add(fn); },
  async resume() { if (new URLSearchParams(location.search).has("signedout")) return null; did = JASON; setTimeout(() => listeners.forEach((f) => f(did)), 0); return did; },
  canBuild: async () => true,
  mutes: async () => [],
  ownPigeons: async () => [],
  async createBuild(collection, record) { const uri = `at://${did}/${collection}/${tid()}`; window.__writes.push({ uri, collection, record }); return { uri }; },
  async removeBuild(collection, rkey) { window.__removed.push(rkey); },
}, { get(t, k) { return k in t ? t[k] : no; } });

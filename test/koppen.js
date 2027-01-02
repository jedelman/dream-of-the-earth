// A test helper (not a test): the game's climate map (web/data/koppen), 8-bit grey PNGs, read with Node's zlib.
import fs from "node:fs";
import zlib from "node:zlib";

function read(file) {
  const buf = fs.readFileSync(file), idat = [];
  let pos = 8, w = 0, h = 0;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[9] !== 0) throw new Error(`${file}: not 8-bit grey`); }
    if (type === "IDAT") idat.push(data);
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x ? out[y * w + x - 1] : 0, b = y ? out[(y - 1) * w + x] : 0, c = x && y ? out[(y - 1) * w + x - 1] : 0;
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    out[y * w + x] = raw[y * (w + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][raw[y * (w + 1)]];
  }
  return out;
}
/** koppenAt for Node: (lat, lon) -> class, 0 at sea. */
export function koppenMap() {
  const tiles = new Map();
  return (lat, lon) => {
    const l = (((lon + 180) % 360) + 360) % 360, col = Math.min(11, Math.floor(l / 30)), row = Math.min(5, Math.max(0, Math.floor((90 - lat) / 30))), key = `${col}-${row}`;
    if (!tiles.has(key)) { const f = new URL(`../web/data/koppen/${key}.png`, import.meta.url); tiles.set(key, fs.existsSync(f) ? read(f) : null); }
    return tiles.get(key)?.[Math.min(299, Math.floor((90 - lat - row * 30) / 0.1)) * 300 + Math.min(299, Math.floor((l - col * 30) / 0.1))] ?? 0;
  };
}

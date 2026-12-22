// Draws the Watchmark icon (lime rounded square, ink check, §8.2) into public/icons/{16,32,48,128}.png with no dependencies.
// Run: node scripts/make-icons.mjs   (only needed to change the design; the PNGs are committed)
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0xc8, 0xf0, 0x4a]; // lime
const FG = [0x15, 0x18, 0x0e]; // ink

// The check on a 128x128 grid: a 12-wide stroke from (34,66) down to (55,88) and up to (96,42).
const stroke = (ax, ay, bx, by, w, x, y) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= (w / 2) ** 2;
};
const isLetter = (x, y) => stroke(34, 66, 55, 88, 13, x, y) || stroke(55, 88, 96, 42, 13, x, y);
const inRound = (x, y, r = 26) => { // rounded square covering the grid
  const cx = Math.min(Math.max(x, r), 128 - r), cy = Math.min(Math.max(y, r), 128 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

function render(size) {
  const ss = 8, px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) for (let pxl = 0; pxl < size; pxl++) {
    let bg = 0, fg = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const x = ((pxl + (sx + 0.5) / ss) * 128) / size, y = ((py + (sy + 0.5) / ss) * 128) / size;
      if (inRound(x, y)) { bg++; if (isLetter(x, y)) fg++; }
    }
    const o = (py * size + pxl) * 4, n = ss * ss;
    for (let k = 0; k < 3; k++) px[o + k] = bg ? Math.round((BG[k] * (bg - fg) + FG[k] * fg) / bg) : 0;
    px[o + 3] = Math.round((255 * bg) / n);
  }
  return px;
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, sum]);
};
function png(size) {
  const raw = render(size), rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) raw.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); // filter byte 0 per row
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public/icons', { recursive: true });
for (const s of [16, 32, 48, 128]) writeFileSync(`public/icons/${s}.png`, png(s));

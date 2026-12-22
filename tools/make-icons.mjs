// Draws the toolbar icon: a pixel heart with a keyhole, in the gr12 math site's rose.
// Writes PNGs with a tiny encoder so the project needs no image libraries.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// H = heart, K = keyhole, . = transparent
const ART = [
  '.HH.HH.',
  'HHHKHHH',
  'HHHKHHH',
  '.HHHHH.',
  '..HHH..',
  '...H...',
];
const COLORS = { H: [224, 90, 122, 255], K: [31, 27, 30, 255] };

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const p = pixels[y * size + x];
      raw.set(p, y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function render(size) {
  const w = ART[0].length;
  const h = ART.length;
  const scale = Math.floor(size / (w + 1));
  const ox = Math.floor((size - w * scale) / 2);
  const oy = Math.floor((size - h * scale) / 2);
  const pixels = new Array(size * size).fill([0, 0, 0, 0]);
  ART.forEach((row, y) => [...row].forEach((c, x) => {
    if (!COLORS[c]) return;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      pixels[(oy + y * scale + dy) * size + ox + x * scale + dx] = COLORS[c];
    }
  }));
  return png(size, pixels);
}

mkdirSync(join(ROOT, 'icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(ROOT, 'icons', `icon${size}.png`), render(size));
  console.log(`icons/icon${size}.png`);
}

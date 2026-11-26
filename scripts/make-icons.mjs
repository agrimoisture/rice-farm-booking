import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(8 + body.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), 4 + body.length);
  return out;
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const nx = (x / size) * 64;
      const ny = (y / size) * 64;
      let r = 30;
      let g = 70;
      let b = 52;
      const dx = nx - 32;
      const stem = Math.abs(dx) < 1.6 && ny > 16 && ny < 50;
      const leafA = nx > 32 && nx < 32 + (28 - ny) * 0.7 && ny > 12 && ny < 28;
      const leafB = nx < 32 && nx > 32 - (36 - ny) * 0.75 && ny > 20 && ny < 36;
      const leafC = nx > 32 && nx < 32 + (42 - ny) * 0.65 && ny > 30 && ny < 42;
      if (stem) [r, g, b] = [244, 228, 191];
      if (leafA) [r, g, b] = [230, 194, 122];
      if (leafB) [r, g, b] = [240, 215, 160];
      if (leafC) [r, g, b] = [215, 168, 90];
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

writeFileSync(new URL("../public/icon-192.png", import.meta.url), png(192));
writeFileSync(new URL("../public/icon-512.png", import.meta.url), png(512));
writeFileSync(new URL("../src/app/icon.png", import.meta.url), png(192));

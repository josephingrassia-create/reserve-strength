import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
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

function paint(x, y, size, pad) {
  const green = [30, 58, 47, 255];
  const cream = [247, 243, 234, 255];
  const gold = [212, 168, 84, 255];
  const nx = x / size;
  const ny = y / size;
  if (nx < pad || ny < pad || nx > 1 - pad || ny > 1 - pad) return green;
  const cx = size / 2;
  const cy = size / 2;
  const barH = size * 0.07;
  const plateW = size * 0.09;
  const plateH = size * 0.34;
  const innerW = size * 0.045;
  const innerH = size * 0.2;
  const left = cx - size * 0.34;
  const right = cx + size * 0.34;
  const inBar = Math.abs(y - cy) < barH / 2 && x > left && x < right;
  const plate = (px) => Math.abs(x - px) < plateW / 2 && Math.abs(y - cy) < plateH / 2;
  const inner = (px) => Math.abs(x - px) < innerW / 2 && Math.abs(y - cy) < innerH / 2;
  if (plate(left) || plate(right)) return gold;
  if (inner(left + size * 0.1) || inner(right - size * 0.1) || inBar) return cream;
  return green;
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, (x, y, s) => paint(x, y, s, 0)));
writeFileSync("public/icons/icon-512.png", png(512, (x, y, s) => paint(x, y, s, 0)));
writeFileSync("public/icons/icon-maskable-512.png", png(512, (x, y, s) => paint(x, y, s, 0.12)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, (x, y, s) => paint(x, y, s, 0)));
console.log("icons written");

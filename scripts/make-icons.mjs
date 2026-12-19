/**
 * Generates PWA icons (PNG) without any image library: a dark rounded tile,
 * an emerald ring and a pulse line, rasterised with 3x3 supersampling.
 *   node scripts/make-icons.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [7, 11, 20], GREEN = [16, 185, 129];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Paint one icon. `maskable` = full-bleed square with content inside the 80% safe zone. */
function render(size, { maskable = false, transparentCorners = true } = {}) {
  const out = Buffer.alloc(size * size * 4);
  const S = 64; // design units
  const scale = maskable ? 0.8 : 1;
  const unit = (size / S) * scale, off = (size - S * unit) / 2;
  const radius = 14 * unit;
  const pulse = [[20, 38], [28, 28], [34, 34], [44, 20]].map(([x, y]) => [off + x * unit, off + y * unit]);
  const cx = off + 32 * unit, cy = off + 32 * unit, R = 20 * unit, W = 4 * unit;
  const SS = 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const px = x + (sx + 0.5) / SS, py = y + (sy + 0.5) / SS;
      let inside = true;
      if (!maskable && transparentCorners) {
        const qx = Math.max(radius - px, 0, px - (size - radius)), qy = Math.max(radius - py, 0, py - (size - radius));
        inside = Math.hypot(qx, qy) <= radius;
      }
      if (!inside) continue;
      let col = BG;
      const ring = Math.abs(Math.hypot(px - cx, py - cy) - R) <= W / 2;
      let line = false;
      for (let i = 0; i < pulse.length - 1 && !line; i++) line = segDist(px, py, ...pulse[i], ...pulse[i + 1]) <= W / 2;
      if (ring || line) col = GREEN;
      r += col[0]; g += col[1]; b += col[2]; a += 255;
    }
    const n = SS * SS, i = (y * size + x) * 4;
    if (a > 0) { out[i] = Math.round(r / (a / 255)); out[i + 1] = Math.round(g / (a / 255)); out[i + 2] = Math.round(b / (a / 255)); }
    out[i + 3] = Math.round(a / n);
  }
  return png(size, size, out);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', render(192));
writeFileSync('public/icons/icon-512.png', render(512));
writeFileSync('public/icons/maskable-512.png', render(512, { maskable: true }));
writeFileSync('public/icons/apple-touch-icon.png', render(180, { transparentCorners: false }));
console.log('icons written');

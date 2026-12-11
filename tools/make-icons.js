'use strict';

/**
 * Membuat ikon PNG SatuRemote tanpa dependensi (memakai zlib bawaan Node).
 * Jalankan: node tools/make-icons.js
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OUT_DIR = path.join(__dirname, '..', 'public', 'icons');

/* ----------------------------- PNG encoder ----------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ------------------------------ Geometri ------------------------------- */

function roundRectSdf(px, py, x0, y0, x1, y1, r) {
  const halfW = (x1 - x0) / 2;
  const halfH = (y1 - y0) / 2;
  const dx = Math.abs(px - (x0 + halfW)) - (halfW - r);
  const dy = Math.abs(py - (y0 + halfH)) - (halfH - r);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  return outside;
}

function circleSdf(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

/* -------------------------------- Render ------------------------------- */

function render(size, { maskable = false } = {}) {
  const scale = 3;
  const S = size * scale;
  const buffer = Buffer.alloc(S * S * 4);

  const put = (index, r, g, b, a = 255) => {
    const offset = index * 4;
    if (a >= 255) {
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
      return;
    }
    const alpha = a / 255;
    buffer[offset] = Math.round(mix(buffer[offset], r, alpha));
    buffer[offset + 1] = Math.round(mix(buffer[offset + 1], g, alpha));
    buffer[offset + 2] = Math.round(mix(buffer[offset + 2], b, alpha));
    buffer[offset + 3] = Math.max(buffer[offset + 3], a);
  };

  // Konten diperkecil sedikit untuk ikon maskable agar aman dari pemotongan.
  const zoom = maskable ? 0.8 : 1;
  const map = (value) => 0.5 + (value - 0.5) * zoom;

  const body = { x0: map(0.315), x1: map(0.685), y0: map(0.15), y1: map(0.85), r: 0.075 * zoom };
  const powerDot = { cx: map(0.5), cy: map(0.225), r: 0.034 * zoom };
  const ring = { cx: map(0.5), cy: map(0.412), r: 0.083 * zoom, thickness: 0.014 * zoom };
  const pills = [
    { y: map(0.548), x0: map(0.415), x1: map(0.585), h: 0.024 * zoom },
    { y: map(0.612), x0: map(0.435), x1: map(0.565), h: 0.021 * zoom },
    { y: map(0.782), x0: map(0.435), x1: map(0.565), h: 0.021 * zoom }
  ];
  const dots = [
    { cx: map(0.432), cy: map(0.688), r: 0.019 * zoom, color: [204, 213, 228] },
    { cx: map(0.5), cy: map(0.688), r: 0.019 * zoom, color: [204, 213, 228] },
    { cx: map(0.568), cy: map(0.688), r: 0.019 * zoom, color: [53, 208, 186] }
  ];

  const radius = maskable ? 0 : 0.22;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const index = y * S + x;

      // Latar: gradien gelap + dua cahaya (oranye dan teal).
      let r = mix(20, 8, v);
      let g = mix(30, 13, v);
      let b = mix(48, 22, v);
      const glowA = Math.max(0, 1 - Math.hypot(u - 0.16, v - 0.08) / 0.72);
      const glowB = Math.max(0, 1 - Math.hypot(u - 0.94, v - 0.9) / 0.78);
      r += glowA * 52 + glowB * 6;
      g += glowA * 20 + glowB * 40;
      b += glowA * 6 + glowB * 38;

      if (radius > 0) {
        const sdf = roundRectSdf(u, v, 0, 0, 1, 1, radius);
        if (sdf > 0) {
          buffer[index * 4 + 3] = 0;
          continue;
        }
      }

      put(index, Math.min(255, r), Math.min(255, g), Math.min(255, b), 255);

      // Bayangan badan remote.
      const shadow = roundRectSdf(u, v + 0.018, body.x0, body.y0, body.x1, body.y1, body.r);
      if (shadow <= 0.012) {
        const alpha = Math.round(70 * Math.max(0, 1 - Math.max(shadow, 0) / 0.012));
        if (alpha > 0) put(index, 2, 4, 9, alpha);
      }

      // Badan remote.
      if (roundRectSdf(u, v, body.x0, body.y0, body.x1, body.y1, body.r) <= 0) {
        const shade = Math.round(mix(248, 226, v));
        put(index, shade, shade, Math.min(255, shade + 6), 255);

        if (circleSdf(u, v, powerDot.cx, powerDot.cy, powerDot.r) <= 0) {
          put(index, 255, 122, 69, 255);
        }

        const ringSdf = circleSdf(u, v, ring.cx, ring.cy, ring.r);
        if (ringSdf <= 0 && ringSdf >= -ring.thickness) {
          put(index, 150, 163, 184, 255);
        }
        if (circleSdf(u, v, ring.cx, ring.cy, ring.r * 0.42) <= 0) {
          put(index, 255, 122, 69, 255);
        }

        for (const pill of pills) {
          const half = pill.h / 2;
          if (roundRectSdf(u, v, pill.x0, pill.y - half, pill.x1, pill.y + half, half) <= 0) {
            put(index, 168, 180, 198, 255);
          }
        }

        for (const dot of dots) {
          if (circleSdf(u, v, dot.cx, dot.cy, dot.r) <= 0) {
            put(index, dot.color[0], dot.color[1], dot.color[2], 255);
          }
        }
      }
    }
  }

  // Downsample (box filter) untuk tepi halus.
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const source = ((y * scale + sy) * S + (x * scale + sx)) * 4;
          const alpha = buffer[source + 3] / 255;
          r += buffer[source] * alpha;
          g += buffer[source + 1] * alpha;
          b += buffer[source + 2] * alpha;
          a += alpha;
        }
      }
      const target = (y * size + x) * 4;
      if (a === 0) {
        out[target] = 0;
        out[target + 1] = 0;
        out[target + 2] = 0;
        out[target + 3] = 0;
      } else {
        out[target] = Math.round(r / a);
        out[target + 1] = Math.round(g / a);
        out[target + 2] = Math.round(b / a);
        out[target + 3] = Math.round((a / (scale * scale)) * 255);
      }
    }
  }

  return encodePng(size, size, out);
}

/* --------------------------------- Main -------------------------------- */

fs.mkdirSync(OUT_DIR, { recursive: true });

const outputs = [
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-96.png', size: 96 },
  { file: 'maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true },
  { file: 'favicon-32.png', size: 32, maskable: true }
];

for (const output of outputs) {
  const png = render(output.size, { maskable: output.maskable });
  fs.writeFileSync(path.join(OUT_DIR, output.file), png);
  console.log(`  ${output.file} (${output.size}px, ${(png.length / 1024).toFixed(1)} KB)`);
}

console.log('\nIkon selesai dibuat di public/icons/');

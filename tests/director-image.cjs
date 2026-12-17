'use strict';
// The connector only accepts validated local PNGs from the native Codex turn.
const test = require('node:test');
const assert = require('node:assert/strict');
const { deflateSync, crc32 } = require('node:zlib');
const images = require('../tools/director-image.cjs');
const { validatePNG } = images;

function chunk(type, data = Buffer.alloc(0)) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length);
  out.write(type, 4);
  data.copy(out, 8);
  if (crc32) out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4);
  return out;
}
function png(width, height, pixels = Buffer.alloc((width + 1) * height)) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND'),
  ]);
}

test('image module has no API client or paid fallback', () => {
  assert.deepEqual(Object.keys(images), ['validatePNG']);
});

test('accepts matching native PNGs in each campaign format', () => {
  for (const [width, height] of [[1152, 1440], [1008, 1792], [1280, 1280]]) {
    const expected = png(width, height);
    assert.equal(validatePNG(expected, width + 'x' + height), expected);
  }
});

test('checks PNG dimensions, scanline length, filter bytes, and end marker', () => {
  const proper = png(1152, 1440);
  const damaged = Buffer.from(proper);
  damaged[30] ^= 1;
  for (const broken of [
    ...(crc32 ? [damaged] : []),
    Buffer.alloc(512), png(1008, 1792), proper.subarray(0, -12),
    Buffer.concat([proper, Buffer.of(1)]), png(1152, 1440, Buffer.alloc(8)),
    png(1152, 1440, Buffer.alloc(1153 * 1440, 7)), png(1152, 1440, Buffer.alloc(1153 * 1440 + 1)),
  ]) {
    assert.throws(() => validatePNG(broken, '1152x1440'));
  }
});

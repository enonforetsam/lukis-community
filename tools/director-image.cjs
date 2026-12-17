// Local validation of the image produced by the selected Codex CLI.
'use strict';
const { inflateSync, crc32 } = require('node:zlib');

// Check a still, non-interlaced PNG and bound its decompressed raster before
// returning any bytes to the editor. The editor decodes the final pixels.
function validatePNG(png, size) {
  if (png.length < 57 || png.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      png.readUInt32BE(8) !== 13 || png.toString('latin1', 12, 16) !== 'IHDR') throw Error();
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const channels = [1, 0, 3, 1, 2, 0, 4][png[25]];
  if (width + 'x' + height !== size || !channels || ![1, 2, 4, 8, 16].includes(png[24]) ||
      (png[25] === 3 ? png[24] > 8 : channels > 1 && png[24] < 8) ||
      png[26] || png[27] || png[28]) throw Error();
  const stride = 1 + Math.ceil(width * channels * png[24] / 8);
  const compressed = [];
  let palette = false;
  for (let pos = 8, n = 0; pos + 12 <= png.length && n < 8192; n++) {
    const length = png.readUInt32BE(pos);
    const type = png.toString('latin1', pos + 4, pos + 8);
    const end = pos + length + 12;
    if (end > png.length || type === 'acTL' || (pos !== 8 && type === 'IHDR')) throw Error();
    // Node added the native checksum in 20.15. Older runtimes still
    // verify the compressed data via inflate and decode it in the editor.
    if (crc32 && crc32(png.subarray(pos + 4, end - 4)) !== png.readUInt32BE(end - 4)) throw Error();
    if (type === 'PLTE') {
      if (palette || compressed.length || !length || length > 768 || length % 3) throw Error();
      palette = true;
    }
    if (type === 'IDAT') {
      if (png[25] === 3 && !palette) throw Error();
      compressed.push(png.subarray(pos + 8, end - 4));
    }
    if (type === 'IEND') {
      if (length || end !== png.length || !compressed.length) throw Error();
      const expected = height * stride;
      const pixels = inflateSync(Buffer.concat(compressed), { maxOutputLength: expected });
      if (pixels.length !== expected) throw Error();
      for (let i = 0; i < expected; i += stride) if (pixels[i] > 4) throw Error();
      return png;
    }
    pos = end;
  }
  throw Error();
}

module.exports = { validatePNG };

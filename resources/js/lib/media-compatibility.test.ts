// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { validateRaster, rasterMime } from './media-rules';
it.each(['image/jpg', 'image/pjpeg', 'IMAGE/JPEG; charset=binary', '', 'application/octet-stream'])('accepts genuine JPEG with MIME %s and trailing metadata', mime => {
  const original = readFileSync(new URL('../test/fixtures/raster.jpg', import.meta.url));
  const padded = new Uint8Array([...original, 0, 0, 32, 32]);
  expect(validateRaster(padded, mime)).toBe('image/jpeg');
  expect(rasterMime(padded)).toBe('image/jpeg');
});
it('accepts existing GIF with trailing padding', () => {
  const original = readFileSync(new URL('../test/fixtures/raster.gif', import.meta.url));
  expect(validateRaster(new Uint8Array([...original, 0, 0]), 'image/gif')).toBe('image/gif');
});
it('still rejects active MIME despite genuine raster bytes', () => {
  const original = readFileSync(new URL('../test/fixtures/raster.jpg', import.meta.url));
  expect(() => validateRaster(original, 'image/svg+xml')).toThrow();
});
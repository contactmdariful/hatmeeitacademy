// @vitest-environment node
import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {validateRaster} from './media-rules';
describe('real locally generated raster fixtures',()=>{
  it.each([['png','image/png'],['jpg','image/jpeg'],['gif','image/gif'],['webp','image/webp']])('accepts encoded %s',(ext,mime)=>{
    const bytes=new Uint8Array(readFileSync(new URL(`../test/fixtures/raster.${ext}`,import.meta.url)));
    expect(validateRaster(bytes,mime)).toBe(mime);
  });
});
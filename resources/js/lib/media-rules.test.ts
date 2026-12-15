import {describe,it,expect} from 'vitest';
import {MAX_IMAGE_BYTES,validateRaster,canUpload,needsCmsPublisher,safeMediaPath,rasterHeaders} from './media-rules';
const png = () => { const b = new Uint8Array(24); b.set([137,80,78,71,13,10,26,10]); b.set([73,72,68,82],12); return b; };
describe('review-only upload boundaries (synthetic byte fixtures, not decoder tests)',()=>{
  it('recognizes PNG header',()=>expect(validateRaster(png(),'image/png')).toBe('image/png'));
  it('recognizes JPEG framing',()=>expect(validateRaster(new Uint8Array([255,216,255,224,255,217]),'image/jpeg')).toBe('image/jpeg'));
  it('recognizes GIF framing',()=>expect(validateRaster(new Uint8Array([71,73,70,56,57,97,0,0,0,0,0,0,0,59]),'image/gif')).toBe('image/gif'));
  it('recognizes WebP container',()=>expect(validateRaster(new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80,86,80,56,32]),'image/webp')).toBe('image/webp'));
  it.each(['<svg onload="alert(1)"></svg>','<!doctype html><script>alert(1)</script>'])('rejects active text advertised as PNG: %s',(text)=>expect(()=>validateRaster(new TextEncoder().encode(text),'image/png')).toThrow());
  it('rejects MIME spoofing',()=>expect(()=>validateRaster(png(),'image/svg+xml')).toThrow());
  it('rejects empty input',()=>expect(()=>validateRaster(new Uint8Array(),'image/png')).toThrow());
  it('retains 10 MB limit',()=>{expect(MAX_IMAGE_BYTES).toBe(10485760); expect(()=>validateRaster(new Uint8Array(MAX_IMAGE_BYTES+1),'image/png')).toThrow();});
  it('rejects truncated signature',()=>expect(()=>validateRaster(png().slice(0,12),'image/png')).toThrow());
  it.each([{permissions:[]},{permissions:['student']},{permissions:['mentor']},{permissions:['cms.publish']}])('denies upload without existing upload permission $permissions',({permissions})=>expect(canUpload(permissions)).toBe(false));
  it.each(['cms.edit','courses.update'])('retains authorized upload: %s',(p)=>expect(canUpload([p])).toBe(true));
  it.each(['uploads/../secret','../secret','uploads/..','uploads/x.svg/other','uploads/%2e%2e'])('rejects path %s',(path)=>expect(safeMediaPath(path)).toBe(false));
  it('retains legacy image path',()=>expect(safeMediaPath('uploads/1792753879080-b77014.png')).toBe(true));
  it('refuses active response MIME',()=>expect(()=>rasterHeaders('text/html')).toThrow());
  it('isolates direct navigation to media',()=>{expect(rasterHeaders('image/png')['content-security-policy']).toBe("default-src 'none'; sandbox"); expect(rasterHeaders('image/png')['x-content-type-options']).toBe('nosniff');});
});
describe('review-only CMS permission decision',()=>{
  it('permits editor draft insert',()=>expect(needsCmsPublisher('INSERT',null,{status:'draft'})).toBe(false));
  it('requires publisher for published insert',()=>expect(needsCmsPublisher('INSERT',null,{status:'published'})).toBe(true));
  it('permits draft editing',()=>expect(needsCmsPublisher('UPDATE',{status:'draft'},{status:'draft',body:'changed'})).toBe(false));
  it('requires publisher to publish',()=>expect(needsCmsPublisher('UPDATE',{status:'draft'},{status:'published'})).toBe(true));
  it('requires publisher to unpublish',()=>expect(needsCmsPublisher('UPDATE',{status:'published'},{status:'archived'})).toBe(true));
  it.each(['body','slug','seo_title','published_at','about_content'])('guards live %s edits',(key)=>expect(needsCmsPublisher('UPDATE',{status:'published'},{status:'published',[key]:'changed'})).toBe(true));
  it.each(['draft','published'])('requires publisher to delete %s',(status)=>expect(needsCmsPublisher('DELETE',{status},null)).toBe(true));
});
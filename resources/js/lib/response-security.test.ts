// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {secureResponse,REPORT_ONLY_CSP,safeIntegrationFailure} from './response-security';
describe('isolated security response candidate',()=>{
  it('adds diagnostic CSP, not enforced CSP or frame blocking',()=>{
    const r=secureResponse(new Response('<html>',{headers:{'content-type':'text/html'}}));
    expect(r.headers.get('content-security-policy-report-only')).toBe(REPORT_ONLY_CSP);
    expect(r.headers.has('content-security-policy')).toBe(false);expect(r.headers.has('x-frame-options')).toBe(false);
  });
  it('covers fallback errors and prevents caching',()=>{
    const r=secureResponse(new Response('generic',{status:500,headers:{'content-type':'text/html','cache-control':'public'}}));
    expect(r.status).toBe(500);expect(r.headers.get('cache-control')).toBe('no-store');expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('retains media sandbox CSP',()=>{
    const r=secureResponse(new Response('image',{headers:{'content-type':'image/png','content-security-policy':"default-src 'none'; sandbox",'cache-control':'public, max-age=31536000, immutable'}}));
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");expect(r.headers.get('cache-control')).toContain('immutable');expect(r.headers.has('content-security-policy-report-only')).toBe(false);
  });
  it('handles immutable redirect headers without dropping redirect or cookies',()=>{
    const original=Response.redirect('https://example.invalid/payment/success',302);
    const r=secureResponse(original);expect(r.status).toBe(302);expect(r.headers.get('location')).toBe('https://example.invalid/payment/success');expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('retains independent Set-Cookie values',()=>{
    const h=new Headers();h.append('set-cookie','first=mock; HttpOnly');h.append('set-cookie','second=mock; HttpOnly');
    const r=secureResponse(new Response(null,{headers:h}));expect(r.headers.getSetCookie()).toEqual(['first=mock; HttpOnly','second=mock; HttpOnly']);
  });
  it('keeps streaming body without draining it',async()=>{
    let reads=0;const stream=new ReadableStream({pull(c){reads++;c.enqueue(new TextEncoder().encode('event: mock\n\n'));c.close();}});
    const r=secureResponse(new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-store'}}));
    expect(r.body).toBe(stream);expect(await r.text()).toBe('event: mock\n\n');expect(reads).toBe(1);expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('retains empty 204 response',()=>{const r=secureResponse(new Response(null,{status:204}));expect(r.status).toBe(204);expect(r.body).toBe(null);});
  it('preserves existing stricter headers',()=>{const r=secureResponse(new Response(null,{headers:{'referrer-policy':'no-referrer'}}));expect(r.headers.get('referrer-policy')).toBe('no-referrer');});
  it.each(['email','sms','bkash','paystation','meta','tiktok','unknown'])('returns bounded provider-safe failure for %s',(p)=>{
    const raw='Bearer PRIVATE_KEY https://example.invalid/?access_token=PRIVATE_KEY';
    const message=safeIntegrationFailure(p);expect(message).not.toContain(raw);expect(message).not.toContain('PRIVATE_KEY');expect(message.length).toBeLessThan(200);
  });
});
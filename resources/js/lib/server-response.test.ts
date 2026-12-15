// @vitest-environment node
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const upstream=vi.hoisted(()=>vi.fn());
vi.mock('@tanstack/react-start/server-entry',()=>({default:{fetch:upstream}}));
vi.mock('./error-capture',()=>({}));
import server from '../server';
import * as budgets from './request-budget';
import {toJSONAsync,fromJSON} from 'seroval';
beforeEach(()=>{upstream.mockReset();vi.spyOn(console,'error').mockImplementation(()=>{});vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('No external requests');}));});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const request=new Request('https://example.invalid/');
it('actual wrapper covers thrown fallback without leaking raw error',async()=>{
 upstream.mockRejectedValue(new Error('MOCK_PRIVATE_TOKEN'));const r=await server.fetch(request,{},{});
 expect(r.status).toBe(500);expect(r.headers.get('cache-control')).toBe('no-store');expect(r.headers.has('content-security-policy-report-only')).toBe(true);expect(await r.text()).not.toContain('MOCK_PRIVATE_TOKEN');
 expect(r.headers.get('x-error-reference')).toMatch(/^[0-9a-f-]{36}$/);expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('MOCK_PRIVATE_TOKEN');
});
it('actual h3 sentinel is normalized and hardened',async()=>{
 upstream.mockResolvedValue(Response.json({unhandled:true,message:'HTTPError'},{status:500}));const r=await server.fetch(request,{},{});
 expect(r.status).toBe(500);expect(r.headers.get('content-type')).toContain('text/html');expect(r.headers.get('x-content-type-options')).toBe('nosniff');expect(r.headers.get('cache-control')).toBe('no-store');
});
it('unrelated JSON error keeps protocol response',async()=>{
 upstream.mockResolvedValue(Response.json({message:'safe failure'},{status:503}));const r=await server.fetch(request,{},{});
 expect(r.status).toBe(503);expect(await r.json()).toEqual({message:'safe failure'});
});
it('actual immutable redirect preserves location',async()=>{
 upstream.mockResolvedValue(Response.redirect('https://example.invalid/payment/success'));const r=await server.fetch(request,{},{});
 expect(r.status).toBe(302);expect(r.headers.get('location')).toBe('https://example.invalid/payment/success');expect(r.headers.get('x-content-type-options')).toBe('nosniff');
});
it('concurrent failures have independent response and log references',async()=>{
 upstream.mockRejectedValue(new Error('MOCK_PRIVATE_TOKEN'));
 const responses=await Promise.all([server.fetch(new Request('https://example.invalid/a'),{},{}),server.fetch(new Request('https://example.invalid/b'),{},{})]);
 const refs=responses.map(r=>r.headers.get('x-error-reference'));expect(refs[0]).not.toBe(refs[1]);
 const logs=vi.mocked(console.error).mock.calls.map(c=>c[0]);for(const ref of refs)expect(logs).toContainEqual(expect.objectContaining({reference:ref}));
 expect(JSON.stringify(logs)).not.toContain('MOCK_PRIVATE_TOKEN');
});
it('rejects counted oversized RPC before framework decoding without large fixtures',async()=>{
 const original=budgets.budgetRequest;vi.spyOn(budgets,'budgetRequest').mockImplementation(r=>original(r,{bodyBytes:5}));
 const r=await server.fetch(new Request('https://example.invalid/_serverFn/mock',{method:'POST',body:'123456'}),{},{});
 expect(r.status).toBe(413);expect(await r.text()).toBe('Request is too large.');expect(r.headers.get('cache-control')).toBe('no-store');expect(upstream).not.toHaveBeenCalled();
});
it('serialized GET and POST envelopes preserve valid content',async()=>{
 const input={data:{description:'বাংলা লেখা',extra:'legacy'},context:{}};const encoded=JSON.stringify(await toJSONAsync(input));
 upstream.mockImplementation(async(r:Request)=>{const payload=r.method==='GET'?new URL(r.url).searchParams.get('payload'):await r.text();if(!payload)throw Error('Missing mock payload');expect(fromJSON(JSON.parse(payload))).toEqual(input);return Response.json({ok:true});});
 for(const r of [new Request('https://example.invalid/_serverFn/mock?payload='+encodeURIComponent(encoded)),new Request('https://example.invalid/_serverFn/mock',{method:'POST',body:encoded,headers:{'content-type':'application/json','cookie':'mock=FAKE'}})])expect((await server.fetch(r,{},{})).status).toBe(200);
 expect(upstream).toHaveBeenCalledTimes(2);
});
it('multipart reaches handler with file/context and abort propagation intact',async()=>{
 const c=new AbortController(),form=new FormData();form.set('file',new Blob(['mock']),'mock.png');form.set('__TSS_CONTEXT','{}');
 upstream.mockImplementation(async(r:Request)=>{expect(r.headers.get('cookie')).toBe('mock=FAKE');const parsed=await r.formData();expect(parsed.get('__TSS_CONTEXT')).toBe('{}');expect(await (parsed.get('file') as Blob).text()).toBe('mock');c.abort();expect(r.signal.aborted).toBe(true);return Response.json({ok:true});});
 expect((await server.fetch(new Request('https://example.invalid/_serverFn/mock',{method:'POST',body:form,signal:c.signal,headers:{cookie:'mock=FAKE'}}),{},{})).status).toBe(200);
});
it('support SSE response is not buffered or consumed',async()=>{
 const stream=new ReadableStream<Uint8Array>();upstream.mockResolvedValue(new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-store'}}));
 const r=await server.fetch(new Request('https://example.invalid/api/public/support/events'),{},{});expect(r.body).toBe(stream);expect(r.bodyUsed).toBe(false);expect(r.headers.get('content-type')).toBe('text/event-stream');await r.body?.cancel();
});
// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {diagnostic,requestReference,safeConsoleArguments,safeTelemetry} from './error-diagnostics';
const secret = 'FAKE_SECRET_NOT_REAL';
it('drops message stack and causes',()=>{const e=new Error(secret,{cause:{token:secret}});e.stack=secret;expect(JSON.stringify(diagnostic(e,'server_fetch'))).not.toContain(secret);});
it('drops plain provider fields and headers',()=>{expect(diagnostic({message:secret,headers:{Authorization:secret},details:secret},'server_fetch')).toEqual({event:'application_error',boundary:'server_fetch',type:'UnknownError'});});
it('retains allowlisted type',()=>{expect(diagnostic(new TypeError(secret),'server_fetch').type).toBe('TypeError');});
it('drops custom secret-bearing names',()=>{const e=new Error(secret);e.name=secret;expect(diagnostic(e,'server_fetch').type).toBe('Error');});
it('keeps safe integer HTTP status',()=>{expect(diagnostic({statusCode:503},'server_fetch').status).toBe(503);});
it('rejects arbitrary status values',()=>{for(const status of [secret,200,900,500.5])expect(diagnostic({status},'server_fetch')).not.toHaveProperty('status');});
it('does not invoke custom getters or toJSON',()=>{const getter=vi.fn(()=>{throw Error(secret)});const e={get message(){return getter()},get status(){return getter()},toJSON:getter};expect(()=>diagnostic(e,'server_fetch')).not.toThrow();expect(getter).not.toHaveBeenCalled();});
it('sanitizes strings and arbitrary console objects',()=>{expect(JSON.stringify(safeConsoleArguments([secret,{cookie:secret},new Error(secret)]))).not.toContain(secret);});
it('bounds console diagnostics',()=>{expect(safeConsoleArguments([1,2,3,4,5])[0]?.items).toHaveLength(4);});
it('browser telemetry excludes raw error route and private context',()=>{const t=safeTelemetry(new Error(secret));expect(t.error.message).not.toContain(secret);expect(t.context).not.toHaveProperty('route');expect(t.payload).not.toHaveProperty('stack');});
it('rejects user-controlled references',()=>{expect(diagnostic(new Error(),'server_fetch',secret)).not.toHaveProperty('reference');});
it('preserves safe request references through the console adapter',()=>{const ref=requestReference(new Request('https://example.invalid'));const args=safeConsoleArguments([diagnostic(new TypeError(secret),'server_fetch',ref)]);expect(args[0]?.items[0]).toEqual({event:'application_error',boundary:'server_fetch',type:'TypeError',reference:ref});});
it('isolates concurrent request references',async()=>{const a=new Request('https://example.invalid/?token='+secret),b=new Request('https://example.invalid/');const [ar,br]=await Promise.all([Promise.resolve(requestReference(a)),Promise.resolve(requestReference(b))]);expect(ar).not.toBe(br);expect(requestReference(a)).toBe(ar);expect(ar).not.toContain(secret);});

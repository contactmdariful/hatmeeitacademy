// @vitest-environment node
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const download=vi.hoisted(()=>vi.fn());
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{storage:{from:()=>({download})}}}));
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=>(options:unknown)=>options}));
import {Route} from '../routes/media.$';
const handler=(Route as unknown as {server:{handlers:{GET:(i:{params:{_splat:string}})=>Promise<Response>}}}).server.handlers.GET;
beforeEach(()=>{download.mockReset();vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('No real requests allowed');}));});
afterEach(()=>vi.unstubAllGlobals());
it('rejects path traversal before storage',async()=>{expect((await handler({params:{_splat:'uploads/../private'}})).status).toBe(404);expect(download).not.toHaveBeenCalled();});
it('missing media returns 404',async()=>{download.mockResolvedValue({error:{},data:null});expect((await handler({params:{_splat:'uploads/mock.png'}})).status).toBe(404);});
it('HTML never serves inline even with claimed image MIME',async()=>{download.mockResolvedValue({error:null,data:new Blob(['<html><script>alert(1)</script>'],{type:'image/png'})});const r=await handler({params:{_splat:'uploads/mock.png'}});expect(r.status).toBe(404);expect(r.headers.get('cache-control')).toBe('no-store');});
it('legacy PNG serves with derived passive MIME and sandbox even if metadata is wrong',async()=>{
 const bytes=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1]);download.mockResolvedValue({error:null,data:new Blob([bytes],{type:'text/html'})});
 const r=await handler({params:{_splat:'uploads/1792753879080-b77014.png'}});expect(r.status).toBe(200);expect(r.headers.get('content-type')).toBe('image/png');expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");expect(r.headers.get('x-content-type-options')).toBe('nosniff');expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes);expect(fetch).not.toHaveBeenCalled();
});
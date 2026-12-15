// @vitest-environment node
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const upload = vi.hoisted(()=>vi.fn());
const list = vi.hoisted(()=>vi.fn());
const download = vi.hoisted(()=>vi.fn());
const auth = vi.hoisted(()=>({marker:'auth'}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:auth}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{storage:{from:()=>({upload,list,download})}}}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
  let middleware:unknown[]=[];let validate:(input:unknown)=>unknown;
  const chain={middleware:(m:unknown[])=>{middleware=m;return chain;},inputValidator:(v:(input:unknown)=>unknown)=>{validate=v;return chain;},handler:(h:unknown)=>({handler:h,validate:(i:unknown)=>validate(i),middleware:()=>middleware})};return chain;
}}));
import {uploadImage} from './media.functions';
const action = uploadImage as unknown as {handler:(args:{data:FormData,context:any})=>Promise<string>,validate:(i:unknown)=>unknown,middleware:()=>unknown[]};
const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1]);
const form=(bytes=png,type='image/png',name='untrusted.svg')=>{const f=new FormData();f.set('file',new Blob([bytes],{type}),name);return f;};
const context=(permission:string|null='cms.edit',error:unknown=null)=>({userId:'mock',supabase:{rpc:vi.fn(async(_name:string,args:any)=>({data:args._permission===permission,error}))}});
beforeEach(()=>{upload.mockReset().mockResolvedValue({error:null});list.mockReset().mockResolvedValue({data:[],error:null});download.mockReset().mockResolvedValue({data:null,error:{}});vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('No real requests allowed');}));});
afterEach(()=>vi.unstubAllGlobals());
it('retains required active-auth middleware',()=>expect(action.middleware()).toContain(auth));
it('rejects invalid request data',()=>expect(()=>action.validate({})).toThrow('Invalid upload'));
it('authorized upload derives PNG extension and uses no-overwrite',async()=>{
 const result=await action.handler({data:form(),context:context()});
 expect(result).toMatch(/^\/media\/uploads\/sha256-[a-f0-9]{64}\.png$/);expect(upload).toHaveBeenCalledWith(result.slice(7),expect.any(Uint8Array),{contentType:'image/png',upsert:false});expect(fetch).not.toHaveBeenCalled();
});
it('retains course-update uploader',async()=>{await action.handler({data:form(),context:context('courses.update')});expect(upload).toHaveBeenCalledTimes(1);});
it('denies unauthorized user before storage',async()=>{await expect(action.handler({data:form(),context:context(null)})).rejects.toThrow('No upload permission');expect(upload).not.toHaveBeenCalled();});
it('fails closed on permission lookup error',async()=>{await expect(action.handler({data:form(),context:context('cms.edit',{})})).rejects.toThrow();expect(upload).not.toHaveBeenCalled();});
it('rejects HTML spoofing before storage',async()=>{await expect(action.handler({data:form(new TextEncoder().encode('<html><script>alert(1)</script>'),'image/png'),context:context()})).rejects.toThrow();expect(upload).not.toHaveBeenCalled();});
it('rejects MIME mismatch before storage',async()=>{await expect(action.handler({data:form(png,'image/jpeg'),context:context()})).rejects.toThrow();expect(upload).not.toHaveBeenCalled();});
it('rejects missing image before storage',async()=>{await expect(action.handler({data:new FormData(),context:context()})).rejects.toThrow();expect(upload).not.toHaveBeenCalled();});
it('redacts storage error',async()=>{upload.mockResolvedValue({error:{message:'PRIVATE INTERNAL'}});await expect(action.handler({data:form(),context:context()})).rejects.toThrow('Upload failed. Please try again.');});
// @vitest-environment node
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const records=vi.hoisted(()=>[] as unknown[]);
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:()=>({insert:async(row:unknown)=>{records.push(row);return {error:null};}})}}));
vi.mock('./server/credentials.server',()=>({loadCredentials:async()=>{}}));
vi.mock('./server/payments.server',()=>({gatewayConfigured:()=>true,bkashToken:async()=>{throw new Error('MOCK_PRIVATE_TOKEN');}}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
 const chain:any={middleware:()=>chain,inputValidator:()=>chain,handler:(h:unknown)=>h};return chain;
}}));
import {runIntegrationTest} from './integrations.functions';
beforeEach(()=>{records.length=0;vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('No external requests');}));});
afterEach(()=>vi.unstubAllGlobals());
const run=runIntegrationTest as unknown as (i:{data:{key:string},context:any})=>Promise<{ok:boolean,message:string}>;
it('provider failure is fixed guidance in both response and audit',async()=>{
 const result=await run({data:{key:'bkash'},context:{userId:'mock',supabase:{rpc:async()=>({data:true})}}});
 expect(result).toEqual({ok:false,message:'bKash test failed. Check the saved credentials, environment and provider status.'});
 expect(records).toHaveLength(1);expect(JSON.stringify(records)).not.toContain('MOCK_PRIVATE_TOKEN');expect(fetch).not.toHaveBeenCalled();
});
it('permission denial never executes provider or audit write',async()=>{
 await expect(run({data:{key:'bkash'},context:{userId:'mock',supabase:{rpc:async()=>({data:false})}}})).rejects.toThrow('permission');expect(records).toHaveLength(0);expect(fetch).not.toHaveBeenCalled();
});
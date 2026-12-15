// @vitest-environment node
import {it,expect,vi,afterEach} from 'vitest';
const auth=vi.hoisted(()=>({marker:'auth'}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:auth}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
 let validate:(v:unknown)=>unknown=v=>v;let middleware:unknown[]=[];
 const chain={middleware:(m:unknown[])=>{middleware=m;return chain;},inputValidator:(v:(i:unknown)=>unknown)=>{validate=v;return chain;},handler:(h:unknown)=>({validate:(v:unknown)=>validate(v),handler:h,middleware:()=>middleware})};return chain;
}}));
import {adminSave,saveHomeSection} from './cms.functions';
import {saveIntegrationCredentials} from './integrations.functions';
import {buildSchema,getResource} from './cms-config';
import {CMS_LIMITS,PROVIDER_LIMITS} from './input-budget';
type Action={validate:(v:unknown)=>any;handler:(v:any)=>Promise<any>;middleware:()=>unknown[]};
const cms=adminSave as unknown as Action,provider=saveIntegrationCredentials as unknown as Action;
afterEach(()=>vi.unstubAllGlobals());
it('actual CMS validator rejects key overflow before handler',()=>{const handler=vi.fn();expect(()=>{handler(cms.validate({resource:'courses',id:null,values:Object.fromEntries(Array.from({length:CMS_LIMITS.keys+1},(_,i)=>['k'+i,'mock']))}));}).toThrow();expect(handler).not.toHaveBeenCalled();});
it('archive-style full row still validates and strips unknown keys at schema',()=>{const def=getResource('courses');if(!def)throw Error('Missing course config');const values=Object.fromEntries(def.fields.map(f=>[f.key,f.type==='switch'?false:f.type==='mentors'?[]:'']));Object.assign(values,{title:'Course',slug:'course',status:'draft',level:'all',delivery:'recorded',price:100,description:'ক'.repeat(100000),created_at:'2026-10-27',legacy_extra:'keep-compatible'});const validated=cms.validate({resource:'courses',id:null,values});const parsed=buildSchema(def).parse(validated.values);expect(parsed['description']).toHaveLength(100000);expect(parsed).not.toHaveProperty('created_at');expect(parsed).not.toHaveProperty('legacy_extra');});
it('provider validator rejects input overflow',()=>{expect(()=>provider.validate({key:'email',values:Object.fromEntries(Array.from({length:PROVIDER_LIMITS.keys+1},(_,i)=>['k'+i,'mock']))})).toThrow();});
it('existing provider unknown-field error occurs without secret service calls',async()=>{vi.stubGlobal('fetch',vi.fn(()=>{throw Error('No real requests');}));const data=provider.validate({key:'email',values:{UNKNOWN_FIELD:'mock'},clear:[]});await expect(provider.handler({data,context:{userId:'mock',supabase:{rpc:async()=>({data:true})}}})).rejects.toThrow('Unknown field');expect(fetch).not.toHaveBeenCalled();});
it('upload/CMS permissions are not replaced by shape checks',()=>{expect(cms.middleware()).toContain(auth);expect(provider.middleware()).toContain(auth);expect((saveHomeSection as unknown as Action).middleware()).toContain(auth);});
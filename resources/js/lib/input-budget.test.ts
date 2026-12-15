// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {inspectInput,beforeParse,boundedTags,CMS_LIMITS,HOME_LIMITS,PROVIDER_LIMITS} from './input-budget';
import {homeSectionSchema} from './home-rules';
it('preserves 100000 character Bangla markdown and archive extra fields',()=>{const input={resource:'courses',id:null,values:{description:'ক'.repeat(100000),tags:'learn, skills',mentor_ids:[],created_at:'2026-10-27',extra:null}};expect(()=>inspectInput(input,CMS_LIMITS)).not.toThrow();});
it('rejects node overflow before parser runs',()=>{const parse=vi.fn();expect(()=>beforeParse([1,2,3],{...CMS_LIMITS,nodes:3},parse)).toThrow();expect(parse).not.toHaveBeenCalled();});
it('rejects key overflow before parser runs',()=>{const parse=vi.fn();expect(()=>beforeParse({a:1,b:2},{...CMS_LIMITS,keys:1},parse)).toThrow();expect(parse).not.toHaveBeenCalled();});
it('rejects depth overflow',()=>{expect(()=>inspectInput({a:{b:1}},{...CMS_LIMITS,depth:1})).toThrow();});
it('counts aggregate keys and text without serializing input',()=>{expect(()=>inspectInput({a:'12345'},{...CMS_LIMITS,chars:5})).toThrow();});
it('rejects cycles without recursion',()=>{const a:{self?:unknown}={};a.self=a;expect(()=>inspectInput(a,CMS_LIMITS)).toThrow();});
it('does not invoke getters or custom string conversion',()=>{const get=vi.fn();expect(()=>inspectInput(Object.defineProperty({},'a',{enumerable:true,get}),CMS_LIMITS)).toThrow();expect(get).not.toHaveBeenCalled();});
it('preserves ordinary provider edits and clearing',()=>{expect(()=>inspectInput({key:'email',values:{RESEND_API_KEY:'mock'.repeat(400)},clear:[]},PROVIDER_LIMITS)).not.toThrow();expect(()=>inspectInput({key:'email',values:{},clear:['RESEND_API_KEY']},PROVIDER_LIMITS)).not.toThrow();});
it('allows unknown bounded fields for existing downstream semantics',()=>{expect(()=>inspectInput({key:'email',values:{UNKNOWN_FIELD:'mock'}},PROVIDER_LIMITS)).not.toThrow();});
it('preserves existing homepage with twelve cards through real schema',()=>{const section={key:'features',is_enabled:true,sort_order:1,eyebrow:'',heading:'Skills',subheading:'',body:'',footnote:'',image_url:null,cta_label:'',cta_url:'',cta2_label:'',cta2_url:'',items:Array.from({length:12},()=>({title:'Skill',text:'Learning'}))};expect(()=>beforeParse(section,HOME_LIMITS,v=>homeSectionSchema.parse(v))).not.toThrow();});
it('preserves thirty tags and whitespace normalization',()=>{expect(boundedTags(Array(30).fill('tag'))).toHaveLength(30);expect(boundedTags(' , learn , , skills, ')).toEqual(['learn','skills']);});
it('rejects thirty one nonempty tags',()=>{expect(()=>boundedTags(Array(31).fill('tag').join(','))).toThrow();});
it('rejects overlong token before Zod',()=>{expect(()=>boundedTags('x'.repeat(61))).toThrow();});
it('keeps tag null default and dedup for existing schema',()=>{expect(boundedTags(null)).toEqual([]);expect(boundedTags('same,same')).toEqual(['same','same']);});

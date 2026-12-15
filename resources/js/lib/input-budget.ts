/** Raw structure budget; existing schemas still determine valid content. */
export type InputLimits = {nodes: number; keys: number; depth: number; chars: number};
export const CMS_LIMITS: InputLimits = {nodes:4096,keys:1024,depth:16,chars:400000};
export const PROVIDER_LIMITS: InputLimits = {nodes:128,keys:64,depth:4,chars:20000};
export const HOME_LIMITS: InputLimits = {nodes:512,keys:256,depth:8,chars:50000};
export function inspectInput(input: unknown, limits: InputLimits): void {
  const queue: {value:unknown;depth:number}[] = [{value:input,depth:0}];
  const seen = new WeakSet<object>();
  let nodes=0,keys=0,chars=0;
  for (let cursor=0;cursor<queue.length;cursor++) {
    const entry=queue[cursor];
    if (!entry) break;
    if (++nodes>limits.nodes || entry.depth>limits.depth) throw new Error('Input is too complex.');
    const value=entry.value;
    if (typeof value==='string') {chars+=value.length;if(chars>limits.chars)throw new Error('Input is too large.');continue;}
    if (value===null || value===undefined || typeof value==='number' || typeof value==='boolean') continue;
    if (typeof value!=='object') throw new Error('Unsupported input.');
    // Budget plain JSON-like form input only, not Blob/FormData/Map/Date.
    const proto=Object.getPrototypeOf(value);
    if (!Array.isArray(value) && proto!==Object.prototype && proto!==null) throw new Error('Unsupported input.');
    if (seen.has(value)) throw new Error('Input contains repeated references.');
    seen.add(value);
    if (Array.isArray(value) && value.length>limits.nodes) throw new Error('Input is too complex.');
    for (const key in value) {
      if (!Object.prototype.hasOwnProperty.call(value,key)) continue;
      if (++keys>limits.keys) throw new Error('Input is too complex.');
      chars+=key.length;
      if (chars>limits.chars || queue.length>=limits.nodes) throw new Error('Input is too large.');
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if (!descriptor || !('value' in descriptor)) throw new Error('Unsupported input.');
      queue.push({value:descriptor.value,depth:entry.depth+1});
    }
  }
}
export function beforeParse<T>(input:unknown, limits:InputLimits, parse:(v:unknown)=>T):T {inspectInput(input,limits);return parse(input);}
/** Incremental tokenization avoids allocating split/map arrays for excessive tags. */
export function boundedTags(input:unknown):unknown {
  if (input===null || input===undefined) return [];
  if (Array.isArray(input)) {if(input.length>30)throw new Error('Use at most 30 tags.');return input;}
  if (typeof input!=='string') return input;
  const tags:string[]=[];
  let start=0;
  for(let index=0;index<=input.length;index++) {
    if(index!==input.length && input[index]!==',')continue;
    const tag=input.slice(start,index).trim();start=index+1;
    if(!tag)continue;
    if(tag.length>60 || tags.length>=30)throw new Error('Use at most 30 tags of 60 characters each.');
    tags.push(tag);
  }
  return tags;
}

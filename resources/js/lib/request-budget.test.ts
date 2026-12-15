// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {budgetRequest,RequestBudgetError,RPC_BODY_BYTES,RPC_FORM_BYTES,RPC_QUERY_BYTES,RPC_PAYLOAD_BYTES} from './request-budget';
const rpc='https://example.invalid/_serverFn/mock';
it('retains owner-approved transport byte limits',()=>{expect(RPC_BODY_BYTES).toBe(2097152);expect(RPC_FORM_BYTES).toBe(11534336);expect(RPC_QUERY_BYTES).toBe(3145728);expect(RPC_PAYLOAD_BYTES).toBe(1048576);});
function streamRequest(chunks: string[],headers: Record<string,string>={},cancel=vi.fn()) {
 const enc=new TextEncoder();let i=0;
 return new Request(rpc,{method:'POST',headers,body:new ReadableStream({pull(c){const s=chunks[i++];if(s===undefined)c.close();else c.enqueue(enc.encode(s));},cancel}),duplex:'half'} as RequestInit);
}
it('preserves serialized RPC bytes and sensitive headers without exposing them',async()=>{const r=streamRequest(['{"mock":','"value"}'],{'authorization':'Bearer FAKE','cookie':'mock=FAKE','content-type':'application/json'});const b=await budgetRequest(r);expect(await b.text()).toBe('{"mock":"value"}');expect(b.headers.get('authorization')).toBe('Bearer FAKE');expect(b.headers.get('cookie')).toBe('mock=FAKE');expect(b.url).toBe(rpc);});
it('counts chunks when length is missing',async()=>{await expect(budgetRequest(streamRequest(['123','456']),{bodyBytes:5})).rejects.toMatchObject({status:413});});
it('does not trust a false small length',async()=>{await expect(budgetRequest(streamRequest(['123456'],{'content-length':'1'}),{bodyBytes:5})).rejects.toMatchObject({status:413});});
it('rejects large declared length before consuming stream',async()=>{const pull=vi.fn();const r=new Request(rpc,{method:'POST',headers:{'content-length':'99'},body:new ReadableStream({pull}),duplex:'half'} as RequestInit);await expect(budgetRequest(r,{bodyBytes:5})).rejects.toMatchObject({status:413});expect(r.bodyUsed).toBe(false);});
it('permits exact byte maximum',async()=>{expect(await (await budgetRequest(streamRequest(['12345']),{bodyBytes:5})).text()).toBe('12345');});
it('counts Bangla UTF8 bytes not characters',async()=>{await expect(budgetRequest(streamRequest(['কক']),{bodyBytes:5})).rejects.toMatchObject({status:413});});
it('requires no spoofable RPC header',async()=>{await expect(budgetRequest(streamRequest(['123456']),{bodyBytes:5})).rejects.toBeInstanceOf(RequestBudgetError);});
it('does not limit payment callbacks',async()=>{const r=new Request('https://example.invalid/api/public/payments/bkash/callback',{method:'POST',body:'123456'});expect(await budgetRequest(r,{bodyBytes:1})).toBe(r);});
it('does not match sibling paths',async()=>{const r=new Request('https://example.invalid/_serverFnOther');expect(await budgetRequest(r)).toBe(r);});
it('preserves multipart parsing and gives only multipart larger budget',async()=>{const form=new FormData();form.set('file',new Blob(['mock']), 'mock.png');const r=new Request(rpc,{method:'POST',body:form});const next=await budgetRequest(r,{bodyBytes:1,formBytes:1000});const parsed=await next.formData();expect(await (parsed.get('file') as Blob).text()).toBe('mock');});
it('rejects compressed requests before parsing',async()=>{await expect(budgetRequest(streamRequest(['mock'],{'content-encoding':'gzip'}))).rejects.toMatchObject({status:415});});
it('bounds GET query without decoding JSON',async()=>{const r=new Request(rpc+'?payload='+encodeURIComponent('123456'));await expect(budgetRequest(r,{payloadBytes:5})).rejects.toMatchObject({status:413});});
it('bounds URL query including nonpayload parameters',async()=>{await expect(budgetRequest(new Request(rpc+'?extra=123456'),{queryBytes:5})).rejects.toMatchObject({status:413});});
it('cancels stalled body within a small fake test budget',async()=>{const cancel=vi.fn();const r=new Request(rpc,{method:'POST',body:new ReadableStream({cancel}),duplex:'half'} as RequestInit);await expect(budgetRequest(r,{timeoutMs:10})).rejects.toMatchObject({status:408});expect(cancel).toHaveBeenCalled();});
it('honors aborted request',async()=>{const c=new AbortController();const r=new Request(rpc,{method:'POST',body:'mock',signal:c.signal});c.abort();await expect(budgetRequest(r)).rejects.toMatchObject({status:408});});

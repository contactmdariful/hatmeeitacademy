import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {verify,type Attempt,type Dependencies} from './bkash-verification';
import {verificationCall} from './server/bkash-verification-transport';
let attempt: Attempt; let deps: Dependencies;let credits: number;let committed: boolean;
const completed=(extra:Record<string,unknown>={})=>({statusCode:'0000',transactionStatus:'Completed',paymentID:'PAYMENT123',trxID:'TRX123',amount:'100.00',currency:'BDT',merchantInvoiceNumber:'MOCK-1',...extra});
beforeEach(()=>{
 attempt={id:'a1',order_id:'o1',gateway_payment_id:'PAYMENT123',invoice_number:'MOCK-1',amount:100,status:'pending',orders:{id:'o1',order_number:'MOCK',amount:100,currency:'BDT',gateway:'bkash',status:'pending'}};
 credits=0;committed=false;
 deps={lookup:vi.fn(async()=>({data:structuredClone(attempt),error:null})),call:vi.fn(async()=>completed()),finalize:vi.fn(async()=>{
  // Atomic RPC contract mock, not a database lock implementation or proof.
  if(committed)return 'already_paid';committed=true;credits++;attempt.status='success';if(attempt.orders)attempt.orders.status='paid';return 'paid';
 })};
 vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('Network forbidden unless explicitly mocked');}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
describe('bKash payment integrity',()=>{
 it('forged cancellation is ignored and never changes pending order',async()=>{
  // Candidate exposes no callback-status input at all.
  deps.call=vi.fn(async()=>({statusCode:'0000',transactionStatus:'Initiated'}));
  expect((await verify('PAYMENT123',deps)).result).toBe('pending');expect(attempt.orders?.status).toBe('pending');expect(deps.finalize).not.toHaveBeenCalled();
 });
 it('success after a cancellation indication can still finalize',async()=>{
  deps.call=vi.fn(async()=>({transactionStatus:'Initiated'}));await verify('PAYMENT123',deps);
  deps.call=vi.fn(async()=>completed());expect((await verify('PAYMENT123',deps)).result).toBe('paid');expect(credits).toBe(1);
 });
 it('invalid requested ID skips lookup and gateway',async()=>{expect((await verify('../BAD',deps)).result).toBe('failed');expect(deps.lookup).not.toHaveBeenCalled();expect(deps.call).not.toHaveBeenCalled();});
 it('unknown ID skips gateway',async()=>{deps.lookup=vi.fn(async()=>({data:null,error:null}));expect((await verify('UNKNOWN123',deps)).result).toBe('failed');expect(deps.call).not.toHaveBeenCalled();});
 it.each([{paymentID:'FOREIGN'},{trxID:''},{trxID:123},{merchantInvoiceNumber:'FOREIGN'},{currency:'USD'}])('rejects mismatched identity %j',async(extra)=>{
  deps.call=vi.fn(async()=>completed(extra));expect((await verify('PAYMENT123',deps)).result).toBe('pending');expect(deps.finalize).not.toHaveBeenCalled();
 });
 it.each(['99.99','100.001','NaN',null,Infinity])('rejects amount %s without state mutation',async(amount)=>{
  deps.call=vi.fn(async()=>completed({amount}));expect((await verify('PAYMENT123',deps)).result).toBe('amount_mismatch');expect(deps.finalize).not.toHaveBeenCalled();expect(attempt.orders?.status).toBe('pending');
 });
 it('duplicate callback grants once',async()=>{expect((await verify('PAYMENT123',deps)).result).toBe('paid');expect((await verify('PAYMENT123',deps)).result).toBe('already_paid');expect(credits).toBe(1);});
 it('timeout recovers by querying the same payment',async()=>{
  deps.call=vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(completed());expect((await verify('PAYMENT123',deps)).result).toBe('paid');expect(deps.call).toHaveBeenLastCalledWith('payment/status',{paymentID:'PAYMENT123'});
 });
 it('gateway errors leave pending and grant nothing',async()=>{deps.call=vi.fn(async()=>{throw new Error('unavailable');});expect((await verify('PAYMENT123',deps)).result).toBe('pending');expect(credits).toBe(0);expect(attempt.orders?.status).toBe('pending');});
 it('concurrent calls grant once under mocked atomic RPC contract',async()=>{const outcomes=await Promise.all([verify('PAYMENT123',deps),verify('PAYMENT123',deps)]);expect(outcomes.map(x=>x.result).sort()).toEqual(['already_paid','paid']);expect(credits).toBe(1);});
 it('delayed failure cannot overwrite concurrent success',async()=>{
  let release:((data:Record<string,unknown>)=>void)|undefined;const waiting=new Promise<Record<string,unknown>>(resolve=>{release=resolve;});
  deps.call=vi.fn().mockImplementationOnce(()=>waiting).mockResolvedValueOnce(completed()).mockResolvedValue({transactionStatus:'Failed'});
  const delayed=verify('PAYMENT123',deps);await Promise.resolve();await Promise.resolve();expect((await verify('PAYMENT123',deps)).result).toBe('paid');release?.({transactionStatus:'Failed'});
  expect((await delayed).result).toBe('pending');expect(attempt.orders?.status).toBe('paid');expect(credits).toBe(1);
 });
 it.each(['cancelled','refunded'])('does not overwrite terminal %s',async(status)=>{if(attempt.orders)attempt.orders.status=status;expect((await verify('PAYMENT123',deps)).result).toBe('already_finalized');expect(deps.call).not.toHaveBeenCalled();});
 it('transactional finalization failure stays pending',async()=>{deps.finalize=vi.fn(async()=>{throw new Error('mock rollback');});expect((await verify('PAYMENT123',deps)).result).toBe('pending');expect(credits).toBe(0);});
 it('wrong local association skips execution',async()=>{if(attempt.orders)attempt.orders.id='FOREIGN';expect((await verify('PAYMENT123',deps)).result).toBe('pending');expect(deps.call).not.toHaveBeenCalled();});
 it('HTTP errors cannot be treated as verified success',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(completed()),{status:500})));
  await expect(verificationCall('https://tokenized.pay.bka.sh/v1.2.0-beta',()=> 'MOCK','execute',{paymentID:'PAYMENT123'})).rejects.toThrow('unavailable');
 });
 it('transport rejects invalid JSON',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response('{invalid')));await expect(verificationCall('https://tokenized.pay.bka.sh/v1.2.0-beta',()=> 'MOCK','execute',{})).rejects.toThrow();});
 it('transport aborts a hanging request after 10 seconds',async()=>{
  vi.useFakeTimers();vi.stubGlobal('fetch',vi.fn(async(_url:unknown,init:any)=>new Promise<Response>((_,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('aborted'))))));
  const outcome=verificationCall('https://tokenized.pay.bka.sh/v1.2.0-beta',()=> 'MOCK','execute',{}).catch(e=>e.message);
  await vi.advanceTimersByTimeAsync(10_001);expect(await outcome).toBe('aborted');
 });
 it('nonofficial host is rejected before sending credentials',async()=>{await expect(verificationCall('https://evil.invalid',()=> 'MOCK','execute',{})).rejects.toThrow('Unsupported');expect(fetch).not.toHaveBeenCalled();});
});

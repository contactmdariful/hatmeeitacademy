import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const verifyMock=vi.hoisted(()=>vi.fn());
vi.mock('@/lib/server/payments.server',()=>({verifyBkash:verifyMock}));
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=> (options:unknown)=>options}));
import {Route} from '../routes/api/public/payments/bkash/callback';
const handler=(Route as unknown as {server:{handlers:{GET:(input:{request:Request})=>Promise<Response>}}}).server.handlers.GET;
beforeEach(()=>{verifyMock.mockReset();vi.stubGlobal('fetch',vi.fn(()=>{throw new Error('No real requests allowed');}));});
afterEach(()=>vi.unstubAllGlobals());
it('forged cancel status is never forwarded and verified success wins',async()=>{
 verifyMock.mockResolvedValue({orderNumber:'MOCK',result:'paid'});
 const response=await handler({request:new Request('https://example.invalid/api/public/payments/bkash/callback?paymentID=PAYMENT123&status=cancel&trxID=FORGED&amount=1')});
 expect(verifyMock).toHaveBeenCalledWith('PAYMENT123');expect(response.status).toBe(302);expect(response.headers.get('location')).toContain('/payment/success?order=MOCK');expect(fetch).not.toHaveBeenCalled();
});
it('unconfirmed cancel result only redirects and keeps pending reason',async()=>{
 verifyMock.mockResolvedValue({orderNumber:'MOCK',result:'pending'});
 const response=await handler({request:new Request('https://example.invalid/api/public/payments/bkash/callback?paymentID=PAYMENT123&status=cancel')});expect(response.headers.get('location')).toContain('reason=pending');expect(verifyMock).toHaveBeenCalledWith('PAYMENT123');
});
it('invalid callback ID never reaches verifier',async()=>{
 const response=await handler({request:new Request('https://example.invalid/api/public/payments/bkash/callback?paymentID=..%2FBAD&status=success')});expect(verifyMock).not.toHaveBeenCalled();expect(response.headers.get('location')).toBe('https://example.invalid/payment/failed');
});

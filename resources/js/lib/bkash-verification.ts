// Pure bKash verification policy; network and atomic finalization are injected.
export type VerificationResult = 'paid' | 'already_paid' | 'pending' | 'failed' | 'cancelled' | 'amount_mismatch' | 'already_finalized';
export type Attempt = { id: string; order_id: string; gateway_payment_id: string | null; invoice_number: string; amount: unknown; status: string;
 orders: { id: string; order_number: string; amount: unknown; currency: string; gateway: string; status: string } | null };
export type Dependencies = {
 lookup: (id: string) => Promise<{ data: Attempt | null; error: unknown }>;
 call: (path: 'execute' | 'payment/status', body: { paymentID: string }) => Promise<Record<string, unknown>>;
 finalize: (id: string, trx: string, amount: number, raw: unknown) => Promise<VerificationResult>;
};
function minorUnits(value: unknown): number | null {
 if (typeof value !== 'string' && typeof value !== 'number') return null;
 const text = String(value);
 if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
 const [whole = '', fraction = ''] = text.split('.');
 const units = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
 return Number.isSafeInteger(units) && units > 0 ? units : null;
}
export async function verify(paymentID: string, deps: Dependencies): Promise<{orderNumber: string | null; result: VerificationResult}> {
 if (!/^[\w-]{5,100}$/.test(paymentID)) return { orderNumber: null, result: 'failed' };
 const { data: a, error } = await deps.lookup(paymentID);
 if (error) return { orderNumber: null, result: 'pending' };
 if (!a) return { orderNumber: null, result: 'failed' };
 const order = a.orders;
 const orderNumber = order?.order_number ?? null;
 const result = (result: VerificationResult) => ({ orderNumber, result });
 if (!order || order.id !== a.order_id || order.gateway !== 'bkash' || a.gateway_payment_id !== paymentID) return result('pending');
 if (['refunded', 'cancelled'].includes(order.status)) return result('already_finalized');
 if (a.status === 'success' || order.status === 'paid') return result('already_paid');
 if (order.currency !== 'BDT') return result('pending');
 const expected = minorUnits(order.amount);
 if (expected === null || minorUnits(a.amount) !== expected) return result('amount_mismatch');
 try {
  let j: Record<string, unknown> = {};
  try { j = await deps.call('execute', {paymentID}); } catch { /* Same-ID query recovers ambiguous execution. */ }
  if (j['transactionStatus'] !== 'Completed' || String(j['statusCode']) !== '0000') j = await deps.call('payment/status', {paymentID});
  // Never make a negative terminal write from callbacks, including gateway errors/failures.
  if (j['transactionStatus'] !== 'Completed' || String(j['statusCode']) !== '0000') return result('pending');
  if (j['paymentID'] !== paymentID || typeof j['trxID'] !== 'string' || !/^[A-Za-z0-9-]{1,100}$/.test(j['trxID'])) return result('pending');
  // Invoice/currency may be omitted by some versions; stored create-ID binds merchant/invoice/BDT intent.
  if ((j['merchantInvoiceNumber'] !== undefined && j['merchantInvoiceNumber'] !== a.invoice_number) ||
      (j['currency'] !== undefined && j['currency'] !== order.currency)) return result('pending');
  if (minorUnits(j['amount']) !== expected) return result('amount_mismatch');
  return result(await deps.finalize(a.id, j['trxID'], expected / 100, j));
 } catch { return result('pending'); }
}

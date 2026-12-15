/** RPC transport budget. Limits RPC requests, never payment callbacks or response streams. */
export const RPC_BODY_BYTES = 2 * 1024 * 1024;
export const RPC_FORM_BYTES = 11 * 1024 * 1024;
export const RPC_QUERY_BYTES = 3 * 1024 * 1024;
export const RPC_PAYLOAD_BYTES = 1024 * 1024;
export class RequestBudgetError extends Error {
  constructor(public status: number) { super(status === 413 ? 'Request is too large.' : 'Request could not be accepted.'); }
}
type Budget = {bodyBytes: number; formBytes: number; queryBytes: number; payloadBytes: number; timeoutMs: number};
const defaults: Budget = {bodyBytes:RPC_BODY_BYTES,formBytes:RPC_FORM_BYTES,queryBytes:RPC_QUERY_BYTES,payloadBytes:RPC_PAYLOAD_BYTES,timeoutMs:15000};
function isRpc(path: string) { return path === '/_serverFn' || path.startsWith('/_serverFn/'); }
export async function budgetRequest(request: Request, overrides: Partial<Budget> = {}): Promise<Request> {
  const limits = {...defaults,...overrides};
  const url = new URL(request.url);
  if (!isRpc(url.pathname)) return request;
  if (request.signal.aborted) throw new RequestBudgetError(408);
  // Do not trust x-tsr-serverFn or Content-Length to decide whether to enforce.
  const encoder = new TextEncoder();
  if (url.search.length > limits.queryBytes || encoder.encode(url.search).byteLength > limits.queryBytes) throw new RequestBudgetError(413);
  const payload = url.searchParams.get('payload');
  if (payload && (payload.length > limits.payloadBytes || encoder.encode(payload).byteLength > limits.payloadBytes)) throw new RequestBudgetError(413);
  if (!request.body) return request;
  const encoding = request.headers.get('content-encoding');
  if (encoding && encoding.toLowerCase() !== 'identity') throw new RequestBudgetError(415);
  const multipart = (request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data');
  const max = multipart ? limits.formBytes : limits.bodyBytes;
  const declared = request.headers.get('content-length');
  if (declared && /^\d+$/.test(declared) && Number(declared) > max) throw new RequestBudgetError(413);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const stop = new Promise<never>((_, reject) => {
    const fail = () => {reject(new RequestBudgetError(408)); void reader.cancel().catch(() => {});};
    timer = setTimeout(fail, limits.timeoutMs);
    abort = fail;
    if (request.signal.aborted) fail(); else request.signal.addEventListener('abort',fail,{once:true});
  });
  try {
    while (true) {
      if (request.signal.aborted) throw new RequestBudgetError(408);
      const result = await Promise.race([reader.read(),stop]);
      if (request.signal.aborted) throw new RequestBudgetError(408);
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > max) {void reader.cancel().catch(() => {}); throw new RequestBudgetError(413);}
      chunks.push(result.value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {body.set(chunk,offset);offset += chunk.byteLength;}
    // Preserve URL/method/auth/cookies/signal and exact serialized bytes.
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    return new Request(request,{headers,body});
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (abort) request.signal.removeEventListener('abort',abort);
    reader.releaseLock();
  }
}

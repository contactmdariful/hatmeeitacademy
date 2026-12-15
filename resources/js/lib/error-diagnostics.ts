/** Safe diagnostics. Never copy messages, stacks, causes, routes, or arbitrary objects. */
export type Boundary = 'server_fetch' | 'request_middleware' | 'h3_response' | 'tanstack_root_error_component' | 'global_error';
const TYPES = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'URIError', 'EvalError', 'ReferenceError', 'AbortError', 'ZodError']);
const requestRefs = new WeakMap<Request, string>();
export function requestReference(request: Request): string {
  const existing = requestRefs.get(request);
  if (existing) return existing;
  const ref = crypto.randomUUID();
  requestRefs.set(request, ref);
  return ref;
}
function ownValue(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object') return undefined;
  try { return Object.getOwnPropertyDescriptor(value, key)?.value; } catch { return undefined; }
}
export function diagnostic(error: unknown, boundary: Boundary, reference?: string) {
  const name = ownValue(error, 'name');
  const type = typeof name === 'string' && TYPES.has(name) ? name :
    error instanceof TypeError ? 'TypeError' : error instanceof RangeError ? 'RangeError' :
    error instanceof SyntaxError ? 'SyntaxError' : error instanceof Error ? 'Error' : 'UnknownError';
  const status = ownValue(error, 'statusCode') ?? ownValue(error, 'status');
  return {
    event: 'application_error', boundary, type,
    ...(typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599 ? {status} : {}),
    ...(reference && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference) ? {reference} : {}),
  };
}
export function safeConsoleArguments(args: unknown[]) {
  // Fixed event and a small count only; raw non-Error strings/objects are not forwarded.
  const boundaries = new Set<Boundary>(['server_fetch', 'request_middleware', 'h3_response', 'tanstack_root_error_component', 'global_error']);
  return [{event: 'runtime_error', items: args.slice(0, 4).map(error => {
    const boundary = ownValue(error, 'boundary');
    if (ownValue(error, 'event') === 'application_error' && typeof boundary === 'string' && boundaries.has(boundary as Boundary)) {
      const reference = ownValue(error, 'reference');
      return diagnostic({name: ownValue(error, 'type'), status: ownValue(error, 'status')}, boundary as Boundary,
        typeof reference === 'string' ? reference : undefined);
    }
    return diagnostic(error, 'global_error');
  })}];
}
export function safeTelemetry(error: unknown) {
  const details = diagnostic(error, 'tanstack_root_error_component');
  return {error: new Error(`Application failure (${details.type})`), context: details,
    payload: {message: `Application failure (${details.type})`}};
}

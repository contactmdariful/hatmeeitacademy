// Browser side of the server-function bridge: every former TanStack "server function" is now a
// JSON call to Laravel at POST /_rpc/<id>. The ids are injected at build time by vite-plugins/server-fn.mjs.
function xsrf(): string {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return m ? decodeURIComponent(m[1]!) : "";
}

export class RpcError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Public data the server already embedded in the HTML (app/Support/Boot.php). Each entry is used
// once — for the first request of that call — so later refetches still hit the network.
const boot: Record<string, unknown> | undefined = typeof window !== "undefined" ? (window as { __BOOT__?: Record<string, unknown> }).__BOOT__ : undefined;

// At most 4 calls travel at once: a page that wakes up after a long idle used to fire 15+ requests together, which a shared host can answer with 500.
let active = 0;
const waiting: Array<() => void> = [];
async function queued<R>(job: () => Promise<R>): Promise<R> {
  if (active >= 4) await new Promise<void>((go) => waiting.push(go));
  active++;
  try { return await job(); } finally { active--; waiting.shift()?.(); }
}

export async function rpc<T = unknown>(id: string, data?: unknown, init?: { keepalive?: boolean }): Promise<T> {
  const isForm = typeof FormData !== "undefined" && data instanceof FormData;
  if (boot && !isForm) {
    const key = `${id}|${JSON.stringify(data ?? null)}`;
    if (Object.prototype.hasOwnProperty.call(boot, key)) {
      const v = boot[key];
      delete boot[key];
      return v as T;
    }
  }
  if (isForm) (data as FormData).set("id", id);
  const isWrite = /^(save|update|create|delete|upsert|publish|unpublish|set|toggle|reorder|upload|import|archive|restore|remove|add|duplicate|move|schedule|bulk|send|pay|checkout|enroll|submit|redeem|apply|cancel|refund|approve|reject|grade|mark|login|signIn|signUp|signOut|verify|request|reset)/i.test(id.slice(id.lastIndexOf(":") + 1));
  const send = () => queued(() => fetch("/_rpc", {
    keepalive: init?.keepalive,
    method: "POST",
    credentials: "same-origin",
    headers: { ...(isForm ? {} : { "Content-Type": "application/json" }), Accept: "application/json", "X-XSRF-TOKEN": xsrf(), "X-Requested-With": "XMLHttpRequest" },
    body: isForm ? (data as FormData) : JSON.stringify({ id, data: data ?? null }),
  }));
  let res = await send();
  // A busy or just-woken server (500/502/503/504/508) often answers on the second try. Only reads are repeated, never writes.
  for (let wait of [700, 1800]) {
    if (isWrite || isForm || ![500, 502, 503, 504, 508].includes(res.status)) break;
    await new Promise((r) => setTimeout(r, wait));
    res = await send();
  }
  // A stale page token (419) is replaced by the cookie on that very response: one quiet retry fixes it.
  if (res.status === 419 && !isForm) res = await send();
  let body: { result?: T; error?: { message?: string; status?: number; redirect?: string } } | null = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if ((res.status === 401 || res.status === 419) && !id.startsWith("auth:") && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("hm:unauthorized"));
  if (!res.ok || body?.error) {
    throw new RpcError(body?.error?.message || `Request failed (${res.status})`, body?.error?.status || res.status);
  }
  return body?.result as T;
}

type Opts = { method?: string };
type Callable = ((input?: { data?: unknown; headers?: unknown; signal?: AbortSignal } | unknown) => Promise<any>) & { __id: string };

/** Replaces `createServerFn(...).….handler(...)` — the handler now lives in Laravel (app/Rpc). */
export function __sfn(id: string, _opts: Opts = {}): Callable {
  const fn = (async (input?: any) => rpc(id, input && typeof input === "object" && "data" in input ? input.data : input)) as Callable;
  fn.__id = id;
  return fn;
}

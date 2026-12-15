// Compatibility layer for the handful of @tanstack/react-start APIs the client code still imports.
export function useServerFn<T>(fn: T): T {
  return fn;
}
export function createServerFn(): never {
  throw new Error("createServerFn must be rewritten by vite-plugins/server-fn.mjs");
}
const chain = () => {
  const o: any = new Proxy(() => o, { get: () => o, apply: () => o });
  return o;
};
export const createMiddleware = chain;
export const createStart = chain;
export const createCsrfMiddleware = chain;
export function getRequest(): never {
  throw new Error("getRequest is server-only");
}

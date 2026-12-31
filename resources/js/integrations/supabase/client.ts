// Replacement for the Supabase browser client. Auth now talks to Laravel (cookie session);
// only the few calls the UI still makes are supported.
import { rpc } from "@/shims/rpc";

export type AppUser = { id: string; email: string; phone?: string | null; email_confirmed_at?: string | null; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> };
export type Session = { access_token: string; refresh_token: string; expires_at: number; token_type: "bearer"; user: AppUser };
type Event = "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT" | "USER_UPDATED" | "TOKEN_REFRESHED" | "PASSWORD_RECOVERY";
type Listener = (event: Event, session: Session | null) => void;

let current: Session | null | undefined;
let inflight: Promise<Session | null> | null = null;
const listeners = new Set<Listener>();

function toSession(u: AppUser | null): Session | null {
  return u ? { access_token: "cookie", refresh_token: "cookie", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: u } : null;
}
async function load(force = false): Promise<Session | null> {
  if (!force && current !== undefined) return current;
  inflight ??= rpc<{ user: AppUser | null }>("auth:session")
    .then((r) => (current = toSession(r?.user ?? null)))
    .catch(() => (current = null))
    .finally(() => { inflight = null; });
  return inflight;
}
function emit(e: Event) {
  listeners.forEach((l) => l(e, current ?? null));
}

/** Re-asks the server whether the login is still valid. Returns false (and signs the UI out) if it has expired. */
export async function revalidateSession(): Promise<boolean> {
  const had = !!current;
  await load(true);
  if (had && !current) emit("SIGNED_OUT");
  return !!current;
}

const ok = { error: null as null | { message: string } };
const fail = (e: unknown) => ({ error: { message: e instanceof Error ? e.message : String(e) } });

export const supabase = {
  auth: {
    async getSession() {
      return { data: { session: await load() }, error: null };
    },
    onAuthStateChange(cb: Listener) {
      listeners.add(cb);
      void load().then((s) => cb("INITIAL_SESSION", s));
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    async setSession(_t?: unknown) {
      await load(true);
      emit(current ? "SIGNED_IN" : "SIGNED_OUT");
      return { data: { session: current ?? null, user: current?.user ?? null }, error: null };
    },
    async signInWithPassword(c: { email: string; password: string }) {
      try {
        await rpc("auth:signIn", c);
        await load(true);
        emit("SIGNED_IN");
        return { data: { session: current ?? null, user: current?.user ?? null }, ...ok };
      } catch (e) {
        return { data: { session: null, user: null }, ...fail(e) };
      }
    },
    async signOut() {
      try { await rpc("auth:signOut"); } catch { /* already signed out */ }
      current = null;
      emit("SIGNED_OUT");
      return ok;
    },
    async updateUser(p: { password?: string; email?: string }) {
      try {
        await rpc("auth:updateUser", p);
        await load(true);
        emit("USER_UPDATED");
        return { data: { user: current?.user ?? null }, ...ok };
      } catch (e) {
        return { data: { user: null }, ...fail(e) };
      }
    },
    async resetPasswordForEmail(email: string, o?: { redirectTo?: string }) {
      try { await rpc("auth:requestPasswordReset", { email, redirectTo: o?.redirectTo }); return { data: {}, ...ok }; } catch (e) { return { data: null, ...fail(e) }; }
    },
    async resend(p: { type: string; email: string; options?: { emailRedirectTo?: string } }) {
      try { await rpc("auth:resendVerification", { email: p.email, redirectTo: p.options?.emailRedirectTo }); return { data: {}, ...ok }; } catch (e) { return { data: null, ...fail(e) }; }
    },
  },
  from(table: string) {
    if (table !== "course_public_revision") throw new Error(`Direct table access is not available (${table})`);
    const q: any = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => {
        try { return { data: await rpc("public:courseRevision"), error: null }; } catch (e) { return { data: null, ...fail(e) }; }
      },
    };
    return q;
  },
  // Realtime is replaced by the polling fallback the support widget already has.
  channel() {
    const c: any = { on: () => c, subscribe: () => c, unsubscribe: () => undefined };
    return c;
  },
  removeChannel: async () => "ok",
};

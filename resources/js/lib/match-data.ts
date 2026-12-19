/**
 * Visitor identity for ad-platform matching (Meta "Event Match Quality").
 * Everything personal is stored and sent only as SHA-256 hashes (lower-cased, trimmed),
 * and only after the visitor accepted advertising cookies. The same visitor id is used
 * by the browser pixel and the server events so Meta can join them.
 */
const VID_KEY = "hatmee_vid";
const UD_KEY = "hatmee_ud";

export type MatchHashes = { em?: string; ph?: string; fn?: string; ln?: string; uid?: string };

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);

export async function sha256(v: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Anonymous first-party visitor id (cookie + localStorage, 1 year). */
export function visitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const fromCookie = document.cookie.split("; ").find((c) => c.startsWith(`${VID_KEY}=`))?.slice(VID_KEY.length + 1);
    let id = [fromCookie, localStorage.getItem(VID_KEY)].find(isUuid) ?? "";
    if (!id) id = crypto.randomUUID();
    try { localStorage.setItem(VID_KEY, id); } catch { /* private mode */ }
    document.cookie = `${VID_KEY}=${id}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    return id;
  } catch { return ""; }
}

function stored(): MatchHashes {
  try { return JSON.parse(localStorage.getItem(UD_KEY) || "{}") as MatchHashes; } catch { return {}; }
}
let current: MatchHashes | null = null;
export const matchHashes = (): MatchHashes => (current ??= typeof window === "undefined" ? {} : stored());

const hex64 = /^[a-f0-9]{64}$/;
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  const m = /^(?:880|0)?(1[3-9]\d{8})$/.exec(d);
  return m ? `880${m[1]}` : null;
}
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}]/gu, "");

/** Learn (and remember) what we know about this visitor. Safe to call repeatedly; returns true when something new was learned. */
export async function learnIdentity(i: { email?: string | null; phone?: string | null; name?: string | null; userId?: string | null }): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const next: MatchHashes = { ...matchHashes() };
  const email = i.email?.trim().toLowerCase();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) next.em = await sha256(email);
  const phone = i.phone ? normalizePhone(i.phone) : null;
  if (phone) next.ph = await sha256(phone);
  const parts = (i.name ?? "").trim().split(/\s+/).map(letters).filter(Boolean);
  if (parts[0]) next.fn = await sha256(parts[0]);
  if (parts.length > 1) next.ln = await sha256(parts[parts.length - 1]!);
  if (i.userId && isUuid(i.userId.toLowerCase())) next.uid = i.userId.toLowerCase();
  const before = JSON.stringify(matchHashes());
  if (JSON.stringify(next) === before) return false;
  current = next;
  try { localStorage.setItem(UD_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return true;
}

/** Advanced-matching object for the Meta browser pixel (hashes are accepted as-is). */
export function pixelUserData(country?: string | null): Record<string, string> {
  const h = matchHashes();
  const out: Record<string, string> = {};
  const vid = visitorId();
  out["external_id"] = h.uid ?? vid;
  if (h.em && hex64.test(h.em)) out["em"] = h.em;
  if (h.ph && hex64.test(h.ph)) out["ph"] = h.ph;
  if (h.fn && hex64.test(h.fn)) out["fn"] = h.fn;
  if (h.ln && hex64.test(h.ln)) out["ln"] = h.ln;
  if (country && /^[A-Za-z]{2}$/.test(country) && country.toUpperCase() !== "XX") out["country"] = country.toLowerCase();
  return out;
}

/** What the browser tells our server so Meta Conversions API events carry the same signals. */
export function relayUserData(): { vid?: string; em?: string; ph?: string; fn?: string; ln?: string } {
  const h = matchHashes();
  const vid = visitorId();
  return { vid: vid || undefined, em: h.em, ph: h.ph, fn: h.fn, ln: h.ln };
}

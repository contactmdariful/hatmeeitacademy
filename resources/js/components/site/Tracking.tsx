import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { cq } from "@/lib/comms.functions";
import { useServerFn } from '@tanstack/react-start';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { CONSENT_NOTICE, NOTICE_VERSION, requiresConsent } from '@/lib/consent-rules';
import { permission, privacyChoice, PRIVACY_KEY, resolveVisitRegion, setVisitRegion } from '@/lib/browser-consent';
import { savePrivacyChoice, visitRegion } from '@/lib/privacy.functions';
import { useSession } from '@/hooks/use-session';
import { myAccessQuery } from '@/lib/access.functions';
import { GA4_EVENT, TIKTOK_EVENT, isRelayedEvent, staffTrackingBlocked, type TrackEvent } from '@/lib/tracking-rules';
import { relayTrackingEvent } from '@/lib/tracking.functions';
import { learnIdentity, pixelUserData, relayUserData } from '@/lib/match-data';

const KEY = "hatmee-consent";
const w = () => window as any;
let loaded = false;
const installed = new Set<string>();
let trackingEnabled = false;
/** True while the visitor is a Super Admin/Staff account (or roles are still unknown for a signed-in visitor). */
let staffBlocked = false;
/** True when a Meta Pixel is configured, so funnel events are mirrored server-side. */
let metaServerRelay = false;
/** Pixel id and visitor country, kept so the pixel can be re-initialised when we learn who the visitor is. */
let metaPixelId: string | null = null;
let visitorCountry: string | null = null;

/** Teach the browser pixel (and later server events) who this visitor is; no-op until the pixel is loaded. */
export async function identifyVisitor(i: { email?: string | null; phone?: string | null; name?: string | null; userId?: string | null }) {
  if (typeof window === 'undefined' || !permission('advertising')) return;
  const changed = await learnIdentity(i);
  if (changed && metaPixelId && w().fbq) w().fbq('init', metaPixelId, pixelUserData(visitorCountry), { agent: 'lovable' });
}
/** False until tracking settings, visitor region and account type are resolved. */
let decided = false;
const pending: Array<() => void> = [];

function loadScript(src: string) {
  const s = document.createElement("script"); s.async = true; s.src = src; document.head.appendChild(s);
}

let adsSendTo: string | null = null;
function boot(c: { ga4_id: string | null; gtm_id: string | null; meta_pixel_id: string | null; tiktok_pixel_id: string | null; clarity_id?: string | null; google_ads_id?: string | null; google_ads_label?: string | null }) {
  loaded = true;
  const win = w();
  win.dataLayer = win.dataLayer || [];
  if (!win.gtag) win.gtag = function () { win.dataLayer.push(arguments); };
  if (!installed.has('consent-default')) {
    installed.add('consent-default');
    win.gtag('consent', 'default', { analytics_storage: permission('analytics') ? 'granted' : 'denied', ad_storage: permission('advertising') ? 'granted' : 'denied', ad_user_data: 'denied', ad_personalization: permission('advertising') ? 'granted' : 'denied' });
  }
  if (c.gtm_id && permission("analytics") && permission("advertising") && !installed.has("gtm_id")) { installed.add("gtm_id"); win.dataLayer = win.dataLayer || []; win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" }); loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(c.gtm_id)}`); }
  if (c.ga4_id && permission("analytics") && !installed.has("ga4_id")) { installed.add("ga4_id");
    win.dataLayer = win.dataLayer || []; win.gtag = function () { win.dataLayer.push(arguments); };
    win.gtag("js", new Date()); win.gtag("config", c.ga4_id, { send_page_view: false });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(c.ga4_id)}`);
  }
  if (c.google_ads_id && permission("advertising") && !installed.has("google_ads_id")) { installed.add("google_ads_id");
    win.dataLayer = win.dataLayer || [];
    if (!win.gtag) { win.gtag = function () { win.dataLayer.push(arguments); }; win.gtag("js", new Date()); loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(c.google_ads_id)}`); }
    win.gtag("config", c.google_ads_id);
    if (c.google_ads_label) adsSendTo = `${c.google_ads_id}/${c.google_ads_label}`;
  }
  if (c.meta_pixel_id && permission("advertising") && !installed.has("meta_pixel_id")) { installed.add("meta_pixel_id");
    const f: any = (win.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); });
    if (!win._fbq) win._fbq = f; f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
    loadScript("https://connect.facebook.net/en_US/fbevents.js"); metaPixelId = c.meta_pixel_id; win.fbq("init", c.meta_pixel_id, pixelUserData(visitorCountry), { agent: "lovable" });
  }
  // Microsoft Clarity (heatmaps + session recordings) is analytics: loads only with analytics consent.
  if (c.clarity_id && /^[a-z0-9]{4,20}$/.test(c.clarity_id)) {
    if (permission("analytics")) {
      if (!installed.has("clarity_id")) {
        installed.add("clarity_id");
        win.clarity = win.clarity || function () { (win.clarity.q = win.clarity.q || []).push(arguments); };
        loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(c.clarity_id)}`);
      }
      win.clarity?.("consent");
    } else if (installed.has("clarity_id")) win.clarity?.("consent", false);
  }
  if (c.tiktok_pixel_id && permission("advertising") && !installed.has("tiktok_pixel_id")) { installed.add("tiktok_pixel_id");
    // TikTok's official loader: methods queue until events.js arrives, then replay in order.
    const t: any = (win.ttq = win.ttq || []); win.TiktokAnalyticsObject = "ttq";
    t.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
    t.setAndDefer = (o: any, m: string) => { o[m] = (...a: any[]) => o.push([m, ...a]); };
    for (const m of t.methods) t.setAndDefer(t, m);
    t.instance = (id: string) => { const e = t._i[id] || []; for (const m of t.methods) t.setAndDefer(e, m); return e; };
    t.load = (id: string) => {
      const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
      t._i = t._i || {}; t._i[id] = []; t._i[id]._u = src; t._t = t._t || {}; t._t[id] = +new Date(); t._o = t._o || {}; t._o[id] = {};
      loadScript(`${src}?sdkid=${encodeURIComponent(id)}&lib=ttq`);
    };
    t.load(c.tiktok_pixel_id);
  }
}

/** Mirror a browser funnel event to the server (Meta Conversions API) with the same event id. */
function relay(name: TrackEvent, params: Record<string, unknown>, eventId: string) {
  if (!metaServerRelay || !isRelayedEvent(name)) return;
  const ids = Array.isArray(params["content_ids"]) ? (params["content_ids"] as unknown[]).map(String) : undefined;
  const value = typeof params["value"] === "number" && Number.isFinite(params["value"]) ? (params["value"] as number) : undefined;
  const ck = (k: string) => document.cookie.split("; ").find((c) => c.startsWith(`${k}=`))?.slice(k.length + 1)?.slice(0, 200);
  void relayTrackingEvent({ data: { name, eventId, url: window.location.href.split("#")[0]!.slice(0, 500), fbp: ck("_fbp"), fbc: ck("_fbc"), ud: relayUserData(), params: {
    value, currency: typeof params["currency"] === "string" ? (params["currency"] as string) : undefined,
    content_ids: ids, content_name: typeof params["content_name"] === "string" ? (params["content_name"] as string).slice(0, 200) : undefined,
  } } }).catch(() => undefined);
}

/** Fire a browser event on all loaded pixels. Pass eventId to dedupe with server events. */
export function track(name: TrackEvent, params: Record<string, unknown> = {}, eventId?: string) {
  if (typeof window === "undefined") return;
  // Events fired before settings/region/account are known (e.g. ViewContent on a landing page) wait briefly instead of being lost.
  if (!decided) { if (pending.length < 20) pending.push(() => track(name, params, eventId)); return; }
  if (!loaded || !trackingEnabled || staffBlocked) return;
  const win = w();
  const id = eventId ?? `${name.toLowerCase()}-${crypto.randomUUID()}`;
  if (permission("analytics")) win.gtag?.("event", GA4_EVENT[name], params);
  if (permission("advertising") && name === "Purchase" && adsSendTo) win.gtag?.("event", "conversion", { send_to: adsSendTo, value: params["value"], currency: params["currency"], transaction_id: params["transaction_id"] ?? id });
  if (permission("analytics") && permission("advertising")) win.dataLayer?.push({ event: GA4_EVENT[name], event_id: id, ...params });
  if (!permission("advertising")) return;
  if (name === "PageView") { win.fbq?.("track", "PageView", {}, { eventID: id }); win.ttq?.page(); relay(name, params, id); return; }
  win.fbq?.("track", name, params, { eventID: id });
  win.ttq?.track(TIKTOK_EVENT[name], params, { event_id: id });
  relay(name, params, id);
}

/** Custom event (no provider standard), e.g. VideoPlay for lesson/preview plays. */
export function trackCustom(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  if (!decided) { if (pending.length < 20) pending.push(() => trackCustom(name, params)); return; }
  if (!loaded || !trackingEnabled || staffBlocked) return;
  const win = w();
  if (permission("analytics")) win.gtag?.("event", name.toLowerCase(), params);
  if (permission("analytics") && permission("advertising")) win.dataLayer?.push({ event: name.toLowerCase(), ...params });
  if (permission("advertising")) { win.fbq?.("trackCustom", name, params); win.ttq?.track(name, params); }
}

export function trackSupportContact(action: 'whatsapp_click' | 'chat_started', eventId: string, delivery: 'direct' | 'gtm') {
  if (!trackingEnabled || !loaded) return;
  const win = w();
  if (permission('analytics')) {
    if (delivery === 'direct') win.gtag?.('event', action, { event_id: eventId });
    else if (permission('advertising')) win.dataLayer?.push({ event: action, event_id: eventId });
  }
  if (permission('advertising')) win.fbq?.('track', 'Contact', {}, { eventID: eventId });
}

export function TrackingManager() {
  const { data: c } = useQuery(cq.tracking());
  const { session, ready } = useSession();
  // Signed-in visitors: learn their access type once so staff accounts never emit events.
  // Shares the same cached access record as sign-in and page guards (no extra server call).
  const accessQ = useQuery({ ...myAccessQuery(), enabled: ready && !!session, retry: false });
  const loc = useLocation();
  const adminArea = loc.pathname.startsWith("/admin");
  const blocked = adminArea || !ready || (!!session && (accessQ.isPending || staffTrackingBlocked(accessQ.data?.accessType)));
  const [revision, setRevision] = useState(0);
  const [region, setRegion] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = useServerFn(savePrivacyChoice);
  useEffect(() => {
    // Prefer the edge-detected country; fall back to the trace endpoint (dev/preview).
    void visitRegion().then((r) => { setVisitRegion(r); setRegion(r); }).catch(() => void resolveVisitRegion().then(setRegion));
    const sync = () => { setRevision(v => v + 1); };
    const edit = () => { const choice = privacyChoice(); setAnalytics(choice?.analytics ?? false); setAdvertising(choice?.advertising ?? false); setEditing(true); };
    window.addEventListener('storage', sync); window.addEventListener('hatmee-privacy-change', sync); window.addEventListener('hatmee-privacy-open', edit);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('hatmee-privacy-change', sync); window.removeEventListener('hatmee-privacy-open', edit); };
  }, []);
  useEffect(() => {
    trackingEnabled = !!c?.enabled;
    staffBlocked = blocked;
    metaServerRelay = !!c?.meta_pixel_id;
    visitorCountry = region;
    const win = w();
    // Staff/admin context: silence any already-loaded pixel (stops automatic button events too).
    if (blocked) { win.fbq?.('consent', 'revoke'); win.gtag?.('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied' }); return; }
    if (!c || !region) return;
    win.gtag?.('consent', 'update', { analytics_storage: permission('analytics') ? 'granted' : 'denied', ad_storage: permission('advertising') ? 'granted' : 'denied', ad_user_data: 'denied', ad_personalization: permission('advertising') ? 'granted' : 'denied' });
    win.fbq?.('consent', c.enabled && permission('advertising') ? 'grant' : 'revoke');
    if (c.enabled) boot(c);
  }, [c, region, revision, blocked]);
  useEffect(() => {
    const u = session?.user;
    if (u && !blocked) void identifyVisitor({ userId: u.id, email: u.email, phone: u.phone, name: (u.user_metadata as { full_name?: string } | undefined)?.full_name });
  }, [session?.user?.id, blocked, c?.meta_pixel_id, region]);
  const accessKnown = ready && (!session || !accessQ.isPending);
  useEffect(() => {
    if (!c || !region || !accessKnown) return;
    decided = true;
    // Flush after the boot effect above has applied settings; blocked/disabled visitors simply drop them.
    for (const fire of pending.splice(0)) fire();
  }, [c, region, accessKnown, blocked]);
  useEffect(() => { if (c?.enabled && region && !blocked) track('PageView', { page_path: loc.pathname }); }, [c?.enabled, region, loc.pathname, blocked, revision]);
  const decide = async (a: boolean, d: boolean) => {
    setBusy(true); setError('');
    try {
      const saved = await save({ data: { analytics: a, advertising: d } });
      localStorage.setItem(PRIVACY_KEY, JSON.stringify({ ...saved, region: region ?? 'XX' }));
      localStorage.setItem(KEY, a && d ? 'granted' : 'denied');
      window.dispatchEvent(new Event('hatmee-privacy-change')); setEditing(false);
    } catch { setError('Preferences could not be saved. Optional tracking remains unchanged.'); }
    finally { setBusy(false); }
  };
  const choice = typeof window !== 'undefined' ? privacyChoice() : undefined;
  const needsChoice = !!region && requiresConsent(region) && (!choice || choice.version !== NOTICE_VERSION);
  if (!editing && (!c?.enabled || !needsChoice)) return null;
  return <section role="dialog" aria-label="Cookie preferences" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[85dvh] max-w-xl overflow-y-auto rounded-lg border border-border bg-card p-4 shadow-lg">
    <h2 className="font-semibold">Your privacy choices</h2><p className="mt-2 text-xs text-muted-foreground">{CONSENT_NOTICE}</p>
    <a href="/privacy" className="mt-2 inline-block text-sm text-primary underline">Privacy policy</a>
    <div className="mt-3 flex flex-wrap gap-5"><div className="flex items-center gap-2"><Switch id="privacy-analytics" checked={analytics} onCheckedChange={setAnalytics} /><Label htmlFor="privacy-analytics">Analytics</Label></div><div className="flex items-center gap-2"><Switch id="privacy-ads" checked={advertising} onCheckedChange={setAdvertising} /><Label htmlFor="privacy-ads">Advertising</Label></div></div>
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-2"><Button disabled={busy} variant="outline" size="sm" onClick={() => void decide(false, false)}>Reject all</Button><Button disabled={busy} variant="outline" size="sm" onClick={() => void decide(analytics, advertising)}>Save choices</Button><Button disabled={busy} size="sm" onClick={() => void decide(true, true)}>Accept all</Button>{editing && <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>}</div>
  </section>;
}

export function resetConsent() { window.dispatchEvent(new Event('hatmee-privacy-open')); }
export function CookieControls() {
  return <section className="mt-8 border-t border-border pt-6"><h2 className="text-xl font-semibold">Cookie preferences</h2><p className="mt-3 text-sm text-muted-foreground">Essential storage stays active. Analytics and advertising choices can be changed or withdrawn separately.</p><Button className="mt-4" onClick={resetConsent}>Cookie settings</Button></section>;
}

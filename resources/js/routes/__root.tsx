import { QueryClient, QueryClientProvider, useSuspenseQuery } from "@tanstack/react-query";
import { appSettingsQuery } from "@/lib/app-settings.functions";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";

// Not needed for first paint: load after the page shell so they stay out of the entry bundle.
const Toaster = lazy(() => import("@/components/ui/sonner").then((m) => ({ default: m.Toaster })));
const ImpersonationBanner = lazy(() => import("@/components/site/ImpersonationBanner").then((m) => ({ default: m.ImpersonationBanner })));
const TrackingManager = lazy(() => import("@/components/site/Tracking").then((m) => ({ default: m.TrackingManager })));

import { diagnostic } from "../lib/error-diagnostics";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase, revalidateSession } from "@/integrations/supabase/client";
import { pq } from "@/lib/public.functions";
import { siteSettingsQuery } from "@/lib/site.functions";
import { parseThemeSettings } from "@/lib/theme-rules";
import { appRedirectFor, applyAppTheme, isApp } from "@/lib/app-mode";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Error 404</p>
        <h1 className="mt-2 text-5xl font-bold text-foreground">Page not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(diagnostic(error, "tanstack_root_error_component"));
  // A page opened before the latest release can't find its new code: reload once instead of showing an error.
  if (typeof window !== "undefined" && /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(String((error as { message?: string } | undefined)?.message))) {
    try { const k = "hatmee-chunk-reload"; if (Date.now() - Number(sessionStorage.getItem(k) || 0) > 30_000) { sessionStorage.setItem(k, String(Date.now())); window.location.reload(); } } catch { /* ignore */ }
  }
  const router = useRouter();
  useEffect(() => { try { const r = new URLSearchParams(window.location.search).get("ref"); if (r && /^[A-Za-z0-9]{4,12}$/.test(r)) localStorage.setItem("hatmee_ref", r.toUpperCase()); } catch { /* ignore */ } }, []);
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try again or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

function verificationMeta(a?: { seo?: { google_verification?: string; bing_verification?: string } }) {
  const out: { name: string; content: string }[] = [];
  if (a?.seo?.google_verification) out.push({ name: "google-site-verification", content: a.seo.google_verification });
  if (a?.seo?.bing_verification) out.push({ name: "msvalidate.01", content: a.seo.bing_verification });
  return out;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#F26B1D" },
      ...verificationMeta((loaderData as unknown[] | undefined)?.[3] as { seo?: { google_verification?: string; bing_verification?: string } } | undefined),
    ],
    links: [
      { rel: "icon", href: (loaderData as { favicon_url?: string | null }[] | undefined)?.[0]?.favicon_url || "/favicon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  loader: ({ context, location }) =>
    Promise.all([
      context.queryClient.ensureQueryData(siteSettingsQuery()),
      context.queryClient.ensureQueryData(pq.nav()),
      context.queryClient.ensureQueryData(pq.footer()),
      context.queryClient.ensureQueryData(appSettingsQuery()).catch(() => undefined),
      // Start home reads alongside the shared shell, not after it finishes.
      location.pathname === "/" ? context.queryClient.ensureQueryData(pq.homePayload()) : Promise.resolve(undefined),
    ]).then((rows) => rows.slice(0, 4)),
  staleTime: 60_000,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    // Supabase re-emits SIGNED_IN on tab focus/session recovery for the same user;
    // only refresh when the signed-in person actually changes (or their profile updates).
    let lastUserId: string | null | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user?.id ?? null;
      if (event === "INITIAL_SESSION") { lastUserId = userId; return; }
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event !== "USER_UPDATED" && userId === lastUserId) return;
      lastUserId = userId;
      void router.invalidate();
      // Public content (site settings, nav, courses) is identical for everyone — keep it.
      if (event !== "SIGNED_OUT") {
        void queryClient.invalidateQueries({
          predicate: (q) => {
            const k = q.queryKey[0];
            if (k === "public" || k === "site-settings") return false;
            // The sign-in form already stored this person's verified access; don't re-check it.
            const access = q.queryKey[1] === "access" ? (q.state.data as { profile?: { id?: string } } | undefined) : undefined;
            return !(k === "me" && access?.profile?.id === userId);
          },
        });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <HeadContent />
      <ThemePreferences />
      <AppMode />
      <ServerHeadCleanup />
      <NavProgress />
      <SessionWatcher />
      <Outlet />
      <Suspense fallback={null}>
        <Toaster theme="dark" position="top-center" />
        {!isApp && <TrackingManager />}
        {typeof window !== "undefined" && (window as unknown as { __IMP__?: string }).__IMP__ ? <ImpersonationBanner /> : null}
      </Suspense>
    </QueryClientProvider>
  );
}

/** Inside the Android app, keep students on the app's own screens and apply its light/dark choice. */
function AppMode() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  useEffect(() => {
    if (!isApp) return;
    const to = appRedirectFor(path);
    if (to) return void router.navigate({ to, replace: true });
    applyAppTheme(path);
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyAppTheme(path);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [path, router]);
  return null;
}

function ThemePreferences() {
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  const theme = parseThemeSettings(settings.theme_settings);
  useEffect(() => {
    document.documentElement.dataset["glow"] = String(theme.glow);
    document.documentElement.dataset["density"] = theme.density;
  }, [theme.glow, theme.density]);
  const favicon = settings.favicon_url || "/favicon.png";
  useEffect(() => {
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((l) => { l.href = favicon; l.removeAttribute("type"); });
  }, [favicon]);
  const touchIcon = settings.favicon_url || "/icons/apple-touch-icon.png";
  useEffect(() => {
    document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]').forEach((l) => { l.href = touchIcon; });
  }, [touchIcon]);
  return null;
}

/** The HTML arrives with crawler tags marked data-ssr; drop each one as soon as the page renders its own. */
function ServerHeadCleanup() {
  useEffect(() => {
    const key = (e: Element) => e.tagName === "TITLE" ? "title" : e.tagName === "SCRIPT" ? "ld" : e.tagName === "LINK" ? `link:${e.getAttribute("rel")}` : `meta:${e.getAttribute("name") ?? e.getAttribute("property")}`;
    const clean = () => {
      const ssr = document.head.querySelectorAll("[data-ssr]");
      if (!ssr.length) return;
      const own = new Set(Array.from(document.querySelectorAll('title, meta, link[rel="canonical"], script[type="application/ld+json"]')).filter((e) => !e.hasAttribute("data-ssr") && !e.closest("svg")).map(key));
      ssr.forEach((e) => { if (own.has(key(e))) e.remove(); });
    };
    clean();
    const o = new MutationObserver(clean);
    o.observe(document.head, { childList: true });
    return () => o.disconnect();
  }, []);
  return null;
}

/**
 * Keeps the login alive while a page stays open, and notices when it has expired (long idle, phone asleep).
 * Instead of a broken page, the person is sent to sign in again and brought back to where they were.
 */
function SessionWatcher() {
  const router = useRouter();
  const protectedPage = useRouterState({ select: (s) => s.matches.some((m) => m.routeId.startsWith("/_authenticated")) });
  const away = useRef(0);
  useEffect(() => {
    if (!protectedPage) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        if (await revalidateSession()) return;
        const here = window.location.pathname + window.location.search;
        toast.error("আপনার সেশন শেষ হয়ে গেছে। আবার সাইন ইন করুন।");
        void router.navigate({ to: here.startsWith("/admin") ? "/admin-login" : "/login", search: { redirect: here } as never, replace: true });
      } catch { /* offline: try again next time */ } finally { busy = false; }
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") { away.current = Date.now(); return; }
      if (away.current && Date.now() - away.current > 3 * 60_000) void check();
      away.current = 0;
    };
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void check(); }, 8 * 60_000);
    window.addEventListener("hm:unauthorized", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); window.removeEventListener("hm:unauthorized", check); document.removeEventListener("visibilitychange", onVisible); };
  }, [protectedPage, router]);
  return null;
}

/** Thin orange bar at the top while a page is loading, so visitors see progress. */
function NavProgress() {
  const loading = useRouterState({ select: (s) => s.status === "pending" || s.isLoading });
  return (
    <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 origin-left bg-primary transition-all duration-300 ${loading ? "scale-x-75 opacity-100" : "scale-x-100 opacity-0"}`} />
  );
}

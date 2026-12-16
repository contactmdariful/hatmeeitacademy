/** The Android app is this site in a WebView whose user agent ends in "HatmeeApp/<version>". */
export const isApp = typeof navigator !== "undefined" && /HatmeeApp\//.test(navigator.userAgent);

export type AppTheme = "system" | "light" | "dark";
const KEY = "hatmee_app_theme";

export function getAppTheme(): AppTheme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark") return v;
  } catch { /* storage blocked */ }
  return "system";
}

// The lesson page stays dark whatever the choice: video is easier to watch that way.
export function applyAppTheme(path = window.location.pathname) {
  if (!isApp) return;
  const t = getAppTheme();
  const light = !path.startsWith("/learn/") && (t === "light" || (t === "system" && window.matchMedia("(prefers-color-scheme: light)").matches));
  document.documentElement.classList.add("app-mode");
  document.documentElement.classList.toggle("app-light", light);
  (window as { HatmeeNative?: { setLight(v: boolean): void } }).HatmeeNative?.setLight(light);
}

export function setAppTheme(t: AppTheme) {
  try { localStorage.setItem(KEY, t); } catch { /* storage blocked */ }
  applyAppTheme();
}

const ALLOWED = [/^\/app(\/|$)/, /^\/learn\//, /^\/certificates\//, /^\/forgot-password$/, /^\/reset-password$/, /^\/(privacy|terms)$/];

/** Where the app should go instead of `path`; null when the page belongs in the app. */
export function appRedirectFor(path: string): { to: "/app" | "/app/login"; mode?: "register" } | null {
  if (ALLOWED.some((r) => r.test(path))) return null;
  if (path === "/register") return { to: "/app/login", mode: "register" };
  if (path === "/login") return { to: "/app/login" };
  return { to: "/app" };
}

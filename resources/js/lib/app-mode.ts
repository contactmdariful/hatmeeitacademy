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

const ALLOWED = [/^\/app(\/|$)/, /^\/learn\//];

/** Where the app should go instead of `path`; null when the page is one of the app's own screens. */
export function appRedirectFor(path: string): "/app" | "/app/login" | "/app/forgot" | null {
  if (ALLOWED.some((r) => r.test(path))) return null;
  if (path === "/login") return "/app/login";
  if (path === "/forgot-password") return "/app/forgot";
  return "/app";
}

type Native = { setLight(v: boolean): void; open?(url: string): void };

/** Opens a link outside the app (Zoom/Meet, certificate, privacy policy). */
export function openExternal(url: string) {
  const n = (window as { HatmeeNative?: Native }).HatmeeNative;
  if (n?.open) n.open(new URL(url, window.location.origin).href);
  else window.open(url, "_blank", "noopener");
}

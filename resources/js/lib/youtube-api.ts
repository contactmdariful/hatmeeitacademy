/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void }
}

/** Resolves once the page has finished loading and the browser is idle, so heavy third-party code never competes with first paint. */
export function afterLoadIdle(extraMs = 1200): Promise<void> {
  return new Promise((resolve) => {
    const go = () => window.setTimeout(() => {
      const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => void) | undefined;
      if (ric) ric(() => resolve(), { timeout: 2500 }); else resolve();
    }, extraMs);
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
  });
}

let ytLoading: Promise<any> | null = null;

/** Loads the YouTube IFrame API once and shares it between every player on the page. */
export function loadYouTube(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  ytLoading ??= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => { ytLoading = null; reject(new Error("YouTube could not load")); };
    document.head.appendChild(s);
  });
  return ytLoading;
}

/** The video id from an embed URL such as https://www.youtube-nocookie.com/embed/ID?start=5. */
export function youtubeIdFromEmbed(src: string): { id: string; start: number } | null {
  try {
    const u = new URL(src);
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) return null;
    const id = u.pathname.match(/^\/embed\/([\w-]{1,20})/)?.[1];
    if (!id) return null;
    const start = Number.parseInt(u.searchParams.get("start") ?? "", 10);
    return { id, start: start > 0 ? start : 0 };
  } catch { return null; }
}

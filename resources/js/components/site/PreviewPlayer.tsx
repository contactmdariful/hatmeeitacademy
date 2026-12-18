import { useEffect, useRef, useState } from "react";
import { Loader2, Play, VolumeX } from "lucide-react";
import { loadYouTube } from "@/lib/youtube-api";
import { trackCustom } from "@/components/site/Tracking";

/* eslint-disable @typescript-eslint/no-explicit-any */
// YouTube sizes the stream by the player's size, so it is laid out at a fixed HD size and scaled to fit.
// Phones get 720p: it looks the same on a small screen and plays smoothly inside Facebook/Instagram browsers.
const dims = () => (typeof window !== "undefined" && window.innerWidth < 768 ? { w: 1280, h: 720 } : { w: 1920, h: 1080 });
type State = "unstarted" | "playing" | "paused" | "buffering";

/**
 * Hatmee's clean preview player for the public course page. It starts by itself as soon as the page
 * opens (with sound if the browser allows it, otherwise muted — the first tap turns sound on) and loops.
 * No controls bar. YouTube's own title bar, logo and suggestions are never shown: the poster covers the
 * video until frames play and whenever it is paused, a dark fade hides the title strip, and a click
 * shield keeps the iframe untouchable. Tap the video to pause / play.
 */
export function PreviewPlayer({ videoId, start = 0, title, cover }: { videoId: string; start?: number; title: string; cover: string | null }) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const userPaused = useRef(false);
  const userMuted = useRef(false);
  const tracked = useRef(false);
  const milestones = useRef(new Set<number>());
  const [{ w: RENDER_W, h: RENDER_H }] = useState(dims);
  const [scale, setScale] = useState(0);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State>("unstarted");
  const [shown, setShown] = useState(false); // real frames are playing
  const [mask, setMask] = useState(false); // dark fade over the strip where YouTube draws its title
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false); // the browser refused to autoplay

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setScale(e.contentRect.width / RENDER_W); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [RENDER_W]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const YT = await loadYouTube();
        if (cancelled || !host.current) return;
        player.current = new YT.Player(host.current, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%", height: "100%",
          playerVars: { autoplay: 1, mute: 0, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, playsinline: 1, fs: 0, cc_load_policy: 0, start, origin: window.location.origin, enablejsapi: 1 },
          events: {
            onReady: (e: any) => {
              if (cancelled) return;
              setReady(true);
              // Try with sound first. If the browser refuses, fall back to muted autoplay.
              e.target.unMute?.(); e.target.playVideo();
              window.setTimeout(() => {
                const q = player.current;
                if (cancelled || !q || [1, 3].includes(q.getPlayerState?.())) return;
                q.mute(); setMuted(true); q.playVideo();
              }, 1500);
            },
            onStateChange: (e: any) => {
              const s = e.data; // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              if (s === 0) { player.current?.seekTo?.(start, true); player.current?.playVideo?.(); return; } // loop
              setState(s === 1 ? "playing" : s === 2 ? "paused" : s === 3 ? "buffering" : "unstarted");
              if (s === 1) {
                setBlocked(false);
                if (!tracked.current) { tracked.current = true; trackCustom("VideoPlay", { content_name: title, source: "course_preview" }); }
              }
            },
            onError: () => setFailed(true),
          },
        });
      } catch { setFailed(true); }
    })();
    return () => { cancelled = true; try { player.current?.destroy?.(); } catch { /* gone */ } player.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Watch milestones (25/50/75 %) while the video plays, once per page view.
  useEffect(() => {
    if (state !== "playing") return;
    const iv = window.setInterval(() => {
      const q = player.current; const d = q?.getDuration?.() || 0;
      if (!d) return;
      const pct = ((q.getCurrentTime?.() || 0) / d) * 100;
      for (const m of [25, 50, 75]) if (pct >= m && !milestones.current.has(m)) { milestones.current.add(m); trackCustom("VideoProgress", { content_name: title, source: "course_preview", percent: m }); }
    }, 1000);
    return () => window.clearInterval(iv);
  }, [state, title]);

  // Some browsers refuse to autoplay: show a clear play button instead of a dead picture.
  useEffect(() => {
    if (!ready || state !== "unstarted") return;
    const x = window.setTimeout(() => setBlocked(true), 4000);
    return () => window.clearTimeout(x);
  }, [ready, state]);

  // The picture shows the moment real frames play. YouTube draws its title bar over the top of the video for the
  // first seconds of every start/resume, so a dark fade sits over just that strip, then melts away.
  useEffect(() => {
    if (state === "playing") {
      const a = window.setTimeout(() => setShown(true), 250);
      setMask(true);
      const b = window.setTimeout(() => setMask(false), 5000);
      return () => { window.clearTimeout(a); window.clearTimeout(b); };
    }
    if (state === "paused") setShown(false);
  }, [state]);

  // Save data: pause while scrolled out of view, carry on when it is back (unless the visitor paused it).
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      const p = player.current;
      if (!p || !e || userPaused.current) return;
      if (e.isIntersecting) p.playVideo?.(); else p.pauseVideo?.();
    }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // If autoplay had to start muted, the first tap/key anywhere on the page turns the sound on.
  useEffect(() => {
    if (!muted || userMuted.current) return;
    const on = () => {
      const q = player.current;
      if (!q || userMuted.current) return;
      q.unMute?.(); q.setVolume?.(100); setMuted(false);
    };
    const evs = ["pointerdown", "touchend", "keydown"] as const;
    evs.forEach((e) => window.addEventListener(e, on, { once: true, passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, on));
  }, [muted]);

  const playing = state === "playing" || state === "buffering";
  const toggle = () => {
    const q = player.current; if (!q) return;
    if (playing) { userPaused.current = true; q.pauseVideo(); } else { userPaused.current = false; q.playVideo(); }
  };
  const unmute = () => { const q = player.current; if (!q) return; q.unMute(); q.setVolume?.(100); setMuted(false); };
  const poster = !shown || failed;

  return (
    <div ref={wrap} onContextMenu={(e) => e.preventDefault()} aria-label={`Video: ${title}`} className="relative aspect-video select-none overflow-hidden bg-black">
      <div ref={stage} className="relative h-full w-full overflow-hidden">
        <div data-testid="preview-stage" className="pointer-events-none absolute left-0 top-0 origin-top-left [&>iframe]:h-full [&>iframe]:w-full" style={{ width: RENDER_W, height: RENDER_H, transform: `scale(${scale})` }}><div ref={host} /></div>

        {/* Poster: stands in for the video until real frames play, and whenever it is paused. */}
        <div data-testid="preview-poster" className={`pointer-events-none absolute inset-0 z-[5] bg-black transition-opacity duration-500 ${poster ? "opacity-100" : "opacity-0"}`}>
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
        </div>

        <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 z-[6] h-[22%] bg-gradient-to-b from-black from-55% to-transparent transition-opacity duration-700 ${mask && shown ? "opacity-100" : "opacity-0"}`} />

        {/* Click shield: nothing on YouTube's own iframe can be reached. */}
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="absolute inset-0 z-10 cursor-pointer bg-transparent" />

        {(!ready || (state === "unstarted" && !blocked)) && !failed && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"><Loader2 className="h-9 w-9 animate-spin text-white/90" /></div>}
        {((blocked && state === "unstarted") || state === "paused") && !failed && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow"><Play className="ml-1 h-8 w-8 fill-current" /></span>
          </div>
        )}
        {failed && <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4 text-center text-sm text-white">This video could not be played right now. Please try again later.</div>}

        {muted && playing && !failed && (
          <button type="button" onClick={unmute} className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"><VolumeX className="h-4 w-4" />Tap to unmute</button>
        )}
      </div>
    </div>
  );
}

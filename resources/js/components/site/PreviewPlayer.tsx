import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { loadYouTube } from "@/lib/youtube-api";
import { fmtTime } from "@/lib/study.functions";
import { trackCustom } from "@/components/site/Tracking";

/* eslint-disable @typescript-eslint/no-explicit-any */
// YouTube sizes the stream by the player's size, so it is laid out at 1080p and scaled down to fit.
const RENDER_W = 1920, RENDER_H = 1080;
type State = "unstarted" | "playing" | "paused" | "buffering" | "ended";

/**
 * Hatmee's clean preview player for the public course page: starts by itself, muted, as soon as the
 * page opens. YouTube's own title bar, logo, "More videos" and suggestions are never shown — the
 * poster covers the video until it is really playing, and a click shield sits on top of it.
 */
export function PreviewPlayer({ videoId, start = 0, title, cover }: { videoId: string; start?: number; title: string; cover: string | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const userPaused = useRef(false);
  const tracked = useRef(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State>("unstarted");
  const [shown, setShown] = useState(false); // video has been playing long enough that YouTube's title bar is gone
  const [muted, setMuted] = useState(false);
  const userMuted = useRef(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [scale, setScale] = useState(0);
  const [fs, setFs] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false); // the browser refused to autoplay

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setScale(e.contentRect.width / RENDER_W); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
              setReady(true); setDur(e.target.getDuration() || 0);
              // Try with sound first. If the browser refuses, fall back to muted autoplay.
              e.target.unMute?.(); e.target.playVideo();
              window.setTimeout(() => {
                const q = player.current;
                if (cancelled || !q || q.getPlayerState?.() === 1) return;
                q.mute(); setMuted(true); q.playVideo();
              }, 1500);
            },
            onStateChange: (e: any) => {
              const s = e.data; // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              setState(s === 1 ? "playing" : s === 2 ? "paused" : s === 3 ? "buffering" : s === 0 ? "ended" : "unstarted");
              if (s === 1) {
                setBlocked(false); setDur(player.current?.getDuration?.() || 0);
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

  // Some browsers refuse to autoplay: after a moment show a clear play button instead of a dead picture.
  useEffect(() => {
    if (!ready || state !== "unstarted") return;
    const x = window.setTimeout(() => setBlocked(true), 2500);
    return () => window.clearTimeout(x);
  }, [ready, state]);

  // Hold the poster over the video for a moment after it starts, so YouTube's title bar never flashes.
  useEffect(() => {
    if (state !== "playing") return;
    const x = window.setTimeout(() => setShown(true), 900);
    return () => window.clearTimeout(x);
  }, [state]);
  useEffect(() => { if (state === "paused" || state === "ended") setShown(false); }, [state]);

  useEffect(() => {
    if (!ready) return;
    const iv = window.setInterval(() => { const p = player.current; if (p?.getCurrentTime) setT(p.getCurrentTime() || 0); }, 500);
    return () => window.clearInterval(iv);
  }, [ready]);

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

  useEffect(() => {
    const h = () => setFs(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  // Controls fade out a few seconds after the video starts, so the picture is clean.
  useEffect(() => {
    if (state !== "playing") return;
    const x = window.setTimeout(() => setShowUi(false), 3500);
    return () => window.clearTimeout(x);
  }, [state]);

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

  const p = player.current;
  const playing = state === "playing" || state === "buffering";
  const toggle = useCallback(() => {
    const q = player.current; if (!q) return;
    if (state === "ended") { q.seekTo(0, true); q.playVideo(); userPaused.current = false; }
    else if (playing) { userPaused.current = true; q.pauseVideo(); }
    else { userPaused.current = false; q.playVideo(); }
  }, [state, playing]);
  const toggleMute = () => { if (!p) return; if (muted) { p.unMute(); p.setVolume?.(100); setMuted(false); userMuted.current = false; } else { p.mute(); setMuted(true); userMuted.current = true; } };
  const seek = (x: number) => { p?.seekTo?.(x, true); setT(x); };
  const toggleFs = async () => {
    const el = wrap.current as any;
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (pseudoFs) return setPseudoFs(false);
    if (el?.requestFullscreen) { try { await el.requestFullscreen(); return; } catch { /* fall through */ } }
    setPseudoFs(true);
  };
  const poke = () => { setShowUi(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setShowUi(false), 2500); };
  const uiVisible = showUi || !playing;
  const poster = !shown || failed;

  return (
    <div ref={wrap} onMouseMove={poke} onTouchStart={poke} onContextMenu={(e) => e.preventDefault()} aria-label={`Video: ${title}`}
      className={`relative select-none overflow-hidden bg-black ${pseudoFs ? "fixed inset-0 z-[100] flex items-center" : "aspect-video"} ${fs ? "flex items-center" : ""}`}>
      <div ref={stage} className={`relative w-full overflow-hidden ${pseudoFs || fs ? "aspect-video max-h-full" : "h-full"}`}>
        <div data-testid="preview-stage" className="pointer-events-none absolute left-0 top-0 origin-top-left [&>iframe]:h-full [&>iframe]:w-full" style={{ width: RENDER_W, height: RENDER_H, transform: `scale(${scale})` }}><div ref={host} /></div>

        {/* Poster: stands in for the video until it is really playing (and whenever it is paused or over). */}
        <div data-testid="preview-poster" className={`pointer-events-none absolute inset-0 z-[5] bg-black transition-opacity duration-500 ${poster ? "opacity-100" : "opacity-0"}`}>
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
        </div>

        {/* Click shield: nothing on YouTube's own iframe can be reached. */}
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => { toggle(); poke(); }} onDoubleClick={toggleFs} className="absolute inset-0 z-10 cursor-pointer bg-transparent" />

        {(!ready || state === "buffering" || (state === "unstarted" && !blocked)) && !failed && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"><Loader2 className="h-9 w-9 animate-spin text-white/90" /></div>}
        {((blocked && state === "unstarted") || state === "paused") && !failed && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow"><Play className="ml-1 h-8 w-8 fill-current" /></span>
          </div>
        )}
        {state === "ended" && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow"><RotateCcw className="h-4 w-4" />Watch again</span>
          </div>
        )}
        {failed && <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4 text-center text-sm text-white">This video could not be played right now. Please try again later.</div>}

        {muted && playing && !failed && (
          <button type="button" onClick={toggleMute} className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"><VolumeX className="h-4 w-4" />Tap to unmute</button>
        )}

        <div className={`absolute inset-x-2 bottom-2 z-20 rounded-xl bg-black/65 px-2.5 py-1.5 text-white backdrop-blur-sm transition-opacity duration-300 ${uiVisible && !failed ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          <PreviewSeek t={t} dur={dur} onSeek={seek} />
          <div className="mt-1 flex items-center gap-1 sm:gap-2">
            <Btn label={playing ? "Pause" : "Play"} onClick={toggle}>{playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}</Btn>
            <Btn label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</Btn>
            <span className="text-xs tabular-nums text-white/90">{fmtTime(t)} / {fmtTime(dur)}</span>
            <span className="flex-1" />
            <Btn label={fs || pseudoFs ? "Exit full screen" : "Full screen"} onClick={toggleFs}>{fs || pseudoFs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

function Btn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={label} aria-label={label} onClick={onClick} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{children}</button>;
}

function PreviewSeek({ t, dur, onSeek }: { t: number; dur: number; onSeek: (s: number) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const at = (x: number) => { const r = bar.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * dur; };
  const pct = dur ? Math.min(100, (t / dur) * 100) : 0;
  return (
    <div ref={bar} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.floor(dur)} aria-valuenow={Math.floor(t)} tabIndex={-1} className="relative h-4 cursor-pointer touch-none"
      onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); onSeek(at(e.clientX)); }}
      onPointerMove={(e) => { if (e.buttons === 1) onSeek(at(e.clientX)); }}>
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25"><div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
      <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ left: `${pct}%` }} />
    </div>
  );
}

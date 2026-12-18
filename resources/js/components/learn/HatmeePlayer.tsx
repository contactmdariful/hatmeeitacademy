import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { loadYouTube } from "@/lib/youtube-api";
import { trackCustom } from "@/components/site/Tracking";
import { fmtTime, saveWatch, sha256Hex, sq, unscramble } from "@/lib/study.functions";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * YouTube picks the stream quality itself (the IFrame API no longer lets a page force it), and one of
 * its inputs is the size of the player. So the iframe is laid out at 1080p and scaled down to fit.
 */
const RENDER_W = 1920, RENDER_H = 1080;
const QUALITY: Record<string, string> = { tiny: "144p", small: "240p", medium: "360p", large: "480p", hd720: "720p", hd1080: "1080p", hd1440: "1440p", hd2160: "4K", highres: "4K" };

type Props = {
  lessonId: string;
  title: string;
  /** Called when the server marks the lesson complete from watch time (≥90% watched). */
  onAutoComplete?: (r: { lessonId: string; certificateCode: string | null }) => void;
  onEnded?: () => void;
  nextTitle?: string | null;
  /** Lets the notes panel read the current time. */
  timeRef?: React.MutableRefObject<() => number>;
  seekRef?: React.MutableRefObject<(s: number) => void>;
};

/**
 * Hatmee's own lesson player. YouTube lessons play through the YouTube IFrame API with YouTube's
 * controls, title bar, links and end-screen hidden behind our own controls, a moving name/phone
 * watermark, no right-click and no "Watch on YouTube". Bunny/VdoCipher/Vimeo play in their own
 * secure iframes; files in <video>. Progress is saved for resume and auto-completion.
 */
export function HatmeePlayer({ lessonId, title, onAutoComplete, onEnded, nextTitle, timeRef, seekRef }: Props) {
  const pb = useQuery(sq.playback(lessonId));
  const { session } = useSession();
  const d = pb.data;
  if (pb.isLoading) return <Frame><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></Frame>;
  if (pb.isError) return <Frame><Err text={(pb.error as Error).message} retry={() => pb.refetch()} /></Frame>;
  if (!d || d.provider === "none") return null;
  if (d.provider === "unavailable") return <Frame><Err text={d.reason} /></Frame>;
  if (d.provider === "youtube") {
    return <YouTubeCustom key={lessonId} lessonId={lessonId} title={title} ref_={d.ref} start={d.resume || d.start} resumed={d.resume > 0} userId={session?.user.id ?? ""} watermark={d.watermark}
      onAutoComplete={onAutoComplete} onEnded={onEnded} nextTitle={nextTitle} timeRef={timeRef} seekRef={seekRef} />;
  }
  return <Protected watermark={d.watermark}>
    {d.provider === "iframe"
      ? <iframe key={d.src} src={d.src} title={title} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <video key={d.src} src={d.src} controls playsInline preload="metadata" controlsList="nodownload noremoteplayback" disablePictureInPicture onContextMenu={(e) => e.preventDefault()} className="h-full w-full" />}
  </Protected>;
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-black">{children}</div>;
}
function Err({ text, retry }: { text: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-col items-center gap-2 p-6 text-center text-sm text-white/80"><AlertTriangle className="h-6 w-6 text-primary" />{text}{retry && <button type="button" className="font-semibold text-primary underline" onClick={retry}>Try again</button>}</div>;
}

/** Moving watermark + no right-click/drag/select, for any provider. */
function Watermark({ text }: { text: string }) {
  const [pos, setPos] = useState({ x: 8, y: 10 });
  useEffect(() => {
    if (!text) return;
    const t = window.setInterval(() => setPos({ x: 4 + Math.random() * 60, y: 6 + Math.random() * 74 }), 7000);
    return () => window.clearInterval(t);
  }, [text]);
  if (!text) return null;
  return <span aria-hidden className="pointer-events-none absolute z-20 select-none whitespace-nowrap text-[11px] font-semibold tracking-wide text-white/35 transition-all duration-[1500ms] sm:text-xs" style={{ left: `${pos.x}%`, top: `${pos.y}%`, textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>{text}</span>;
}

function Protected({ watermark, children }: { watermark: string; children: React.ReactNode }) {
  return <div className="relative aspect-video select-none overflow-hidden rounded-xl bg-black" onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
    {children}
    <Watermark text={watermark} />
  </div>;
}

function YouTubeCustom({ lessonId, title, ref_, start, resumed, userId, watermark, onAutoComplete, onEnded, nextTitle, timeRef, seekRef }: {
  lessonId: string; title: string; ref_: string; start: number; resumed: boolean; userId: string; watermark: string;
  onAutoComplete?: Props["onAutoComplete"]; onEnded?: () => void; nextTitle?: string | null; timeRef?: Props["timeRef"]; seekRef?: Props["seekRef"];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<"unstarted" | "playing" | "paused" | "buffering" | "ended">("unstarted");
  const [t, setT] = useState(start);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [muted, setMuted] = useState(false);
  const [vol, setVol] = useState(100);
  const [rate, setRate] = useState(1);
  const [fs, setFs] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [notice, setNotice] = useState<string | null>(resumed ? `Resumed at ${fmtTime(start)}` : null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const watched = useRef({ acc: 0, last: start });
  // Last position seen while the player was alive. Saving reads this, because on unmount the player is already gone.
  const last = useRef({ pos: Math.floor(start), dur: 0, started: false });
  const [quality, setQuality] = useState("");
  const [scale, setScale] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setScale(e.contentRect.width / RENDER_W); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const hideTimer = useRef<number | undefined>(undefined);
  const marks = useRef(new Set<number>());

  // Build the player.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [YT, key] = await Promise.all([loadYouTube(), sha256Hex(`${userId}|hatmee`)]);
        if (cancelled || !host.current) return;
        const videoId = unscramble(ref_, userId, key.slice(0, 16));
        player.current = new YT.Player(host.current, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%", height: "100%",
          playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, playsinline: 1, fs: 0, cc_load_policy: 0, start: Math.floor(start), origin: window.location.origin, enablejsapi: 1 },
          events: {
            onReady: (e: any) => { if (cancelled) return; setReady(true); setDur(e.target.getDuration() || 0); e.target.setPlaybackRate(rate); },
            onStateChange: (e: any) => {
              const s = e.data; // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              if (s === 1 && !last.current.started) trackCustom("LessonStart", { content_id: lessonId, content_name: title, source: "lesson" });
              if (s === 1) last.current.started = true;
              if (last.current.started && e.target.getCurrentTime) last.current = { pos: Math.floor(e.target.getCurrentTime() || 0), dur: Math.floor(e.target.getDuration() || 0), started: true };
              setState(s === 1 ? "playing" : s === 2 ? "paused" : s === 3 ? "buffering" : s === 0 ? "ended" : "unstarted");
              if (s === 1) setDur(player.current?.getDuration?.() || 0);
            },
            onPlaybackQualityChange: (e: any) => setQuality(String(e.data || "")),
            onError: () => setErr("This video could not be played. Please try again later."),
          },
        });
      } catch (e) {
        setErr((e as Error).message || "The player could not load.");
      }
    })();
    return () => { cancelled = true; try { player.current?.destroy?.(); } catch { /* gone */ } player.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref_, userId]);

  const flush = useCallback((final = false) => {
    // Nothing to save until the video has actually played: opening a lesson must not reset its position.
    const { pos, dur: d, started } = last.current;
    if (!started || d <= 0) return;
    const delta = Math.floor(watched.current.acc);
    if (!final && delta < 1) return;
    watched.current.acc -= delta;
    void saveWatch({ lessonId, position: pos, duration: d, watchedDelta: Math.min(60, delta) }).then((r) => { if (r.completed) { trackCustom("LessonComplete", { content_id: lessonId, content_name: title, source: "lesson" }); onAutoComplete?.(r.completed); } }).catch(() => undefined);
  }, [lessonId, onAutoComplete]);

  // Clock: time, buffer, honest "watched" seconds (skips don't count), periodic save.
  useEffect(() => {
    if (!ready) return;
    let n = 0;
    const iv = window.setInterval(() => {
      const p = player.current;
      if (!p?.getCurrentTime) return;
      const now = p.getCurrentTime() || 0;
      if (last.current.started) last.current = { pos: Math.floor(now), dur: Math.floor(p.getDuration?.() || 0), started: true };
      setQuality(p.getPlaybackQuality?.() || "");
      setT(now);
      setBuf((p.getVideoLoadedFraction?.() || 0) * (p.getDuration?.() || 0));
      const dd = p.getDuration?.() || 0;
      if (dd > 0 && state === "playing") for (const m of [25, 50, 75, 90]) if ((now / dd) * 100 >= m && !marks.current.has(m)) { marks.current.add(m); trackCustom("VideoProgress", { content_id: lessonId, content_name: title, source: "lesson", percent: m }); }
      const step = now - watched.current.last;
      if (state === "playing" && step > 0 && step <= 3) watched.current.acc += step;
      watched.current.last = now;
      if (state === "playing" && ++n % 15 === 0) flush();
    }, 1000);
    return () => window.clearInterval(iv);
  }, [ready, state, flush]);

  // Save on pause / leaving the page.
  useEffect(() => { if (state === "paused" || state === "ended") flush(true); }, [state, flush]);
  useEffect(() => {
    const h = () => flush(true);
    const hidden = () => { if (document.visibilityState === "hidden") flush(true); };
    window.addEventListener("pagehide", h);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", h); document.removeEventListener("visibilitychange", hidden); h(); };
  }, [flush]);

  // Expose time / seek to notes.
  useEffect(() => {
    if (timeRef) timeRef.current = () => player.current?.getCurrentTime?.() || 0;
    if (seekRef) seekRef.current = (s: number) => { player.current?.seekTo?.(s, true); player.current?.playVideo?.(); };
  }, [timeRef, seekRef, ready]);

  // End screen → auto-advance countdown.
  useEffect(() => {
    if (state !== "ended" || !onEnded || !nextTitle) return setCountdown(null);
    setCountdown(6);
    const iv = window.setInterval(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearInterval(iv);
  }, [state, onEnded, nextTitle]);
  useEffect(() => { if (countdown === 0) { setCountdown(null); onEnded?.(); } }, [countdown, onEnded]);

  useEffect(() => { if (!notice) return; const x = window.setTimeout(() => setNotice(null), 5000); return () => window.clearTimeout(x); }, [notice]);

  // Fullscreen on OUR container so the watermark and controls stay on top (CSS fallback for iPhone).
  useEffect(() => {
    const h = () => setFs(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const toggleFs = async () => {
    const el = wrap.current as any;
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (pseudoFs) return setPseudoFs(false);
    if (el?.requestFullscreen) {
      try { await el.requestFullscreen(); await (screen.orientation as any)?.lock?.("landscape").catch(() => undefined); return; } catch { /* fall through */ }
    }
    setPseudoFs(true);
  };

  const p = player.current;
  const playing = state === "playing" || state === "buffering";
  const toggle = () => { if (!p) return; if (state === "ended") { p.seekTo(0, true); p.playVideo(); } else if (playing) p.pauseVideo(); else p.playVideo(); };
  const seekBy = (s: number) => { if (!p) return; const x = Math.max(0, Math.min((p.getDuration() || 0) - 1, (p.getCurrentTime() || 0) + s)); p.seekTo(x, true); last.current.pos = Math.floor(x); setT(x); };
  const seekTo = (x: number) => { if (!p) return; p.seekTo(x, true); last.current.pos = Math.floor(x); setT(x); };
  const setSpeed = (r: number) => { p?.setPlaybackRate?.(r); setRate(r); };
  const toggleMute = () => { if (!p) return; if (muted) { p.unMute(); setMuted(false); } else { p.mute(); setMuted(true); } };
  const setVolume = (v: number) => { p?.setVolume?.(v); setVol(v); if (v > 0 && muted) { p?.unMute?.(); setMuted(false); } };

  const poke = () => { setShowUi(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setShowUi(false), 2800); };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") { e.preventDefault(); toggle(); }
    else if (k === "arrowright" || k === "l") { e.preventDefault(); seekBy(k === "l" ? 10 : 5); }
    else if (k === "arrowleft" || k === "j") { e.preventDefault(); seekBy(k === "j" ? -10 : -5); }
    else if (k === "f") toggleFs();
    else if (k === "m") toggleMute();
    poke();
  };

  const uiVisible = showUi || !playing;
  return (
    <div ref={wrap} tabIndex={0} onKeyDown={onKey} onMouseMove={poke} onTouchStart={poke} onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
      aria-label={`Video: ${title}`}
      className={`group relative select-none overflow-hidden bg-black outline-none ${pseudoFs ? "fixed inset-0 z-[100] flex items-center" : "aspect-video rounded-xl"} ${fs ? "flex items-center" : ""}`}>
      <div ref={stage} className={`relative w-full overflow-hidden ${pseudoFs || fs ? "aspect-video max-h-full" : "h-full"}`}>
        {/* YouTube iframe sits underneath; nothing on it is clickable. */}
        <div data-testid="yt-stage" className="pointer-events-none absolute left-0 top-0 origin-top-left [&>iframe]:h-full [&>iframe]:w-full" style={{ width: RENDER_W, height: RENDER_H, transform: `scale(${scale})` }}><div ref={host} /></div>
        {/* Click shield: hides YouTube's title, links, logo and pause/end overlays. */}
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} onDoubleClick={toggleFs} className="absolute inset-0 z-10 cursor-pointer bg-transparent" />
        {(state === "unstarted" || state === "paused") && ready && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/55">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow"><Play className="ml-1 h-8 w-8" /></span>
          </div>
        )}
        {state === "ended" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/90 p-4 text-center text-white">
            {nextTitle && onEnded ? <>
              <p className="text-sm text-white/70">Up next{countdown !== null ? ` in ${countdown}s` : ""}</p>
              <p className="text-lg font-semibold">{nextTitle}</p>
              <div className="flex gap-2"><button type="button" onClick={() => onEnded()} className="flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><SkipForward className="h-4 w-4" />Play next</button><button type="button" onClick={() => { setCountdown(null); toggle(); }} className="rounded-full border border-white/30 px-4 py-2 text-sm">Watch again</button></div>
            </> : <><p className="font-semibold">Lesson finished</p><button type="button" onClick={toggle} className="flex items-center gap-1 rounded-full border border-white/30 px-4 py-2 text-sm"><RotateCcw className="h-4 w-4" />Watch again</button></>}
          </div>
        )}
        {(!ready || state === "buffering") && !err && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"><Loader2 className="h-9 w-9 animate-spin text-white/80" /></div>}
        {err && <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90"><Err text={err} /></div>}
        {notice && <button type="button" onClick={() => { seekTo(0); setNotice(null); }} className="absolute left-3 top-3 z-30 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white">{notice} · <span className="underline">Start over</span></button>}
        <Watermark text={watermark} />

        {/* Controls */}
        <div className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-2 pt-8 text-white transition-opacity duration-300 ${uiVisible ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          <Seek t={t} dur={dur} buf={buf} onSeek={seekTo} />
          <div className="mt-1.5 flex items-center gap-1.5 sm:gap-3">
            <Ctl label={playing ? "Pause (k)" : "Play (k)"} onClick={toggle}>{playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}</Ctl>
            <Ctl label="Back 10 seconds (j)" onClick={() => seekBy(-10)}><RotateCcw className="h-[18px] w-[18px]" /></Ctl>
            <Ctl label="Forward 10 seconds (l)" onClick={() => seekBy(10)}><RotateCw className="h-[18px] w-[18px]" /></Ctl>
            <div className="hidden items-center gap-1 sm:flex">
              <Ctl label={muted ? "Unmute (m)" : "Mute (m)"} onClick={toggleMute}>{muted || vol === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</Ctl>
              <input aria-label="Volume" type="range" min={0} max={100} value={muted ? 0 : vol} onChange={(e) => setVolume(Number(e.target.value))} className="h-1 w-20 accent-[hsl(var(--primary))]" />
            </div>
            <span className="text-xs tabular-nums text-white/85">{fmtTime(t)} / {fmtTime(dur)}</span>
            <span className="flex-1" />
            {QUALITY[quality] && (/^(hd|highres)/.test(quality)
              ? <span data-testid="hd-badge" title={`Playing in ${QUALITY[quality]}`} className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-primary-foreground">HD<span className="hidden sm:inline"> {QUALITY[quality]}</span></span>
              : <span data-testid="hd-badge" title={`Playing in ${QUALITY[quality]}`} className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/80">{QUALITY[quality]}</span>)}
            <select aria-label="Playback speed" value={rate} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded bg-white/10 px-1.5 py-1 text-xs text-white [&>option]:text-black">
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
            <Ctl label={fs || pseudoFs ? "Exit full screen (f)" : "Full screen (f)"} onClick={toggleFs}>{fs || pseudoFs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</Ctl>
          </div>
        </div>
      </div>
    </div>
  );
}

function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={label} aria-label={label} onClick={onClick} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{children}</button>;
}

function Seek({ t, dur, buf, onSeek }: { t: number; dur: number; buf: number; onSeek: (s: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const at = (clientX: number) => { const r = bar.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * dur; };
  const pct = (x: number) => `${dur ? Math.min(100, (x / dur) * 100) : 0}%`;
  return (
    <div ref={bar} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.floor(dur)} aria-valuenow={Math.floor(t)} tabIndex={-1}
      className="relative h-4 cursor-pointer touch-none"
      onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); onSeek(at(e.clientX)); }}
      onPointerMove={(e) => { setHover(at(e.clientX)); if (e.buttons === 1) onSeek(at(e.clientX)); }}
      onPointerLeave={() => setHover(null)}>
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25">
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/35" style={{ width: pct(buf) }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: pct(t) }} />
      </div>
      <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow" style={{ left: pct(t) }} />
      {hover !== null && <span className="absolute -top-6 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-[11px]" style={{ left: pct(hover) }}>{fmtTime(hover)}</span>}
    </div>
  );
}

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";

type Embed = { kind: "iframe" | "video"; src: string };

/**
 * Lesson player wrapper: keeps the provider's own controls (YouTube quality, captions, speed)
 * and overlays a moving, non-interactive email watermark for signed-in learners.
 * The watermark is a deterrent only — it cannot stop screen recording.
 */
export function LessonVideo({ embed, title }: { embed: Embed; title: string }) {
  const { session } = useSession();
  const email = session?.user.email ?? null;
  const [pos, setPos] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "buffering" | "error">("loading");
  useEffect(() => { setState("loading"); }, [embed.src]);
  useEffect(() => {
    if (!email) return;
    const t = window.setInterval(() => setPos((p) => (p + 1) % 4), 12_000);
    return () => window.clearInterval(t);
  }, [email]);
  const spots = ["left-[6%] top-[8%]", "right-[6%] top-[20%]", "left-[10%] bottom-[18%]", "right-[8%] bottom-[10%]"];

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-sidebar">
      {embed.kind === "iframe" ? (
        <iframe key={embed.src} src={embed.src} title={title} onLoad={() => setState("ready")} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
      ) : (
        <video key={embed.src} src={embed.src} controls playsInline preload="metadata" controlsList="nodownload" onContextMenu={(e) => e.preventDefault()}
          onLoadedData={() => setState("ready")} onWaiting={() => setState("buffering")} onPlaying={() => setState("ready")} onError={() => setState("error")}
          className="h-full w-full" />
      )}
      {(state === "loading" || state === "buffering") && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label={state === "buffering" ? "Buffering" : "Loading video"} />
        </div>
      )}
      {state === "error" && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/90 p-4 text-center text-sm">
          <AlertTriangle className="h-6 w-6 text-primary" />
          This video could not be played. Check your connection, then try again.
          <button type="button" className="font-semibold text-primary underline" onClick={() => setState("loading")}>Try again</button>
        </div>
      )}
      {email && (
        <span aria-hidden className={`pointer-events-none absolute select-none text-[11px] font-medium text-foreground/35 transition-all duration-1000 ${spots[pos]}`}>{email}</span>
      )}
    </div>
  );
}

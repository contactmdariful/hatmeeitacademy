import { useState } from "react";
import { BookOpen, Play } from "lucide-react";
import { toEmbed } from "@/lib/lms-rules";
import { trackCustom } from "@/components/site/Tracking";

/** Cover image with a play button; the video player only loads after a click. */
export function CoursePreview({ title, cover, video }: { title: string; cover: string | null; video: string | null }) {
  const [play, setPlay] = useState(false);
  const embed = toEmbed(video);
  return (
    <div className="relative aspect-video overflow-hidden bg-muted">
      {play && embed ? (
        embed.kind === "iframe"
          ? <iframe src={`${embed.src}${embed.src.includes("?") ? "&" : "?"}autoplay=1`} title={`${title} preview`} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
          : <video src={embed.src} controls autoPlay playsInline className="h-full w-full bg-background" />
      ) : (
        <>
          {cover ? <img src={cover} alt={title} width={960} height={540} fetchPriority="high" className="h-full w-full object-cover" />
            : <div className="flex h-full items-center justify-center text-primary"><BookOpen className="h-10 w-10" /></div>}
          {embed && (
            <button type="button" onClick={() => { setPlay(true); trackCustom("VideoPlay", { content_name: title, source: "course_preview" }); }} aria-label="Play course preview"
              className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-t from-background/70 via-transparent to-transparent">
              <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow transition-transform group-hover:scale-110">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/40" />
                <Play className="relative ml-1 h-7 w-7 fill-current" />
              </span>
              <span className="glass rounded-full px-3 py-1 text-xs font-semibold">Watch preview</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

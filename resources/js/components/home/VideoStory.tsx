import { useState } from "react";
import { Play, Quote } from "lucide-react";
import { toEmbed } from "@/lib/lms-rules";

export type Story = { id: string; name: string; course_name: string; quote: string; video_url: string | null; thumbnail_url: string | null; photo_url: string | null };

/** Shows only a thumbnail until clicked; the player (and its network cost) loads on demand. */
export function VideoStory({ s }: { s: Story }) {
  const [play, setPlay] = useState(false);
  const embed = toEmbed(s.video_url);
  return (
    <article className="glass flex flex-col overflow-hidden rounded-2xl shadow-glow transition-transform hover:-translate-y-1">
      <div className="relative aspect-video bg-muted">
        {play && embed ? (
          embed.kind === "iframe"
            ? <iframe src={`${embed.src}${embed.src.includes("?") ? "&" : "?"}autoplay=1`} title={`${s.name} story`} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen loading="lazy" />
            : <video src={embed.src} controls autoPlay preload="none" className="h-full w-full" />
        ) : (
          <button type="button" onClick={() => setPlay(true)} disabled={!embed} className="group absolute inset-0 flex items-center justify-center" aria-label={`Watch ${s.name}'s story`}>
            {(s.thumbnail_url || s.photo_url) && <img src={(s.thumbnail_url || s.photo_url)!} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow transition-transform group-hover:scale-110">
              <Play className="ml-0.5 h-6 w-6" />
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {s.quote && <p className="flex gap-2 text-sm leading-relaxed text-muted-foreground"><Quote className="h-4 w-4 shrink-0 text-primary" />{s.quote}</p>}
        <p className="mt-auto pt-4 font-semibold">{s.name}</p>
        {s.course_name && <p className="text-xs text-muted-foreground">Student of {s.course_name}</p>}
      </div>
    </article>
  );
}

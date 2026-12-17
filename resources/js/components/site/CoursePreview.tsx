import { BookOpen } from "lucide-react";
import { toEmbed } from "@/lib/lms-rules";
import { youtubeIdFromEmbed } from "@/lib/youtube-api";
import { PreviewPlayer } from "@/components/site/PreviewPlayer";
import { trackCustom } from "@/components/site/Tracking";

/** The course preview. It starts by itself, muted, as soon as the page opens. */
export function CoursePreview({ title, cover, video }: { title: string; cover: string | null; video: string | null }) {
  const embed = toEmbed(video);
  const yt = embed?.kind === "iframe" ? youtubeIdFromEmbed(embed.src) : null;
  if (yt) return <PreviewPlayer videoId={yt.id} start={yt.start} title={title} cover={cover} />;
  return (
    <div className="relative aspect-video overflow-hidden bg-muted">
      {embed?.kind === "iframe" ? (
        <iframe src={`${embed.src}${embed.src.includes("?") ? "&" : "?"}autoplay=1&muted=1`} title={`${title} preview`} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
      ) : embed ? (
        <video src={embed.src} poster={cover ?? undefined} controls autoPlay muted loop playsInline onPlay={() => trackCustom("VideoPlay", { content_name: title, source: "course_preview" })} className="h-full w-full bg-black" />
      ) : cover ? (
        <img src={cover} alt={title} width={960} height={540} fetchPriority="high" className="h-full w-full object-cover" />
      ) : <div className="flex h-full items-center justify-center text-primary"><BookOpen className="h-10 w-10" /></div>}
    </div>
  );
}

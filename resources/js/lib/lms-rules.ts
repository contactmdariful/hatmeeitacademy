/** Pure LMS rules shared by server and UI (tested in lms-rules.test.ts). */

/** Price the student actually pays: sale price when set and lower than price. */
export function effectivePrice(price: number | string, sale: number | string | null | undefined): number {
  const p = Number(price);
  if (sale === null || sale === undefined || sale === "") return p;
  const s = Number(sale);
  return s >= 0 && s < p ? s : p;
}

export function isFreeCourse(price: number | string, sale: number | string | null | undefined): boolean {
  return effectivePrice(price, sale) === 0;
}

/** Access expiry for a new enrollment; null = lifetime. */
export function accessExpiry(accessDays: number | null | undefined, from: Date = new Date()): Date | null {
  if (!accessDays || accessDays <= 0) return null;
  return new Date(from.getTime() + accessDays * 86_400_000);
}

export function progressPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((completed / total) * 100));
}

/** Convert a YouTube / Vimeo / direct link to an embeddable URL. */
export function toEmbed(url: string | null | undefined): { kind: "iframe" | "video"; src: string } | null {
  if (!url) return null;
  let u: URL;
  try { u = new URL(url.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  // YouTube keeps its own controls (quality, captions, speed); rel=0 limits suggestions to the same channel.
  const yt = (id: string | undefined) => {
    if (!id || !/^[\w-]{1,20}$/.test(id)) return null;
    const start = Number.parseInt(u.searchParams.get("t") ?? u.searchParams.get("start") ?? "", 10);
    return { kind: "iframe" as const, src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${start > 0 ? `&start=${start}` : ""}` };
  };
  if (host === "youtu.be") return yt(u.pathname.slice(1));
  if (host === "youtube.com" || host === "youtube-nocookie.com") return yt(u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]);
  if (host === "vimeo.com") {
    const id = u.pathname.match(/^\/(\d+)/)?.[1];
    return id ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}` } : null;
  }
  if (host === "player.vimeo.com") return { kind: "iframe", src: u.toString() };
  if (/\.(mp4|webm|m3u8)$/i.test(u.pathname) || u.pathname.startsWith("/media/")) return { kind: "video", src: u.toString() };
  return null;
}

export type OutlineLesson = { id: string; title: string; lesson_type: string; duration_minutes: number | null; is_preview: boolean };
export type OutlineSection = { id: string | null; title: string; lessons: OutlineLesson[] };

export function groupOutline(rows: any[]): OutlineSection[] {
  const out: OutlineSection[] = [];
  for (const r of rows) {
    const key = r.section_id ?? null;
    let s = out.find((x) => x.id === key);
    if (!s) { s = { id: key, title: r.section_title ?? "Lessons", lessons: [] }; out.push(s); }
    s.lessons.push({ id: r.lesson_id, title: r.lesson_title, lesson_type: r.lesson_type, duration_minutes: r.duration_minutes, is_preview: r.is_preview });
  }
  return out;
}


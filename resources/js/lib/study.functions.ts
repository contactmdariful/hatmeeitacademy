import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Lesson playback, resume, notes, continue-learning and admin video/reminder settings. Handlers: app/Rpc/Handlers/StudyHandlers.php. */
const id = (fn: string) => `lib/study.functions:${fn}`;

export type Playback =
  | { provider: "youtube"; ref: string; start: number; resume: number; watermark: string }
  | { provider: "iframe"; src: string; resume: number; watermark: string }
  | { provider: "file"; src: string; resume: number; watermark: string }
  | { provider: "unavailable"; reason: string; resume: number; watermark: string }
  | { provider: "none"; resume?: number; watermark?: string };
export type WatchMap = Record<string, { position: number; duration: number; pct: number; at: string }>;
export type ContinueItem = { course_id: string; slug: string; course_title: string; cover_url: string | null; lesson_id: string; lesson_title: string; position: number; duration: number; progress: number; updated_at: string };
export type Note = { id: string; lesson_id: string; position: number | null; body: string; created_at: string; lesson_title: string };
export type VideoSettings = { bunny_library_id: string; bunny_token_key_set: boolean; vdocipher_set: boolean; usage: Record<string, number> };
export type ReminderSettings = { enabled: boolean; inactive_days: number; channel: "sms" | "email" | "both"; sms_text: string; email_subject: string; email_body: string; sent_30d?: number };

export const playback = (lessonId: string) => rpc<Playback>(id("playback"), { lessonId });
export const saveWatch = (d: { lessonId: string; position: number; duration: number; watchedDelta: number }) => rpc<{ ok: boolean; completed: { lessonId: string; certificateCode: string | null } | null }>(id("saveWatch"), d, { keepalive: true });
export const courseWatch = (courseId: string) => rpc<WatchMap>(id("courseWatch"), { courseId });
export const continueLearning = () => rpc<ContinueItem[]>(id("continueLearning"));
export const listNotes = (d: { lessonId?: string; courseId?: string }) => rpc<Note[]>(id("listNotes"), d);
export const saveNote = (d: { id?: string; lessonId?: string; position?: number | null; body: string }) => rpc<{ id: string }>(id("saveNote"), d);
export const deleteNote = (noteId: string) => rpc<{ ok: true }>(id("deleteNote"), { id: noteId });
export const videoSettings = () => rpc<VideoSettings>(id("videoSettings"));
export const saveVideoSettings = (d: { bunny_library_id: string; bunny_token_key?: string | null; vdocipher_api_secret?: string | null }) => rpc<{ ok: true }>(id("saveVideoSettings"), d);
export const reminderSettings = () => rpc<ReminderSettings>(id("reminderSettings"));
export const saveReminderSettings = (d: ReminderSettings) => rpc<{ ok: true }>(id("saveReminderSettings"), d);

export const sq = {
  playback: (lessonId: string) => queryOptions({ queryKey: ["me", "playback", lessonId], queryFn: () => playback(lessonId), staleTime: 30 * 60_000, gcTime: 0, refetchOnWindowFocus: false }),
  watch: (courseId: string) => queryOptions({ queryKey: ["me", "watch", courseId], queryFn: () => courseWatch(courseId) }),
  continue: () => queryOptions({ queryKey: ["me", "continue"], queryFn: continueLearning }),
  notes: (lessonId: string) => queryOptions({ queryKey: ["me", "notes", lessonId], queryFn: () => listNotes({ lessonId }) }),
  video: () => queryOptions({ queryKey: ["admin", "video-settings"], queryFn: videoSettings }),
  reminders: () => queryOptions({ queryKey: ["admin", "study-reminders"], queryFn: reminderSettings }),
};

/** Reverse of App\Support\Video::scramble (obfuscation only). */
export function unscramble(ref: string, userId: string, keyHex: string): string {
  const b64 = ref.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((ref.length + 3) % 4);
  const raw = atob(b64).split("").reverse().join("");
  let out = "";
  for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ keyHex.charCodeAt(i % 16));
  void userId;
  return out;
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const fmtTime = (s: number) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};

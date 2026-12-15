export type PreviewCandidate = {
  id: string; title: string; lesson_type: string; video_url: string | null; body: string;
};

/** A missing row means the database refused publication/preview/ownership checks. */
export function previewResult(rows: PreviewCandidate[] | null, lessonId: string) {
  const row = rows?.find((item) => item.id === lessonId);
  if (!row) return null;
  return { id: row.id, title: row.title, lesson_type: row.lesson_type, video_url: row.video_url, body: row.body };
}
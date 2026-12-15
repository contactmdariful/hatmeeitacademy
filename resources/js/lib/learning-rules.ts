/** Pure Phase 5 rules (tested in learning-rules.test.ts). */

export function reviewedCourseComplete(lessons: {id: string; lesson_type: string}[], done: Set<string>, reviewed: Set<string>) {
  return lessons.length > 0 && lessons.every(l => done.has(l.id) && (l.lesson_type !== "assignment" || reviewed.has(l.id)));
}

export function dripUnlocksAt(enrolledAt: string | Date, dripDays: number | null | undefined): Date {
  const start = new Date(enrolledAt);
  return new Date(start.getTime() + Math.max(0, dripDays ?? 0) * 86_400_000);
}

/** Grade a multiple-choice quiz. Unanswered/invalid answers count as wrong. */
export function gradeQuiz(correct: number[], answers: (number | null)[], passPercent: number) {
  const total = correct.length;
  const score = correct.reduce((n, c, i) => n + (answers[i] === c ? 1 : 0), 0);
  const percent = total ? Math.round((score / total) * 100) : 0;
  return { score, total, percent, passed: total > 0 && percent >= passPercent };
}

export function makeCertificateCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const b = crypto.getRandomValues(new Uint8Array(10));
  const s = Array.from(b, (x) => alphabet[x % alphabet.length]).join("");
  return `HIA-${s.slice(0, 5)}-${s.slice(5)}`;
}

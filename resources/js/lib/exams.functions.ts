import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Question bank and timed exams. Handlers: app/Rpc/Handlers/ExamHandlers.php. */
const id = (fn: string) => `lib/exams.functions:${fn}`;

export type BankQuestion = { id: string; question: string; options: string[]; correct_index: number; explanation: string | null; topic: string };
export type Exam = {
  id: string; title: string; instructions: string | null; duration_minutes: number; pass_percent: number; max_attempts: number; question_count: number;
  show_answers: boolean | 0 | 1; is_published: boolean | 0 | 1; required_for_certificate: boolean | 0 | 1; attempts: number; passes: number;
};
export type MyExam = {
  id: string; title: string; instructions: string | null; duration_minutes: number; pass_percent: number; question_count: number; max_attempts: number;
  attempts_used: number; required: boolean; best: number | null; passed: boolean; in_progress: string | null; last_attempt: string | null;
};
export type ExamSession = { attemptId: string; title: string; ends_at: string; questions: { id: string; question: string; options: string[] }[]; saved: Record<string, number> };
export type ExamResult = {
  score: number; total: number; percent: number; passed: boolean; pass_percent: number; attempts_left: number;
  review?: { question: string; options: string[]; correct_index: number; chosen: number | null; explanation: string | null }[];
};

export const bankList = (courseId: string) => rpc<BankQuestion[]>(id("bankList"), { courseId });
export const bankSave = (d: Partial<BankQuestion> & { courseId: string }) => rpc<{ id: string }>(id("bankSave"), d);
export const bankDelete = (qid: string) => rpc<{ ok: true }>(id("bankDelete"), { id: qid });
export const bankImport = (courseId: string, csv: string) => rpc<{ imported: number; bad_lines: number[]; bad_count: number }>(id("bankImport"), { courseId, csv });
export const examList = (courseId: string) => rpc<{ bank_size: number; exams: Exam[] }>(id("examList"), { courseId });
export const examSave = (d: Partial<Exam> & { courseId: string }) => rpc<{ id: string }>(id("examSave"), d);
export const examDelete = (examId: string) => rpc<{ ok: true }>(id("examDelete"), { id: examId });
export const examResults = (examId: string) => rpc<{ full_name: string; email: string; score: number; total: number; passed: number; submitted_at: string }[]>(id("examResults"), { examId });
export const myExams = (courseId: string) => rpc<MyExam[]>(id("myExams"), { courseId });
export const startExam = (examId: string) => rpc<ExamSession>(id("startExam"), { examId });
export const submitExam = (attemptId: string, answers: Record<string, number>) => rpc<ExamResult>(id("submitExam"), { attemptId, answers });
export const examResult = (attemptId: string) => rpc<ExamResult>(id("examResult"), { attemptId });

export const eq = {
  bank: (courseId: string) => queryOptions({ queryKey: ["admin", "bank", courseId], queryFn: () => bankList(courseId), enabled: !!courseId }),
  exams: (courseId: string) => queryOptions({ queryKey: ["admin", "exams", courseId], queryFn: () => examList(courseId), enabled: !!courseId }),
  results: (examId: string) => queryOptions({ queryKey: ["admin", "exam-results", examId], queryFn: () => examResults(examId) }),
  mine: (courseId: string) => queryOptions({ queryKey: ["me", "exams", courseId], queryFn: () => myExams(courseId), enabled: !!courseId }),
};

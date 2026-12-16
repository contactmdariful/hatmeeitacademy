<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Learning;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Question bank + timed exams. The timer, question draw and grading all live on the server. */
class ExamHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['bankList', 'bankSave', 'bankDelete', 'bankImport', 'examList', 'examSave', 'examDelete', 'examResults',
            'myExams', 'startExam', 'submitExam', 'examResult'] as $fn) {
            $m['lib/exams.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! Str::isUuid($v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    private static function manage(Ctx $c, string $courseId): void
    {
        $c->requireTeach($courseId, 'mentor.curriculum.manage');
    }

    private static function cleanQuestion(array $d): array
    {
        $q = trim((string) ($d['question'] ?? ''));
        $opts = array_values(array_filter(array_map(fn ($o) => trim((string) $o), (array) ($d['options'] ?? [])), fn ($o) => $o !== ''));
        $ci = (int) ($d['correct_index'] ?? 0);
        if ($q === '' || mb_strlen($q) > 1000 || count($opts) < 2 || count($opts) > 8 || $ci < 0 || $ci >= count($opts)) {
            throw new RpcException('A question needs text, 2–8 options and one correct answer.', 422);
        }
        return ['question' => $q, 'options' => json_encode($opts, JSON_UNESCAPED_UNICODE), 'correct_index' => $ci,
            'explanation' => trim((string) ($d['explanation'] ?? '')) ?: null, 'topic' => mb_substr(trim((string) ($d['topic'] ?? '')), 0, 100)];
    }

    // ---------------------------------------------------------------- staff

    public static function bankList(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        self::manage($c, $cid);
        return DB::table('bank_questions')->where('course_id', $cid)->orderBy('topic')->orderBy('created_at')->get()
            ->map(fn ($r) => ['id' => $r->id, 'question' => $r->question, 'options' => json_decode($r->options, true), 'correct_index' => (int) $r->correct_index, 'explanation' => $r->explanation, 'topic' => $r->topic])->all();
    }

    public static function bankSave(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        self::manage($c, $cid);
        $row = self::cleanQuestion($d);
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (DB::table('bank_questions')->where('id', $id)->value('course_id') !== $cid) {
                throw new RpcException('Question not found', 404);
            }
            DB::table('bank_questions')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('bank_questions')->insert($row + ['id' => $id, 'course_id' => $cid]);
        }
        return ['id' => $id];
    }

    public static function bankDelete(Ctx $c, $d): array
    {
        $id = self::uuid($d['id'] ?? null);
        $cid = DB::table('bank_questions')->where('id', $id)->value('course_id');
        if (! $cid) {
            throw new RpcException('Question not found', 404);
        }
        self::manage($c, $cid);
        DB::table('bank_questions')->where('id', $id)->delete();
        return ['ok' => true];
    }

    /** Bulk import from CSV text: question,option1,option2,...,correct(1-based),topic?,explanation? — columns: question; A; B; C; D; correct; topic; explanation */
    public static function bankImport(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        self::manage($c, $cid);
        $text = (string) ($d['csv'] ?? '');
        if ($text === '' || strlen($text) > 400000) {
            throw new RpcException('Paste or upload a CSV file (max ~400 KB).', 422);
        }
        $text = preg_replace('/^\xEF\xBB\xBF/', '', $text);
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, $text);
        rewind($fh);
        $ok = 0;
        $bad = [];
        $line = 0;
        while (($r = fgetcsv($fh)) !== false) {
            $line++;
            if ($line === 1 && isset($r[0]) && stripos($r[0], 'question') !== false) {
                continue;
            }
            if (count($r) < 4 || trim((string) $r[0]) === '') {
                $bad[] = $line;
                continue;
            }
            // layout: question, optA, optB, [optC, optD...], correct, [topic, explanation] — the correct column is the first purely numeric cell after the options
            $opts = [];
            $ci = null;
            $i = 1;
            for (; $i < count($r); $i++) {
                $v = trim((string) $r[$i]);
                if ($i >= 3 && preg_match('/^\d$/', $v) && ((int) $v) >= 1 && ((int) $v) <= count($opts)) {
                    $ci = (int) $v - 1;
                    break;
                }
                if ($v !== '') {
                    $opts[] = $v;
                }
            }
            if ($ci === null) {
                $bad[] = $line;
                continue;
            }
            try {
                $row = self::cleanQuestion(['question' => $r[0], 'options' => $opts, 'correct_index' => $ci, 'topic' => $r[$i + 1] ?? '', 'explanation' => $r[$i + 2] ?? '']);
            } catch (RpcException) {
                $bad[] = $line;
                continue;
            }
            DB::table('bank_questions')->insert($row + ['id' => (string) Str::uuid(), 'course_id' => $cid]);
            $ok++;
        }
        fclose($fh);
        return ['imported' => $ok, 'bad_lines' => array_slice($bad, 0, 20), 'bad_count' => count($bad)];
    }

    public static function examList(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        self::manage($c, $cid);
        $bank = DB::table('bank_questions')->where('course_id', $cid)->count();
        $rows = DB::table('exams')->where('course_id', $cid)->orderByDesc('created_at')->get();
        $att = $rows->isNotEmpty() ? DB::table('exam_attempts')->whereIn('exam_id', $rows->pluck('id'))->whereNotNull('submitted_at')->selectRaw('exam_id, count(*) n, sum(passed) p')->groupBy('exam_id')->get()->keyBy('exam_id') : collect();
        return ['bank_size' => $bank, 'exams' => $rows->map(fn ($e) => (array) $e + ['attempts' => (int) ($att[$e->id]->n ?? 0), 'passes' => (int) ($att[$e->id]->p ?? 0)])->all()];
    }

    public static function examSave(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        self::manage($c, $cid);
        $title = trim((string) ($d['title'] ?? ''));
        if ($title === '') {
            throw new RpcException('Enter an exam title', 422);
        }
        $row = [
            'title' => mb_substr($title, 0, 200), 'instructions' => trim((string) ($d['instructions'] ?? '')) ?: null,
            'duration_minutes' => max(1, min(600, (int) ($d['duration_minutes'] ?? 30))), 'pass_percent' => max(1, min(100, (int) ($d['pass_percent'] ?? 60))),
            'max_attempts' => max(1, min(20, (int) ($d['max_attempts'] ?? 1))), 'question_count' => max(1, min(200, (int) ($d['question_count'] ?? 10))),
            'show_answers' => (bool) ($d['show_answers'] ?? true), 'is_published' => (bool) ($d['is_published'] ?? false), 'required_for_certificate' => (bool) ($d['required_for_certificate'] ?? false),
        ];
        if ($row['is_published'] && DB::table('bank_questions')->where('course_id', $cid)->count() < 1) {
            throw new RpcException('Add questions to the bank before publishing an exam.', 422);
        }
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (DB::table('exams')->where('id', $id)->value('course_id') !== $cid) {
                throw new RpcException('Exam not found', 404);
            }
            DB::table('exams')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('exams')->insert($row + ['id' => $id, 'course_id' => $cid]);
        }
        return ['id' => $id];
    }

    public static function examDelete(Ctx $c, $d): array
    {
        $id = self::uuid($d['id'] ?? null);
        $cid = DB::table('exams')->where('id', $id)->value('course_id');
        if (! $cid) {
            throw new RpcException('Exam not found', 404);
        }
        self::manage($c, $cid);
        DB::table('exams')->where('id', $id)->delete();
        return ['ok' => true];
    }

    public static function examResults(Ctx $c, $d): array
    {
        $id = self::uuid($d['examId'] ?? null);
        $e = DB::table('exams')->where('id', $id)->first();
        if (! $e) {
            throw new RpcException('Exam not found', 404);
        }
        self::manage($c, $e->course_id);
        return DB::table('exam_attempts as a')->join('profiles as p', 'p.id', '=', 'a.user_id')->where('a.exam_id', $id)->whereNotNull('a.submitted_at')->orderByDesc('a.submitted_at')->limit(300)
            ->get(['p.full_name', 'p.email', 'a.score', 'a.total', 'a.passed', 'a.submitted_at'])->all();
    }

    // ---------------------------------------------------------------- student

    public static function myExams(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        if (! $c->isEnrolled($cid)) {
            return [];
        }
        $uid = $c->uid();
        return DB::table('exams')->where('course_id', $cid)->where('is_published', 1)->orderBy('created_at')->get()->map(function ($e) use ($uid) {
            $att = DB::table('exam_attempts')->where('exam_id', $e->id)->where('user_id', $uid)->orderByDesc('started_at')->get();
            $done = $att->whereNotNull('submitted_at');
            $open = $att->first(fn ($a) => $a->submitted_at === null && self::deadline($a, $e) > CarbonImmutable::now('UTC'));
            return ['id' => $e->id, 'title' => $e->title, 'instructions' => $e->instructions, 'duration_minutes' => (int) $e->duration_minutes, 'pass_percent' => (int) $e->pass_percent,
                'question_count' => (int) $e->question_count, 'max_attempts' => (int) $e->max_attempts, 'attempts_used' => $att->count(), 'required' => (bool) $e->required_for_certificate,
                'best' => $done->isEmpty() ? null : (int) round($done->max(fn ($a) => $a->total ? $a->score * 100 / $a->total : 0)), 'passed' => $done->contains('passed', 1),
                'in_progress' => $open ? $open->id : null, 'last_attempt' => $done->first()->id ?? null];
        })->all();
    }

    private static function deadline(object $attempt, object $exam): CarbonImmutable
    {
        return CarbonImmutable::parse($attempt->started_at, 'UTC')->addMinutes((int) $exam->duration_minutes)->addSeconds(20); // small grace for network lag
    }

    private static function publicQuestions(array $ids): array
    {
        $byId = DB::table('bank_questions')->whereIn('id', $ids)->get()->keyBy('id');
        $out = [];
        foreach ($ids as $id) {
            if ($q = $byId[$id] ?? null) {
                $out[] = ['id' => $q->id, 'question' => $q->question, 'options' => json_decode($q->options, true)]; // never the answer key
            }
        }
        return $out;
    }

    public static function startExam(Ctx $c, $d): array
    {
        $uid = $c->uid();
        $e = DB::table('exams')->where('id', self::uuid($d['examId'] ?? null))->where('is_published', 1)->first();
        if (! $e || ! $c->isEnrolled($e->course_id)) {
            throw new RpcException('Exam not available.', 403);
        }
        return DB::transaction(function () use ($uid, $e) {
            DB::table('profiles')->where('id', $uid)->lockForUpdate()->value('id'); // serialize a student's own attempts
            $att = DB::table('exam_attempts')->where('exam_id', $e->id)->where('user_id', $uid)->get();
            $open = $att->first(fn ($a) => $a->submitted_at === null && self::deadline($a, $e) > CarbonImmutable::now('UTC'));
            if ($open) {
                return self::payload($open, $e);
            }
            // Expired, unsubmitted attempts are graded as they stand.
            foreach ($att->whereNull('submitted_at') as $a) {
                self::grade($a, $e, (array) json_decode($a->answers ?? '[]', true));
            }
            if ($att->count() >= $e->max_attempts) {
                throw new RpcException('You have used all attempts for this exam.', 422);
            }
            $ids = DB::table('bank_questions')->where('course_id', $e->course_id)->pluck('id')->shuffle()->take($e->question_count)->values()->all();
            if (! $ids) {
                throw new RpcException('This exam has no questions yet.', 422);
            }
            $aid = (string) Str::uuid();
            DB::table('exam_attempts')->insert(['id' => $aid, 'exam_id' => $e->id, 'user_id' => $uid, 'question_ids' => json_encode($ids), 'total' => count($ids)]);
            return self::payload(DB::table('exam_attempts')->where('id', $aid)->first(), $e);
        });
    }

    private static function payload(object $a, object $e): array
    {
        $ids = json_decode($a->question_ids, true);
        return ['attemptId' => $a->id, 'title' => $e->title, 'ends_at' => self::deadline($a, $e)->subSeconds(20)->toIso8601String(), 'questions' => self::publicQuestions($ids),
            'saved' => (object) (json_decode($a->answers ?? 'null', true) ?: [])];
    }

    private static function grade(object $a, object $e, array $answers): array
    {
        $ids = json_decode($a->question_ids, true);
        $key = DB::table('bank_questions')->whereIn('id', $ids)->pluck('correct_index', 'id');
        $score = 0;
        foreach ($ids as $qid) {
            if (isset($answers[$qid]) && (int) $answers[$qid] === (int) ($key[$qid] ?? -1)) {
                $score++;
            }
        }
        $total = count($ids);
        $passed = $total > 0 && ($score * 100 / $total) >= $e->pass_percent;
        DB::table('exam_attempts')->where('id', $a->id)->update(['answers' => json_encode((object) $answers), 'submitted_at' => now(), 'score' => $score, 'total' => $total, 'passed' => $passed]);
        if ($passed) {
            Learning::recordProgress($a->user_id, '', $e->course_id, true, true);
        }
        return ['score' => $score, 'total' => $total, 'passed' => $passed];
    }

    public static function submitExam(Ctx $c, $d): array
    {
        $uid = $c->uid();
        $a = DB::table('exam_attempts')->where('id', self::uuid($d['attemptId'] ?? null))->where('user_id', $uid)->first();
        if (! $a) {
            throw new RpcException('Attempt not found', 404);
        }
        $e = DB::table('exams')->where('id', $a->exam_id)->first();
        if ($a->submitted_at !== null) {
            return self::result($a, $e);
        }
        $ids = json_decode($a->question_ids, true);
        $answers = [];
        foreach ((array) ($d['answers'] ?? []) as $qid => $idx) {
            if (in_array($qid, $ids, true) && is_numeric($idx)) {
                $answers[$qid] = (int) $idx;
            }
        }
        // Past the deadline (plus the small grace window) late answers don't count; only what was saved in time is graded.
        if (self::deadline($a, $e) <= CarbonImmutable::now('UTC')) {
            $answers = (array) json_decode($a->answers ?? '[]', true);
        }
        self::grade($a, $e, $answers);
        return self::result(DB::table('exam_attempts')->where('id', $a->id)->first(), $e);
    }

    private static function result(object $a, object $e): array
    {
        $out = ['score' => (int) $a->score, 'total' => (int) $a->total, 'percent' => $a->total ? (int) round($a->score * 100 / $a->total) : 0, 'passed' => (bool) $a->passed, 'pass_percent' => (int) $e->pass_percent,
            'attempts_left' => max(0, $e->max_attempts - DB::table('exam_attempts')->where('exam_id', $e->id)->where('user_id', $a->user_id)->count())];
        if ($e->show_answers) {
            $answers = (array) json_decode($a->answers ?? '{}', true);
            $qs = DB::table('bank_questions')->whereIn('id', json_decode($a->question_ids, true))->get();
            $out['review'] = $qs->map(fn ($q) => ['question' => $q->question, 'options' => json_decode($q->options, true), 'correct_index' => (int) $q->correct_index, 'chosen' => $answers[$q->id] ?? null, 'explanation' => $q->explanation])->all();
        }
        return $out;
    }

    public static function examResult(Ctx $c, $d): array
    {
        $a = DB::table('exam_attempts')->where('id', self::uuid($d['attemptId'] ?? null))->where('user_id', $c->uid())->whereNotNull('submitted_at')->first();
        if (! $a) {
            throw new RpcException('Result not found', 404);
        }
        return self::result($a, DB::table('exams')->where('id', $a->exam_id)->first());
    }
}

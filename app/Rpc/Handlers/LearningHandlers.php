<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Learning;
use App\Support\Rules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/learning.functions.ts. */
class LearningHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['getLessonActivity', 'submitQuiz', 'submitAssignment', 'listMyAssignments', 'getCourseFeed', 'listMyCertificates', 'verifyCertificate', 'listQuestions', 'saveQuestion',
            'deleteQuestion', 'listSubmissions', 'gradeSubmission', 'listTeachCourses', 'saveAnnouncement', 'saveLiveSession', 'deleteFeedItem'] as $fn) {
            $m['lib/learning.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    public static function getLessonActivity(Ctx $c, $d)
    {
        $l = DB::table('lessons')->where('id', self::uuid($d['lessonId'] ?? null))->first(['id', 'course_id', 'lesson_type', 'pass_percent', 'is_published', 'is_preview', 'drip_days']);
        if (! $l || ! $l->is_published) {
            throw new RpcException('Lesson not found.', 404);
        }
        $enrolled = $c->isEnrolled($l->course_id);
        $staff = $c->can('courses.view');
        if (! $enrolled && ! $staff && ! $l->is_preview) {
            throw new RpcException('Enroll in this course to continue.', 403);
        }
        if ($enrolled && ! $staff) {
            Learning::assertLessonOpen($c->uid(), $l);
        }
        if ($l->lesson_type === 'quiz') {
            $qs = DB::table('quiz_questions')->where('lesson_id', $l->id)->orderBy('sort_order')->orderBy('created_at')->get(['id', 'question', 'options']);
            $attempts = DB::table('quiz_attempts')->where('user_id', $c->uid())->where('lesson_id', $l->id)->orderByDesc('created_at')->limit(5)->get(['score', 'total', 'passed', 'created_at']);
            // Correct answers are never sent to the browser.
            return ['kind' => 'quiz', 'passPercent' => (int) $l->pass_percent, 'questions' => Shape::rows('quiz_questions', $qs), 'attempts' => Shape::rows('quiz_attempts', $attempts)];
        }
        if ($l->lesson_type === 'assignment') {
            $sub = DB::table('assignment_submissions')->where('user_id', $c->uid())->where('lesson_id', $l->id)->first(['body', 'link_url', 'status', 'grade', 'feedback', 'updated_at']);
            return ['kind' => 'assignment', 'submission' => Shape::row('assignment_submissions', $sub)];
        }
        return ['kind' => 'none'];
    }

    public static function submitQuiz(Ctx $c, $d): array
    {
        $c->requireStudent();
        $answers = $d['answers'] ?? null;
        if (! is_array($answers) || count($answers) > 200) {
            throw new RpcException('Invalid answers', 422);
        }
        $answers = array_map(fn ($a) => $a === null ? null : (int) $a, array_values($answers));
        $l = DB::table('lessons')->where('id', self::uuid($d['lessonId'] ?? null))->first(['id', 'course_id', 'lesson_type', 'pass_percent', 'is_published', 'drip_days']);
        if (! $l || $l->lesson_type !== 'quiz') {
            throw new RpcException('Quiz not found.', 404);
        }
        Learning::assertLessonOpen($c->uid(), $l);
        $correct = DB::table('quiz_questions')->where('lesson_id', $l->id)->orderBy('sort_order')->orderBy('created_at')->pluck('correct_index')->map(fn ($v) => (int) $v)->all();
        $g = Rules::gradeQuiz($correct, $answers, (int) $l->pass_percent);
        DB::table('quiz_attempts')->insert(['id' => (string) Str::uuid(), 'user_id' => $c->uid(), 'lesson_id' => $l->id, 'course_id' => $l->course_id, 'score' => $g['score'], 'total' => $g['total'],
            'passed' => $g['passed'], 'answers' => json_encode($answers)]);
        $code = $g['passed'] ? Learning::recordProgress($c->uid(), $l->id, $l->course_id, true)['certificateCode'] : null;
        return $g + ['certificateCode' => $code];
    }

    public static function submitAssignment(Ctx $c, $d): array
    {
        $c->requireStudent();
        $body = trim((string) ($d['body'] ?? ''));
        $link = trim((string) ($d['link_url'] ?? ''));
        if ($body === '' || mb_strlen($body) > 20000) {
            throw new RpcException('Write your answer before submitting.', 422);
        }
        if ($link !== '' && (! filter_var($link, FILTER_VALIDATE_URL) || strlen($link) > 500)) {
            throw new RpcException('Enter a valid link', 422);
        }
        $l = DB::table('lessons')->where('id', self::uuid($d['lessonId'] ?? null))->first(['id', 'course_id', 'lesson_type', 'is_published', 'drip_days']);
        if (! $l || $l->lesson_type !== 'assignment') {
            throw new RpcException('Assignment not found.', 404);
        }
        Learning::assertLessonOpen($c->uid(), $l);
        $existing = DB::table('assignment_submissions')->where('user_id', $c->uid())->where('lesson_id', $l->id)->value('status');
        if ($existing === 'graded') {
            throw new RpcException('This assignment is already graded.');
        }
        DB::table('assignment_submissions')->updateOrInsert(['user_id' => $c->uid(), 'lesson_id' => $l->id], ['course_id' => $l->course_id, 'body' => $body, 'link_url' => $link ?: null, 'status' => 'submitted']);
        return ['ok' => true, 'certificateCode' => null];
    }

    public static function listMyAssignments(Ctx $c): array
    {
        return DB::table('assignment_submissions as s')->leftJoin('lessons as l', 'l.id', '=', 's.lesson_id')->leftJoin('courses as co', 'co.id', '=', 's.course_id')
            ->where('s.user_id', $c->uid())->orderByDesc('s.updated_at')->limit(100)
            ->get(['s.id', 's.lesson_id', 's.status', 's.grade', 's.feedback', 's.updated_at', 'l.title as lt', 'co.title as ct', 'co.slug as cs'])
            ->map(fn ($r) => Shape::row('assignment_submissions', $r, ['id', 'lesson_id', 'status', 'grade', 'feedback', 'updated_at']) + ['lesson' => $r->lt !== null ? ['title' => $r->lt] : null, 'course' => $r->ct !== null ? ['title' => $r->ct, 'slug' => $r->cs] : null])->all();
    }

    public static function getCourseFeed(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        if (! $c->isEnrolled($cid) && ! $c->canTeach($cid, 'learning.announce')) {
            return ['announcements' => [], 'live' => []];
        }
        $staff = $c->canTeach($cid, 'learning.announce');
        $q = DB::table('live_sessions as l')->where('l.course_id', $cid)->orderBy('l.starts_at');
        if (! $staff) {
            $q = BatchHandlers::visibleToStudent($q, $c->uid());
        }
        $live = Shape::rows('live_sessions', $q->get(['l.id', 'l.title', 'l.starts_at', 'l.duration_minutes', 'l.join_url', 'l.recording_url', 'l.batch_id']));
        return [
            'announcements' => Shape::rows('announcements', DB::table('announcements')->where('course_id', $cid)->orderByDesc('created_at')->limit(20)->get(['id', 'title', 'body', 'created_at'])),
            'live' => $staff ? $live : array_map(fn ($r) => BatchHandlers::hideLink($r), $live),
        ];
    }

    public static function listMyCertificates(Ctx $c): array
    {
        if ($c->accessType() !== 'student') {
            return [];
        }
        return Shape::rows('certificates', DB::table('certificates')->where('user_id', $c->uid())->orderByDesc('issued_at')->get(['code', 'course_title', 'issued_at', 'revoked']));
    }

    public static function verifyCertificate(Ctx $c, $d)
    {
        $code = strtoupper(trim((string) ($d['code'] ?? '')));
        if (strlen($code) > 40) {
            throw new RpcException('Invalid code', 422);
        }
        return Shape::row('certificates', DB::table('certificates')->where('code', $code)->first(['code', 'student_name', 'course_title', 'issued_at', 'revoked']));
    }

    // ---------------- Staff: quiz questions ----------------

    private static function lessonCourse(string $lessonId): string
    {
        return LmsHandlers::curriculumOwner('lesson', $lessonId);
    }

    public static function listQuestions(Ctx $c, $d): array
    {
        $lid = self::uuid($d['lessonId'] ?? null);
        LmsHandlers::requireCurriculumAccess($c, self::lessonCourse($lid));
        return Shape::rows('quiz_questions', DB::table('quiz_questions')->where('lesson_id', $lid)->orderBy('sort_order')->orderBy('created_at')->get());
    }

    public static function saveQuestion(Ctx $c, $d)
    {
        $lid = self::uuid($d['lessonId'] ?? null);
        LmsHandlers::requireCurriculumAccess($c, self::lessonCourse($lid));
        $q = trim((string) ($d['question'] ?? ''));
        $opts = $d['options'] ?? null;
        if ($q === '' || mb_strlen($q) > 2000 || ! is_array($opts) || count($opts) < 2 || count($opts) > 8) {
            throw new RpcException('Add a question and 2–8 options', 422);
        }
        $opts = array_map(fn ($o) => trim((string) $o), array_values($opts));
        foreach ($opts as $o) {
            if ($o === '' || mb_strlen($o) > 500) {
                throw new RpcException('Every option needs text (max 500 characters)', 422);
            }
        }
        $correct = (int) ($d['correct_index'] ?? -1);
        if ($correct < 0 || $correct >= count($opts)) {
            throw new RpcException('Pick the correct option', 422);
        }
        $row = ['lesson_id' => $lid, 'question' => $q, 'options' => json_encode($opts, JSON_UNESCAPED_UNICODE), 'correct_index' => $correct, 'sort_order' => max(0, min(10000, (int) ($d['sort_order'] ?? 0)))];
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (DB::table('quiz_questions')->where('id', $id)->value('lesson_id') !== $lid) {
                throw new RpcException('Question belongs to another lesson.');
            }
            DB::table('quiz_questions')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('quiz_questions')->insert($row + ['id' => $id]);
        }
        return Shape::row('quiz_questions', DB::table('quiz_questions')->where('id', $id)->first());
    }

    public static function deleteQuestion(Ctx $c, $d): array
    {
        $id = self::uuid($d['id'] ?? null);
        $lid = DB::table('quiz_questions')->where('id', $id)->value('lesson_id');
        if (! $lid) {
            throw new RpcException('Question unavailable.', 404);
        }
        LmsHandlers::requireCurriculumAccess($c, self::lessonCourse($lid));
        DB::table('quiz_questions')->where('id', $id)->delete();
        return ['ok' => true];
    }

    // ---------------- Staff/mentor: grading ----------------

    public static function listSubmissions(Ctx $c, $d): array
    {
        $c->requirePermission('learning.grade');
        $q = DB::table('assignment_submissions as s')->leftJoin('lessons as l', 'l.id', '=', 's.lesson_id')->leftJoin('courses as co', 'co.id', '=', 's.course_id')->leftJoin('profiles as p', 'p.id', '=', 's.user_id')
            ->orderByDesc('s.updated_at')->limit(200);
        $scope = $c->teachScope('learning.grade');
        if ($scope !== null) {
            $q->whereIn('s.course_id', $scope ?: ['-']);
        }
        if (in_array($d['status'] ?? null, ['submitted', 'graded'], true)) {
            $q->where('s.status', $d['status']);
        }
        return $q->get(['s.id', 's.body', 's.link_url', 's.status', 's.grade', 's.feedback', 's.created_at', 's.updated_at', 's.user_id', 'l.title as lt', 'co.id as cid', 'co.title as ct', 'p.full_name', 'p.email', 'p.phone'])
            ->map(fn ($r) => Shape::row('assignment_submissions', $r, ['id', 'body', 'link_url', 'status', 'grade', 'feedback', 'created_at', 'updated_at', 'user_id'])
                + ['lesson' => $r->lt !== null ? ['title' => $r->lt] : null, 'course' => $r->cid ? ['id' => $r->cid, 'title' => $r->ct] : null,
                    'student' => ['full_name' => $r->full_name, 'email' => $r->email, 'phone' => $r->phone]])->all();
    }

    public static function gradeSubmission(Ctx $c, $d)
    {
        $grade = $d['grade'] ?? null;
        if (! is_numeric($grade) || (int) $grade != $grade || $grade < 0 || $grade > 100 || mb_strlen((string) ($d['feedback'] ?? '')) > 5000) {
            throw new RpcException('Enter a grade from 0 to 100', 422);
        }
        $s = DB::table('assignment_submissions')->where('id', self::uuid($d['id'] ?? null))->first(['id', 'course_id', 'lesson_id', 'user_id']);
        if (! $s) {
            throw new RpcException('Submission not found', 404);
        }
        $c->requireTeach($s->course_id, 'learning.grade');
        DB::table('assignment_submissions')->where('id', $s->id)->update(['status' => 'graded', 'grade' => (int) $grade, 'feedback' => (string) ($d['feedback'] ?? ''), 'graded_by' => $c->uid(), 'graded_at' => now()]);
        $lesson = DB::table('lessons')->where('id', $s->lesson_id)->first(['course_id', 'is_published', 'drip_days']);
        if ($lesson) {
            Learning::assertLessonOpen($s->user_id, $lesson);
            Learning::recordProgress($s->user_id, $s->lesson_id, $s->course_id, true);
        }
        return ['id' => $s->id, 'status' => 'graded', 'grade' => (int) $grade];
    }

    // ---------------- Staff/mentor: announcements & live ----------------

    public static function listTeachCourses(Ctx $c): array
    {
        $c->requirePermission('learning.announce');
        $scope = $c->teachScope('learning.announce');
        $q = DB::table('courses')->orderBy('title');
        if ($scope !== null) {
            $q->whereIn('id', $scope ?: ['-']);
        }
        return $q->get(['id', 'title'])->all();
    }

    public static function saveAnnouncement(Ctx $c, $d)
    {
        $cid = self::uuid($d['courseId'] ?? null);
        $c->requireTeach($cid, 'learning.announce');
        $title = trim((string) ($d['title'] ?? ''));
        if ($title === '' || mb_strlen($title) > 200 || mb_strlen((string) ($d['body'] ?? '')) > 10000) {
            throw new RpcException('Add a title (and keep the text under 10,000 characters)', 422);
        }
        $row = ['course_id' => $cid, 'title' => $title, 'body' => (string) ($d['body'] ?? ''), 'created_by' => $c->uid()];
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (DB::table('announcements')->where('id', $id)->value('course_id') !== $cid) {
                throw new RpcException('Announcement belongs to another course.');
            }
            DB::table('announcements')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('announcements')->insert($row + ['id' => $id]);
        }
        return Shape::row('announcements', DB::table('announcements')->where('id', $id)->first());
    }

    public static function saveLiveSession(Ctx $c, $d)
    {
        $cid = self::uuid($d['courseId'] ?? null);
        $c->requireTeach($cid, 'learning.announce');
        $title = trim((string) ($d['title'] ?? ''));
        $dur = (int) ($d['duration_minutes'] ?? 0);
        try {
            $starts = CarbonImmutable::parse((string) ($d['starts_at'] ?? ''))->setTimezone('UTC');
        } catch (\Throwable $e) {
            throw new RpcException('Enter a valid start time', 422);
        }
        $join = trim((string) ($d['join_url'] ?? ''));
        $rec = trim((string) ($d['recording_url'] ?? ''));
        foreach ([$join, $rec] as $u) {
            if ($u !== '' && (! filter_var($u, FILTER_VALIDATE_URL) || strlen($u) > 500)) {
                throw new RpcException('Enter a valid link', 422);
            }
        }
        if ($title === '' || mb_strlen($title) > 200 || $dur < 5 || $dur > 600) {
            throw new RpcException('Check the title and duration (5–600 minutes)', 422);
        }
        $batchId = null;
        if (! empty($d['batchId'])) {
            $batchId = self::uuid($d['batchId']);
            if (DB::table('batches')->where('id', $batchId)->value('course_id') !== $cid) {
                throw new RpcException('That batch belongs to another course', 422);
            }
        }
        $row = ['course_id' => $cid, 'batch_id' => $batchId, 'title' => $title, 'starts_at' => $starts, 'duration_minutes' => $dur, 'join_url' => $join ?: null, 'recording_url' => $rec ?: null, 'created_by' => $c->uid()];
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (DB::table('live_sessions')->where('id', $id)->value('course_id') !== $cid) {
                throw new RpcException('Live session belongs to another course.');
            }
            DB::table('live_sessions')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('live_sessions')->insert($row + ['id' => $id]);
        }
        return Shape::row('live_sessions', DB::table('live_sessions')->where('id', $id)->first());
    }

    public static function deleteFeedItem(Ctx $c, $d): array
    {
        $kind = $d['kind'] ?? '';
        if (! in_array($kind, ['announcement', 'live'], true)) {
            throw new RpcException('Invalid request', 422);
        }
        $table = $kind === 'live' ? 'live_sessions' : 'announcements';
        $id = self::uuid($d['id'] ?? null);
        $cid = DB::table($table)->where('id', $id)->value('course_id');
        if (! $cid) {
            throw new RpcException('Item unavailable.', 404);
        }
        $c->requireTeach($cid, 'learning.announce');
        DB::table($table)->where('id', $id)->delete();
        return ['ok' => true];
    }
}

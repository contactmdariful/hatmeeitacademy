<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\Comms;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Learning;
use App\Support\Rules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/lms.functions.ts. */
class LmsHandlers
{
    public static function routes(): array
    {
        $p = 'lib/lms.functions:';
        $m = [];
        foreach (['getMyCourseAccess', 'enrollFree', 'listMyCourses', 'getPlayer', 'setLessonComplete', 'getCurriculum', 'saveSection', 'saveLesson', 'deleteCurriculumItem',
            'listEnrollments', 'grantEnrollment', 'setEnrollmentStatus', 'deleteEnrollment', 'listCourseOptions'] as $fn) {
            $m[$p.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function uuid($v, string $what = 'id'): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException("Invalid {$what}", 422);
        }
        return strtolower($v);
    }

    private static function active(?object $e): bool
    {
        return $e && $e->status === 'active' && (! $e->expires_at || CarbonImmutable::parse($e->expires_at, 'UTC')->gt(now('UTC')));
    }

    // ---------------- Student ----------------

    public static function getMyCourseAccess(Ctx $c, $d): array
    {
        $e = DB::table('enrollments')->where('user_id', $c->uid())->where('course_id', self::uuid($d['courseId'] ?? null, 'course'))->first(['id', 'status', 'expires_at']);
        return ['enrolled' => self::active($e), 'enrollment' => Shape::row('enrollments', $e)];
    }

    public static function enrollFree(Ctx $c, $d): array
    {
        $c->requireStudent();
        $cid = self::uuid($d['courseId'] ?? null, 'course');
        $course = DB::table('courses')->where('id', $cid)->first(['id', 'status', 'price', 'sale_price', 'access_days']);
        if (! $course || $course->status !== 'published') {
            throw new RpcException('This course is not available.');
        }
        if (! Rules::isFree($course->price, $course->sale_price)) {
            throw new RpcException('This course requires payment. Online payment opens soon.');
        }
        \App\Support\Grants::assertEnrollmentOpen($cid);
        $existing = DB::table('enrollments')->where('user_id', $c->uid())->where('course_id', $cid)->first(['id', 'status']);
        if ($existing?->status === 'revoked') {
            throw new RpcException('Your access to this course was removed. Please contact support.');
        }
        $exp = Rules::accessExpiry($course->access_days);
        DB::table('enrollments')->updateOrInsert(['user_id' => $c->uid(), 'course_id' => $cid], ['status' => 'active', 'source' => 'free', 'expires_at' => $exp]);
        \App\Support\Grants::autoBatch($c->uid(), $cid);
        $row = DB::table('enrollments')->where('user_id', $c->uid())->where('course_id', $cid)->first(['id', 'status', 'expires_at']);
        Comms::staffEnrollment($row->id);
        return ['enrolled' => true, 'enrollment' => Shape::row('enrollments', $row)];
    }

    public static function listMyCourses(Ctx $c): array
    {
        $rows = DB::table('enrollments as e')->join('courses as co', 'co.id', '=', 'e.course_id')->where('e.user_id', $c->uid())->orderByDesc('e.created_at')
            ->get(['e.id', 'e.status', 'e.expires_at', 'e.created_at', 'e.completed_at', 'co.id as cid', 'co.title', 'co.slug', 'co.subtitle', 'co.cover_url', 'co.category_id']);
        if ($rows->isEmpty()) {
            return [];
        }
        $ids = $rows->pluck('cid')->unique();
        $total = DB::table('lessons')->whereIn('course_id', $ids)->where('is_published', 1)->selectRaw('course_id, count(*) n')->groupBy('course_id')->pluck('n', 'course_id');
        $done = DB::table('lesson_progress')->where('user_id', $c->uid())->whereIn('course_id', $ids)->selectRaw('course_id, count(*) n')->groupBy('course_id')->pluck('n', 'course_id');
        $cats = DB::table('course_categories')->whereIn('id', $rows->pluck('category_id')->filter())->pluck('name', 'id');
        $mentors = [];
        foreach (DB::table('course_mentors as cm')->join('mentors as m', 'm.id', '=', 'cm.mentor_id')->whereIn('cm.course_id', $ids)->get(['cm.course_id', 'm.name']) as $m) {
            $mentors[$m->course_id][] = ['mentor' => ['name' => $m->name]];
        }
        return $rows->map(function ($r) use ($total, $done, $cats, $mentors) {
            $e = Shape::row('enrollments', $r, ['id', 'status', 'expires_at', 'created_at', 'completed_at']);
            $e['course'] = ['id' => $r->cid, 'title' => $r->title, 'slug' => $r->slug, 'subtitle' => $r->subtitle, 'cover_url' => $r->cover_url,
                'category' => $r->category_id && isset($cats[$r->category_id]) ? ['name' => $cats[$r->category_id]] : null, 'course_mentors' => $mentors[$r->cid] ?? []];
            $e['active'] = self::active($r);
            $e['total'] = (int) ($total[$r->cid] ?? 0);
            $e['done'] = (int) ($done[$r->cid] ?? 0);
            return $e;
        })->all();
    }

    public static function getPlayer(Ctx $c, $d)
    {
        $course = DB::table('courses')->where('slug', (string) ($d['slug'] ?? ''))->first(['id', 'title', 'slug', 'status']);
        // RLS: unpublished courses are only visible to staff / assigned mentors.
        if (! $course || ($course->status !== 'published' && ! $c->can('courses.view') && ! $c->canTeach($course->id, 'mentor.dashboard'))) {
            return null;
        }
        $enrolled = $c->isEnrolled($course->id);
        $staff = $c->can('courses.view');
        $enr = DB::table('enrollments')->where('user_id', $c->uid())->where('course_id', $course->id)->first(['created_at']);
        $cert = DB::table('certificates')->where('user_id', $c->uid())->where('course_id', $course->id)->value('code');
        $sections = DB::table('course_sections')->where('course_id', $course->id)->orderBy('sort_order')->get(['id', 'title', 'sort_order']);
        $lq = DB::table('lessons')->where('course_id', $course->id)->where('is_published', 1)->orderBy('sort_order')->orderBy('created_at');
        $seeAll = $staff || $c->canTeach($course->id, 'mentor.dashboard');
        if (! $seeAll && ! $enrolled) {
            // Not enrolled: only free-preview lessons of a published course, and only for student accounts.
            $lq->where('is_preview', 1);
            if ($c->accessType() !== 'student' || $course->status !== 'published') {
                $lq->whereRaw('1 = 0');
            }
        }
        $lessons = $lq->get(['id', 'section_id', 'title', 'lesson_type', 'video_url', 'body', 'attachment_url', 'duration_minutes', 'is_preview', 'sort_order', 'created_at', 'drip_days', 'pass_percent']);
        $progress = DB::table('lesson_progress')->where('user_id', $c->uid())->where('course_id', $course->id)->pluck('lesson_id')->all();
        $now = now('UTC');
        $shaped = [];
        foreach ($lessons as $l) {
            $o = Shape::row('lessons', $l);
            $unlocks = (! $staff && $enr && $l->drip_days > 0 && ! $l->is_preview) ? Rules::dripUnlocksAt($enr->created_at, $l->drip_days) : null;
            if ($unlocks && $unlocks->gt($now)) {
                $o = array_merge($o, ['video_url' => null, 'body' => '', 'attachment_url' => null, 'locked' => true, 'unlocks_at' => $unlocks->format('Y-m-d\TH:i:s.v\Z')]);
            } else {
                $o = array_merge($o, ['locked' => false, 'unlocks_at' => null]);
            }
            // The player fetches the stream per lesson (lib/study.functions:playback); students never get raw video links.
            $o['has_video'] = (bool) \App\Support\Video::parse($l->video_url) && ! ($o['locked'] ?? false);
            if (! $seeAll) {
                $o['video_url'] = null;
            }
            $shaped[] = $o;
        }
        $secs = array_merge([['id' => null, 'title' => 'Lessons', 'sort_order' => -1]], $sections->map(fn ($s) => (array) $s)->all());
        $outline = [];
        foreach ($secs as $s) {
            $ls = array_values(array_filter($shaped, fn ($l) => ($l['section_id'] ?? null) === $s['id']));
            if ($ls) {
                $outline[] = ['id' => $s['id'], 'title' => $s['title'], 'lessons' => $ls];
            }
        }
        return ['course' => ['id' => $course->id, 'title' => $course->title, 'slug' => $course->slug], 'canLearn' => $enrolled || $staff, 'isStudent' => $enrolled,
            'certificateCode' => $cert, 'outline' => $outline, 'completed' => $progress];
    }

    public static function setLessonComplete(Ctx $c, $d): array
    {
        $c->requireStudent();
        $lid = self::uuid($d['lessonId'] ?? null, 'lesson');
        $l = DB::table('lessons')->where('id', $lid)->first(['id', 'course_id', 'is_published', 'drip_days', 'lesson_type']);
        if (! $l) {
            throw new RpcException('Lesson not found.', 404);
        }
        if (in_array($l->lesson_type, ['quiz', 'assignment'], true)) {
            throw new RpcException('Complete this lesson by submitting it.');
        }
        Learning::assertLessonOpen($c->uid(), $l);
        $done = (bool) ($d['done'] ?? false);
        $r = Learning::recordProgress($c->uid(), $l->id, $l->course_id, $done);
        return ['lessonId' => $l->id, 'done' => $done, 'courseComplete' => $r['complete'], 'certificateCode' => $r['certificateCode']];
    }

    // ---------------- Admin: curriculum ----------------

    public static function requireCurriculumAccess(Ctx $c, string $courseId, bool $write = true): void
    {
        if ($c->can($write ? 'courses.update' : 'courses.view')) {
            return;
        }
        if (! $c->canTeach($courseId, $write ? 'mentor.curriculum.manage' : 'mentor.dashboard')) {
            throw new RpcException('You do not have permission for this course.', 403);
        }
    }

    public static function curriculumOwner(string $kind, string $id): string
    {
        $cid = DB::table($kind === 'lesson' ? 'lessons' : 'course_sections')->where('id', $id)->value('course_id');
        if (! $cid) {
            throw new RpcException('Curriculum item unavailable.', 404);
        }
        return $cid;
    }

    public static function getCurriculum(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null, 'course');
        self::requireCurriculumAccess($c, $cid, false);
        $course = DB::table('courses')->where('id', $cid)->first(['id', 'title', 'slug', 'status']);
        if (! $course) {
            throw new RpcException('Course not found', 404);
        }
        return ['course' => $course,
            'sections' => Shape::rows('course_sections', DB::table('course_sections')->where('course_id', $cid)->orderBy('sort_order')->get()),
            'lessons' => Shape::rows('lessons', DB::table('lessons')->where('course_id', $cid)->orderBy('sort_order')->orderBy('created_at')->get())];
    }

    private static function intIn($v, int $min, int $max, string $what): int
    {
        if (! is_int($v) && ! (is_string($v) && ctype_digit($v)) && ! (is_float($v) && floor($v) == $v)) {
            throw new RpcException("Invalid {$what}", 422);
        }
        $v = (int) $v;
        if ($v < $min || $v > $max) {
            throw new RpcException("Invalid {$what}", 422);
        }
        return $v;
    }

    public static function saveSection(Ctx $c, $d)
    {
        $cid = self::uuid($d['courseId'] ?? null, 'course');
        $title = trim((string) ($d['title'] ?? ''));
        if ($title === '' || mb_strlen($title) > 200) {
            throw new RpcException('Enter a section title', 422);
        }
        $row = ['course_id' => $cid, 'title' => $title, 'sort_order' => self::intIn($d['sort_order'] ?? 0, 0, 10000, 'order')];
        self::requireCurriculumAccess($c, $cid);
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (self::curriculumOwner('section', $id) !== $cid) {
                throw new RpcException('Section belongs to another course.');
            }
            DB::table('course_sections')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('course_sections')->insert($row + ['id' => $id]);
        }
        \App\Support\Cms::bumpRevision();
        return Shape::row('course_sections', DB::table('course_sections')->where('id', $id)->first());
    }

    public static function saveLesson(Ctx $c, $d)
    {
        $cid = self::uuid($d['courseId'] ?? null, 'course');
        self::requireCurriculumAccess($c, $cid);
        $title = trim((string) ($d['title'] ?? ''));
        if ($title === '' || mb_strlen($title) > 200) {
            throw new RpcException('Enter a lesson title', 422);
        }
        if (! in_array($d['lesson_type'] ?? null, ['video', 'text', 'quiz', 'assignment'], true)) {
            throw new RpcException('Invalid lesson type', 422);
        }
        $nn = fn ($k) => ($v = trim((string) ($d[$k] ?? ''))) === '' ? null : $v;
        if (mb_strlen((string) ($d['body'] ?? '')) > 50000) {
            throw new RpcException('Lesson text is too long', 422);
        }
        $row = [
            'course_id' => $cid, 'section_id' => ! empty($d['section_id']) ? self::uuid($d['section_id']) : null, 'title' => $title, 'lesson_type' => $d['lesson_type'],
            'pass_percent' => self::intIn($d['pass_percent'] ?? 0, 0, 100, 'pass mark'), 'drip_days' => self::intIn($d['drip_days'] ?? 0, 0, 3650, 'drip days'),
            'video_url' => mb_substr((string) $nn('video_url'), 0, 500) ?: null, 'body' => (string) ($d['body'] ?? ''), 'attachment_url' => mb_substr((string) $nn('attachment_url'), 0, 500) ?: null,
            'duration_minutes' => array_key_exists('duration_minutes', $d) && $d['duration_minutes'] !== null ? self::intIn($d['duration_minutes'], 0, 1000, 'duration') : null,
            'is_preview' => (bool) ($d['is_preview'] ?? false), 'is_published' => (bool) ($d['is_published'] ?? false), 'sort_order' => self::intIn($d['sort_order'] ?? 0, 0, 10000, 'order'),
        ];
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (self::curriculumOwner('lesson', $id) !== $cid) {
                throw new RpcException('Lesson belongs to another course.');
            }
            DB::table('lessons')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('lessons')->insert($row + ['id' => $id]);
        }
        \App\Support\Cms::bumpRevision();
        return Shape::row('lessons', DB::table('lessons')->where('id', $id)->first());
    }

    public static function deleteCurriculumItem(Ctx $c, $d): array
    {
        $kind = $d['kind'] ?? '';
        if (! in_array($kind, ['section', 'lesson'], true)) {
            throw new RpcException('Invalid request', 422);
        }
        $id = self::uuid($d['id'] ?? null);
        self::requireCurriculumAccess($c, self::curriculumOwner($kind, $id));
        try {
            DB::table($kind === 'section' ? 'course_sections' : 'lessons')->where('id', $id)->delete();
        } catch (\Illuminate\Database\QueryException $e) {
            throw new RpcException('Could not delete');
        }
        \App\Support\Cms::bumpRevision();
        return ['ok' => true];
    }

    // ---------------- Admin: enrollments ----------------

    public static function listEnrollments(Ctx $c, $d): array
    {
        $c->requirePermission('enrollments.view');
        $q = DB::table('enrollments as e')->leftJoin('courses as co', 'co.id', '=', 'e.course_id')->leftJoin('profiles as p', 'p.id', '=', 'e.user_id')
            ->orderByDesc('e.created_at')->orderBy('e.id')->limit(50000);
        if (! empty($d['courseId'])) {
            $q->where('e.course_id', self::uuid($d['courseId']));
        }
        return $q->get(['e.id', 'e.status', 'e.source', 'e.expires_at', 'e.created_at', 'e.completed_at', 'e.note', 'e.user_id', 'co.id as cid', 'co.title as ctitle', 'co.slug as cslug',
            'p.full_name', 'p.email', 'p.phone'])->map(function ($r) {
                $o = Shape::row('enrollments', $r, ['id', 'status', 'source', 'expires_at', 'created_at', 'completed_at', 'note', 'user_id']);
                $o['course'] = $r->cid ? ['id' => $r->cid, 'title' => $r->ctitle, 'slug' => $r->cslug] : null;
                $o['student'] = $r->full_name !== null || $r->email !== null ? ['full_name' => $r->full_name, 'email' => $r->email, 'phone' => $r->phone] : null;
                return $o;
            })->all();
    }

    public static function audit(?string $actor, string $action, string $type, ?string $entity, array $details = []): void
    {
        DB::table('audit_logs')->insert(['actor_id' => $actor, 'action' => $action, 'entity_type' => $type, 'entity_id' => $entity, 'details' => json_encode($details, JSON_UNESCAPED_UNICODE)]);
    }

    public static function grantEnrollment(Ctx $c, $d)
    {
        $c->requirePermission('enrollments.manage');
        $cid = self::uuid($d['courseId'] ?? null, 'course');
        $note = trim((string) ($d['note'] ?? ''));
        if (mb_strlen($note) < 3 || mb_strlen($note) > 500) {
            throw new RpcException('Enter a reason for granting access.', 422);
        }
        $ident = AuthHandlers::parseIdentifier((string) ($d['identifier'] ?? ''));
        if (! $ident) {
            throw new RpcException('Enter a valid email or Bangladesh mobile number.');
        }
        $pid = DB::table('profiles')->where($ident[0], $ident[1])->value('id');
        if (! $pid) {
            throw new RpcException('No student found with that email or phone.');
        }
        $course = DB::table('courses')->where('id', $cid)->first(['id', 'access_days']);
        if (! $course) {
            throw new RpcException('Course not found', 404);
        }
        $days = isset($d['accessDays']) && $d['accessDays'] !== null ? self::intIn($d['accessDays'], 1, 3650, 'access days') : $course->access_days;
        $exp = Rules::accessExpiry($days);
        DB::table('enrollments')->updateOrInsert(['user_id' => $pid, 'course_id' => $cid], ['status' => 'active', 'source' => 'manual', 'granted_by' => $c->uid(), 'note' => $note, 'expires_at' => $exp]);
        \App\Support\Grants::autoBatch($pid, $cid);
        $row = DB::table('enrollments')->where('user_id', $pid)->where('course_id', $cid)->first(['id']);
        self::audit($c->uid(), 'enrollment.grant', 'enrollment', $row->id, ['course_id' => $cid, 'user_id' => $pid, 'reason' => $note, 'expires_at' => $exp?->format('Y-m-d\TH:i:s.v\Z')]);
        Comms::staffEnrollment($row->id);
        return ['id' => $row->id];
    }

    public static function setEnrollmentStatus(Ctx $c, $d)
    {
        $c->requirePermission('enrollments.manage');
        $id = self::uuid($d['id'] ?? null);
        $status = $d['status'] ?? '';
        if (! in_array($status, ['active', 'revoked'], true)) {
            throw new RpcException('Invalid status', 422);
        }
        if (! DB::table('enrollments')->where('id', $id)->exists()) {
            throw new RpcException('Could not update access');
        }
        DB::table('enrollments')->where('id', $id)->update(['status' => $status]);
        $row = DB::table('enrollments')->where('id', $id)->first(['id', 'status', 'user_id', 'course_id']);
        self::audit($c->uid(), 'enrollment.'.($status === 'active' ? 'restore' : 'revoke'), 'enrollment', $id, ['user_id' => $row->user_id, 'course_id' => $row->course_id]);
        return $row;
    }

    public static function deleteEnrollment(Ctx $c, $d): array
    {
        $c->requirePermission('enrollments.manage');
        $id = self::uuid($d['id'] ?? null);
        $e = DB::table('enrollments')->where('id', $id)->first(['id', 'user_id', 'course_id', 'source']);
        if (! $e) {
            throw new RpcException('Enrollment not found.', 404);
        }
        if (! in_array($e->source, ['manual', 'free'], true)) {
            throw new RpcException('Paid enrollments can only be revoked, so the payment record stays linked.');
        }
        DB::table('enrollments')->where('id', $id)->delete();
        self::audit($c->uid(), 'enrollment.cancel', 'enrollment', $id, ['user_id' => $e->user_id, 'course_id' => $e->course_id]);
        return ['ok' => true];
    }

    public static function listCourseOptions(Ctx $c): array
    {
        $c->requirePermission('courses.view');
        return DB::table('courses')->orderBy('title')->get(['id', 'title', 'status'])->all();
    }
}

<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Batches (cohorts) for live courses, batch-scoped live classes, join tracking and attendance. */
class BatchHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['adminBatches', 'saveBatch', 'deleteBatch', 'batchStudents', 'setBatchStudents', 'batchSessions',
            'attendanceSheet', 'markAttendance', 'attendanceReport', 'myLive', 'joinLive', 'adminLiveOverview'] as $fn) {
            $m['lib/batches.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->userId || ! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! Str::isUuid($v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    private static function date($v): ?string
    {
        $v = trim((string) $v);
        if ($v === '') {
            return null;
        }
        try {
            return CarbonImmutable::parse($v)->toDateString();
        } catch (\Throwable) {
            throw new RpcException('Enter a valid date', 422);
        }
    }

    /** Limits a live_sessions query (aliased as $alias) to classes a student may see: course-wide ones plus their own batch's. */
    public static function visibleToStudent($query, string $userId, string $alias = 'l')
    {
        $batchIds = DB::table('batch_students')->where('user_id', $userId)->pluck('batch_id')->all();
        return $query->where(fn ($q) => $q->whereNull($alias.'.batch_id')->when($batchIds, fn ($qq) => $qq->orWhereIn($alias.'.batch_id', $batchIds)));
    }

    /** Students never receive the raw link; they get a flag and fetch the link through joinLive() (which records attendance). */
    public static function hideLink(array $row): array
    {
        $row['has_link'] = ! empty($row['join_url']);
        $row['join_url'] = null;
        return $row;
    }

    // ---------------------------------------------------------------- admin: live classes overview

    /** All live classes across courses (last 60 days and everything upcoming) with batch name and attendance counts. */
    public static function adminLiveOverview(Ctx $c, $d): array
    {
        self::need($c, 'learning.announce');
        $since = now()->subDays(60)->toDateTimeString();
        $rows = DB::table('live_sessions as l')
            ->join('courses as c', 'c.id', '=', 'l.course_id')
            ->leftJoin('batches as b', 'b.id', '=', 'l.batch_id')
            ->where('l.starts_at', '>=', $since)
            ->orderBy('l.starts_at')
            ->limit(400)
            ->get(['l.id', 'l.course_id', 'l.title', 'l.starts_at', 'l.duration_minutes', 'l.join_url', 'l.recording_url', 'l.batch_id',
                'c.title as course_title', 'b.name as batch_name'])->all();
        $ids = array_map(fn ($r) => $r->id, $rows);
        $present = $ids ? DB::table('live_attendance')->whereIn('session_id', $ids)->whereIn('status', ['present', 'late'])
            ->groupBy('session_id')->select('session_id', DB::raw('count(*) as n'))->pluck('n', 'session_id')->all() : [];
        $out = array_map(fn ($r) => [
            'id' => $r->id, 'course_id' => $r->course_id, 'course_title' => $r->course_title, 'title' => $r->title,
            'starts_at' => $r->starts_at, 'duration_minutes' => (int) $r->duration_minutes, 'join_url' => $r->join_url,
            'recording_url' => $r->recording_url, 'batch_id' => $r->batch_id, 'batch_name' => $r->batch_name,
            'present' => (int) ($present[$r->id] ?? 0),
        ], $rows);
        $now = now()->toDateTimeString();
        $weekEnd = now()->addDays(7)->toDateTimeString();
        return [
            'sessions' => $out,
            'summary' => [
                'upcoming' => count(array_filter($rows, fn ($r) => $r->starts_at >= $now)),
                'thisWeek' => count(array_filter($rows, fn ($r) => $r->starts_at >= $now && $r->starts_at <= $weekEnd)),
                'runningBatches' => (int) DB::table('batches')->where('status', 'running')->count(),
                'openBatches' => (int) DB::table('batches')->where('status', 'upcoming')->count(),
            ],
        ];
    }

    // ---------------------------------------------------------------- admin: batches

    public static function adminBatches(Ctx $c, $d): array
    {
        self::need($c, 'courses.view');
        $cid = ! empty($d['courseId']) ? self::uuid($d['courseId']) : null;
        $rows = DB::table('batches as b')->join('courses as c', 'c.id', '=', 'b.course_id')
            ->when($cid, fn ($q) => $q->where('b.course_id', $cid))
            ->orderByRaw("field(b.status,'running','upcoming','completed')")->orderByDesc('b.starts_on')->limit(300)
            ->get(['b.*', 'c.title as course_title']);
        $ids = $rows->pluck('id')->all();
        $members = $ids ? DB::table('batch_students')->whereIn('batch_id', $ids)->selectRaw('batch_id, count(*) n')->groupBy('batch_id')->pluck('n', 'batch_id') : collect();
        $sessions = $ids ? DB::table('live_sessions')->whereIn('batch_id', $ids)->selectRaw('batch_id, count(*) n')->groupBy('batch_id')->pluck('n', 'batch_id') : collect();
        $courses = DB::table('courses')->orderBy('title')->get(['id', 'title', 'delivery']);
        return [
            'batches' => $rows->map(fn ($b) => [
                'id' => $b->id, 'course_id' => $b->course_id, 'course_title' => $b->course_title, 'name' => $b->name, 'starts_on' => $b->starts_on, 'ends_on' => $b->ends_on,
                'capacity' => $b->capacity, 'status' => $b->status, 'schedule_text' => $b->schedule_text,
                'students' => (int) ($members[$b->id] ?? 0), 'sessions' => (int) ($sessions[$b->id] ?? 0),
            ])->all(),
            'courses' => $courses->all(),
        ];
    }

    public static function saveBatch(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        $name = trim((string) ($d['name'] ?? ''));
        if ($name === '' || mb_strlen($name) > 150) {
            throw new RpcException('Enter a batch name', 422);
        }
        $status = in_array($d['status'] ?? null, ['upcoming', 'running', 'completed'], true) ? $d['status'] : 'upcoming';
        $cap = isset($d['capacity']) && $d['capacity'] !== '' && $d['capacity'] !== null ? max(1, (int) $d['capacity']) : null;
        $row = ['name' => $name, 'starts_on' => self::date($d['starts_on'] ?? ''), 'ends_on' => self::date($d['ends_on'] ?? ''), 'capacity' => $cap,
            'status' => $status, 'schedule_text' => mb_substr(trim((string) ($d['schedule_text'] ?? '')), 0, 255)];
        if ($row['starts_on'] && $row['ends_on'] && $row['ends_on'] < $row['starts_on']) {
            throw new RpcException('End date is before the start date', 422);
        }
        if (! empty($d['id'])) {
            $id = self::uuid($d['id']);
            if (! DB::table('batches')->where('id', $id)->exists()) {
                throw new RpcException('Batch not found', 404);
            }
            if ($cap !== null && DB::table('batch_students')->where('batch_id', $id)->count() > $cap) {
                throw new RpcException('Capacity is below the number of students already in this batch', 422);
            }
            DB::table('batches')->where('id', $id)->update($row);
        } else {
            $cid = self::uuid($d['courseId'] ?? $d['course_id'] ?? null);
            if (! DB::table('courses')->where('id', $cid)->exists()) {
                throw new RpcException('Course not found', 404);
            }
            $id = (string) Str::uuid();
            DB::table('batches')->insert($row + ['id' => $id, 'course_id' => $cid]);
        }
        return ['id' => $id];
    }

    public static function deleteBatch(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        $id = self::uuid($d['id'] ?? null);
        // A batch with students or classes is never deleted: its classes would otherwise turn course-wide and leak to other batches.
        if (DB::table('batch_students')->where('batch_id', $id)->exists() || DB::table('live_sessions')->where('batch_id', $id)->exists()) {
            throw new RpcException('এই ব্যাচে স্টুডেন্ট বা ক্লাস আছে, তাই ডিলিট করা যাবে না। এর বদলে ব্যাচটি "Completed" (বন্ধ) করে দিন।', 422);
        }
        DB::table('batches')->where('id', $id)->delete();
        return ['ok' => true];
    }

    public static function batchStudents(Ctx $c, $d): array
    {
        self::need($c, 'enrollments.view');
        $id = self::uuid($d['batchId'] ?? null);
        $b = DB::table('batches')->where('id', $id)->first();
        if (! $b) {
            throw new RpcException('Batch not found', 404);
        }
        $members = DB::table('batch_students as bs')->join('profiles as p', 'p.id', '=', 'bs.user_id')->where('bs.batch_id', $id)->orderBy('p.full_name')
            ->get(['p.id', 'p.full_name', 'p.email', 'p.phone', 'bs.joined_at']);
        $taken = DB::table('batch_students as bs')->join('batches as b2', 'b2.id', '=', 'bs.batch_id')->where('b2.course_id', $b->course_id)->pluck('bs.user_id');
        $candidates = DB::table('enrollments as e')->join('profiles as p', 'p.id', '=', 'e.user_id')->where('e.course_id', $b->course_id)->where('e.status', 'active')
            ->whereNotIn('p.id', $taken)->orderBy('p.full_name')->limit(500)->get(['p.id', 'p.full_name', 'p.email', 'p.phone']);
        return ['batch' => ['id' => $b->id, 'name' => $b->name, 'capacity' => $b->capacity, 'course_id' => $b->course_id], 'members' => $members->all(), 'candidates' => $candidates->all()];
    }

    /** Add enrolled students to a batch and/or take students out. A student sits in one batch per course. */
    public static function setBatchStudents(Ctx $c, $d): array
    {
        self::need($c, 'enrollments.manage');
        $id = self::uuid($d['batchId'] ?? null);
        $b = DB::table('batches')->where('id', $id)->first();
        if (! $b) {
            throw new RpcException('Batch not found', 404);
        }
        $add = array_values(array_unique(array_filter((array) ($d['add'] ?? []), fn ($v) => is_string($v) && Str::isUuid($v))));
        $remove = array_values(array_unique(array_filter((array) ($d['remove'] ?? []), fn ($v) => is_string($v) && Str::isUuid($v))));
        return DB::transaction(function () use ($b, $id, $add, $remove) {
            $removed = $remove ? DB::table('batch_students')->where('batch_id', $id)->whereIn('user_id', $remove)->delete() : 0;
            $added = 0;
            $skipped = 0;
            $count = DB::table('batch_students')->where('batch_id', $id)->count();
            foreach ($add as $uid) {
                $enrolled = DB::table('enrollments')->where('user_id', $uid)->where('course_id', $b->course_id)->where('status', 'active')->exists();
                $other = DB::table('batch_students as bs')->join('batches as b2', 'b2.id', '=', 'bs.batch_id')->where('b2.course_id', $b->course_id)->where('bs.user_id', $uid)->exists();
                if (! $enrolled || $other || ($b->capacity !== null && $count >= $b->capacity)) {
                    $skipped++;
                    continue;
                }
                DB::table('batch_students')->insert(['batch_id' => $id, 'user_id' => $uid]);
                $added++;
                $count++;
            }
            return ['added' => $added, 'removed' => $removed, 'skipped' => $skipped];
        });
    }

    public static function batchSessions(Ctx $c, $d): array
    {
        self::need($c, 'courses.view');
        $id = self::uuid($d['batchId'] ?? null);
        $rows = DB::table('live_sessions as s')->where('s.batch_id', $id)->orderBy('s.starts_at')
            ->get(['s.id', 's.title', 's.starts_at', 's.duration_minutes', 's.join_url', 's.recording_url']);
        $att = $rows->isNotEmpty() ? DB::table('live_attendance')->whereIn('session_id', $rows->pluck('id'))->whereIn('status', ['present', 'late'])->selectRaw('session_id, count(*) n')->groupBy('session_id')->pluck('n', 'session_id') : collect();
        return $rows->map(fn ($s) => (array) $s + ['present' => (int) ($att[$s->id] ?? 0)])->all();
    }

    // ---------------------------------------------------------------- admin: attendance

    private static function rosterQuery(object $s)
    {
        if ($s->batch_id) {
            return DB::table('batch_students as bs')->join('profiles as p', 'p.id', '=', 'bs.user_id')->where('bs.batch_id', $s->batch_id);
        }
        return DB::table('enrollments as e')->join('profiles as p', 'p.id', '=', 'e.user_id')->where('e.course_id', $s->course_id)->where('e.status', 'active');
    }

    public static function attendanceSheet(Ctx $c, $d): array
    {
        $sid = self::uuid($d['sessionId'] ?? null);
        $s = DB::table('live_sessions')->where('id', $sid)->first();
        if (! $s) {
            throw new RpcException('Class not found', 404);
        }
        $c->requireTeach($s->course_id, 'learning.announce');
        $att = DB::table('live_attendance')->where('session_id', $sid)->get()->keyBy('user_id');
        $roster = self::rosterQuery($s)->orderBy('p.full_name')->get(['p.id', 'p.full_name', 'p.email', 'p.phone']);
        return [
            'session' => ['id' => $s->id, 'title' => $s->title, 'starts_at' => $s->starts_at, 'batch_id' => $s->batch_id],
            'students' => $roster->map(fn ($p) => ['id' => $p->id, 'full_name' => $p->full_name, 'email' => $p->email, 'phone' => $p->phone,
                'status' => $att[$p->id]->status ?? null, 'source' => $att[$p->id]->source ?? null, 'joined_at' => $att[$p->id]->joined_at ?? null])->all(),
        ];
    }

    public static function markAttendance(Ctx $c, $d): array
    {
        $sid = self::uuid($d['sessionId'] ?? null);
        $s = DB::table('live_sessions')->where('id', $sid)->first();
        if (! $s) {
            throw new RpcException('Class not found', 404);
        }
        $c->requireTeach($s->course_id, 'learning.announce');
        $n = 0;
        foreach ((array) ($d['marks'] ?? []) as $m) {
            $uid = $m['userId'] ?? null;
            $st = $m['status'] ?? null;
            if (! is_string($uid) || ! Str::isUuid($uid) || ! in_array($st, ['present', 'late', 'absent', 'clear'], true)) {
                continue;
            }
            if (! self::rosterQuery($s)->where('p.id', $uid)->exists()) {
                continue;
            }
            if ($st === 'clear') {
                DB::table('live_attendance')->where('session_id', $sid)->where('user_id', $uid)->delete();
            } else {
                DB::table('live_attendance')->upsert([['session_id' => $sid, 'user_id' => $uid, 'status' => $st, 'source' => 'manual', 'joined_at' => null]], ['session_id', 'user_id'], ['status', 'source']);
            }
            $n++;
        }
        return ['saved' => $n];
    }

    public static function attendanceReport(Ctx $c, $d): array
    {
        self::need($c, 'courses.view');
        $bid = ! empty($d['batchId']) ? self::uuid($d['batchId']) : null;
        $cid = ! empty($d['courseId']) ? self::uuid($d['courseId']) : null;
        if (! $bid && ! $cid) {
            throw new RpcException('Pick a course or batch', 422);
        }
        if ($bid) {
            $cid = DB::table('batches')->where('id', $bid)->value('course_id');
        }
        $sessions = DB::table('live_sessions')->where('course_id', $cid)->when($bid, fn ($q) => $q->where('batch_id', $bid))
            ->where('starts_at', '<=', now())->orderBy('starts_at')->get(['id', 'title', 'starts_at']);
        $stu = $bid
            ? DB::table('batch_students as bs')->join('profiles as p', 'p.id', '=', 'bs.user_id')->where('bs.batch_id', $bid)
            : DB::table('enrollments as e')->join('profiles as p', 'p.id', '=', 'e.user_id')->where('e.course_id', $cid)->where('e.status', 'active');
        $students = $stu->orderBy('p.full_name')->get(['p.id', 'p.full_name', 'p.email', 'p.phone']);
        $att = $sessions->isNotEmpty() ? DB::table('live_attendance')->whereIn('session_id', $sessions->pluck('id'))->whereIn('status', ['present', 'late'])->get(['session_id', 'user_id'])->groupBy('user_id') : collect();
        $total = $sessions->count();
        return [
            'sessions' => $sessions->all(), 'total' => $total,
            'students' => $students->map(function ($p) use ($att, $total) {
                $n = isset($att[$p->id]) ? $att[$p->id]->count() : 0;
                return ['id' => $p->id, 'full_name' => $p->full_name, 'email' => $p->email, 'phone' => $p->phone, 'attended' => $n, 'percent' => $total ? (int) round($n * 100 / $total) : null];
            })->all(),
        ];
    }

    // ---------------------------------------------------------------- student

    /** Live classes the signed-in student may see: all their enrolled courses; batch classes only for their own batch. */
    public static function myLive(Ctx $c, $d): array
    {
        $uid = $c->uid();
        $courseIds = DB::table('enrollments')->where('user_id', $uid)->where('status', 'active')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->pluck('course_id')->all();
        if (! $courseIds) {
            return ['sessions' => [], 'batches' => []];
        }
        $myBatches = DB::table('batch_students as bs')->join('batches as b', 'b.id', '=', 'bs.batch_id')->where('bs.user_id', $uid)->whereIn('b.course_id', $courseIds)
            ->get(['b.id', 'b.course_id', 'b.name', 'b.schedule_text', 'b.starts_on', 'b.ends_on']);
        $batchIds = $myBatches->pluck('id')->all();
        $from = now()->subHours(36);
        $rows = DB::table('live_sessions as s')->join('courses as co', 'co.id', '=', 's.course_id')->whereIn('s.course_id', $courseIds)
            ->where(fn ($q) => $q->whereNull('s.batch_id')->when($batchIds, fn ($qq) => $qq->orWhereIn('s.batch_id', $batchIds)))
            ->where('s.starts_at', '>=', $from)->orderBy('s.starts_at')->limit(60)
            ->get(['s.id', 's.course_id', 's.batch_id', 's.title', 's.starts_at', 's.duration_minutes', 's.join_url', 's.recording_url', 'co.title as course_title', 'co.slug as course_slug']);
        $mine = $rows->isNotEmpty() ? DB::table('live_attendance')->where('user_id', $uid)->whereIn('session_id', $rows->pluck('id'))->pluck('status', 'session_id') : collect();
        $now = CarbonImmutable::now('UTC');
        return [
            'batches' => $myBatches->all(),
            'sessions' => $rows->map(function ($s) use ($now, $mine) {
                $start = CarbonImmutable::parse($s->starts_at, 'UTC');
                $end = $start->addMinutes((int) $s->duration_minutes);
                $open = $now >= $start->subMinutes(15) && $now <= $end->addMinutes(30);
                return ['id' => $s->id, 'course_id' => $s->course_id, 'course_title' => $s->course_title, 'course_slug' => $s->course_slug, 'title' => $s->title,
                    'starts_at' => $s->starts_at, 'duration_minutes' => (int) $s->duration_minutes, 'has_link' => (bool) $s->join_url, 'can_join' => $open && (bool) $s->join_url,
                    'ended' => $now > $end, 'recording_url' => $now > $end ? $s->recording_url : null, 'attendance' => $mine[$s->id] ?? null];
            })->all(),
        ];
    }

    /** The join link is only handed out in the window around the class, and clicking it records attendance. */
    public static function joinLive(Ctx $c, $d): array
    {
        $uid = $c->uid();
        $sid = self::uuid($d['sessionId'] ?? null);
        $s = DB::table('live_sessions')->where('id', $sid)->first();
        if (! $s || ! $s->join_url) {
            throw new RpcException('This class has no join link yet.', 404);
        }
        $staff = $c->can('courses.view') || $c->canTeach($s->course_id, 'mentor.dashboard');
        if (! $staff) {
            if (! $c->isEnrolled($s->course_id)) {
                throw new RpcException('Enroll in this course to join its live classes.', 403);
            }
            if ($s->batch_id && ! DB::table('batch_students')->where('batch_id', $s->batch_id)->where('user_id', $uid)->exists()) {
                throw new RpcException('This class is for another batch.', 403);
            }
        }
        $start = CarbonImmutable::parse($s->starts_at, 'UTC');
        $end = $start->addMinutes((int) $s->duration_minutes);
        $now = CarbonImmutable::now('UTC');
        if (! $staff && ($now < $start->subMinutes(15) || $now > $end->addMinutes(30))) {
            throw new RpcException($now < $start ? 'The class has not opened yet. You can join 15 minutes before it starts.' : 'This class has ended.', 422);
        }
        if (! $staff) {
            $late = $now > $start->addMinutes(10);
            $existing = DB::table('live_attendance')->where('session_id', $sid)->where('user_id', $uid)->first();
            if (! $existing) {
                DB::table('live_attendance')->insert(['session_id' => $sid, 'user_id' => $uid, 'status' => $late ? 'late' : 'present', 'source' => 'join', 'joined_at' => $now]);
            }
        }
        return ['url' => $s->join_url];
    }
}

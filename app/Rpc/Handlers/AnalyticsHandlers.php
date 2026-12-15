<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Learning analytics: completion, activity and where students drop off. */
class AnalyticsHandlers
{
    public static function routes(): array
    {
        return ['lib/analytics.functions:courseAnalytics' => [self::class, 'courseAnalytics'], 'lib/analytics.functions:analyticsOverview' => [self::class, 'analyticsOverview']];
    }

    public static function analyticsOverview(Ctx $c, $d): array
    {
        if (! $c->userId || ! $c->can('reports.view')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $week = now()->subDays(7);
        $courses = DB::table('courses')->where('status', 'published')->orderBy('title')->get(['id', 'title']);
        $enr = DB::table('enrollments')->where('status', 'active')->selectRaw('course_id, count(*) n, sum(completed_at is not null) done')->groupBy('course_id')->get()->keyBy('course_id');
        $act = DB::table('lesson_watch')->where('updated_at', '>=', $week)->selectRaw('course_id, count(distinct user_id) n')->groupBy('course_id')->pluck('n', 'course_id');
        $rating = DB::table('course_reviews')->where('status', 'published')->selectRaw('course_id, avg(rating) a, count(*) n')->groupBy('course_id')->get()->keyBy('course_id');
        return [
            'courses' => $courses->map(fn ($co) => [
                'id' => $co->id, 'title' => $co->title, 'enrolled' => (int) ($enr[$co->id]->n ?? 0), 'completed' => (int) ($enr[$co->id]->done ?? 0),
                'completion_rate' => ($enr[$co->id]->n ?? 0) ? (int) round(($enr[$co->id]->done ?? 0) * 100 / $enr[$co->id]->n) : 0,
                'active_7d' => (int) ($act[$co->id] ?? 0), 'rating' => isset($rating[$co->id]) ? round($rating[$co->id]->a, 1) : null,
            ])->all(),
            'active_students_7d' => (int) DB::table('lesson_watch')->where('updated_at', '>=', $week)->distinct()->count('user_id'),
        ];
    }

    public static function courseAnalytics(Ctx $c, $d): array
    {
        $cid = $d['courseId'] ?? null;
        if (! is_string($cid) || ! Str::isUuid($cid)) {
            throw new RpcException('Invalid request', 422);
        }
        if (! $c->can('reports.view')) {
            $c->requireTeach($cid, 'mentor.students.view');
        }
        $enrolled = DB::table('enrollments')->where('course_id', $cid)->where('status', 'active')->count();
        $lessons = DB::table('lessons as l')->leftJoin('course_sections as s', 's.id', '=', 'l.section_id')->where('l.course_id', $cid)->where('l.is_published', 1)
            ->orderBy('s.sort_order')->orderBy('l.sort_order')->get(['l.id', 'l.title', 'l.lesson_type']);
        $done = DB::table('lesson_progress')->where('course_id', $cid)->selectRaw('lesson_id, count(*) n')->groupBy('lesson_id')->pluck('n', 'lesson_id');
        $watchers = DB::table('lesson_watch')->where('course_id', $cid)->selectRaw('lesson_id, count(*) n, avg(case when duration>0 then least(watched/duration,1) end) a')->groupBy('lesson_id')->get()->keyBy('lesson_id');
        $prev = null;
        $rows = [];
        foreach ($lessons as $i => $l) {
            $n = (int) ($done[$l->id] ?? 0);
            $drop = $prev !== null && $prev > 0 ? max(0, (int) round(($prev - $n) * 100 / $prev)) : 0;
            $rows[] = ['id' => $l->id, 'title' => $l->title, 'type' => $l->lesson_type, 'completed' => $n, 'percent' => $enrolled ? (int) round($n * 100 / $enrolled) : 0,
                'avg_watched' => isset($watchers[$l->id]) && $watchers[$l->id]->a !== null ? (int) round($watchers[$l->id]->a * 100) : null, 'drop_from_prev' => $drop];
            $prev = $n;
        }
        $inactive = DB::table('enrollments as e')->where('e.course_id', $cid)->where('e.status', 'active')->whereNull('e.completed_at')
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('lesson_watch as w')->whereColumn('w.user_id', 'e.user_id')->where('w.course_id', $cid)->where('w.updated_at', '>=', now()->subDays(14)))
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('lesson_progress as p')->whereColumn('p.user_id', 'e.user_id')->where('p.course_id', $cid)->where('p.completed_at', '>=', now()->subDays(14)))->count();
        $exams = DB::table('exams')->where('course_id', $cid)->get(['id', 'title'])->map(function ($e) {
            $a = DB::table('exam_attempts')->where('exam_id', $e->id)->whereNotNull('submitted_at')->selectRaw('count(*) n, sum(passed) p, avg(score*100/nullif(total,0)) avg')->first();
            return ['title' => $e->title, 'attempts' => (int) $a->n, 'pass_rate' => $a->n ? (int) round($a->p * 100 / $a->n) : null, 'avg_percent' => $a->avg !== null ? (int) round($a->avg) : null];
        })->all();
        $cert = DB::table('certificates')->where('course_id', $cid)->where('revoked', 0)->count();
        return ['enrolled' => $enrolled, 'completed' => (int) DB::table('enrollments')->where('course_id', $cid)->whereNotNull('completed_at')->count(), 'inactive_14d' => $inactive,
            'certificates' => $cert, 'lessons' => $rows, 'exams' => $exams];
    }
}

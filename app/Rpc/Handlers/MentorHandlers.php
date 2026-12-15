<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Cms;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/mentor.functions.ts. */
class MentorHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['getMentorWorkspace', 'saveMentorProfile', 'getMentorTeaching', 'saveMentorPayoutAccount', 'getCompensationAdmin', 'saveCompensationTerms', 'approveMentorEarnings'] as $fn) {
            $m['lib/mentor.functions:'.$fn] = [self::class, $fn];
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

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    private static function requireMentor(Ctx $c): void
    {
        if ($c->accessType() !== 'mentor') {
            throw new RpcException('Mentor access required.', 403);
        }
    }

    private static function r2(float $v): float
    {
        return floor($v * 100 + 0.5) / 100;
    }

    public static function balances(array $entries, array $payouts): array
    {
        $sum = fn ($l) => self::r2(array_sum(array_map(fn ($r) => (float) $r['amount'], $l)));
        $approved = $sum(array_filter($entries, fn ($e) => ! empty($e['approved_at'])));
        $paid = $sum(array_filter($payouts, fn ($p) => $p['status'] === 'paid'));
        $reserved = $sum(array_filter($payouts, fn ($p) => in_array($p['status'], ['pending', 'approved'], true)));
        return ['pending' => $sum(array_filter($entries, fn ($e) => empty($e['approved_at']))), 'approved' => $approved, 'paid' => $paid, 'reserved' => $reserved,
            'available' => self::r2($approved - $paid - $reserved), 'total' => $sum($entries)];
    }

    public static function getMentorWorkspace(Ctx $c): array
    {
        self::requireMentor($c);
        $mentor = DB::table('mentors')->where('user_id', $c->uid())->first(['id', 'name', 'headline', 'bio', 'expertise', 'photo_url']);
        if (! $mentor) {
            return ['mentor' => null, 'courses' => [], 'earnings' => [], 'payouts' => [], 'account' => null, 'balances' => self::balances([], [])];
        }
        $courses = DB::table('course_mentors as cm')->join('courses as c', 'c.id', '=', 'cm.course_id')->where('cm.mentor_id', $mentor->id)->get(['c.id', 'c.title', 'c.slug', 'c.status', 'c.cover_url', 'c.delivery'])->map(fn ($r) => (array) $r)->all();
        $earnings = Shape::rows('mentor_earnings', DB::table('mentor_earnings')->where('mentor_id', $mentor->id)->orderByDesc('created_at')->orderBy('id')
            ->get(['id', 'course_id', 'event_type', 'percentage', 'eligible_revenue', 'amount', 'currency', 'eligible_at', 'approved_at', 'created_at']));
        $payouts = Shape::rows('mentor_payouts', DB::table('mentor_payouts')->where('mentor_id', $mentor->id)->orderByDesc('created_at')->orderBy('id')
            ->get(['id', 'period_start', 'period_end', 'amount', 'status', 'paid_at', 'reference', 'approved_at']));
        $account = DB::table('mentor_payout_accounts')->where('mentor_id', $mentor->id)->first(['method', 'account_name', 'account_number', 'bank_name', 'routing_number']);
        return ['mentor' => (array) $mentor, 'courses' => $courses, 'earnings' => $earnings, 'payouts' => $payouts, 'account' => $account ? (array) $account : null, 'balances' => self::balances($earnings, $payouts)];
    }

    public static function saveMentorProfile(Ctx $c, $d)
    {
        self::requireMentor($c);
        self::need($c, 'mentor.profile.update');
        $name = trim((string) ($d['name'] ?? ''));
        $head = trim((string) ($d['headline'] ?? ''));
        $bio = trim((string) ($d['bio'] ?? ''));
        $exp = trim((string) ($d['expertise'] ?? ''));
        $photo = trim((string) ($d['photo_url'] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 150 || mb_strlen($head) > 300 || mb_strlen($bio) > 10000 || mb_strlen($exp) > 2000
            || ($photo !== '' && (mb_strlen($photo) > 500 || ! preg_match('#^https?://\S+$#', $photo)))) {
            throw new RpcException('Check the profile fields (HTTPS image link only).', 422);
        }
        $m = DB::table('mentors')->where('user_id', $c->uid())->first();
        if (! $m) {
            throw new RpcException('Could not save mentor profile.');
        }
        DB::table('mentors')->where('id', $m->id)->update(['name' => $name, 'headline' => $head, 'bio' => $bio, 'expertise' => $exp, 'photo_url' => $photo ?: null]);
        Cms::auditRow($c->uid(), 'update', 'mentors', $m->id);
        Cms::bumpRevision();
        return (array) DB::table('mentors')->where('id', $m->id)->first(['id', 'name', 'headline', 'bio', 'expertise', 'photo_url']);
    }

    public static function getMentorTeaching(Ctx $c): array
    {
        self::requireMentor($c);
        self::need($c, 'mentor.dashboard');
        $empty = ['students' => [], 'lessons' => [], 'live' => [], 'announcements' => [], 'submissions' => [], 'quizAttempts' => [], 'courseStats' => []];
        $mid = DB::table('mentors')->where('user_id', $c->uid())->value('id');
        if (! $mid) {
            return $empty;
        }
        $ids = DB::table('course_mentors')->where('mentor_id', $mid)->pluck('course_id')->all();
        if (! $ids) {
            return $empty;
        }
        $lessons = DB::table('lessons')->whereIn('course_id', $ids)->orderBy('id')->get(['id', 'course_id', 'title', 'lesson_type', 'is_published', 'attachment_url']);
        $ann = $c->can('learning.announce');
        $view = $c->can('mentor.students.view');
        $live = $ann ? DB::table('live_sessions')->whereIn('course_id', $ids)->orderBy('starts_at')->orderBy('id')->get(['id', 'course_id', 'title', 'starts_at', 'duration_minutes', 'join_url', 'recording_url']) : collect();
        $anns = $ann ? DB::table('announcements')->whereIn('course_id', $ids)->orderByDesc('created_at')->orderBy('id')->get(['id', 'course_id', 'title', 'body', 'created_at']) : collect();
        $enr = $view ? DB::table('enrollments')->whereIn('course_id', $ids)->orderBy('id')->get(['id', 'user_id', 'course_id', 'status', 'expires_at', 'created_at']) : collect();
        $prog = $view ? DB::table('lesson_progress')->whereIn('course_id', $ids)->orderBy('user_id')->orderBy('lesson_id')->get(['user_id', 'course_id', 'lesson_id']) : collect();
        $subs = $c->can('learning.grade') ? DB::table('assignment_submissions')->whereIn('course_id', $ids)->orderByDesc('updated_at')->orderBy('id')
            ->get(['id', 'user_id', 'course_id', 'lesson_id', 'body', 'link_url', 'status', 'grade', 'feedback', 'created_at', 'updated_at']) : collect();
        $quiz = $view ? DB::table('quiz_attempts')->whereIn('course_id', $ids)->orderByDesc('created_at')->orderBy('id')->get(['id', 'user_id', 'course_id', 'lesson_id', 'score', 'total', 'passed', 'created_at']) : collect();
        $userIds = $enr->pluck('user_id')->merge($subs->pluck('user_id'))->unique()->values();
        $profiles = $userIds->isEmpty() ? collect() : DB::table('profiles')->whereIn('id', $userIds)->get(['id', 'full_name', 'avatar_url']);
        $now = now('UTC');
        $activeEnr = $enr->filter(fn ($e) => $e->status === 'active' && (! $e->expires_at || CarbonImmutable::parse($e->expires_at, 'UTC')->gt($now)));
        $enrShaped = Shape::rows('enrollments', $enr);
        $stats = array_map(function ($id) use ($lessons, $activeEnr, $prog) {
            $published = $lessons->where('course_id', $id)->where('is_published', 1)->pluck('id')->all();
            $learners = $activeEnr->where('course_id', $id);
            $pct = 0;
            if ($published && $learners->count()) {
                $done = 0;
                foreach ($learners as $e) {
                    $done += count(array_unique(array_intersect($prog->where('course_id', $id)->where('user_id', $e->user_id)->pluck('lesson_id')->all(), $published)));
                }
                $pct = (int) floor($done / (count($published) * $learners->count()) * 100 + 0.5);
            }
            return ['courseId' => $id, 'students' => $learners->count(), 'lessons' => $lessons->where('course_id', $id)->count(), 'progress' => $pct];
        }, $ids);
        return [
            'students' => $profiles->map(fn ($p) => ['id' => $p->id, 'full_name' => $p->full_name, 'avatar_url' => $p->avatar_url,
                'enrollments' => array_values(array_filter($enrShaped, fn ($e) => $e['user_id'] === $p->id)), 'active' => $activeEnr->contains('user_id', $p->id)])->all(),
            'lessons' => Shape::rows('lessons', $lessons), 'live' => Shape::rows('live_sessions', $live), 'announcements' => Shape::rows('announcements', $anns),
            'submissions' => Shape::rows('assignment_submissions', $subs), 'quizAttempts' => Shape::rows('quiz_attempts', $quiz), 'courseStats' => $stats,
        ];
    }

    public static function saveMentorPayoutAccount(Ctx $c, $d)
    {
        self::requireMentor($c);
        $method = $d['method'] ?? '';
        $name = trim((string) ($d['account_name'] ?? ''));
        $num = trim((string) ($d['account_number'] ?? ''));
        $bank = trim((string) ($d['bank_name'] ?? ''));
        $route = trim((string) ($d['routing_number'] ?? ''));
        if (! in_array($method, ['bank', 'bkash', 'nagad', 'rocket'], true) || mb_strlen($name) < 2 || mb_strlen($name) > 120 || mb_strlen($num) < 5 || mb_strlen($num) > 80 || mb_strlen($bank) > 120 || mb_strlen($route) > 40) {
            throw new RpcException('Check the payout details', 422);
        }
        $mid = DB::table('mentors')->where('user_id', $c->uid())->value('id');
        if (! $mid) {
            throw new RpcException('Ask the Academy to link your mentor profile.');
        }
        DB::table('mentor_payout_accounts')->updateOrInsert(['mentor_id' => $mid], ['method' => $method, 'account_name' => $name, 'account_number' => $num, 'bank_name' => $bank, 'routing_number' => $route, 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'mentor.payout_account.update', 'mentor', $mid, ['method' => $method]);
        return (array) DB::table('mentor_payout_accounts')->where('mentor_id', $mid)->first(['method', 'account_name', 'account_number', 'bank_name', 'routing_number']);
    }

    public static function getCompensationAdmin(Ctx $c): array
    {
        self::need($c, 'mentors.compensation.view');
        return [
            'terms' => Shape::rows('mentor_compensation_terms', DB::table('mentor_compensation_terms')->get()),
            'earnings' => Shape::rows('mentor_earnings', DB::table('mentor_earnings')->orderByDesc('created_at')->orderBy('id')
                ->get(['id', 'mentor_id', 'course_id', 'order_id', 'event_type', 'percentage', 'eligible_revenue', 'amount', 'currency', 'eligible_at', 'approved_at', 'created_at'])),
            'assignments' => DB::table('course_mentors')->get(['course_id', 'mentor_id'])->map(fn ($r) => (array) $r)->all(),
            'accounts' => DB::table('mentor_payout_accounts')->get(['mentor_id', 'method', 'account_name', 'account_number', 'bank_name', 'routing_number'])->map(fn ($r) => (array) $r)->all(),
        ];
    }

    public static function saveCompensationTerms(Ctx $c, $d)
    {
        self::need($c, 'mentors.compensation.manage');
        $course = self::uuid($d['courseId'] ?? null);
        $mentor = self::uuid($d['mentorId'] ?? null);
        $pct = $d['percentage'] ?? null;
        $hold = $d['holdDays'] ?? null;
        $sched = $d['settlementDays'] ?? null;
        if (! is_numeric($pct) || $pct < 0 || $pct > 100 || ! is_int($hold) || $hold < 0 || $hold > 3650 || ! is_int($sched) || $sched < 1 || $sched > 365 || ! is_bool($d['enabled'] ?? null)) {
            throw new RpcException('Invalid compensation terms', 422);
        }
        $enabled = $d['enabled'];
        DB::transaction(function () use ($c, $course, $mentor, $pct, $hold, $sched, $enabled) {
            DB::table('courses')->where('id', $course)->lockForUpdate()->first();
            if ($enabled && ! DB::table('course_mentors')->where('course_id', $course)->where('mentor_id', $mentor)->exists()) {
                throw new RpcException('Mentor must be assigned to this course');
            }
            $others = (float) DB::table('mentor_compensation_terms')->where('course_id', $course)->where('mentor_id', '<>', $mentor)->where('enabled', 1)->sum('percentage');
            if ($enabled && $pct + $others > 100) {
                throw new RpcException('Total mentor compensation exceeds 100 percent');
            }
            DB::table('mentor_compensation_terms')->updateOrInsert(['course_id' => $course, 'mentor_id' => $mentor],
                ['percentage' => $pct, 'hold_days' => $hold, 'settlement_days' => $sched, 'enabled' => $enabled ? 1 : 0, 'updated_by' => $c->uid()]);
            LmsHandlers::audit($c->uid(), 'compensation.terms', 'course', $course, ['mentor_id' => $mentor, 'percentage' => $pct, 'hold_days' => $hold, 'settlement_days' => $sched]);
        });
        return Shape::row('mentor_compensation_terms', DB::table('mentor_compensation_terms')->where('course_id', $course)->where('mentor_id', $mentor)->first());
    }

    public static function approveMentorEarnings(Ctx $c, $d): array
    {
        self::need($c, 'mentors.compensation.manage');
        $mentor = self::uuid($d['mentorId'] ?? null);
        $n = DB::transaction(function () use ($c, $mentor) {
            DB::table('mentors')->where('id', $mentor)->lockForUpdate()->first();
            $n = DB::table('mentor_earnings')->where('mentor_id', $mentor)->whereNull('approved_at')->where('eligible_at', '<=', now())->update(['approved_at' => now(), 'approved_by' => $c->uid()]);
            LmsHandlers::audit($c->uid(), 'earnings.approve', 'mentor', $mentor, ['entries' => $n]);
            return $n;
        });
        return ['approved' => $n];
    }
}

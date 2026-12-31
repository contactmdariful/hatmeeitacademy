<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Illuminate\Support\Facades\DB;

/** Admin mentor directory: one row per mentor with courses, students and earnings (numbers only; payout account details are never returned here). */
class MentorAdminHandlers
{
    public static function routes(): array
    {
        return ['lib/mentor-admin.functions:adminMentorDirectory' => [self::class, 'adminMentorDirectory']];
    }

    public static function adminMentorDirectory(Ctx $c, $d): array
    {
        if (! $c->userId || ! $c->can('mentors.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $canMoney = $c->can('mentors.compensation.view');
        $mentors = DB::table('mentors')->orderBy('sort_order')->orderBy('name')
            ->get(['id', 'user_id', 'name', 'slug', 'headline', 'photo_url', 'expertise', 'is_published'])->all();
        $links = DB::table('course_mentors as cm')->join('courses as c', 'c.id', '=', 'cm.course_id')
            ->get(['cm.mentor_id', 'c.id', 'c.title', 'c.status'])->groupBy('mentor_id');
        $enr = DB::table('course_mentors as cm')->join('enrollments as e', 'e.course_id', '=', 'cm.course_id')
            ->where('e.status', 'active')->groupBy('cm.mentor_id')
            ->select('cm.mentor_id', DB::raw('count(distinct e.user_id) as n'))->pluck('n', 'mentor_id')->all();
        $earn = $canMoney ? DB::table('mentor_earnings')->groupBy('mentor_id')
            ->select('mentor_id', DB::raw('sum(amount) as total'), DB::raw('sum(case when approved_at is null then amount else 0 end) as unapproved'))
            ->get()->keyBy('mentor_id') : collect();
        $pay = $canMoney ? DB::table('mentor_payouts')->groupBy('mentor_id', 'status')
            ->select('mentor_id', 'status', DB::raw('sum(amount) as total'))->get()->groupBy('mentor_id') : collect();
        $rows = array_map(function ($m) use ($links, $enr, $earn, $pay, $canMoney) {
            $cs = ($links[$m->id] ?? collect())->map(fn ($r) => ['id' => $r->id, 'title' => $r->title, 'status' => $r->status])->values()->all();
            $paid = 0.0;
            $due = 0.0;
            foreach (($pay[$m->id] ?? collect()) as $p) {
                if ($p->status === 'paid') {
                    $paid += (float) $p->total;
                } elseif (in_array($p->status, ['pending', 'approved'], true)) {
                    $due += (float) $p->total;
                }
            }
            return [
                'id' => $m->id, 'name' => $m->name, 'slug' => $m->slug, 'headline' => $m->headline, 'photo_url' => $m->photo_url,
                'expertise' => $m->expertise, 'published' => (bool) $m->is_published, 'has_login' => (bool) $m->user_id,
                'courses' => $cs, 'students' => (int) ($enr[$m->id] ?? 0),
                'earned' => $canMoney ? round((float) ($earn[$m->id]->total ?? 0), 2) : null,
                'paid' => $canMoney ? round($paid, 2) : null,
                'due' => $canMoney ? round($due, 2) : null,
            ];
        }, $mentors);
        return ['mentors' => $rows, 'canMoney' => $canMoney];
    }
}

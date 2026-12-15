<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/membership.functions.ts: plans, memberships, support tickets, course discussion. */
class MembershipHandlers
{
    private const PLAN_COLS = ['id', 'name', 'slug', 'summary', 'description', 'period', 'price', 'ticket_limit', 'response_hours', 'sort_order'];
    private const TICKET_COLS = ['id', 'ticket_number', 'subject', 'category', 'priority', 'status', 'due_at', 'first_response_at', 'last_activity_at', 'created_at', 'assigned_to', 'intake', 'staff_seen_at'];

    public static function routes(): array
    {
        $m = [];
        foreach (['listPlans', 'getPlan', 'listMyMemberships', 'listMyTickets', 'getTicket', 'createTicket', 'replyTicket', 'adminListTickets', 'listSupportStaff', 'updateTicket', 'deleteTicket',
            'adminListMemberships', 'adminPlanOptions', 'grantMembership', 'setMembershipStatus', 'listCoursePosts', 'createCoursePost', 'deleteCoursePost'] as $fn) {
            $m['lib/membership.functions:'.$fn] = [self::class, $fn];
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

    public static function active($m): bool
    {
        return $m && $m->status === 'active' && $m->expires_at && CarbonImmutable::parse($m->expires_at, 'UTC')->gt(now('UTC'));
    }

    private static function ticket($t): ?array
    {
        return Shape::row('support_tickets', $t, self::TICKET_COLS);
    }

    /** RLS port for support_tickets SELECT. */
    private static function ticketVisible(Ctx $c, object $t): bool
    {
        return $t->user_id === $c->userId || ($c->can('support.view') && ($t->intake === 'membership' || $t->assigned_to === $c->userId || $c->can('support.assign')));
    }

    // ---------------- Public plans ----------------

    public static function listPlans(): array
    {
        return Shape::rows('membership_plans', DB::table('membership_plans')->where('is_published', 1)->orderBy('sort_order')->get(self::PLAN_COLS));
    }

    public static function getPlan(Ctx $c, $d)
    {
        return Shape::row('membership_plans', DB::table('membership_plans')->where('slug', (string) ($d['slug'] ?? ''))->where('is_published', 1)->first(self::PLAN_COLS));
    }

    // ---------------- Student ----------------

    private static function membershipRow(object $m, ?object $plan, array $planCols): array
    {
        $o = Shape::row('memberships', $m, ['id', 'status', 'starts_at', 'expires_at']);
        $o['plan'] = $plan ? Shape::row('membership_plans', $plan, $planCols) : null;
        $o['active'] = self::active($m);
        return $o;
    }

    public static function listMyMemberships(Ctx $c): array
    {
        $rows = DB::table('memberships')->where('user_id', $c->uid())->orderByDesc('expires_at')->get();
        $plans = DB::table('membership_plans')->whereIn('id', $rows->pluck('plan_id'))->get()->keyBy('id');
        return $rows->map(fn ($m) => self::membershipRow($m, $plans[$m->plan_id] ?? null, ['id', 'name', 'slug', 'period', 'ticket_limit', 'response_hours']))->all();
    }

    public static function listMyTickets(Ctx $c): array
    {
        return Shape::rows('support_tickets', DB::table('support_tickets')->where('user_id', $c->uid())->orderByDesc('last_activity_at')->get(self::TICKET_COLS));
    }

    public static function getTicket(Ctx $c, $d)
    {
        $t = DB::table('support_tickets')->where('ticket_number', (string) ($d['number'] ?? ''))->first();
        if (! $t || ! self::ticketVisible($c, $t)) {
            return null;
        }
        $isStaff = $c->can('support.view');
        if (! $isStaff && $t->user_id !== $c->uid()) {
            return null;
        }
        $o = self::ticket($t) + ['user_id' => $t->user_id];
        if ($isStaff) {
            $cu = $t->user_id ? DB::table('profiles')->where('id', $t->user_id)->first(['full_name', 'email', 'phone']) : null;
            $o['customer'] = $cu ? (array) $cu : null;
        }
        $planName = $t->membership_id ? DB::table('memberships as m')->join('membership_plans as p', 'p.id', '=', 'm.plan_id')->where('m.id', $t->membership_id)->value('p.name') : null;
        $o['plan'] = $t->membership_id ? ['plan' => $planName !== null ? ['name' => $planName] : null] : null;
        $q = DB::table('ticket_messages as m')->leftJoin('profiles as p', 'p.id', '=', 'm.author_id')->where('m.ticket_id', $t->id)->orderBy('m.created_at');
        if (! $isStaff) {
            $q->where('m.is_internal', 0);
        }
        $msgs = $q->get(['m.id', 'm.body', 'm.is_staff', 'm.is_internal', 'm.created_at', 'p.full_name'])
            ->map(fn ($r) => Shape::row('ticket_messages', $r, ['id', 'body', 'is_staff', 'is_internal', 'created_at']) + ['author' => $r->full_name !== null ? ['full_name' => $r->full_name] : null])->all();
        return ['ticket' => $o, 'messages' => $msgs, 'isStaff' => $isStaff];
    }

    private static function windowStart($startsAt, string $period): CarbonImmutable
    {
        $start = CarbonImmutable::parse($startsAt, 'UTC');
        $step = ['monthly' => 1, 'six_monthly' => 6, 'yearly' => 12][$period] ?? 1;
        $cur = $start;
        for ($i = 1; $i < 1000; $i++) {
            $next = $start->addMonthsNoOverflow($step * $i);
            if ($next->gt(now('UTC'))) {
                break;
            }
            $cur = $next;
        }
        return $cur;
    }

    public static function createTicket(Ctx $c, $d): array
    {
        $c->requireStudent();
        $subject = trim((string) ($d['subject'] ?? ''));
        $body = trim((string) ($d['body'] ?? ''));
        $cat = $d['category'] ?? '';
        if (mb_strlen($subject) < 5 || mb_strlen($subject) > 200 || mb_strlen($body) < 10 || mb_strlen($body) > 5000 || ! in_array($cat, ['general', 'technical', 'billing', 'website', 'marketing', 'other'], true)) {
            throw new RpcException('Please add a subject (5+ characters), a category and details (10+ characters).', 422);
        }
        $ms = DB::table('memberships as m')->join('membership_plans as p', 'p.id', '=', 'm.plan_id')->where('m.user_id', $c->uid())
            ->get(['m.id', 'm.status', 'm.starts_at', 'm.expires_at', 'p.period', 'p.ticket_limit', 'p.response_hours'])->filter(fn ($m) => self::active($m))->sortBy('response_hours');
        $active = $ms->first();
        if (! $active) {
            throw new RpcException('An active membership is needed to open a support ticket.');
        }
        $used = DB::table('support_tickets')->where('membership_id', $active->id)->where('created_at', '>=', self::windowStart($active->starts_at, $active->period))->count();
        if ($active->ticket_limit !== null && $used >= $active->ticket_limit) {
            throw new RpcException("You've used all {$active->ticket_limit} tickets for this billing period.");
        }
        $now = CarbonImmutable::now('UTC');
        $number = 'T'.$now->format('ymd').'-'.strtoupper(Str::random(5));
        $id = (string) Str::uuid();
        DB::transaction(function () use ($id, $number, $c, $active, $subject, $cat, $now, $body) {
            DB::table('support_tickets')->insert(['id' => $id, 'ticket_number' => $number, 'user_id' => $c->uid(), 'membership_id' => $active->id, 'subject' => $subject, 'category' => $cat, 'due_at' => $now->addHours((int) $active->response_hours)]);
            DB::table('ticket_messages')->insert(['id' => (string) Str::uuid(), 'ticket_id' => $id, 'author_id' => $c->uid(), 'body' => $body]);
        });
        Comms::notify('ticket_opened', $c->uid(), 'ticket_opened:'.$id, ['ticket_number' => $number, 'subject' => $subject, 'url' => Comms::siteOrigin().'/support/'.$number]);
        return ['number' => $number];
    }

    public static function replyTicket(Ctx $c, $d): array
    {
        $body = trim((string) ($d['body'] ?? ''));
        if ($body === '' || mb_strlen($body) > 5000) {
            throw new RpcException('Write a message (up to 5000 characters).', 422);
        }
        $internal = (bool) ($d['internal'] ?? false);
        $asStaff = (bool) ($d['asStaff'] ?? false);
        $t = DB::table('support_tickets')->where('id', self::uuid($d['ticketId'] ?? null))->first(['id', 'user_id', 'status', 'first_response_at', 'ticket_number', 'subject', 'intake', 'assigned_to']);
        if (! $t) {
            throw new RpcException('Ticket not found', 404);
        }
        $own = $t->user_id === $c->uid();
        $staff = (! $own || $internal || $asStaff) ? $c->can('support.reply') : false;
        if (! $own && ! $staff) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        if ($staff && $t->intake === 'live_chat' && $t->assigned_to !== $c->uid() && ! $c->can('support.assign')) {
            throw new RpcException('This conversation is not assigned to you.', 403);
        }
        if ($internal && ! $staff) {
            throw new RpcException('Only staff can add internal notes.', 403);
        }
        if ($own && ! $staff && $t->status === 'closed') {
            throw new RpcException('This ticket is closed. Please open a new one.');
        }
        if ($own && ! $staff) {
            $c->requireStudent();
        }
        $msgId = (string) Str::uuid();
        DB::table('ticket_messages')->insert(['id' => $msgId, 'ticket_id' => $t->id, 'author_id' => $c->uid(), 'body' => $body, 'is_staff' => $staff, 'is_internal' => $internal]);
        if ($staff && ! $internal && $t->user_id && $t->intake !== 'live_chat') {
            Comms::notify('ticket_reply', $t->user_id, 'ticket_reply:'.$msgId, ['ticket_number' => $t->ticket_number, 'subject' => $t->subject, 'url' => Comms::siteOrigin().'/support/'.$t->ticket_number]);
        }
        $patch = ['last_activity_at' => now()];
        if ($staff && ! $internal) {
            if (! $t->first_response_at) {
                $patch['first_response_at'] = now();
            }
            if ($t->status === 'open') {
                $patch['status'] = 'waiting_customer';
            }
        }
        if (! $staff && $t->status !== 'open') {
            $patch['status'] = 'open';
        }
        DB::table('support_tickets')->where('id', $t->id)->update($patch);
        return ['ok' => true, 'ticket' => self::ticket(DB::table('support_tickets')->where('id', $t->id)->first()), 'message' => ['id' => $msgId]];
    }

    // ---------------- Support staff ----------------

    public static function adminListTickets(Ctx $c, $d): array
    {
        $c->requirePermission('support.view');
        $q = DB::table('support_tickets as t')->leftJoin('profiles as cu', 'cu.id', '=', 't.user_id')->leftJoin('profiles as a', 'a.id', '=', 't.assigned_to')
            ->orderByDesc('t.last_activity_at')->limit(300);
        if (! $c->can('support.assign')) {
            $q->where(fn ($w) => $w->where('t.intake', 'membership')->orWhere('t.assigned_to', $c->uid())->orWhere('t.user_id', $c->uid()));
        }
        $status = $d['status'] ?? null;
        if ($status === 'active') {
            $q->whereIn('t.status', ['open', 'waiting_customer']);
        } elseif ($status && $status !== 'all') {
            $q->where('t.status', (string) $status);
        }
        if (! empty($d['mine'])) {
            $q->where('t.assigned_to', $c->uid());
        }
        $cols = array_map(fn ($x) => 't.'.$x, self::TICKET_COLS);
        return $q->get(array_merge($cols, ['cu.full_name as cfn', 'cu.email as cem', 'a.full_name as afn']))->map(fn ($r) => Shape::row('support_tickets', $r, self::TICKET_COLS)
            + ['customer' => $r->cfn !== null || $r->cem !== null ? ['full_name' => $r->cfn, 'email' => $r->cem] : null, 'assignee' => $r->afn !== null ? ['full_name' => $r->afn] : null])->all();
    }

    public static function listSupportStaff(Ctx $c): array
    {
        $c->requirePermission('support.view');
        $roleIds = DB::table('role_permissions')->where('permission_key', 'support.reply')->pluck('role_id')->merge(DB::table('roles')->where('key', 'super_admin')->pluck('id'));
        if ($roleIds->isEmpty()) {
            return [];
        }
        $ids = DB::table('user_roles')->whereIn('role_id', $roleIds)->pluck('user_id')->unique();
        return $ids->isEmpty() ? [] : DB::table('profiles')->whereIn('id', $ids)->orderBy('full_name')->get(['id', 'full_name', 'email'])->all();
    }

    public static function updateTicket(Ctx $c, $d)
    {
        $assignGiven = array_key_exists('assignedTo', $d);
        $c->requirePermission($assignGiven ? 'support.assign' : 'support.reply');
        if ($assignGiven && (! empty($d['status']) || ! empty($d['priority']))) {
            $c->requirePermission('support.reply');
        }
        $tid = self::uuid($d['ticketId'] ?? null);
        $status = $d['status'] ?? null;
        $prio = $d['priority'] ?? null;
        if (($status !== null && ! in_array($status, ['open', 'waiting_customer', 'resolved', 'closed'], true)) || ($prio !== null && ! in_array($prio, ['low', 'normal', 'high', 'urgent'], true))) {
            throw new RpcException('Invalid ticket update', 422);
        }
        $assignee = $assignGiven && $d['assignedTo'] !== null ? self::uuid($d['assignedTo']) : null;
        if ($assignee && ! (new Ctx($assignee))->can('support.reply')) {
            throw new RpcException('Assign an active authorised support account.');
        }
        $existing = DB::table('support_tickets')->where('id', $tid)->first(['id', 'intake', 'assigned_to', 'user_id']);
        if (! $existing || ! self::ticketVisible($c, $existing)) {
            throw new RpcException('Conversation unavailable.', 404);
        }
        if ($existing->intake === 'live_chat' && $existing->assigned_to !== $c->uid() && ! $c->can('support.assign')) {
            throw new RpcException('This conversation is not assigned to you.', 403);
        }
        $patch = ['last_activity_at' => now()];
        $log = [];
        if ($status) {
            $patch['status'] = $log['status'] = $status;
        }
        if ($prio) {
            $patch['priority'] = $log['priority'] = $prio;
        }
        if ($assignGiven) {
            $patch['assigned_to'] = $log['assigned_to'] = $assignee;
        }
        DB::table('support_tickets')->where('id', $tid)->update($patch);
        LmsHandlers::audit($c->uid(), 'ticket.update', 'support_ticket', $tid, $log);
        return self::ticket(DB::table('support_tickets')->where('id', $tid)->first());
    }

    public static function deleteTicket(Ctx $c, $d): array
    {
        $c->requirePermission('support.assign');
        $t = DB::table('support_tickets')->where('id', self::uuid($d['ticketId'] ?? null))->first(['id', 'ticket_number']);
        if (! $t) {
            throw new RpcException('Ticket not found.', 404);
        }
        DB::transaction(function () use ($t) {
            DB::table('ticket_messages')->where('ticket_id', $t->id)->delete();
            DB::table('support_guest_access')->where('ticket_id', $t->id)->delete();
            DB::table('support_tickets')->where('id', $t->id)->delete();
        });
        LmsHandlers::audit($c->uid(), 'ticket.delete', 'support_ticket', $t->id, ['ticket_number' => $t->ticket_number]);
        return ['id' => $t->id];
    }

    // ---------------- Membership admin ----------------

    public static function adminListMemberships(Ctx $c): array
    {
        $c->requirePermission('memberships.manage');
        $rows = DB::table('memberships')->orderByDesc('expires_at')->limit(500)->get();
        $users = DB::table('profiles')->whereIn('id', $rows->pluck('user_id'))->get(['id', 'full_name', 'email', 'phone'])->keyBy('id');
        $plans = DB::table('membership_plans')->whereIn('id', $rows->pluck('plan_id'))->get(['id', 'name', 'period'])->keyBy('id');
        return $rows->map(function ($m) use ($users, $plans) {
            $o = Shape::row('memberships', $m, ['id', 'status', 'source', 'starts_at', 'expires_at', 'note']);
            $u = $users[$m->user_id] ?? null;
            $p = $plans[$m->plan_id] ?? null;
            $o['user'] = $u ? ['full_name' => $u->full_name, 'email' => $u->email, 'phone' => $u->phone] : null;
            $o['plan'] = $p ? ['name' => $p->name, 'period' => $p->period] : null;
            $o['active'] = self::active($m);
            return $o;
        })->all();
    }

    public static function adminPlanOptions(Ctx $c): array
    {
        $c->requirePermission('memberships.manage');
        return DB::table('membership_plans')->orderBy('sort_order')->get(['id', 'name', 'period'])->all();
    }

    public static function grantMembership(Ctx $c, $d): array
    {
        $c->requirePermission('memberships.manage');
        $ident = trim((string) ($d['identifier'] ?? ''));
        if (mb_strlen($ident) < 3 || mb_strlen($ident) > 200) {
            throw new RpcException('Enter an email or phone number', 422);
        }
        $planId = self::uuid($d['planId'] ?? null);
        try {
            $exp = CarbonImmutable::parse((string) ($d['expiresAt'] ?? ''))->setTimezone('UTC');
        } catch (\Throwable $e) {
            throw new RpcException('Enter a valid expiry date', 422);
        }
        $uid = DB::table('profiles')->where(str_contains($ident, '@') ? 'email' : 'phone', strtolower($ident))->value('id');
        if (! $uid) {
            throw new RpcException('No student found with that email or phone.');
        }
        if ($exp->lte(now('UTC'))) {
            throw new RpcException('Expiry must be in the future.');
        }
        if (! DB::table('membership_plans')->where('id', $planId)->exists()) {
            throw new RpcException('Could not save membership');
        }
        DB::table('memberships')->updateOrInsert(['user_id' => $uid, 'plan_id' => $planId], ['status' => 'active', 'source' => 'staff', 'expires_at' => $exp, 'granted_by' => $c->uid(), 'note' => mb_substr((string) ($d['note'] ?? ''), 0, 500), 'starts_at' => now()]);
        $mid = DB::table('memberships')->where('user_id', $uid)->where('plan_id', $planId)->value('id');
        LmsHandlers::audit($c->uid(), 'membership.grant', 'membership', $mid, ['plan_id' => $planId, 'expires_at' => $exp->format('Y-m-d\TH:i:s.v\Z')]);
        return ['id' => $mid];
    }

    public static function setMembershipStatus(Ctx $c, $d): array
    {
        $c->requirePermission('memberships.manage');
        $status = $d['status'] ?? '';
        if (! in_array($status, ['active', 'cancelled'], true)) {
            throw new RpcException('Invalid status', 422);
        }
        $id = self::uuid($d['id'] ?? null);
        DB::table('memberships')->where('id', $id)->update(['status' => $status]);
        LmsHandlers::audit($c->uid(), 'membership.'.$status, 'membership', $id, []);
        return ['ok' => true];
    }

    // ---------------- Course discussion ----------------

    public static function listCoursePosts(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        $canModerate = $c->can('learning.announce');
        if (! $c->isEnrolled($cid) && ! $c->canTeach($cid, 'learning.announce')) {
            return ['threads' => [], 'me' => $c->uid(), 'canModerate' => $canModerate];
        }
        // Optional lesson filter: a question asked on a lesson shows there (replies follow their thread).
        $lessonId = ! empty($d['lessonId']) ? self::uuid($d['lessonId']) : null;
        $rows = DB::table('course_posts as p')->leftJoin('profiles as a', 'a.id', '=', 'p.user_id')->leftJoin('lessons as l', 'l.id', '=', 'p.lesson_id')->where('p.course_id', $cid)
            ->when($lessonId, fn ($q) => $q->where(fn ($w) => $w->where('p.lesson_id', $lessonId)->orWhereIn('p.parent_id', DB::table('course_posts')->where('lesson_id', $lessonId)->whereNull('parent_id')->select('id'))))
            ->orderBy('p.created_at')->limit(500)
            ->get(['p.id', 'p.parent_id', 'p.user_id', 'p.body', 'p.is_staff', 'p.created_at', 'p.lesson_id', 'l.title as lesson_title', 'a.full_name'])
            ->map(fn ($r) => Shape::row('course_posts', $r, ['id', 'parent_id', 'user_id', 'body', 'is_staff', 'created_at']) + ['lesson_id' => $r->lesson_id, 'lesson_title' => $r->lesson_title, 'author' => $r->full_name !== null ? ['full_name' => $r->full_name] : null])->all();
        $threads = [];
        foreach (array_reverse(array_values(array_filter($rows, fn ($p) => ! $p['parent_id']))) as $p) {
            $threads[] = $p + ['replies' => array_values(array_filter($rows, fn ($r) => $r['parent_id'] === $p['id']))];
        }
        return ['threads' => $threads, 'me' => $c->uid(), 'canModerate' => $canModerate];
    }

    public static function createCoursePost(Ctx $c, $d): array
    {
        $cid = self::uuid($d['courseId'] ?? null);
        $body = trim((string) ($d['body'] ?? ''));
        if (mb_strlen($body) < 2 || mb_strlen($body) > 3000) {
            throw new RpcException('Write at least 2 characters (max 3000).', 422);
        }
        $enrolled = $c->isEnrolled($cid);
        $teach = $c->canTeach($cid, 'learning.announce');
        if (! $enrolled && ! $teach) {
            throw new RpcException('Only enrolled students can post here.', 403);
        }
        $parent = ! empty($d['parentId']) ? self::uuid($d['parentId']) : null;
        if ($parent) {
            $p = DB::table('course_posts')->where('id', $parent)->first(['course_id', 'parent_id']);
            if (! $p || $p->course_id !== $cid || $p->parent_id) {
                throw new RpcException("Can't reply to this post.");
            }
        }
        $lessonId = ! $parent && ! empty($d['lessonId']) ? self::uuid($d['lessonId']) : null;
        if ($lessonId && ! DB::table('lessons')->where('id', $lessonId)->where('course_id', $cid)->exists()) {
            $lessonId = null;
        }
        DB::table('course_posts')->insert(['id' => (string) Str::uuid(), 'course_id' => $cid, 'parent_id' => $parent, 'user_id' => $c->uid(), 'body' => $body, 'is_staff' => $teach, 'lesson_id' => $lessonId]);
        return ['ok' => true];
    }

    public static function deleteCoursePost(Ctx $c, $d): array
    {
        $p = DB::table('course_posts')->where('id', self::uuid($d['id'] ?? null))->first(['id', 'user_id', 'course_id']);
        if (! $p) {
            return ['ok' => true];
        }
        if ($p->user_id !== $c->uid() && ! $c->canTeach($p->course_id, 'learning.announce')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        DB::table('course_posts')->where('id', $p->id)->delete();
        return ['ok' => true];
    }
}

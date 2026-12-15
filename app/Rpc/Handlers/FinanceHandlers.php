<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\FinanceRules as F;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/finance.functions.ts (reports, adjustments, mentor payouts, ops overview). */
class FinanceHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['getFinanceReport', 'exportFinanceCsv', 'addAdjustment', 'listPayouts', 'savePayout', 'setPayoutStatus', 'myPayouts', 'getOpsOverview'] as $fn) {
            $m['lib/finance.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function day($v): string
    {
        if (! is_string($v) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) || ! checkdate((int) substr($v, 5, 2), (int) substr($v, 8, 2), (int) substr($v, 0, 4))) {
            throw new RpcException('Enter a valid date', 422);
        }
        return $v;
    }

    private static function range($d): array
    {
        $from = self::day($d['from'] ?? null);
        $to = self::day($d['to'] ?? null);
        if ($from > $to) {
            throw new RpcException('Start date must be before end date', 422);
        }
        return [$from, $to];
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

    /** Dhaka (UTC+6) day boundaries as UTC. */
    private static function startOf(string $d): CarbonImmutable
    {
        return CarbonImmutable::parse($d.' 00:00:00', '+06:00')->setTimezone('UTC');
    }

    private static function load(string $from, string $to): array
    {
        $orders = DB::table('orders as o')->leftJoin('profiles as p', 'p.id', '=', 'o.user_id')->where('o.created_at', '>=', self::startOf($from)->format('Y-m-d H:i:s.u'))
            ->where('o.created_at', '<', self::startOf($to)->addDay()->format('Y-m-d H:i:s.u'))->orderByDesc('o.created_at')->limit(5000)
            ->get(['o.id', 'o.order_number', 'o.item_title', 'o.amount', 'o.status', 'o.gateway', 'o.created_at', 'o.paid_at', 'o.refunded_at', 'p.full_name', 'p.email', 'p.phone']);
        $att = DB::table('payment_attempts')->whereIn('order_id', $orders->pluck('id'))->get(['order_id', 'status', 'amount', 'trx_id', 'verified_at'])->groupBy('order_id');
        $orders = $orders->map(function ($o) use ($att) {
            $r = Shape::row('orders', $o, ['id', 'order_number', 'item_title', 'amount', 'status', 'gateway', 'created_at', 'paid_at', 'refunded_at']);
            $r['student'] = $o->full_name !== null || $o->email !== null || $o->phone !== null ? ['full_name' => $o->full_name, 'email' => $o->email, 'phone' => $o->phone] : null;
            $r['attempts'] = Shape::rows('payment_attempts', $att[$o->id] ?? []);
            return $r;
        })->all();
        $adj = DB::table('finance_adjustments as a')->leftJoin('orders as o', 'o.id', '=', 'a.order_id')->where('a.occurred_on', '>=', $from)->where('a.occurred_on', '<=', $to)
            ->orderByDesc('a.occurred_on')->get(['a.*', 'o.order_number as onum'])
            ->map(fn ($a) => Shape::row('finance_adjustments', $a) + ['order' => $a->onum !== null ? ['order_number' => $a->onum] : null])->map(function ($a) {
                unset($a['onum']);
                return $a;
            })->all();
        $pay = self::payoutRows(DB::table('mentor_payouts as p')->where('p.period_start', '<=', $to)->where('p.period_end', '>=', $from)->orderByDesc('p.period_start'));
        return [$orders, $adj, $pay];
    }

    private static function payoutRows($q): array
    {
        return $q->leftJoin('mentors as m', 'm.id', '=', 'p.mentor_id')->leftJoin('courses as c', 'c.id', '=', 'p.course_id')->get(['p.*', 'm.name as mname', 'c.title as ctitle'])
            ->map(function ($p) {
                $r = Shape::row('mentor_payouts', $p);
                unset($r['mname'], $r['ctitle']);
                $r['mentor'] = $p->mname !== null ? ['name' => $p->mname] : null;
                $r['course'] = $p->ctitle !== null ? ['title' => $p->ctitle] : null;
                return $r;
            })->all();
    }

    public static function getFinanceReport(Ctx $c, $d): array
    {
        self::need($c, 'reports.view');
        [$from, $to] = self::range($d);
        [$orders, $adj, $pay] = self::load($from, $to);
        return [
            'summary' => F::summarize($orders, $adj, $pay),
            'daily' => F::dailyRevenue($orders),
            'byItem' => F::revenueByItem($orders),
            'issues' => F::reconcile($orders),
            'byGateway' => array_map(fn ($g) => ['gateway' => $g] + F::summarize(array_values(array_filter($orders, fn ($o) => $o['gateway'] === $g)), [], []), ['bkash', 'paystation']),
            'adjustments' => $adj,
            'canExport' => $c->can('reports.export'),
            'canAdjust' => $c->can('payments.adjust'),
        ];
    }

    public static function exportFinanceCsv(Ctx $c, $d): array
    {
        self::need($c, 'reports.export');
        [$from, $to] = self::range($d);
        $kind = $d['kind'] ?? '';
        if (! in_array($kind, ['orders', 'adjustments', 'payouts'], true)) {
            throw new RpcException('Invalid export', 422);
        }
        [$orders, $adj, $pay] = self::load($from, $to);
        $rows = match ($kind) {
            'orders' => array_map(function ($o) {
                $ok = array_values(array_filter($o['attempts'], fn ($a) => $a['status'] === 'success'));
                return ['order' => $o['order_number'], 'created_at' => $o['created_at'], 'paid_at' => $o['paid_at'] ?? '', 'item' => $o['item_title'], 'student' => $o['student']['full_name'] ?? '',
                    'contact' => $o['student']['email'] ?? $o['student']['phone'] ?? '', 'gateway' => $o['gateway'], 'status' => $o['status'], 'amount' => $o['amount'], 'trx_id' => $ok[0]['trx_id'] ?? ''];
            }, $orders),
            'adjustments' => array_map(fn ($a) => ['date' => $a['occurred_on'], 'kind' => $a['kind'], 'amount' => $a['amount'], 'order' => $a['order']['order_number'] ?? '', 'reason' => $a['reason']], $adj),
            default => array_map(fn ($p) => ['mentor' => $p['mentor']['name'] ?? '', 'course' => $p['course']['title'] ?? '', 'period_start' => $p['period_start'], 'period_end' => $p['period_end'],
                'amount' => $p['amount'], 'basis' => $p['basis'], 'status' => $p['status'], 'paid_at' => $p['paid_at'] ?? '', 'reference' => $p['reference']], $pay),
        };
        LmsHandlers::audit($c->uid(), 'export', $kind, null, ['from' => $from, 'to' => $to, 'rows' => count($rows)]);
        return ['filename' => "hatmee-{$kind}-{$from}-to-{$to}.csv", 'csv' => F::toCsv($rows)];
    }

    public static function addAdjustment(Ctx $c, $d)
    {
        self::need($c, 'payments.adjust');
        $kind = $d['kind'] ?? '';
        $amount = $d['amount'] ?? null;
        $reason = trim((string) ($d['reason'] ?? ''));
        if (! in_array($kind, ['income', 'expense', 'correction'], true) || ! is_numeric($amount) || (float) $amount == 0.0 || abs((float) $amount) >= 1e9) {
            throw new RpcException('Enter a valid amount', 422);
        }
        if (mb_strlen($reason) < 5 || mb_strlen($reason) > 1000) {
            throw new RpcException('Give a reason (at least 5 characters)', 422);
        }
        $on = self::day($d['occurredOn'] ?? null);
        $orderId = null;
        $num = trim((string) ($d['orderNumber'] ?? ''));
        if ($num !== '') {
            $orderId = DB::table('orders')->where('order_number', $num)->value('id') ?: throw new RpcException('Order not found');
        }
        $id = (string) Str::uuid();
        DB::table('finance_adjustments')->insert(['id' => $id, 'kind' => $kind, 'amount' => $amount, 'reason' => $reason, 'order_id' => $orderId, 'occurred_on' => $on, 'created_by' => $c->uid()]);
        \App\Support\Cms::auditRow($c->uid(), 'insert', 'finance_adjustments', $id);
        return Shape::row('finance_adjustments', DB::table('finance_adjustments')->where('id', $id)->first());
    }

    // ---- Mentor compensation ----

    public static function listPayouts(Ctx $c): array
    {
        self::need($c, 'mentors.compensation.view');
        return [
            'payouts' => array_slice(self::payoutRows(DB::table('mentor_payouts as p')->orderByDesc('p.period_start')->limit(500)), 0, 500),
            'mentors' => DB::table('mentors')->orderBy('name')->get(['id', 'name'])->all(),
            'courses' => DB::table('courses')->orderBy('title')->get(['id', 'title'])->all(),
            'canManage' => $c->can('mentors.compensation.manage'),
        ];
    }

    public static function savePayout(Ctx $c, $d)
    {
        self::need($c, 'mentors.compensation.manage');
        $mentor = self::uuid($d['mentorId'] ?? null);
        $course = ! empty($d['courseId']) ? self::uuid($d['courseId']) : null;
        $start = self::day($d['periodStart'] ?? null);
        $end = self::day($d['periodEnd'] ?? null);
        $amount = $d['amount'] ?? null;
        if ($start > $end) {
            throw new RpcException('Period end must be after start', 422);
        }
        if (! is_numeric($amount) || $amount < 0 || $amount > 1e9 || mb_strlen((string) ($d['basis'] ?? '')) > 300 || mb_strlen((string) ($d['note'] ?? '')) > 1000) {
            throw new RpcException('Check the payout details', 422);
        }
        $id = (string) Str::uuid();
        DB::transaction(function () use ($c, $id, $mentor, $course, $start, $end, $amount, $d) {
            // guard_mentor_payout(): serialise per mentor, then check the approved ledger balance.
            DB::table('mentors')->where('id', $mentor)->lockForUpdate()->first();
            if ($amount <= 0) {
                throw new RpcException('Invalid payout');
            }
            $earned = (float) DB::table('mentor_earnings')->where('mentor_id', $mentor)->whereNotNull('approved_at')->sum('amount');
            $reserved = (float) DB::table('mentor_payouts')->where('mentor_id', $mentor)->whereIn('status', ['pending', 'approved', 'paid'])->sum('amount');
            if ($amount + $reserved > $earned + 1e-9) {
                throw new RpcException('Payout exceeds approved balance; refunds or other settlements reduced available earnings');
            }
            DB::table('mentor_payouts')->insert(['id' => $id, 'mentor_id' => $mentor, 'course_id' => $course, 'period_start' => $start, 'period_end' => $end, 'amount' => $amount,
                'basis' => trim((string) ($d['basis'] ?? '')), 'note' => trim((string) ($d['note'] ?? '')), 'created_by' => $c->uid(), 'ledger_backed' => 1, 'status' => 'pending']);
            \App\Support\Cms::auditRow($c->uid(), 'insert', 'mentor_payouts', $id);
        });
        return Shape::row('mentor_payouts', DB::table('mentor_payouts')->where('id', $id)->first());
    }

    public static function setPayoutStatus(Ctx $c, $d)
    {
        self::need($c, 'mentors.compensation.manage');
        $id = self::uuid($d['id'] ?? null);
        $status = $d['status'] ?? '';
        $ref = trim((string) ($d['reference'] ?? ''));
        if (! in_array($status, ['paid', 'void', 'approved'], true) || mb_strlen($ref) > 120) {
            throw new RpcException('Invalid payout status', 422);
        }
        DB::transaction(function () use ($c, $id, $status, $ref) {
            $p = DB::table('mentor_payouts')->where('id', $id)->lockForUpdate()->first();
            if (! $p) {
                throw new RpcException('Payout not found');
            }
            if ($p->status === $status) {
                return;
            }
            if (! (($p->status === 'pending' && in_array($status, ['approved', 'void'], true)) || ($p->status === 'approved' && in_array($status, ['paid', 'void'], true)))) {
                throw new RpcException('Invalid payout transition');
            }
            if ($status === 'paid' && $ref === '') {
                throw new RpcException('Approval and payment reference required');
            }
            $upd = ['status' => $status];
            if ($status === 'paid') {
                $upd += ['reference' => $ref, 'paid_at' => now()];
            } else {
                $upd['paid_at'] = null;
            }
            if ($status === 'approved') {
                $upd += ['approved_at' => now(), 'approved_by' => $c->uid()];
            }
            DB::table('mentor_payouts')->where('id', $id)->update($upd);
            DB::table('audit_logs')->insert(['actor_id' => $c->uid(), 'action' => 'payout.'.$status, 'entity_type' => 'mentor_payouts', 'entity_id' => $id, 'details' => json_encode(['reference' => $status === 'paid' ? $ref : ''])]);
            \App\Support\Cms::auditRow($c->uid(), 'update', 'mentor_payouts', $id, $status);
        });
        return Shape::row('mentor_payouts', DB::table('mentor_payouts')->where('id', $id)->first());
    }

    public static function myPayouts(Ctx $c): array
    {
        $mid = DB::table('mentors')->where('user_id', $c->uid())->value('id');
        if (! $mid) {
            return [];
        }
        return DB::table('mentor_payouts as p')->leftJoin('courses as co', 'co.id', '=', 'p.course_id')->where('p.mentor_id', $mid)->where('p.status', '<>', 'void')->orderByDesc('p.period_start')
            ->get(['p.id', 'p.period_start', 'p.period_end', 'p.amount', 'p.basis', 'p.status', 'p.paid_at', 'p.reference', 'co.title as ct'])
            ->map(fn ($p) => Shape::row('mentor_payouts', $p, ['id', 'period_start', 'period_end', 'amount', 'basis', 'status', 'paid_at', 'reference']) + ['course' => $p->ct !== null ? ['title' => $p->ct] : null])->all();
    }

    // ---- Operations overview ----

    public static function getOpsOverview(Ctx $c): array
    {
        self::need($c, 'dashboard.view');
        $now = now('UTC');
        $since30 = $now->copy()->subDays(30);
        $hourAgo = $now->copy()->subHour();
        $out = [];
        if ($c->can('payments.view')) {
            $orders = DB::table('orders')->where('status', 'paid')->where('paid_at', '>=', $since30)->get(['id', 'amount']);
            $att = DB::table('payment_attempts')->whereIn('order_id', $orders->pluck('id'))->get(['order_id', 'status', 'amount', 'trx_id', 'verified_at'])->groupBy('order_id');
            $sum = 0.0;
            foreach ($orders as $o) {
                if (F::verified(['amount' => $o->amount, 'attempts' => Shape::rows('payment_attempts', $att[$o->id] ?? [])])) {
                    $sum += (float) $o->amount;
                }
            }
            $out['revenue30'] = F::r2($sum);
            $out['paidOrders30'] = DB::table('orders')->whereIn('status', ['paid', 'refunded'])->where('paid_at', '>=', $since30)->count();
            $out['pendingRefunds'] = DB::table('refund_requests')->where('status', 'pending')->count();
            $out['stalePending'] = DB::table('orders')->where('status', 'pending')->where('created_at', '<', $hourAgo)->count();
        }
        if ($c->can('support.view')) {
            $out['openTickets'] = DB::table('support_tickets')->whereIn('status', ['open', 'waiting_customer'])->count();
            $out['overdueTickets'] = DB::table('support_tickets')->where('status', 'open')->whereNull('first_response_at')->where('due_at', '<', $now)->count();
            $out['unassignedTickets'] = DB::table('support_tickets')->where('status', 'open')->whereNull('assigned_to')->count();
        }
        if ($c->can('memberships.manage')) {
            $out['activeMembers'] = DB::table('memberships')->where('status', 'active')->where('expires_at', '>', $now)->count();
        }
        if ($c->can('students.view')) {
            $out['newStudents30'] = DB::table('profiles')->where('created_at', '>=', $since30)->count();
            $out['activeEnrollments'] = DB::table('enrollments')->where('status', 'active')->count();
        }
        if ($c->can('settings.manage')) {
            $out['failedMessages'] = DB::table('message_outbox')->where('status', 'failed')->count();
        }
        return $out;
    }
}

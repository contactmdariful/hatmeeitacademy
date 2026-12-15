<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Creds;
use App\Support\Gateways;
use App\Support\Rules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/payments.functions.ts. */
class PaymentsHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['getGateways', 'startCheckout', 'listMyOrders', 'getMyOrder', 'recheckOrder', 'requestRefund', 'adminListOrders', 'decideRefund'] as $fn) {
            $m['lib/payments.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private const REFUND_WINDOW_DAYS = 7;

    private static function uuid($v): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    /** Builds the nested order JSON the UI expects (course, plan, refund_requests, optional student / payment_attempts). */
    private static function orders($rows, bool $student = false, bool $attempts = false): array
    {
        $rows = collect($rows);
        if ($rows->isEmpty()) {
            return [];
        }
        $courses = DB::table('courses')->whereIn('id', $rows->pluck('course_id')->filter()->unique())->get(['id', 'title', 'slug'])->keyBy('id');
        $plans = DB::table('membership_plans')->whereIn('id', $rows->pluck('plan_id')->filter()->unique())->get(['id', 'name', 'slug'])->keyBy('id');
        $refunds = DB::table('refund_requests')->whereIn('order_id', $rows->pluck('id'))->get(['order_id', 'id', 'status', 'reason', 'staff_note', 'created_at'])->groupBy('order_id');
        $profiles = $student ? DB::table('profiles')->whereIn('id', $rows->pluck('user_id')->unique())->get(['id', 'full_name', 'email', 'phone'])->keyBy('id') : collect();
        $atts = $attempts ? DB::table('payment_attempts')->whereIn('order_id', $rows->pluck('id'))->get(['order_id', 'id', 'gateway', 'invoice_number', 'status', 'trx_id', 'amount', 'verified_at', 'created_at'])->groupBy('order_id') : collect();
        return $rows->map(function ($r) use ($courses, $plans, $refunds, $profiles, $atts, $student, $attempts) {
            $o = Shape::row('orders', $r, ['id', 'order_number', 'item_title', 'amount', 'currency', 'status', 'gateway', 'paid_at', 'refunded_at', 'created_at'] + ($student ? [10 => 'user_id'] : []));
            if (property_exists($r, 'user_id') && $student) {
                $o['user_id'] = $r->user_id;
            }
            $c = $courses[$r->course_id] ?? null;
            $p = $plans[$r->plan_id] ?? null;
            $o['course'] = $c ? ['id' => $c->id, 'title' => $c->title, 'slug' => $c->slug] : null;
            $o['plan'] = $p ? ['id' => $p->id, 'name' => $p->name, 'slug' => $p->slug] : null;
            $o['refund_requests'] = Shape::rows('refund_requests', $refunds[$r->id] ?? []);
            if ($student) {
                $pr = $profiles[$r->user_id] ?? null;
                $o['student'] = $pr ? ['full_name' => $pr->full_name, 'email' => $pr->email, 'phone' => $pr->phone] : null;
            }
            if ($attempts) {
                $o['payment_attempts'] = Shape::rows('payment_attempts', $atts[$r->id] ?? []);
            }
            return $o;
        })->all();
    }

    private const ORDER_COLS = ['id', 'order_number', 'item_title', 'amount', 'currency', 'status', 'gateway', 'paid_at', 'refunded_at', 'created_at', 'course_id', 'plan_id', 'user_id'];

    public static function getGateways(): array
    {
        Creds::load();
        return ['bkash' => Gateways::configured('bkash'), 'paystation' => Gateways::configured('paystation')];
    }

    public static function startCheckout(Ctx $c, $d): array
    {
        $gateway = $d['gateway'] ?? '';
        $courseId = ! empty($d['courseId']) ? self::uuid($d['courseId']) : null;
        $planId = ! empty($d['planId']) ? self::uuid($d['planId']) : null;
        if (! in_array($gateway, ['bkash', 'paystation'], true) || (bool) $courseId === (bool) $planId) {
            throw new RpcException('Invalid request', 422);
        }
        $c->requireStudent();
        if (! Gateways::configured($gateway)) {
            throw new RpcException('This payment method is not available yet.');
        }
        $profile = DB::table('profiles')->where('id', $c->uid())->first(['full_name', 'email', 'phone']);
        if ($planId) {
            $p = DB::table('membership_plans')->where('id', $planId)->first(['id', 'name', 'price', 'is_published']);
            if (! $p || ! $p->is_published) {
                throw new RpcException('This plan is not available.');
            }
            if ((float) $p->price <= 0) {
                throw new RpcException("This plan can't be bought online. Please contact us.");
            }
            $item = ['course_id' => null, 'plan_id' => $p->id, 'title' => 'Membership: '.$p->name, 'amount' => (float) $p->price];
        } else {
            $co = DB::table('courses')->where('id', $courseId)->first(['id', 'title', 'status', 'price', 'sale_price']);
            if (! $co || $co->status !== 'published') {
                throw new RpcException('This course is not available.');
            }
            $amount = Rules::effectivePrice($co->price, $co->sale_price);
            if ($amount <= 0) {
                throw new RpcException('This course is free — enroll directly.');
            }
            if ($c->isEnrolled($co->id)) {
                throw new RpcException('You already have access to this course.');
            }
            $item = ['course_id' => $co->id, 'plan_id' => null, 'title' => $co->title, 'amount' => $amount];
        }
        $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        $orderNumber = 'HIA-'.gmdate('ymd').'-'.implode('', array_map(fn ($b) => $alphabet[ord($b) % 32], str_split(random_bytes(6))));
        $orderId = (string) Str::uuid();
        DB::table('orders')->insert(['id' => $orderId, 'order_number' => $orderNumber, 'user_id' => $c->uid(), 'course_id' => $item['course_id'], 'plan_id' => $item['plan_id'],
            'item_title' => $item['title'], 'amount' => $item['amount'], 'gateway' => $gateway]);
        $req = request();
        $tracking = ['ua' => (string) $req->userAgent(), 'ip' => (string) ($req->header('cf-connecting-ip') ?: $req->ip()), 'fbp' => $req->cookies->get('_fbp'), 'fbc' => $req->cookies->get('_fbc')];
        $attemptId = (string) Str::uuid();
        DB::table('payment_attempts')->insert(['id' => $attemptId, 'order_id' => $orderId, 'gateway' => $gateway, 'invoice_number' => $orderNumber.'-1', 'amount' => $item['amount'], 'raw' => json_encode(['tracking' => $tracking])]);
        try {
            $url = Gateways::start($gateway, $attemptId, $orderNumber.'-1', $item['amount'], $req->getSchemeAndHttpHost(),
                ['name' => (string) $profile->full_name, 'email' => $profile->email, 'phone' => $profile->phone], $item['title']);
        } catch (RpcException $e) {
            throw $e;
        } catch (\Throwable $e) {
            report($e);
            throw new RpcException('Could not start the payment. Please try again.');
        }
        return ['url' => $url, 'orderNumber' => $orderNumber];
    }

    public static function listMyOrders(Ctx $c): array
    {
        return self::orders(DB::table('orders')->where('user_id', $c->uid())->orderByDesc('created_at')->get(self::ORDER_COLS));
    }

    public static function getMyOrder(Ctx $c, $d)
    {
        $o = DB::table('orders')->where('order_number', (string) ($d['orderNumber'] ?? ''))->first(self::ORDER_COLS);
        if (! $o || $o->user_id !== $c->uid()) {
            return null;
        }
        return self::orders([$o], true)[0];
    }

    public static function recheckOrder(Ctx $c, $d): array
    {
        $o = DB::table('orders')->where('order_number', (string) ($d['orderNumber'] ?? ''))->first(['id', 'user_id', 'status']);
        if (! $o) {
            throw new RpcException('Order not found', 404);
        }
        if ($o->user_id !== $c->uid()) {
            $c->requirePermission('payments.view');
        }
        if ($o->status === 'pending') {
            foreach (DB::table('payment_attempts')->where('order_id', $o->id)->get(['invoice_number', 'gateway', 'gateway_payment_id']) as $a) {
                try {
                    if ($a->gateway === 'bkash' && $a->gateway_payment_id) {
                        Gateways::verifyBkash($a->gateway_payment_id);
                    }
                    if ($a->gateway === 'paystation') {
                        Gateways::verifyPaystation($a->invoice_number);
                    }
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        }
        $after = DB::table('orders')->where('id', $o->id)->first(self::ORDER_COLS);
        return ['status' => $after->status, 'order' => self::orders([$after])[0]];
    }

    public static function requestRefund(Ctx $c, $d): array
    {
        $c->requireStudent();
        $reason = trim((string) ($d['reason'] ?? ''));
        if (mb_strlen($reason) < 10 || mb_strlen($reason) > 1000) {
            throw new RpcException('Please explain the reason (at least 10 characters).', 422);
        }
        $o = DB::table('orders')->where('id', self::uuid($d['orderId'] ?? null))->first(['id', 'user_id', 'status', 'paid_at']);
        if (! $o || $o->user_id !== $c->uid()) {
            throw new RpcException('Order not found', 404);
        }
        if ($o->status !== 'paid' || ! $o->paid_at || CarbonImmutable::parse($o->paid_at, 'UTC')->addDays(self::REFUND_WINDOW_DAYS)->lt(now('UTC'))) {
            throw new RpcException("This order can't be refunded.");
        }
        try {
            DB::table('refund_requests')->insert(['id' => (string) Str::uuid(), 'order_id' => $o->id, 'user_id' => $c->uid(), 'reason' => $reason]);
        } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
            throw new RpcException('A refund request is already open for this order.');
        } catch (\Illuminate\Database\QueryException $e) {
            throw new RpcException('Could not send your request.');
        }
        return ['ok' => true];
    }

    public static function adminListOrders(Ctx $c, $d): array
    {
        $c->requirePermission('payments.view');
        $q = DB::table('orders')->orderByDesc('created_at')->limit(300);
        if (! empty($d['status'])) {
            $q->where('status', (string) $d['status']);
        }
        return self::orders($q->get(self::ORDER_COLS), true, true);
    }

    public static function decideRefund(Ctx $c, $d): array
    {
        $c->requirePermission('payments.refund');
        $rid = self::uuid($d['requestId'] ?? null);
        $approve = (bool) ($d['approve'] ?? false);
        $note = (string) ($d['note'] ?? '');
        if (mb_strlen($note) > 1000) {
            throw new RpcException('Note is too long', 422);
        }
        $r = DB::table('refund_requests')->where('id', $rid)->first(['id', 'status', 'reason', 'order_id']);
        if (! $r || $r->status !== 'pending') {
            throw new RpcException('This request was already handled.');
        }
        $order = DB::table('orders')->where('id', $r->order_id)->first(['id', 'course_id', 'plan_id', 'user_id', 'amount', 'status', 'gateway']);
        if (! $approve) {
            DB::table('refund_requests')->where('id', $r->id)->update(['status' => 'rejected', 'staff_note' => $note, 'reviewed_by' => $c->uid(), 'reviewed_at' => now()]);
            return ['status' => 'rejected'];
        }
        if ($order->status !== 'paid') {
            throw new RpcException('Only paid orders can be refunded.');
        }
        $paid = DB::table('payment_attempts')->where('order_id', $order->id)->where('status', 'success')->first(['gateway', 'gateway_payment_id', 'trx_id']);
        if ($order->gateway === 'bkash' && $paid && $paid->gateway_payment_id && $paid->trx_id) {
            $ref = Gateways::bkashRefund($paid->gateway_payment_id, $paid->trx_id, (float) $order->amount, $r->reason);
        } else {
            $ref = trim((string) ($d['manualRefundRef'] ?? ''));
            if ($ref === '') {
                throw new RpcException('Refund this payment in the PayStation merchant panel first, then enter its refund reference.');
            }
        }
        try {
            $saved = DB::transaction(function () use ($r, $order, $ref, $note, $c) {
                $rr = DB::table('refund_requests')->where('id', $r->id)->lockForUpdate()->first();
                $o = DB::table('orders')->where('id', $order->id)->lockForUpdate()->first();
                if ($rr->status === 'refunded') {
                    return $rr;
                }
                if ($rr->status !== 'pending' || $o->status !== 'paid') {
                    throw new \RuntimeException('Refund already handled');
                }
                DB::table('refund_requests')->where('id', $r->id)->update(['status' => 'refunded', 'staff_note' => $note, 'refund_trx_id' => $ref, 'reviewed_by' => $c->uid(), 'reviewed_at' => now()]);
                DB::table('orders')->where('id', $o->id)->update(['status' => 'refunded', 'refunded_at' => now()]);
                \App\Support\Earnings::onOrderStatus($o->id, 'refunded');
                \App\Support\Cms::auditRow($c->uid(), 'update', 'orders', $o->id, 'refunded');
                if ($o->plan_id) {
                    DB::table('memberships')->where('user_id', $o->user_id)->where('plan_id', $o->plan_id)->update(['status' => 'cancelled', 'note' => 'Refunded']);
                } else {
                    DB::table('enrollments')->where('user_id', $o->user_id)->where('course_id', $o->course_id)->update(['status' => 'revoked', 'note' => 'Refunded']);
                }
                LmsHandlers::audit($c->uid(), 'payment.refund', 'order', $o->id, ['refund_ref' => $ref, 'amount' => (float) $o->amount]);
                return DB::table('refund_requests')->where('id', $r->id)->first();
            });
        } catch (\Throwable $e) {
            report($e);
            throw new RpcException('The gateway refund was processed but could not be recorded. Keep the refund reference and reconcile before retrying.');
        }
        return ['status' => 'refunded', 'record' => Shape::row('refund_requests', $saved)];
    }
}

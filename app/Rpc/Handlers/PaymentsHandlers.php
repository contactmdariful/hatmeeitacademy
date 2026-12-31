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
        foreach (['getGateways', 'startCheckout', 'listMyOrders', 'getMyOrder', 'recheckOrder', 'requestRefund', 'adminListOrders', 'adminOrderSummary', 'decideRefund'] as $fn) {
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
            $o['bundle_id'] = $r->bundle_id ?? null;
            $o['coupon_code'] = $r->coupon_code ?? null;
            $o['discount_amount'] = (float) ($r->discount_amount ?? 0);
            $o['original_amount'] = isset($r->original_amount) ? (float) $r->original_amount : null;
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

    private const ORDER_COLS = ['id', 'order_number', 'item_title', 'amount', 'currency', 'status', 'gateway', 'paid_at', 'refunded_at', 'created_at', 'course_id', 'plan_id', 'user_id', 'bundle_id', 'coupon_code', 'original_amount', 'discount_amount'];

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
        $bundleId = ! empty($d['bundleId']) ? self::uuid($d['bundleId']) : null;
        $couponCode = \App\Support\Coupons::normalize($d['couponCode'] ?? '');
        if (! in_array($gateway, ['bkash', 'paystation'], true) || ((int) (bool) $courseId + (int) (bool) $planId + (int) (bool) $bundleId) !== 1) {
            throw new RpcException('Invalid request', 422);
        }
        $c->requireStudent();
        $profile = DB::table('profiles')->where('id', $c->uid())->first(['full_name', 'email', 'phone']);
        if ($planId) {
            $p = DB::table('membership_plans')->where('id', $planId)->first(['id', 'name', 'price', 'is_published']);
            if (! $p || ! $p->is_published) {
                throw new RpcException('This plan is not available.');
            }
            if ((float) $p->price <= 0) {
                throw new RpcException("This plan can't be bought online. Please contact us.");
            }
            $item = ['course_id' => null, 'plan_id' => $p->id, 'bundle_id' => null, 'title' => 'Membership: '.$p->name, 'amount' => (float) $p->price];
        } elseif ($courseId) {
            $co = DB::table('courses')->where('id', $courseId)->first(['id', 'title', 'status', 'price', 'sale_price']);
            if (! $co || $co->status !== 'published') {
                throw new RpcException('This course is not available.');
            }
            \App\Support\Grants::assertEnrollmentOpen($co->id);
            $amount = Rules::effectivePrice($co->price, $co->sale_price);
            if ($amount <= 0) {
                throw new RpcException('This course is free — enroll directly.');
            }
            if ($c->isEnrolled($co->id)) {
                throw new RpcException('You already have access to this course.');
            }
            $item = ['course_id' => $co->id, 'plan_id' => null, 'bundle_id' => null, 'title' => $co->title, 'amount' => $amount];
        }
        if ($bundleId) {
            $b = DB::table('bundles')->where('id', $bundleId)->first(['id', 'title', 'status', 'price', 'sale_price']);
            if (! $b || $b->status !== 'published') {
                throw new RpcException('This bundle is not available.');
            }
            foreach (DB::table('bundle_courses')->where('bundle_id', $b->id)->pluck('course_id') as $bcid) {
                \App\Support\Grants::assertEnrollmentOpen($bcid);
            }
            $owned = DB::table('bundle_courses as bc')->join('enrollments as e', 'e.course_id', '=', 'bc.course_id')->where('bc.bundle_id', $b->id)->where('e.user_id', $c->uid())->where('e.status', 'active')
                ->where(fn ($q) => $q->whereNull('e.expires_at')->orWhere('e.expires_at', '>', now()))->count();
            if ($owned > 0 && $owned >= DB::table('bundle_courses')->where('bundle_id', $b->id)->count()) {
                throw new RpcException('You already have every course in this bundle.');
            }
            $item = ['course_id' => null, 'plan_id' => null, 'bundle_id' => $b->id, 'title' => 'Bundle: '.$b->title, 'amount' => Rules::effectivePrice($b->price, $b->sale_price)];
        }
        $item += ['bundle_id' => null];
        $original = (float) $item['amount'];
        $coupon = null;
        $discount = 0.0;
        if ($couponCode !== '' && ! $planId) {
            $ev = \App\Support\Coupons::evaluate($couponCode, $bundleId ? 'bundle' : 'course', (string) ($bundleId ?? $courseId), $original, $c->uid());
            $coupon = $ev['coupon'];
            $discount = $ev['discount'];
            $item['amount'] = $ev['final'];
        }
        if ($item['amount'] <= 0) {
            // 100% off: no payment needed — grant access now.
            DB::transaction(function () use ($c, $item, $coupon, $discount) {
                $note = 'Coupon '.$coupon->code;
                $item['bundle_id'] ? \App\Support\Grants::bundle($c->uid(), $item['bundle_id'], 'coupon', $note) : \App\Support\Grants::course($c->uid(), $item['course_id'], null, 'coupon', $note);
                \App\Support\Coupons::redeem($coupon->id, null, $c->uid(), $discount);
                LmsHandlers::audit($c->uid(), 'coupon.free_claim', $item['bundle_id'] ? 'bundle' : 'course', (string) ($item['bundle_id'] ?? $item['course_id']), ['code' => $coupon->code]);
            });
            return ['url' => null, 'orderNumber' => null, 'free' => true];
        }
        if (! Gateways::configured($gateway)) {
            throw new RpcException('This payment method is not available yet.');
        }
        $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        $orderNumber = 'HIA-'.gmdate('ymd').'-'.implode('', array_map(fn ($b) => $alphabet[ord($b) % 32], str_split(random_bytes(6))));
        $orderId = (string) Str::uuid();
        DB::table('orders')->insert(['id' => $orderId, 'order_number' => $orderNumber, 'user_id' => $c->uid(), 'course_id' => $item['course_id'], 'plan_id' => $item['plan_id'], 'bundle_id' => $item['bundle_id'],
            'item_title' => $item['title'], 'amount' => $item['amount'], 'gateway' => $gateway,
            'coupon_id' => $coupon?->id, 'coupon_code' => $coupon?->code, 'original_amount' => $coupon ? $original : null, 'discount_amount' => $discount]);
        $req = request();
        $tracking = ['ua' => (string) $req->userAgent(), 'ip' => (string) ($req->header('cf-connecting-ip') ?: $req->ip()), 'fbp' => $req->cookies->get('_fbp'), 'fbc' => $req->cookies->get('_fbc'), 'vid' => $req->cookies->get('hatmee_vid'), 'country' => $req->header('cf-ipcountry')];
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
        $q = DB::table('orders')->orderByDesc('created_at')->limit(500);
        $status = (string) ($d['status'] ?? '');
        if ($status === 'refund') {
            $q->whereExists(fn ($x) => $x->select(DB::raw(1))->from('refund_requests as r')->whereColumn('r.order_id', 'orders.id')->where('r.status', 'pending'));
        } elseif ($status !== '' && $status !== 'all') {
            $q->where('status', $status);
        }
        $gw = (string) ($d['gateway'] ?? '');
        if ($gw !== '' && $gw !== 'all') {
            $q->where('gateway', $gw);
        }
        foreach (['from' => '>=', 'to' => '<='] as $k => $op) {
            $v = (string) ($d[$k] ?? '');
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
                $q->where('created_at', $op, $k === 'from' ? $v.' 00:00:00' : $v.' 23:59:59');
            }
        }
        $term = trim(preg_replace('/[%_\\\\]/', ' ', mb_substr((string) ($d['search'] ?? ''), 0, 100)));
        if ($term !== '') {
            $like = '%'.$term.'%';
            $q->where(function ($w) use ($like) {
                $w->where('order_number', 'like', $like)->orWhere('item_title', 'like', $like)
                    ->orWhereIn('user_id', fn ($x) => $x->select('id')->from('profiles')->where('full_name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('phone', 'like', $like))
                    ->orWhereIn('id', fn ($x) => $x->select('order_id')->from('payment_attempts')->where('trx_id', 'like', $like)->orWhere('invoice_number', 'like', $like));
            });
        }
        return self::orders($q->get(self::ORDER_COLS), true, true);
    }

    /** Numbers for the top of the orders page: last 30 days plus everything that still needs a decision. */
    public static function adminOrderSummary(Ctx $c, $d): array
    {
        $c->requirePermission('payments.view');
        $since = now()->subDays(30);
        $by = DB::table('orders')->where('created_at', '>=', $since)->groupBy('status')->selectRaw('status, count(*) as n, coalesce(sum(amount),0) as amt')->get()->keyBy('status');
        $n = fn (string $s) => (int) ($by[$s]->n ?? 0);
        return [
            'orders30' => (int) $by->sum('n'),
            'paid30' => $n('paid'), 'revenue30' => (float) ($by['paid']->amt ?? 0),
            'pendingNow' => DB::table('orders')->where('status', 'pending')->count(),
            'failed30' => $n('failed') + $n('cancelled'),
            'refunded30' => $n('refunded'), 'refundedAmount30' => (float) ($by['refunded']->amt ?? 0),
            'refundRequests' => DB::table('refund_requests')->where('status', 'pending')->count(),
        ];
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
                } elseif ($o->bundle_id ?? null) {
                    $ids = DB::table('bundle_courses')->where('bundle_id', $o->bundle_id)->pluck('course_id');
                    DB::table('enrollments')->where('user_id', $o->user_id)->whereIn('course_id', $ids)->where('note', 'Order '.$o->order_number)->update(['status' => 'revoked', 'note' => 'Refunded']);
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

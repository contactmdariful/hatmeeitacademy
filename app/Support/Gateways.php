<?php

namespace App\Support;

use App\Rpc\Comms;
use App\Rpc\RpcException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/** Port of lib/server/payments.server.ts + bkash-verification.ts. Callback params are never evidence: every result is re-checked with the gateway API. */
class Gateways
{
    private const BKASH_ALLOWED = ['https://tokenized.pay.bka.sh/v1.2.0-beta', 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'];

    private static function env(string $k): string
    {
        $v = Creds::get($k);
        if (! $v) {
            throw new \RuntimeException("Payment gateway is not configured ({$k} missing).");
        }
        return $v;
    }

    public static function configured(string $g): bool
    {
        $keys = $g === 'bkash' ? ['BKASH_USERNAME', 'BKASH_PASSWORD', 'BKASH_APP_KEY', 'BKASH_APP_SECRET'] : ['PAYSTATION_MERCHANT_ID', 'PAYSTATION_PASSWORD'];
        foreach ($keys as $k) {
            if (! Creds::get($k)) {
                return false;
            }
        }
        return true;
    }

    private static function bkashBase(): string
    {
        return Creds::get('BKASH_BASE_URL') ?: 'https://tokenized.pay.bka.sh/v1.2.0-beta';
    }

    public static function bkashToken(): string
    {
        $r = Http::timeout(20)->acceptJson()->withHeaders(['username' => self::env('BKASH_USERNAME'), 'password' => self::env('BKASH_PASSWORD')])
            ->post(self::bkashBase().'/tokenized/checkout/token/grant', ['app_key' => self::env('BKASH_APP_KEY'), 'app_secret' => self::env('BKASH_APP_SECRET')]);
        $j = $r->json() ?: [];
        if (empty($j['id_token'])) {
            throw new \RuntimeException($j['statusMessage'] ?? $j['msg'] ?? $j['message'] ?? 'bKash token request failed (HTTP '.$r->status().').');
        }
        return $j['id_token'];
    }

    private static function bkashCall(string $path, array $body, ?string $token = null): array
    {
        $token ??= self::bkashToken();
        return Http::timeout(30)->acceptJson()->withHeaders(['authorization' => $token, 'x-app-key' => self::env('BKASH_APP_KEY')])
            ->post(self::bkashBase().'/tokenized/checkout/'.$path, $body)->json() ?: [];
    }

    private static function psBase(): string
    {
        return Creds::get('PAYSTATION_BASE_URL') ?: 'https://api.paystation.com.bd';
    }

    private static function psForm(string $path, array $fields, array $headers = []): array
    {
        return Http::timeout(30)->withHeaders($headers)->asMultipart()->post(self::psBase().$path, collect($fields)->map(fn ($v, $k) => ['name' => $k, 'contents' => (string) $v])->values()->all())->json() ?: [];
    }

    /** Credential check: PayStation issues a payment link only for valid merchant credentials. Nobody pays it, so no money moves. */
    public static function paystationCredentialCheck(string $origin): string
    {
        $invoice = 'TEST'.round(microtime(true) * 1000);
        $j = self::psForm('/initiate-payment', [
            'merchantId' => self::env('PAYSTATION_MERCHANT_ID'), 'password' => self::env('PAYSTATION_PASSWORD'), 'invoice_number' => $invoice, 'currency' => 'BDT',
            'payment_amount' => '10.00', 'pay_with_charge' => '0', 'reference' => $invoice, 'cust_name' => 'Credential test', 'cust_phone' => '01700000000',
            'cust_email' => 'test@hatmeeitacademy.com', 'callback_url' => $origin.'/api/public/payments/paystation/callback', 'checkout_items' => 'Credential test',
        ]);
        if ((string) ($j['status_code'] ?? '') !== '200' || empty($j['payment_url'])) {
            throw new \RuntimeException($j['message'] ?? 'PayStation rejected the request (code '.($j['status_code'] ?? 'none').').');
        }
        return $invoice;
    }

    /** Returns the gateway URL the customer must be sent to. */
    public static function start(string $gateway, string $attemptId, string $invoice, float $amount, string $origin, array $customer, string $itemTitle, ?string $token = null): string
    {
        $amt = number_format($amount, 2, '.', '');
        if ($gateway === 'bkash') {
            $j = self::bkashCall('create', ['mode' => '0011', 'payerReference' => $customer['phone'] ?: $invoice, 'callbackURL' => $origin.'/api/public/payments/bkash/callback',
                'amount' => $amt, 'currency' => 'BDT', 'intent' => 'sale', 'merchantInvoiceNumber' => $invoice], $token);
            if (empty($j['paymentID']) || empty($j['bkashURL'])) {
                report(new \RuntimeException('bkash create failed '.($j['statusCode'] ?? '').' '.($j['statusMessage'] ?? '')));
                throw new RpcException('Could not start bKash payment.');
            }
            DB::table('payment_attempts')->where('id', $attemptId)->update(['gateway_payment_id' => $j['paymentID'], 'status' => 'pending']);
            return $j['bkashURL'];
        }
        $j = self::psForm('/initiate-payment', [
            'merchantId' => self::env('PAYSTATION_MERCHANT_ID'), 'password' => self::env('PAYSTATION_PASSWORD'), 'invoice_number' => $invoice, 'currency' => 'BDT', 'payment_amount' => $amt,
            'pay_with_charge' => '0', 'reference' => $invoice, 'cust_name' => $customer['name'] ?: 'Student', 'cust_phone' => $customer['phone'] ?: '01700000000',
            'cust_email' => $customer['email'] ?: 'noemail@hatmee.academy', 'callback_url' => $origin.'/api/public/payments/paystation/callback', 'checkout_items' => mb_substr($itemTitle, 0, 100),
        ]);
        if ((string) ($j['status_code'] ?? '') !== '200' || empty($j['payment_url'])) {
            report(new \RuntimeException('paystation init failed '.($j['status_code'] ?? '').' '.($j['message'] ?? '')));
            throw new RpcException('Could not start PayStation payment.');
        }
        DB::table('payment_attempts')->where('id', $attemptId)->update(['status' => 'pending']);
        return $j['payment_url'];
    }

    // ---------------- verification ----------------

    private static function minorUnits($v): ?int
    {
        if (! is_string($v) && ! is_int($v) && ! is_float($v)) {
            return null;
        }
        $t = is_float($v) ? rtrim(rtrim(number_format($v, 2, '.', ''), '0'), '.') : (string) $v;
        if (! preg_match('/^\d+(?:\.\d{1,2})?$/', $t)) {
            return null;
        }
        [$w, $f] = array_pad(explode('.', $t), 2, '');
        $u = (int) $w * 100 + (int) str_pad($f, 2, '0');
        return $u > 0 ? $u : null;
    }

    private static function bkashVerifyCall(string $path, array $body): array
    {
        $base = self::bkashBase();
        if (! in_array($base, self::BKASH_ALLOWED, true)) {
            throw new \RuntimeException('Unsupported bKash verification endpoint.');
        }
        $grant = Http::timeout(10)->acceptJson()->withoutRedirecting()->withHeaders(['username' => self::env('BKASH_USERNAME'), 'password' => self::env('BKASH_PASSWORD')])
            ->post($base.'/tokenized/checkout/token/grant', ['app_key' => self::env('BKASH_APP_KEY'), 'app_secret' => self::env('BKASH_APP_SECRET')]);
        $tok = $grant->ok() ? $grant->json('id_token') : null;
        if (! is_string($tok) || $tok === '') {
            throw new \RuntimeException('bKash verification unavailable.');
        }
        $r = Http::timeout(10)->acceptJson()->withoutRedirecting()->withHeaders(['authorization' => $tok, 'x-app-key' => self::env('BKASH_APP_KEY')])->post($base.'/tokenized/checkout/'.$path, $body);
        $j = $r->ok() ? $r->json() : null;
        if (! is_array($j)) {
            throw new \RuntimeException('bKash verification unavailable.');
        }
        return $j;
    }

    /** @return array{orderNumber: ?string, result: string} */
    public static function verifyBkash(string $paymentId): array
    {
        if (! preg_match('/^[\w-]{5,100}$/', $paymentId)) {
            return ['orderNumber' => null, 'result' => 'failed'];
        }
        $a = DB::table('payment_attempts')->where('gateway', 'bkash')->where('gateway_payment_id', $paymentId)->first();
        if (! $a) {
            return ['orderNumber' => null, 'result' => 'failed'];
        }
        $order = DB::table('orders')->where('id', $a->order_id)->first(['id', 'order_number', 'status', 'amount', 'currency', 'gateway']);
        $on = $order->order_number ?? null;
        $res = fn (string $r) => ['orderNumber' => $on, 'result' => $r];
        if (! $order || $order->gateway !== 'bkash' || $a->gateway_payment_id !== $paymentId) {
            return $res('pending');
        }
        if (in_array($order->status, ['refunded', 'cancelled'], true)) {
            return $res('already_finalized');
        }
        if ($a->status === 'success' || $order->status === 'paid') {
            return $res('already_paid');
        }
        if ($order->currency !== 'BDT') {
            return $res('pending');
        }
        $expected = self::minorUnits($order->amount);
        if ($expected === null || self::minorUnits($a->amount) !== $expected) {
            return $res('amount_mismatch');
        }
        try {
            $j = [];
            try {
                $j = self::bkashVerifyCall('execute', ['paymentID' => $paymentId]);
            } catch (\Throwable $e) {
                // Same-ID status query recovers an ambiguous execution.
            }
            $done = fn ($x) => ($x['transactionStatus'] ?? null) === 'Completed' && (string) ($x['statusCode'] ?? '') === '0000';
            if (! $done($j)) {
                $j = self::bkashVerifyCall('payment/status', ['paymentID' => $paymentId]);
            }
            if (! $done($j)) {
                return $res('pending'); // never make a negative terminal write from callbacks
            }
            if (($j['paymentID'] ?? null) !== $paymentId || ! is_string($j['trxID'] ?? null) || ! preg_match('/^[A-Za-z0-9-]{1,100}$/', $j['trxID'])) {
                return $res('pending');
            }
            if ((array_key_exists('merchantInvoiceNumber', $j) && $j['merchantInvoiceNumber'] !== $a->invoice_number) || (array_key_exists('currency', $j) && $j['currency'] !== $order->currency)) {
                return $res('pending');
            }
            if (self::minorUnits($j['amount'] ?? null) !== $expected) {
                return $res('amount_mismatch');
            }
            return $res(self::finalize($a->id, $j['trxID'], $expected / 100, $j));
        } catch (\Throwable $e) {
            return $res('pending');
        }
    }

    /** PayStation: look up by our invoice number, then finalize. */
    public static function verifyPaystation(string $invoice, ?string $callbackStatus = null): array
    {
        $a = DB::table('payment_attempts as a')->leftJoin('orders as o', 'o.id', '=', 'a.order_id')->where('a.gateway', 'paystation')->where('a.invoice_number', $invoice)->first(['a.id', 'a.order_id', 'a.status', 'o.order_number']);
        if (! $a) {
            return ['orderNumber' => null, 'result' => 'failed'];
        }
        $on = $a->order_number;
        if ($a->status === 'success') {
            return ['orderNumber' => $on, 'result' => 'already_paid'];
        }
        $j = self::psForm('/transaction-status', ['invoice_number' => $invoice], ['merchantId' => self::env('PAYSTATION_MERCHANT_ID')]);
        $st = strtolower(trim((string) ($j['data']['trx_status'] ?? '')));
        if ((string) ($j['status_code'] ?? '') === '200' && in_array($st, ['success', 'successful'], true) && ($j['data']['invoice_number'] ?? null) === $invoice) {
            $amt = (float) ($j['data']['request_amount'] ?? $j['data']['payment_amount'] ?? 0);
            return ['orderNumber' => $on, 'result' => self::finalize($a->id, (string) ($j['data']['trx_id'] ?? $invoice), $amt, $j)];
        }
        if ($st === 'failed') {
            $cancelled = str_starts_with(strtolower((string) $callbackStatus), 'cancel');
            $prev = DB::table('payment_attempts')->where('id', $a->id)->value('raw');
            DB::table('payment_attempts')->where('id', $a->id)->where('status', '<>', 'success')->update(['status' => $cancelled ? 'cancelled' : 'failed', 'raw' => self::rawWithTracking($prev, $j)]);
            DB::table('orders')->where('id', $a->order_id)->where('status', 'pending')->update(['status' => $cancelled ? 'cancelled' : 'failed']);
            return ['orderNumber' => $on, 'result' => $cancelled ? 'cancelled' : 'failed'];
        }
        return ['orderNumber' => $on, 'result' => 'pending'];
    }

    /**
     * Scheduler safety net: a student can pay and never come back to the site, and the gateway
     * callback can be lost. Re-check recent unpaid PayStation attempts with the gateway.
     */
    public static function reconcilePaystation(): int
    {
        if (! self::configured('paystation')) {
            return 0;
        }
        $invoices = DB::table('payment_attempts as a')->join('orders as o', 'o.id', '=', 'a.order_id')
            ->where('a.gateway', 'paystation')->where('a.status', 'pending')->where('o.status', 'pending')
            ->whereBetween('a.created_at', [now()->subHours(48), now()->subMinutes(10)])
            ->inRandomOrder()->limit(15)->pluck('a.invoice_number');
        $paid = 0;
        foreach ($invoices as $invoice) {
            try {
                if (self::verifyPaystation($invoice)['result'] === 'paid') {
                    $paid++;
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }
        return $paid;
    }

    /** The gateway reply replaces `raw`, but the buyer's ad-attribution data captured at checkout must stay. */
    private static function rawWithTracking(?string $previous, $reply): string
    {
        $out = (array) $reply;
        unset($out['tracking']);
        $t = json_decode((string) $previous, true)['tracking'] ?? null;
        if ($t) {
            $out['tracking'] = $t;
        }
        return json_encode($out);
    }

    public static function bkashRefund(string $paymentId, string $trxId, float $amount, string $reason): string
    {
        $j = self::bkashCall('payment/refund', ['paymentID' => $paymentId, 'trxID' => $trxId, 'amount' => number_format($amount, 2, '.', ''), 'sku' => 'course', 'reason' => mb_substr($reason, 0, 250) ?: 'Refund']);
        if (($j['transactionStatus'] ?? null) !== 'Completed' || empty($j['refundTrxID'])) {
            throw new RpcException($j['statusMessage'] ?? 'bKash refund failed.');
        }
        return $j['refundTrxID'];
    }

    // ---------------- atomic finalisation (port of SQL finalize_payment) ----------------

    private static function periodInterval(?string $p): string
    {
        return match ($p) { 'yearly' => '+1 year', 'six_monthly' => '+6 months', default => '+1 month' };
    }

    public static function finalize(string $attemptId, string $trxId, float $amount, $raw): string
    {
        try {
            $result = DB::transaction(function () use ($attemptId, $trxId, $amount, $raw) {
                $a = DB::table('payment_attempts')->where('id', $attemptId)->lockForUpdate()->first();
                if (! $a) {
                    throw new \RuntimeException('attempt not found');
                }
                $o = DB::table('orders')->where('id', $a->order_id)->lockForUpdate()->first();
                if ($a->status === 'success') {
                    return 'already_paid';
                }
                if (in_array($o->status, ['refunded', 'cancelled'], true)) {
                    return 'already_finalized';
                }
                if (trim($trxId) === '') {
                    throw new \RuntimeException('Transaction reference required');
                }
                if (round($amount, 2) != round((float) $o->amount, 2)) {
                    DB::table('payment_attempts')->where('id', $a->id)->update(['status' => 'amount_mismatch', 'raw' => self::rawWithTracking($a->raw, $raw), 'trx_id' => $trxId]);
                    return 'amount_mismatch';
                }
                DB::table('payment_attempts')->where('id', $a->id)->update(['status' => 'success', 'trx_id' => $trxId, 'raw' => self::rawWithTracking($a->raw, $raw), 'verified_at' => now()]);
                if ($o->status === 'paid') {
                    return 'already_paid';
                }
                DB::table('orders')->where('id', $o->id)->update(['status' => 'paid', 'paid_at' => now(), 'gateway' => $a->gateway]);
                \App\Support\Earnings::onOrderStatus($o->id, 'paid');
                \App\Support\Cms::auditRow(null, 'update', 'orders', $o->id, 'paid');
                $now = now('UTC');
                if ($o->plan_id) {
                    $per = DB::table('membership_plans')->where('id', $o->plan_id)->value('period');
                    $m = DB::table('memberships')->where('user_id', $o->user_id)->where('plan_id', $o->plan_id)->lockForUpdate()->first();
                    $live = $m && $m->status === 'active' && $m->expires_at && \Carbon\CarbonImmutable::parse($m->expires_at, 'UTC')->gt($now);
                    $base = $live ? \Carbon\CarbonImmutable::parse($m->expires_at, 'UTC') : \Carbon\CarbonImmutable::instance($now);
                    $vals = ['status' => 'active', 'source' => 'payment', 'note' => 'Order '.$o->order_number, 'starts_at' => $live ? $m->starts_at : $now, 'expires_at' => $base->modify(self::periodInterval($per))];
                    $m ? DB::table('memberships')->where('user_id', $o->user_id)->where('plan_id', $o->plan_id)->update($vals)
                        : DB::table('memberships')->insert($vals + ['user_id' => $o->user_id, 'plan_id' => $o->plan_id, 'id' => (string) Str::uuid()]);
                } elseif ($o->bundle_id ?? null) {
                    \App\Support\Grants::bundle($o->user_id, $o->bundle_id, 'payment', 'Order '.$o->order_number);
                } else {
                    \App\Support\Grants::course($o->user_id, $o->course_id, null, 'payment', 'Order '.$o->order_number);
                }
                if ($o->coupon_id ?? null) {
                    \App\Support\Coupons::redeem($o->coupon_id, $o->id, $o->user_id, (float) $o->discount_amount);
                }
                DB::table('audit_logs')->insert(['actor_id' => $o->user_id, 'action' => 'payment.verified', 'entity_type' => 'order', 'entity_id' => $o->id,
                    'details' => json_encode(['gateway' => $a->gateway, 'trx_id' => $trxId, 'amount' => $amount])]);
                return 'paid';
            });
        } catch (\Throwable $e) {
            report($e);
            return 'pending';
        }
        if ($result === 'paid') {
            self::onOrderPaid($attemptId);
            \App\Rpc\Handlers\RewardsHandlers::onPaid((string) DB::table('payment_attempts')->where('id', $attemptId)->value('order_id'));
        }
        return $result;
    }

    /** Receipt email/SMS + server conversion events. Never throws. */
    private static function onOrderPaid(string $attemptId): void
    {
        try {
            $o = DB::table('payment_attempts as a')->join('orders as o', 'o.id', '=', 'a.order_id')->where('a.id', $attemptId)->first(['o.id', 'o.order_number', 'o.user_id', 'o.amount', 'o.item_title', 'o.course_id']);
            if (! $o) {
                return;
            }
            Comms::notify('payment_paid', $o->user_id, 'payment_paid:'.$o->id, ['order_number' => $o->order_number, 'amount' => '৳'.rtrim(rtrim(number_format((float) $o->amount, 2), '0'), '.'), 'item' => $o->item_title, 'url' => Comms::siteOrigin().'/orders/'.$o->order_number]);
            Tracking::trackPurchase($o->id);
            if ($o->course_id) {
                $eid = DB::table('enrollments')->where('user_id', $o->user_id)->where('course_id', $o->course_id)->value('id');
                if ($eid) {
                    Comms::staffEnrollment($eid);
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }
}

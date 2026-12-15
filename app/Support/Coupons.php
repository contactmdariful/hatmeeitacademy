<?php

namespace App\Support;

use App\Rpc\RpcException;
use Illuminate\Support\Facades\DB;

/** Coupon rules: who can use a code, on what, and how much it takes off. */
class Coupons
{
    public static function normalize(?string $code): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string) $code));
    }

    /**
     * Returns ['coupon' => row, 'discount' => float, 'final' => float] or throws a friendly RpcException.
     *
     * @param  'course'|'bundle'  $kind
     */
    public static function evaluate(string $code, string $kind, string $itemId, float $amount, string $userId): array
    {
        $code = self::normalize($code);
        $c = $code === '' ? null : DB::table('coupons')->where('code', $code)->first();
        if (! $c || ! $c->is_active) {
            throw new RpcException('This coupon code is not valid.', 422);
        }
        $now = now('UTC');
        if ($c->starts_at && $now->lt($c->starts_at)) {
            throw new RpcException('This coupon is not active yet.', 422);
        }
        if ($c->ends_at && $now->gt($c->ends_at)) {
            throw new RpcException('This coupon has expired.', 422);
        }
        if ($c->max_uses !== null && (int) $c->used_count >= (int) $c->max_uses) {
            throw new RpcException('This coupon has been fully used.', 422);
        }
        $mine = DB::table('coupon_redemptions')->where('coupon_id', $c->id)->where('user_id', $userId)->count();
        if ($c->per_user_limit && $mine >= (int) $c->per_user_limit) {
            throw new RpcException('You have already used this coupon.', 422);
        }
        if ($c->applies_to === 'courses' && ($kind !== 'course' || ! in_array($itemId, json_decode($c->course_ids ?? '[]', true) ?: [], true))) {
            throw new RpcException('This coupon does not apply to this course.', 422);
        }
        if ($c->applies_to === 'bundles' && ($kind !== 'bundle' || (($ids = json_decode($c->bundle_ids ?? '[]', true) ?: []) && ! in_array($itemId, $ids, true)))) {
            throw new RpcException('This coupon does not apply to this item.', 422);
        }
        if ($c->min_amount !== null && $amount < (float) $c->min_amount) {
            throw new RpcException('This coupon needs a minimum purchase of ৳'.rtrim(rtrim(number_format((float) $c->min_amount, 2), '0'), '.').'.', 422);
        }
        $discount = $c->type === 'fixed' ? (float) $c->value : round($amount * min(100, (float) $c->value) / 100, 2);
        if ($c->max_discount !== null) {
            $discount = min($discount, (float) $c->max_discount);
        }
        $discount = max(0, min($amount, round($discount)));
        return ['coupon' => $c, 'discount' => $discount, 'final' => round($amount - $discount, 2)];
    }

    /** Count a use once the order is paid (or the free claim is granted). Idempotent per order. */
    public static function redeem(string $couponId, ?string $orderId, string $userId, float $discount): void
    {
        if ($orderId && DB::table('coupon_redemptions')->where('order_id', $orderId)->exists()) {
            return;
        }
        DB::table('coupon_redemptions')->insert(['id' => (string) \Illuminate\Support\Str::uuid(), 'coupon_id' => $couponId, 'order_id' => $orderId, 'user_id' => $userId, 'discount' => $discount, 'created_at' => now()]);
        DB::table('coupons')->where('id', $couponId)->increment('used_count');
    }
}

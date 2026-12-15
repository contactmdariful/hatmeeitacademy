<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of the Postgres trigger record_mentor_order_event(): mentor earnings and reversals follow order status. Call inside the order's transaction. */
class Earnings
{
    public static function onOrderStatus(string $orderId, string $newStatus): void
    {
        $o = DB::table('orders')->where('id', $orderId)->first();
        if (! $o || ! $o->course_id) {
            return;
        }
        if ($newStatus === 'paid') {
            $a = DB::table('payment_attempts')->where('order_id', $o->id)->where('status', 'success')->whereNotNull('verified_at')->whereNotNull('trx_id')->where('trx_id', '<>', '')
                ->whereRaw('round(amount,2) = round(?,2)', [$o->amount])->orderBy('verified_at')->first();
            if (! $a) {
                throw new \RuntimeException('Successful verified payment required');
            }
            DB::table('courses')->where('id', $o->course_id)->lockForUpdate()->first();
            $terms = DB::table('mentor_compensation_terms as mt')->join('course_mentors as cm', fn ($j) => $j->on('cm.course_id', '=', 'mt.course_id')->on('cm.mentor_id', '=', 'mt.mentor_id'))
                ->where('mt.course_id', $o->course_id)->where('mt.enabled', 1)->where('mt.percentage', '>', 0)->orderBy('mt.mentor_id')->get(['mt.*']);
            $remaining = (float) $o->amount;
            foreach ($terms as $t) {
                $base = CarbonImmutable::parse($o->paid_at ?? $a->verified_at, 'UTC')->addDays((int) $t->hold_days);
                $step = (int) $t->settlement_days * 86400;
                $due = CarbonImmutable::createFromTimestampUTC((int) (ceil($base->getTimestamp() / $step) * $step));
                $alloc = min($remaining, round((float) $o->amount * (float) $t->percentage / 100, 2));
                $remaining -= $alloc;
                DB::table('mentor_earnings')->insertOrIgnore(['id' => (string) Str::uuid(), 'mentor_id' => $t->mentor_id, 'course_id' => $o->course_id, 'order_id' => $o->id, 'attempt_id' => $a->id,
                    'event_type' => 'earning', 'percentage' => $t->percentage, 'eligible_revenue' => $o->amount, 'amount' => $alloc, 'currency' => $o->currency ?? 'BDT', 'eligible_at' => $due->format('Y-m-d H:i:s.u')]);
            }
        } elseif (in_array($newStatus, ['refunded', 'cancelled'], true)) {
            foreach (DB::table('mentor_earnings')->where('order_id', $o->id)->where('event_type', 'earning')->get() as $e) {
                DB::table('mentor_earnings')->insertOrIgnore(['id' => (string) Str::uuid(), 'mentor_id' => $e->mentor_id, 'course_id' => $e->course_id, 'order_id' => $e->order_id, 'attempt_id' => $e->attempt_id,
                    'event_type' => 'reversal', 'source_id' => $e->id, 'percentage' => $e->percentage, 'eligible_revenue' => -$e->eligible_revenue, 'amount' => -$e->amount, 'currency' => $e->currency,
                    'eligible_at' => $e->eligible_at, 'approved_at' => $e->approved_at, 'approved_by' => $e->approved_by]);
            }
        }
    }
}

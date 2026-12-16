<?php

namespace App\Support;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/** Port of lib/server/tracking.server.ts (server-side conversion events). Purchase is sent only from verified payments. */
class Tracking
{
    public static function sha(string $v): string
    {
        return hash('sha256', strtolower(trim($v)));
    }

    public static function staffBlocked(?string $type): bool
    {
        return in_array($type, ['super_admin', 'staff'], true);
    }

    private static function record(string $eventId, string $name, string $dest, string $status, string $detail = ''): void
    {
        DB::table('tracking_events')->updateOrInsert(['event_id' => $eventId, 'event_name' => $name, 'destination' => $dest], ['status' => $status, 'detail' => mb_substr($detail, 0, 500)]);
    }

    private static function claim(string $eventId, string $name, string $dest): bool
    {
        return DB::table('tracking_events')->insertOrIgnore(['event_id' => $eventId, 'event_name' => $name, 'destination' => $dest, 'status' => 'sending']) > 0;
    }

    public static function serverStatus(): array
    {
        return ['meta' => (bool) Creds::get('META_CAPI_TOKEN'), 'tiktok' => (bool) Creds::get('TIKTOK_EVENTS_TOKEN'), 'ga4' => (bool) Creds::get('GA4_API_SECRET')];
    }

    public static function trackPurchase(string $orderId): void
    {
        try {
            $s = DB::table('tracking_settings')->where('id', 1)->first();
            if (! $s || ! $s->enabled) {
                return;
            }
            $o = DB::table('orders as o')->leftJoin('profiles as p', 'p.id', '=', 'o.user_id')->where('o.id', $orderId)
                ->first(['o.id', 'o.order_number', 'o.amount', 'o.currency', 'o.item_title', 'o.user_id', 'o.course_id', 'o.plan_id', 'o.bundle_id', 'o.paid_at', 'p.email', 'p.phone']);
            if (! $o || self::staffBlocked((new Ctx($o->user_id))->accessType())) {
                return;
            }
            $att = DB::table('payment_attempts')->where('order_id', $orderId)->where('status', 'success')->orderByDesc('created_at')->value('raw');
            $vt = (json_decode((string) $att, true)['tracking'] ?? []) ?: [];
            $eventId = 'purchase_'.$o->id;
            $em = $o->email ? self::sha($o->email) : null;
            $phone = Comms::normalizePhone($o->phone);
            $ph = $phone ? self::sha($phone) : null;
            $value = (float) $o->amount;
            $contentId = $o->course_id ?? $o->plan_id ?? $o->bundle_id;
            $xid = self::sha($o->user_id);
            $ts = $o->paid_at ? \Carbon\CarbonImmutable::parse($o->paid_at, 'UTC')->getTimestamp() : time();
            $receipt = Comms::siteOrigin().'/orders/'.$o->order_number;
            $run = function (string $dest, callable $fn) use ($eventId) {
                if (! self::claim($eventId, 'Purchase', $dest)) {
                    return;
                }
                try {
                    $r = $fn();
                    self::record($eventId, 'Purchase', $dest, $r->successful() ? 'sent' : 'failed', $r->successful() ? '' : $r->status().' '.$r->body());
                } catch (\Throwable $e) {
                    self::record($eventId, 'Purchase', $dest, 'failed', $e->getMessage());
                }
            };
            $strip = fn (array $a) => array_filter($a, fn ($v) => $v !== null && $v !== '');
            if ($s->meta_pixel_id && Creds::get('META_CAPI_TOKEN')) {
                $run('meta', fn () => Http::timeout(15)->post('https://graph.facebook.com/v26.0/'.$s->meta_pixel_id.'/events?access_token='.urlencode(Creds::get('META_CAPI_TOKEN')), $strip([
                    'partner_agent' => 'lovable', 'test_event_code' => $s->meta_test_event_code ?: null,
                    'data' => [[
                        'event_name' => 'Purchase', 'event_time' => $ts, 'event_id' => $eventId, 'action_source' => 'website', 'event_source_url' => $receipt,
                        'user_data' => $strip(['em' => $em ? [$em] : null, 'ph' => $ph ? [$ph] : null, 'external_id' => [$xid], 'client_user_agent' => $vt['ua'] ?? null, 'client_ip_address' => $vt['ip'] ?? null, 'fbp' => $vt['fbp'] ?? null, 'fbc' => $vt['fbc'] ?? null]),
                        'custom_data' => ['currency' => $o->currency, 'value' => $value, 'content_ids' => [$contentId], 'content_name' => $o->item_title, 'order_id' => $o->order_number],
                    ]],
                ])));
            }
            if ($s->tiktok_pixel_id && Creds::get('TIKTOK_EVENTS_TOKEN')) {
                $run('tiktok', fn () => Http::timeout(15)->withHeaders(['Access-Token' => Creds::get('TIKTOK_EVENTS_TOKEN')])->post('https://business-api.tiktok.com/open_api/v1.3/event/track/', [
                    'event_source' => 'web', 'event_source_id' => $s->tiktok_pixel_id,
                    'data' => [[
                        'event' => 'CompletePayment', 'event_time' => $ts, 'event_id' => $eventId,
                        'user' => $strip(['email' => $em, 'phone' => $ph, 'external_id' => $xid, 'user_agent' => $vt['ua'] ?? null, 'ip' => $vt['ip'] ?? null]),
                        'properties' => ['currency' => $o->currency, 'value' => $value, 'content_type' => 'product', 'contents' => [['content_id' => $contentId, 'content_name' => $o->item_title]]],
                    ]],
                ]));
            }
            if ($s->ga4_id && Creds::get('GA4_API_SECRET')) {
                $run('ga4', fn () => Http::timeout(15)->post('https://www.google-analytics.com/mp/collect?measurement_id='.urlencode($s->ga4_id).'&api_secret='.urlencode(Creds::get('GA4_API_SECRET')), [
                    'client_id' => $o->user_id, 'user_id' => $o->user_id,
                    'events' => [['name' => 'purchase', 'params' => ['transaction_id' => $o->order_number, 'currency' => $o->currency, 'value' => $value, 'items' => [['item_id' => $contentId, 'item_name' => $o->item_title, 'price' => $value, 'quantity' => 1]]]]],
                ]));
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }
}

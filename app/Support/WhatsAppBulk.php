<?php

namespace App\Support;

use App\Rpc\Comms;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** One-click messages to many students, sent one at a time with a gap between them. One campaign at a time. */
class WhatsAppBulk
{
    public const ACTIVE = ['scheduled', 'running', 'paused'];

    /** @return array<string, string> phone => user id. Active students with a valid mobile number; staff and mentors never included. */
    public static function recipients(string $audience, ?string $courseId, bool $neverSignedIn): array
    {
        $q = DB::table('profiles as p')->join('users as u', 'u.id', '=', 'p.id')->where('p.status', 'active')->whereNotNull('p.phone')
            ->whereNotExists(fn ($w) => $w->from('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->whereColumn('ur.user_id', 'p.id')->where('r.key', '<>', 'student'));
        if ($neverSignedIn) {
            $q->whereNull('u.last_sign_in_at');
        }
        if ($audience === 'imported') {
            $q->whereExists(fn ($w) => $w->from('enrollments as e')->whereColumn('e.user_id', 'p.id')->where('e.status', 'active')->where('e.source', 'import'));
        } elseif ($audience === 'course') {
            $q->whereExists(fn ($w) => $w->from('enrollments as e')->whereColumn('e.user_id', 'p.id')->where('e.status', 'active')->where('e.course_id', (string) $courseId));
        }
        $out = [];
        foreach ($q->orderBy('p.id')->get(['p.id', 'p.phone']) as $r) {
            $phone = Comms::normalizePhone($r->phone);
            if ($phone && ! isset($out[$phone])) {
                $out[$phone] = $r->id;
            }
        }
        return $out;
    }

    public static function create(string $body, int $gap, \DateTimeInterface $startAt, array $recipients, ?string $by): string
    {
        $id = (string) Str::uuid();
        DB::transaction(function () use ($id, $body, $gap, $startAt, $recipients, $by) {
            DB::table('whatsapp_campaigns')->insert(['id' => $id, 'body' => $body, 'gap_seconds' => $gap, 'status' => 'scheduled', 'start_at' => $startAt, 'next_send_at' => $startAt, 'created_by' => $by, 'created_at' => now()]);
            foreach (array_chunk($recipients, 500, true) as $chunk) {
                $rows = [];
                foreach ($chunk as $phone => $uid) {
                    $rows[] = ['campaign_id' => $id, 'user_id' => $uid, 'phone' => (string) $phone];
                }
                DB::table('whatsapp_campaign_recipients')->insert($rows);
            }
        });
        return $id;
    }

    /** The unfinished campaign if there is one, otherwise the latest finished one. */
    public static function current(): ?array
    {
        $c = DB::table('whatsapp_campaigns')->whereIn('status', self::ACTIVE)->first()
            ?? DB::table('whatsapp_campaigns')->orderByDesc('created_at')->first();
        if (! $c) {
            return null;
        }
        $n = DB::table('whatsapp_campaign_recipients')->where('campaign_id', $c->id)->selectRaw('status, count(*) n')->groupBy('status')->pluck('n', 'status');
        $iso = fn ($v) => \Carbon\CarbonImmutable::parse($v, 'UTC')->toIso8601String();
        return ['id' => $c->id, 'status' => $c->status, 'note' => $c->note, 'gap' => (int) $c->gap_seconds, 'startAt' => $iso($c->start_at),
            'total' => (int) $n->sum(), 'sent' => (int) ($n['sent'] ?? 0), 'failed' => (int) ($n['failed'] ?? 0), 'noWhatsapp' => (int) ($n['no_whatsapp'] ?? 0),
            'waiting' => (int) (($n['queued'] ?? 0) + ($n['sending'] ?? 0))];
    }

    private static function sentToday(): int
    {
        $from = now('Asia/Dhaka')->startOfDay()->utc();
        return DB::table('whatsapp_campaign_recipients')->where('status', 'sent')->where('sent_at', '>=', $from)->count()
            + DB::table('whatsapp_messages')->where('status', 'sent')->where('sent_at', '>=', $from)->count();
    }

    /** Sends at most one message if one is due. Safe to call as often as you like. */
    public static function tick(): string
    {
        $cfg = WhatsApp::config();
        if (! $cfg['enabled']) {
            return 'off';
        }
        $c = DB::table('whatsapp_campaigns')->whereIn('status', ['scheduled', 'running'])->where('next_send_at', '<=', now())->first();
        if (! $c) {
            return 'idle';
        }
        $row = fn () => DB::table('whatsapp_campaigns')->where('id', $c->id)->whereIn('status', ['scheduled', 'running']);
        if (self::sentToday() >= $cfg['daily_limit']) {
            $row()->update(['note' => 'daily_limit', 'next_send_at' => now('Asia/Dhaka')->addDay()->startOfDay()->addHours(9)->utc()]);
            return 'daily_limit';
        }
        if (WhatsApp::status()['state'] !== 'connected') {
            $row()->update(['note' => 'not_connected', 'next_send_at' => now()->addMinute()]);
            return 'not_connected';
        }
        // A row left in "sending" was interrupted: it may have arrived, so it is never sent again.
        DB::table('whatsapp_campaign_recipients')->where('campaign_id', $c->id)->where('status', 'sending')->update(['status' => 'failed']);
        $r = DB::table('whatsapp_campaign_recipients')->where('campaign_id', $c->id)->where('status', 'queued')->orderBy('id')->first();
        if (! $r) {
            $row()->update(['status' => 'done', 'note' => null]);
            return 'done';
        }
        // Claim the time slot first; this fails if the campaign was paused or cancelled a moment ago.
        if (! $row()->update(['status' => 'running', 'note' => null, 'next_send_at' => now()->addSeconds($c->gap_seconds + random_int(0, 4))])) {
            return 'idle';
        }
        DB::table('whatsapp_campaign_recipients')->where('id', $r->id)->update(['status' => 'sending']);
        $p = DB::table('profiles')->where('id', $r->user_id)->where('status', 'active')->first(['full_name', 'email']);
        if (! $p) {
            DB::table('whatsapp_campaign_recipients')->where('id', $r->id)->update(['status' => 'failed']);
            return 'failed';
        }
        $origin = Comms::siteOrigin();
        $text = Comms::render($c->body, ['name' => trim((string) $p->full_name) ?: 'শিক্ষার্থী', 'email' => (string) $p->email, 'phone' => '0'.substr($r->phone, 3),
            'login_url' => $origin.'/login', 'site_url' => $origin, 'site_name' => (string) (DB::table('site_settings')->where('id', 1)->value('site_name') ?: 'Hatmee IT Academy')]);
        $res = WhatsApp::sendNow($r->phone, $text);
        $status = match ($res) { 'sent' => 'sent', 'not_on_whatsapp' => 'no_whatsapp', 'not_connected' => 'queued', default => 'failed' };
        DB::table('whatsapp_campaign_recipients')->where('id', $r->id)->update(['status' => $status, 'sent_at' => $status === 'sent' ? now() : null]);
        if ($status === 'failed') {
            if (Cache::increment('whatsapp:bulk-fails') >= 5) {
                Cache::forget('whatsapp:bulk-fails');
                $row()->update(['status' => 'paused', 'note' => 'too_many_failures']);
            }
        } elseif ($status === 'sent') {
            Cache::put('whatsapp:bulk-fails', 0, now()->addDay());
        }
        return $res;
    }
}

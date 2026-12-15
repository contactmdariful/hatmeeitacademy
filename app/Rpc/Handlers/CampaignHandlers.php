<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Creds;
use App\Support\MailLayout;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** One-click announcements to students by email and/or SMS (Admin → Campaigns). Every send is queued in message_outbox and trickled out by the scheduler. */
class CampaignHandlers
{
    public const AUDIENCES = [
        'imported_not_logged_in' => 'Migrated students who have not logged in yet',
        'imported_all' => 'All migrated students (from the old site)',
        'all_students' => 'All students',
    ];

    public static function routes(): array
    {
        $m = [];
        foreach (['campaignOverview', 'campaignPreview', 'campaignTest', 'campaignSend', 'smsBalance'] as $fn) {
            $m['lib/campaigns.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function need(Ctx $c): void
    {
        if (! $c->can('settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    private static function audienceQuery(string $audience)
    {
        if (! isset(self::AUDIENCES[$audience])) {
            throw new RpcException('Choose an audience.', 422);
        }
        $role = DB::table('roles')->where('key', 'student')->value('id');
        $q = DB::table('profiles as p')->join('users as u', 'u.id', '=', 'p.id')->where('p.status', 'active')
            ->where(fn ($w) => $w->whereNull('u.banned_until')->orWhere('u.banned_until', '<=', now()))
            ->whereExists(fn ($x) => $x->select(DB::raw(1))->from('user_roles as r')->whereColumn('r.user_id', 'p.id')->where('r.role_id', $role));
        if ($audience !== 'all_students') {
            $q->whereExists(fn ($x) => $x->select(DB::raw(1))->from('enrollments as e')->whereColumn('e.user_id', 'p.id')->where('e.source', 'import'));
        }
        if ($audience === 'imported_not_logged_in') {
            $q->whereNull('u.last_sign_in_at');
        }
        return $q;
    }

    /** Recipients per channel (email needs an address, SMS a valid Bangladesh mobile). */
    private static function recipients(string $audience): array
    {
        $rows = self::audienceQuery($audience)->get(['p.id', 'p.full_name', 'p.email', 'p.phone']);
        $out = [];
        foreach ($rows as $r) {
            $out[] = ['id' => $r->id, 'name' => trim((string) $r->full_name), 'email' => $r->email ? strtolower($r->email) : null, 'phone' => $r->phone, 'sms' => Comms::normalizePhone($r->phone)];
        }
        return $out;
    }

    private static function vars(array $r): array
    {
        $first = explode(' ', $r['name'])[0] ?: 'শিক্ষার্থী';
        return ['name' => $r['name'] ?: $first, 'first_name' => $first, 'phone' => $r['phone'] ?: '', 'email' => $r['email'] ?: '',
            'login_url' => Comms::siteOrigin().'/login', 'site_url' => Comms::siteOrigin()];
    }

    private static function validated($d): array
    {
        $email = ! empty($d['sendEmail']);
        $sms = ! empty($d['sendSms']);
        $subject = trim((string) ($d['emailSubject'] ?? ''));
        $eb = trim((string) ($d['emailBody'] ?? ''));
        $sb = trim((string) ($d['smsBody'] ?? ''));
        if (! $email && ! $sms) {
            throw new RpcException('Choose email, SMS or both.', 422);
        }
        if ($email && ($subject === '' || $eb === '' || mb_strlen($subject) > 300 || mb_strlen($eb) > 20000)) {
            throw new RpcException('Write the email subject and message.', 422);
        }
        if ($sms && ($sb === '' || mb_strlen($sb) > 640)) {
            throw new RpcException('Write the SMS (up to 640 characters).', 422);
        }
        return [$email, $sms, $subject, $eb, $sb];
    }

    public static function campaignOverview(Ctx $c): array
    {
        self::need($c);
        Creds::load();
        $aud = [];
        foreach (self::AUDIENCES as $k => $label) {
            $rows = self::recipients($k);
            $aud[] = ['key' => $k, 'label' => $label, 'total' => count($rows), 'email' => count(array_filter($rows, fn ($r) => $r['email'])), 'sms' => count(array_filter($rows, fn ($r) => $r['sms']))];
        }
        $camps = DB::table('message_campaigns')->orderByDesc('created_at')->limit(30)->get();
        $list = [];
        foreach ($camps as $k) {
            $st = DB::table('message_outbox')->where('template_key', 'campaign:'.$k->id)->selectRaw('channel, status, count(*) n')->groupBy('channel', 'status')->get();
            $s = ['email' => ['sent' => 0, 'queued' => 0, 'failed' => 0, 'skipped' => 0], 'sms' => ['sent' => 0, 'queued' => 0, 'failed' => 0, 'skipped' => 0]];
            foreach ($st as $x) {
                $s[$x->channel][$x->status] = (int) $x->n;
            }
            $list[] = ['id' => $k->id, 'name' => $k->name, 'audience' => $k->audience, 'created_at' => $k->created_at, 'stats' => $s, 'recipients' => ['email' => $k->recipients_email, 'sms' => $k->recipients_sms]];
        }
        return ['audiences' => $aud, 'campaigns' => $list, 'providers' => ['email' => Comms::emailConfigured(), 'sms' => Comms::smsConfigured()], 'emailHourlyCap' => (int) (config('hatmee.email_hourly_cap') ?: 100)];
    }

    public static function campaignPreview(Ctx $c, $d): array
    {
        self::need($c);
        [$email, $sms, $subject, $eb, $sb] = self::validated($d);
        $rows = self::recipients((string) ($d['audience'] ?? ''));
        $sample = $rows[0] ?? ['name' => 'আব্দুল করিম', 'email' => 'student@example.com', 'phone' => '01700000000', 'sms' => '8801700000000'];
        $v = self::vars($sample);
        $html = $email ? MailLayout::wrap(Comms::render($subject, $v), Comms::render($eb, $v)) : null;
        $smsText = $sms ? Comms::render($sb, $v) : null;
        $uni = $smsText !== null && preg_match('/[^\x00-\x7F]/', $smsText);
        $len = $smsText !== null ? mb_strlen($smsText) : 0;
        $per = $uni ? 70 : 160;
        $segments = $len === 0 ? 0 : ($len <= $per ? 1 : (int) ceil($len / ($uni ? 67 : 153)));
        $mailable = count(array_filter($rows, fn ($r) => $r['email']));
        $smsable = count(array_filter($rows, fn ($r) => $r['sms']));
        $cap = (int) (config('hatmee.email_hourly_cap') ?: 100);
        return ['recipients' => ['total' => count($rows), 'email' => $mailable, 'sms' => $smsable], 'emailHtml' => $html, 'smsText' => $smsText, 'smsSegments' => $segments, 'smsUnicode' => (bool) $uni,
            'estimate' => ['emailMinutes' => $email ? (int) ceil($mailable / max(1, $cap) * 60) : 0, 'smsCredits' => $sms ? $smsable * $segments : 0]];
    }

    /** Sends one real message to a test address/number, using the first audience member's data for the {{variables}}. */
    public static function campaignTest(Ctx $c, $d): array
    {
        self::need($c);
        Creds::load(true);
        [$email, $sms, $subject, $eb, $sb] = self::validated($d);
        $to = strtolower(trim((string) ($d['testEmail'] ?? '')));
        $ph = trim((string) ($d['testPhone'] ?? ''));
        $v = self::vars(['name' => 'টেস্ট ইউজার', 'email' => $to ?: 'student@example.com', 'phone' => $ph ?: '01700000000']);
        $res = [];
        if ($email && $to !== '') {
            if (! filter_var($to, FILTER_VALIDATE_EMAIL)) {
                throw new RpcException('Enter a valid test email address.', 422);
            }
            if (! Comms::emailConfigured()) {
                throw new RpcException('SMTP is not set up yet (Settings → Email).', 422);
            }
            try {
                Comms::sendEmail($to, '[TEST] '.Comms::render($subject, $v), Comms::render($eb, $v));
                $res['email'] = 'Sent to '.$to.'. Check the inbox and spam folder.';
            } catch (\Throwable $e) {
                $res['email'] = 'Failed: '.mb_substr(preg_replace('/\s+/', ' ', $e->getMessage()), 0, 200);
            }
        }
        if ($sms && $ph !== '') {
            $num = Comms::normalizePhone($ph);
            if (! $num) {
                throw new RpcException('Enter a valid Bangladesh mobile number for the test SMS.', 422);
            }
            if (! Comms::smsConfigured()) {
                throw new RpcException('SMS is not set up yet (Settings → SMS).', 422);
            }
            try {
                Comms::sendSms($num, Comms::render($sb, $v));
                $res['sms'] = 'Sent to '.$num.' (uses SMS credit).';
            } catch (\Throwable $e) {
                $res['sms'] = 'Failed: '.mb_substr(preg_replace('/\s+/', ' ', $e->getMessage()), 0, 200);
            }
        }
        if (! $res) {
            throw new RpcException('Enter a test email and/or phone for the channel(s) you chose.', 422);
        }
        return $res;
    }

    public static function campaignSend(Ctx $c, $d): array
    {
        self::need($c);
        [$email, $sms, $subject, $eb, $sb] = self::validated($d);
        $name = trim((string) ($d['name'] ?? '')) ?: 'Announcement '.now()->format('d M Y H:i');
        if (empty($d['confirm'])) {
            throw new RpcException('Please confirm the send.', 422);
        }
        $audience = (string) ($d['audience'] ?? '');
        $rows = self::recipients($audience);
        if (! $rows) {
            throw new RpcException('No students match this audience.', 422);
        }
        $id = (string) Str::uuid();
        $n = ['email' => 0, 'sms' => 0];
        DB::transaction(function () use ($id, $name, $audience, $email, $sms, $subject, $eb, $sb, $rows, $c, &$n) {
            foreach ($rows as $r) {
                $v = self::vars($r);
                if ($email && $r['email']) {
                    $n['email'] += DB::table('message_outbox')->insertOrIgnore(['id' => (string) Str::uuid(), 'event_key' => "campaign:{$id}:{$r['id']}:email", 'channel' => 'email', 'template_key' => 'campaign:'.$id,
                        'user_id' => $r['id'], 'recipient' => $r['email'], 'subject' => mb_substr(Comms::render($subject, $v), 0, 300), 'body' => Comms::render($eb, $v), 'next_attempt_at' => now()->subSecond()]);
                }
                if ($sms && $r['sms']) {
                    $n['sms'] += DB::table('message_outbox')->insertOrIgnore(['id' => (string) Str::uuid(), 'event_key' => "campaign:{$id}:{$r['id']}:sms", 'channel' => 'sms', 'template_key' => 'campaign:'.$id,
                        'user_id' => $r['id'], 'recipient' => $r['sms'], 'subject' => '', 'body' => mb_substr(Comms::render($sb, $v), 0, 1000), 'next_attempt_at' => now()->subSecond()]);
                }
            }
            DB::table('message_campaigns')->insert(['id' => $id, 'name' => mb_substr($name, 0, 200), 'audience' => $audience, 'send_email' => $email, 'send_sms' => $sms, 'email_subject' => $email ? $subject : null,
                'email_body' => $email ? $eb : null, 'sms_body' => $sms ? $sb : null, 'recipients_email' => $n['email'], 'recipients_sms' => $n['sms'], 'created_by' => $c->uid()]);
            LmsHandlers::audit($c->uid(), 'campaign.send', 'campaign', $id, ['audience' => $audience, 'email' => $n['email'], 'sms' => $n['sms']]);
        });
        Creds::load(true);
        Comms::dispatchDue(3, 30);   // start right away; the scheduler continues every minute
        return ['id' => $id, 'queued' => $n];
    }

    public static function smsBalance(Ctx $c): array
    {
        self::need($c);
        Creds::load(true);
        if (! Comms::smsConfigured()) {
            throw new RpcException('SMS is not set up yet (Settings → SMS).', 422);
        }
        try {
            return ['balance' => Comms::smsBalance()];
        } catch (\Throwable $e) {
            throw new RpcException($e->getMessage(), 422);
        }
    }
}

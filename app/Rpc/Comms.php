<?php

namespace App\Rpc;

use App\Models\User;
use App\Support\Creds;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/** Port of lib/server/comms.server.ts + staff-email.server.ts: templates -> outbox (idempotent by event_key) -> SMTP / BulkSMS BD, with retries. */
class Comms
{
    public const MAX_ATTEMPTS = 5;

    public static function siteOrigin(): string
    {
        return rtrim((string) (config('hatmee.site_url') ?: config('app.url')), '/');
    }

    public static function emailConfigured(): bool
    {
        return (bool) (Creds::get('SMTP_HOST') && Creds::get('SMTP_PORT') && Creds::get('EMAIL_FROM'));
    }

    public static function smsConfigured(): bool
    {
        return (bool) (Creds::get('BULKSMSBD_API_KEY') && Creds::get('BULKSMSBD_SENDER_ID'));
    }

    public static function render(string $text, array $vars): string
    {
        return preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', fn ($m) => (string) ($vars[$m[1]] ?? ''), $text);
    }

    public static function normalizePhone(?string $in): ?string
    {
        if (! $in) {
            return null;
        }
        $d = preg_replace('/\D/', '', $in);
        return preg_match('/^(?:880|0)?(1[3-9]\d{8})$/', $d, $m) ? '880'.$m[1] : null;
    }

    public static function retryDelayMinutes(int $attempts): int
    {
        return [1, 5, 30, 120][min(max($attempts, 1), 4) - 1];
    }

    /** Builds the SMTP transport from the saved settings (admin panel first, hosting secrets second). */
    private static function smtpTransport(): \Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport
    {
        $enc = strtolower((string) (Creds::get('SMTP_ENCRYPTION') ?: 'tls'));
        $port = (int) Creds::get('SMTP_PORT');
        $t = new \Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport((string) Creds::get('SMTP_HOST'), $port, $enc === 'ssl');
        if ($enc === 'none') {
            $t->setAutoTls(false);
        }
        if ($user = Creds::get('SMTP_USERNAME')) {
            $t->setUsername($user);
            $t->setPassword((string) Creds::get('SMTP_PASSWORD'));
        }
        $t->getStream()->setTimeout(15);
        return $t;
    }

    /** Plain-text twin of the body: `[[Label|url]]` buttons become "Label: url". */
    public static function plainText(string $body): string
    {
        return preg_replace('/\[\[(.+?)\|(https?:\/\/[^\]\s]+)\]\]/u', '$1: $2', $body);
    }

    /** Sends one branded HTML email (with a plain-text alternative) through the configured SMTP server and returns its message id. */
    public static function sendEmail(string $to, string $subject, string $body): string
    {
        $from = new \Symfony\Component\Mime\Address((string) Creds::get('EMAIL_FROM'), (string) Creds::get('EMAIL_FROM_NAME'));
        $mail = (new \Symfony\Component\Mime\Email())->from($from)->to($to)->subject($subject)->text(self::plainText($body))->html(\App\Support\MailLayout::wrap($subject, $body));
        if ($reply = Creds::get('EMAIL_REPLY_TO')) {
            $mail->replyTo($reply);
        }
        $transport = self::smtpTransport();
        $sent = (new \Symfony\Component\Mailer\Mailer($transport))->send($mail);
        return (string) ($sent?->getMessageId() ?? 'sent');
    }

    /** Remaining BulkSMS BD credit (string as returned by the provider). */
    public static function smsBalance(): string
    {
        $r = Http::timeout(15)->get('https://bulksmsbd.net/api/getBalanceApi', ['api_key' => Creds::get('BULKSMSBD_API_KEY')]);
        $b = $r->json('balance');
        if ($b === null) {
            throw new \RuntimeException('BulkSMS BD: '.mb_substr((string) ($r->json('error_message') ?? $r->body()), 0, 160));
        }
        return (string) $b;
    }

    public static function sendSms(string $to, string $body): string
    {
        $r = Http::timeout(15)->post((Creds::get('BULKSMSBD_BASE_URL') ?: 'https://bulksmsbd.net/api/smsapi').'?'.http_build_query([
            'api_key' => Creds::get('BULKSMSBD_API_KEY'), 'type' => 'text', 'number' => $to, 'senderid' => Creds::get('BULKSMSBD_SENDER_ID'), 'message' => $body,
        ]));
        if ((int) $r->json('response_code') !== 202) {
            throw new \RuntimeException('BulkSMS BD '.($r->json('response_code') ?? $r->status()).': '.($r->json('error_message') ?? $r->json('success_message') ?? 'send failed'));
        }
        return (string) ($r->json('message_id') ?? $r->json('success_message') ?? 'ok');
    }

    /** Attempts delivery of one outbox row and records the outcome. Never throws. */
    public static function deliver(object $row): string
    {
        $ready = $row->channel === 'email' ? self::emailConfigured() : self::smsConfigured();
        if (! $ready) {
            DB::table('message_outbox')->where('id', $row->id)->update(['status' => 'skipped', 'last_error' => ($row->channel === 'email' ? 'Email' : 'SMS').' provider not configured']);
            return 'skipped';
        }
        $attempts = $row->attempts + 1;
        try {
            $ref = $row->channel === 'email' ? self::sendEmail($row->recipient, $row->subject, $row->body) : self::sendSms($row->recipient, $row->body);
            DB::table('message_outbox')->where('id', $row->id)->update(['status' => 'sent', 'attempts' => $attempts, 'provider' => $row->channel === 'email' ? 'smtp' : 'bulksmsbd', 'provider_ref' => $ref, 'sent_at' => now(), 'last_error' => null]);
            return 'sent';
        } catch (\Throwable $e) {
            $failed = $attempts >= self::MAX_ATTEMPTS;
            DB::table('message_outbox')->where('id', $row->id)->update(['status' => $failed ? 'failed' : 'queued', 'attempts' => $attempts, 'last_error' => mb_substr($e->getMessage(), 0, 500),
                'next_attempt_at' => now()->addMinutes(self::retryDelayMinutes($attempts))]);
            return $failed ? 'failed' : 'queued';
        }
    }

    /** Insert-if-absent by event_key; returns the new row or null when it already existed. */
    private static function enqueue(array $row): ?object
    {
        $id = (string) Str::uuid();
        $n = DB::table('message_outbox')->insertOrIgnore($row + ['id' => $id]);
        return $n ? DB::table('message_outbox')->where('id', $id)->first(['id', 'channel', 'recipient', 'subject', 'body', 'attempts']) : null;
    }

    public static function notify(string $template, string $userId, string $eventKey, array $vars = []): void
    {
        \App\Support\WhatsApp::event($template, $userId, "{$eventKey}:whatsapp", $vars);
        try {
            $tpls = DB::table('message_templates')->where('key', $template)->where('is_active', 1)->get(['channel', 'subject', 'body']);
            $p = DB::table('profiles')->where('id', $userId)->first(['full_name', 'email', 'phone']);
            if ($tpls->isEmpty() || ! $p) {
                return;
            }
            $vars = ['name' => (explode(' ', trim((string) $p->full_name))[0] ?: 'there')] + $vars;
            foreach ($tpls as $t) {
                $recipient = $t->channel === 'email' ? $p->email : self::normalizePhone($p->phone);
                if (! $recipient) {
                    continue;
                }
                $row = self::enqueue([
                    'event_key' => "{$eventKey}:{$t->channel}", 'channel' => $t->channel, 'template_key' => $template, 'user_id' => $userId, 'recipient' => $recipient,
                    'subject' => mb_substr(self::render($t->subject, $vars), 0, 300), 'body' => mb_substr(self::render($t->body, $vars), 0, $t->channel === 'sms' ? 1000 : 20000),
                ]);
                if ($row) {
                    self::deliver($row);
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** Hosting SMTP servers cap mail per hour; bulk campaigns are therefore trickled out (default 100 emails/hour, 30 SMS per run). */
    public static function dispatchDue(int $limit = 25, int $smsLimit = 30): array
    {
        $cap = (int) (config('hatmee.email_hourly_cap') ?: 100);
        $sentHour = DB::table('message_outbox')->where('channel', 'email')->where('status', 'sent')->where('sent_at', '>=', now()->subHour())->count();
        $emailRoom = max(0, min($limit, $cap - $sentHour));
        $out = [];
        foreach (['email' => $emailRoom, 'sms' => $smsLimit] as $channel => $room) {
            if ($room < 1) {
                continue;
            }
            foreach (DB::table('message_outbox')->where('status', 'queued')->where('channel', $channel)->where('next_attempt_at', '<=', now())->orderBy('next_attempt_at')->limit($room)->get(['id', 'channel', 'recipient', 'subject', 'body', 'attempts']) as $r) {
                $s = self::deliver($r);
                $out[$s] = ($out[$s] ?? 0) + 1;
            }
        }
        return $out;
    }

    /**
     * Called only after a successful enrollment write. Failure must never undo enrollment.
     * Tells the student on WhatsApp, then alerts staff on each channel the admin has switched on
     * (email, WhatsApp, SMS), every channel with its own recipient list. Each send happens once per enrollment.
     */
    public static function staffEnrollment(string $enrollmentId): void
    {
        try {
            $e = DB::table('enrollments as e')->leftJoin('courses as c', 'c.id', '=', 'e.course_id')->leftJoin('profiles as p', 'p.id', '=', 'e.user_id')->where('e.id', $enrollmentId)
                ->first(['e.id', 'e.user_id', 'e.status', 'e.expires_at', 'e.source', 'c.title', 'p.full_name', 'p.email', 'p.phone']);
            if (! $e || $e->status !== 'active' || ($e->expires_at && \Carbon\CarbonImmutable::parse($e->expires_at, 'UTC')->lte(now('UTC')))) {
                return;
            }
            \App\Support\WhatsApp::event('enrollment', $e->user_id, "enrollment:{$e->id}:whatsapp", ['course' => (string) ($e->title ?? 'Course')]);
            $tpl = DB::table('message_templates')->where('key', 'staff_enrollment')->where('channel', 'email')->first(['subject', 'body', 'is_active']);
            $cfg = $tpl ? json_decode($tpl->body, true) : null;
            if (! is_array($cfg)) {
                return;
            }
            $vars = ['student_name' => $e->full_name ?? 'Student', 'student_email' => $e->email ?? 'Not provided', 'student_phone' => $e->phone ?: 'Not provided', 'item' => $e->title ?? 'Course',
                'source' => $e->source, 'url' => self::siteOrigin().'/admin/enrollments'];

            if ($tpl->is_active && ! empty($cfg['recipients']) && ! empty($cfg['message'])) {
                foreach (array_unique(array_map(fn ($r) => strtolower(trim($r)), $cfg['recipients'])) as $to) {
                    try {
                        $row = self::enqueue(['event_key' => "staff_enrollment:{$e->id}:{$to}", 'channel' => 'email', 'template_key' => 'staff_enrollment', 'user_id' => $e->user_id, 'recipient' => $to,
                            'subject' => self::render($tpl->subject, $vars), 'body' => self::render($cfg['message'], $vars)]);
                        if ($row) {
                            self::deliver($row);
                        }
                    } catch (\Throwable $x) {
                        report($x);
                    }
                }
            }
            $wa = $cfg['whatsapp'] ?? [];
            if (! empty($wa['enabled']) && ! empty($wa['numbers']) && ! empty($wa['message'])) {
                foreach (array_unique((array) $wa['numbers']) as $num) {
                    \App\Support\WhatsApp::queueStaff('staff_enrollment', "staff_enrollment:{$e->id}:wa:{$num}", (string) $num, self::render($wa['message'], $vars));
                }
            }
            $sms = $cfg['sms'] ?? [];
            if (! empty($sms['enabled']) && ! empty($sms['numbers']) && ! empty($sms['message'])) {
                foreach (array_unique((array) $sms['numbers']) as $num) {
                    try {
                        $row = self::enqueue(['event_key' => "staff_enrollment:{$e->id}:sms:{$num}", 'channel' => 'sms', 'template_key' => 'staff_enrollment', 'user_id' => $e->user_id, 'recipient' => (string) $num,
                            'subject' => '', 'body' => mb_substr(self::render($sms['message'], $vars), 0, 1000)]);
                        if ($row) {
                            self::deliver($row);
                        }
                    } catch (\Throwable $x) {
                        report($x);
                    }
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    public static function passwordReset(User $user, string $token): void
    {
        try {
            $url = self::siteOrigin().'/reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]);
            $row = self::enqueue(['event_key' => 'password_reset:'.$user->id.':'.substr(sha1($token), 0, 12), 'channel' => 'email', 'template_key' => 'password_reset', 'user_id' => $user->id, 'recipient' => $user->email,
                'subject' => 'Reset your Hatmee IT Academy password', 'body' => "Hello,\n\nWe received a request to reset your password. Open this link to choose a new one (valid for 60 minutes):\n\n{$url}\n\nIf you did not ask for this, you can ignore this message.\n\n— Hatmee IT Academy"]);
            if ($row) {
                self::deliver($row);
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }
}

<?php

namespace App\Support;

use App\Rpc\Comms;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * WhatsApp messages through the academy's own linked WhatsApp number.
 * The session itself lives in a small Node.js process (whatsapp/connector.mjs) reached over a unix socket;
 * this class owns settings, templates, the message queue and keeping that process alive.
 */
class WhatsApp
{
    public const MAX_ATTEMPTS = 4;

    /** Automatic messages: key => [label, on by default, default text]. */
    public const EVENTS = [
        'enrollment' => ['Course enrollment', true, "আসসালামু আলাইকুম {{name}},\n\n*{{course}}* কোর্সে আপনার enrollment সম্পন্ন হয়েছে। 🎉\n\nLogin করুন: {{login_url}}\nWebsite: {{site_url}}\n\n— {{site_name}}"],
        'payment_paid' => ['Payment / order confirmation', true, "{{name}}, আপনার payment আমরা পেয়েছি। ✅\n\nOrder: {{order_number}}\n{{item}}\nAmount: {{amount}}\n\nবিস্তারিত: {{url}}\n\n— {{site_name}}"],
        'welcome' => ['New account', true, "আসসালামু আলাইকুম {{name}}, {{site_name}}-এ স্বাগতম!\n\nLogin: {{login_url}}\nকোর্সগুলো দেখুন: {{url}}"],
        'ticket_opened' => ['Support ticket received', true, "{{name}}, আপনার support ticket {{ticket_number}} আমরা পেয়েছি।\n\n{{url}}\n\n— {{site_name}}"],
        'ticket_reply' => ['Support ticket reply', true, "{{name}}, আপনার support ticket {{ticket_number}}-এ নতুন reply এসেছে।\n\n{{url}}\n\n— {{site_name}}"],
        'referral_reward' => ['Referral reward', true, "{{name}}, আপনার refer করা বন্ধু enroll করেছেন। ধন্যবাদ!\n\nআপনার coupon code: {{code}} (৳{{amount}} ছাড়)\n{{url}}\n\n— {{site_name}}"],
        'abandoned_order' => ['Unfinished order reminder', false, "{{name}}, *{{item}}* এর জন্য আপনার order-টি সম্পন্ন হয়নি।\n\nএখান থেকে শেষ করতে পারেন: {{url}}\n\n— {{site_name}}"],
        'study_reminder' => ['Study reminder', false, "{{name}}, *{{course}}* কোর্সে আপনার {{progress}}% শেষ হয়েছে। আজ আরেকটা lesson দেখবেন?\n\n{{url}}\n\n— {{site_name}}"],
    ];

    public static function config(): array
    {
        $saved = json_decode((string) DB::table('app_settings')->where('section', 'whatsapp')->value('config'), true) ?: [];
        $events = [];
        foreach (self::EVENTS as $key => [$label, $on, $body]) {
            $s = $saved['events'][$key] ?? [];
            $events[$key] = ['label' => $label, 'on' => (bool) ($s['on'] ?? $on), 'body' => (string) ($s['body'] ?? $body)];
        }
        return [
            'enabled' => (bool) ($saved['enabled'] ?? false),
            'otp_reset' => (bool) ($saved['otp_reset'] ?? false),
            'otp_register' => false,
            'daily_limit' => (int) ($saved['daily_limit'] ?? 300),
            'events' => $events,
        ];
    }

    public static function saveConfig(array $cfg, ?string $by): void
    {
        DB::table('app_settings')->updateOrInsert(['section' => 'whatsapp'], ['config' => json_encode($cfg, JSON_UNESCAPED_UNICODE), 'updated_by' => $by]);
    }

    public static function dir(): string
    {
        return (string) (config('hatmee.whatsapp_dir') ?: storage_path('app/private/whatsapp'));
    }

    private static function token(): string
    {
        $dir = self::dir();
        if (! is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        $file = $dir.'/token';
        if (! is_file($file)) {
            $h = @fopen($file, 'x'); // only one process may create it
            if ($h) {
                @chmod($file, 0600);
                fwrite($h, Str::random(64));
                fclose($h);
            }
        }
        return trim((string) @file_get_contents($file));
    }

    /** One request to the connector. Null when it is not running or does not answer. */
    public static function call(string $method, string $path, array $data = [], int $timeout = 8): ?array
    {
        try {
            $req = Http::withOptions(['curl' => [CURLOPT_UNIX_SOCKET_PATH => self::dir().'/wa.sock']])
                ->withHeaders(['X-Token' => self::token()])->connectTimeout(3)->timeout($timeout);
            $r = $method === 'GET' ? $req->get('http://localhost'.$path) : $req->post('http://localhost'.$path, $data ?: new \stdClass);
            return $r->successful() ? $r->json() : null;
        } catch (\Throwable) {
            return null;
        }
    }

    public static function status(): array
    {
        $s = self::call('GET', '/status', [], 4);
        return $s ? ['running' => true, 'state' => (string) ($s['state'] ?? 'idle'), 'qr' => $s['qr'] ?? null, 'phone' => $s['phone'] ?? null, 'build' => $s['build'] ?? null]
            : ['running' => false, 'state' => 'offline', 'qr' => null, 'phone' => null, 'build' => null];
    }

    /**
     * Sends right now. Returns 'sent', 'not_on_whatsapp', 'not_connected' or 'send_failed'.
     * A timeout after the request left counts as send_failed (it may or may not have gone out).
     */
    public static function sendNow(string $phone, string $text): string
    {
        $to = Comms::normalizePhone($phone);
        if (! $to) {
            return 'not_on_whatsapp';
        }
        $r = self::call('POST', '/send', ['to' => $to, 'text' => $text], 30);
        if (! $r) {
            return 'not_connected';
        }
        if (! empty($r['ok'])) {
            return 'sent';
        }
        $e = (string) ($r['error'] ?? '');
        return in_array($e, ['not_on_whatsapp', 'not_connected'], true) ? $e : 'send_failed';
    }

    /** Queues an automatic message for a student, if that message is switched on. Never throws. */
    public static function event(string $key, ?string $userId, string $eventKey, array $vars = []): void
    {
        try {
            if (! isset(self::EVENTS[$key]) || ! $userId) {
                return;
            }
            $cfg = self::config();
            if (! $cfg['enabled'] || ! $cfg['events'][$key]['on']) {
                return;
            }
            $p = DB::table('profiles')->where('id', $userId)->first(['full_name', 'phone']);
            $phone = Comms::normalizePhone($p->phone ?? null);
            if (! $phone) {
                return;
            }
            $origin = Comms::siteOrigin();
            $vars += ['site_name' => (string) (DB::table('site_settings')->where('id', 1)->value('site_name') ?: 'Hatmee IT Academy'), 'site_url' => $origin, 'login_url' => $origin.'/login'];
            $vars['name'] = explode(' ', trim((string) $p->full_name))[0] ?: 'শিক্ষার্থী';
            DB::table('whatsapp_messages')->insertOrIgnore(['id' => (string) Str::uuid(), 'event_key' => mb_substr($eventKey, 0, 191), 'kind' => $key, 'user_id' => $userId,
                'phone' => $phone, 'body' => mb_substr(Comms::render($cfg['events'][$key]['body'], $vars), 0, 4000), 'next_attempt_at' => now(), 'created_at' => now()]);
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** Queues a message to a staff number (not a student), if WhatsApp sending is switched on. Never throws. */
    public static function queueStaff(string $kind, string $eventKey, string $phone, string $body): bool
    {
        try {
            if (! self::config()['enabled'] || ! ($to = Comms::normalizePhone($phone))) {
                return false;
            }
            return (bool) DB::table('whatsapp_messages')->insertOrIgnore(['id' => (string) Str::uuid(), 'event_key' => mb_substr($eventKey, 0, 191), 'kind' => $kind, 'user_id' => null,
                'phone' => $to, 'body' => mb_substr($body, 0, 4000), 'next_attempt_at' => now(), 'created_at' => now()]);
        } catch (\Throwable $e) {
            report($e);
            return false;
        }
    }

    /** Scheduler, every minute: sends a few queued messages, spaced out. */
    public static function dispatchDue(int $limit = 5, int $pauseSeconds = 3): int
    {
        $cfg = self::config();
        if (! $cfg['enabled']) {
            return 0;
        }
        // Too old to still be useful, or interrupted mid-send (never resend those: they may have arrived).
        DB::table('whatsapp_messages')->where('status', 'queued')->where('created_at', '<', now()->subDay())->update(['status' => 'expired']);
        DB::table('whatsapp_messages')->where('status', 'sending')->where('next_attempt_at', '<', now()->subMinutes(10))->update(['status' => 'failed', 'last_error' => 'interrupted']);
        $due = DB::table('whatsapp_messages')->where('status', 'queued')->where('next_attempt_at', '<=', now());
        if (! (clone $due)->exists() || self::status()['state'] !== 'connected') {
            return 0;
        }
        $today = DB::table('whatsapp_messages')->where('status', 'sent')->where('sent_at', '>=', now('Asia/Dhaka')->startOfDay()->utc())->count();
        $room = min($limit, max(0, $cfg['daily_limit'] - $today));
        $sent = 0;
        foreach ($due->orderBy('next_attempt_at')->limit($room)->get() as $i => $m) {
            if (! DB::table('whatsapp_messages')->where('id', $m->id)->where('status', 'queued')->update(['status' => 'sending', 'next_attempt_at' => now()])) {
                continue;
            }
            if ($i > 0 && $pauseSeconds) {
                sleep(random_int($pauseSeconds, $pauseSeconds + 2));
            }
            $r = self::sendNow($m->phone, $m->body);
            $row = DB::table('whatsapp_messages')->where('id', $m->id);
            if ($r === 'sent') {
                $row->update(['status' => 'sent', 'attempts' => $m->attempts + 1, 'sent_at' => now(), 'last_error' => null]);
                $sent++;
            } elseif ($r === 'not_on_whatsapp') {
                $row->update(['status' => 'no_whatsapp', 'attempts' => $m->attempts + 1]);
            } elseif ($r === 'not_connected') {
                $row->update(['status' => 'queued', 'next_attempt_at' => now()->addMinutes(2)]);
                break;
            } else {
                $n = $m->attempts + 1;
                $row->update(['status' => $n >= self::MAX_ATTEMPTS ? 'failed' : 'queued', 'attempts' => $n, 'last_error' => 'WhatsApp did not accept the message', 'next_attempt_at' => now()->addMinutes(5 * $n)]);
            }
        }
        return $sent;
    }

    // ---------------- keeping the connector process alive ----------------

    public static function bundlePath(): string
    {
        return base_path('whatsapp/dist/connector.mjs');
    }

    public static function buildId(): string
    {
        return is_file(self::bundlePath()) ? substr((string) md5_file(self::bundlePath()), 0, 12) : 'missing';
    }

    public static function nodeBinary(): ?string
    {
        foreach (array_filter([config('hatmee.whatsapp_node'), '/opt/alt/alt-nodejs22/root/usr/bin/node', '/opt/alt/alt-nodejs24/root/usr/bin/node', '/opt/alt/alt-nodejs20/root/usr/bin/node', '/usr/local/bin/node', '/usr/bin/node']) as $p) {
            if (@is_executable($p)) {
                return $p;
            }
        }
        return null;
    }

    private static function spawn(): void
    {
        $node = self::nodeBinary();
        if (! $node || self::buildId() === 'missing') {
            throw new \RuntimeException(! $node ? 'WhatsApp connector: Node.js was not found on the server.' : 'WhatsApp connector: whatsapp/dist/connector.mjs is missing (run npm run build).');
        }
        self::token();
        $log = self::dir().'/connector.log';
        if (is_file($log) && filesize($log) > 1_000_000) {
            @unlink($log);
        }
        exec(sprintf('setsid nohup %s --max-old-space-size=256 %s %s %s >> %s 2>&1 < /dev/null &',
            escapeshellarg($node), escapeshellarg(self::bundlePath()), escapeshellarg(self::dir()), escapeshellarg(self::buildId()), escapeshellarg($log)));
    }

    public static function requestPairing(): void
    {
        Cache::put('whatsapp:pair', true, now()->addMinutes(5));
        self::call('POST', '/connect');
    }

    /** Scheduler, every minute (CLI): start, restart after a deploy, stop when switched off, warn when logged out. */
    public static function watch(): string
    {
        $cfg = self::config();
        $s = self::status();
        if (! $cfg['enabled']) {
            if ($s['running']) {
                self::call('POST', '/shutdown');
                return 'stopped';
            }
            return 'off';
        }
        if (! $s['running']) {
            self::spawn();
            self::alertIfDown($s['state']);
            return 'started';
        }
        if ($s['build'] !== self::buildId() && self::buildId() !== 'missing') {
            self::call('POST', '/shutdown');
            sleep(2);
            self::spawn();
            return 'restarted';
        }
        if (Cache::pull('whatsapp:pair') && $s['state'] !== 'connected') {
            self::call('POST', '/connect');
        }
        if ($s['state'] === 'connected') {
            Cache::forever('whatsapp:was-connected', true);
            Cache::forget('whatsapp:down-since');
        } else {
            self::alertIfDown($s['state']);
        }
        return $s['state'];
    }

    private static function alertIfDown(string $state): void
    {
        if (! Cache::get('whatsapp:was-connected')) {
            return; // never linked, or unlinked on purpose
        }
        $since = Cache::rememberForever('whatsapp:down-since', fn () => now()->timestamp);
        if (now()->timestamp - $since < 15 * 60 || ! Comms::emailConfigured() || ! Cache::add('whatsapp:alerted', true, now()->addHours(6))) {
            return;
        }
        $to = DB::table('profiles as p')->join('user_roles as ur', 'ur.user_id', '=', 'p.id')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'super_admin')
            ->where('p.status', 'active')->pluck('p.email')->unique()->take(3);
        $why = $state === 'logged_out' ? 'WhatsApp logged this device out, so the QR code needs to be scanned again.' : 'The WhatsApp connection has been down for more than 15 minutes.';
        foreach ($to as $addr) {
            try {
                Comms::sendEmail($addr, '⚠ WhatsApp is disconnected', "{$why}\n\nAutomatic WhatsApp messages are paused until it is connected again. Email and SMS keep working.\n\n[[Open WhatsApp settings|".Comms::siteOrigin()."/admin/whatsapp]]");
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }
}

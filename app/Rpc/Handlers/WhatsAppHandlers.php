<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\WhatsApp;
use App\Support\WhatsAppBulk;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Admin side of the WhatsApp connection: QR pairing, settings, test message and one-to-one notices. */
class WhatsAppHandlers
{
    public static function routes(): array
    {
        $p = 'lib/whatsapp.functions:';
        $out = [];
        foreach (['overview', 'saveSettings', 'connect', 'disconnect', 'sendTest', 'sendNotice', 'publicOptions', 'bulkOverview', 'bulkCount', 'bulkStart', 'bulkControl'] as $fn) {
            $out[$p.$fn] = [self::class, $fn];
        }
        return $out;
    }

    private static function need(Ctx $c, string $perm = 'settings.manage'): void
    {
        if (! $c->userId || ! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    public static function publicOptions(): array
    {
        $cfg = WhatsApp::config();
        return ['otpReset' => $cfg['enabled'] && $cfg['otp_reset']];
    }

    public static function overview(Ctx $c): array
    {
        self::need($c);
        $s = WhatsApp::status();
        unset($s['build']);
        $recent = DB::table('whatsapp_messages')->orderByDesc('created_at')->limit(50)->get(['id', 'kind', 'phone', 'status', 'last_error', 'created_at'])
            ->map(fn ($r) => (array) $r)->all();
        return ['config' => WhatsApp::config(), 'status' => $s, 'messages' => $recent];
    }

    public static function saveSettings(Ctx $c, $d): array
    {
        self::need($c);
        $events = [];
        foreach (WhatsApp::EVENTS as $key => $_) {
            $e = $d['events'][$key] ?? null;
            $body = trim((string) ($e['body'] ?? ''));
            if (! is_array($e) || ! is_bool($e['on'] ?? null) || $body === '' || mb_strlen($body) > 2000) {
                throw new RpcException('Each message needs some text (up to 2000 characters).', 422);
            }
            $events[$key] = ['on' => $e['on'], 'body' => $body];
        }
        $limit = (int) ($d['daily_limit'] ?? 0);
        if ($limit < 1 || $limit > 2000) {
            throw new RpcException('Daily limit must be between 1 and 2000.', 422);
        }
        foreach (['enabled', 'otp_reset', 'otp_register'] as $k) {
            if (! is_bool($d[$k] ?? null)) {
                throw new RpcException('Invalid settings', 422);
            }
        }
        WhatsApp::saveConfig(['enabled' => $d['enabled'], 'otp_reset' => $d['otp_reset'], 'otp_register' => $d['otp_register'], 'daily_limit' => $limit, 'events' => $events], $c->uid());
        return WhatsApp::config();
    }

    public static function connect(Ctx $c): array
    {
        self::need($c);
        if (! WhatsApp::config()['enabled']) {
            throw new RpcException('Turn on WhatsApp and save first.', 422);
        }
        WhatsApp::requestPairing();
        return ['ok' => true];
    }

    public static function disconnect(Ctx $c): array
    {
        self::need($c);
        if (! WhatsApp::call('POST', '/logout', [], 15)) {
            throw new RpcException('The WhatsApp service is not answering. Try again in a minute.');
        }
        Cache::forget('whatsapp:was-connected');
        Cache::forget('whatsapp:down-since');
        Cache::forget('whatsapp:pair');
        return ['ok' => true];
    }

    // ---------- one-click message to many students ----------

    private static function audience($d): array
    {
        $a = (string) ($d['audience'] ?? '');
        $course = (string) ($d['courseId'] ?? '');
        if (! in_array($a, ['imported', 'course', 'all'], true) || ($a === 'course' && $course === '')) {
            throw new RpcException('Choose who the message goes to.', 422);
        }
        return WhatsAppBulk::recipients($a, $course ?: null, (bool) ($d['neverSignedIn'] ?? false));
    }

    public static function bulkOverview(Ctx $c): array
    {
        self::need($c);
        return ['campaign' => WhatsAppBulk::current(), 'courses' => DB::table('courses')->orderBy('title')->get(['id', 'title'])->map(fn ($r) => (array) $r)->all()];
    }

    public static function bulkCount(Ctx $c, $d): array
    {
        self::need($c);
        return ['count' => count(self::audience($d))];
    }

    public static function bulkStart(Ctx $c, $d): array
    {
        self::need($c);
        if (! WhatsApp::config()['enabled']) {
            throw new RpcException('WhatsApp is turned off.', 422);
        }
        $text = trim((string) ($d['text'] ?? ''));
        if ($text === '' || mb_strlen($text) > 2000) {
            throw new RpcException('Write a message (up to 2000 characters).', 422);
        }
        $gap = (int) ($d['gap'] ?? 0);
        if ($gap < 10 || $gap > 3600) {
            throw new RpcException('The gap between messages must be 10 to 3600 seconds.', 422);
        }
        $start = now();
        if (! empty($d['startAt'])) {
            try {
                $start = \Carbon\Carbon::parse((string) $d['startAt'])->utc();
            } catch (\Throwable) {
                throw new RpcException('Choose a valid start time.', 422);
            }
            if ($start->lt(now()->subMinutes(2)) || $start->gt(now()->addDays(60))) {
                throw new RpcException('The start time must be in the future (within 60 days).', 422);
            }
        }
        $to = self::audience($d);
        if (! $to) {
            throw new RpcException('No students with a mobile number match this choice.', 422);
        }
        Cache::lock('whatsapp:bulk-create', 15)->get(function () use ($text, $gap, $start, $to, $c, &$made) {
            if (! DB::table('whatsapp_campaigns')->whereIn('status', WhatsAppBulk::ACTIVE)->exists()) {
                $made = WhatsAppBulk::create($text, $gap, $start, $to, $c->uid());
            }
        });
        if (empty($made)) {
            throw new RpcException('Another bulk message is still running. Wait for it to finish or cancel it first.', 409);
        }
        return ['campaign' => WhatsAppBulk::current()];
    }

    public static function bulkControl(Ctx $c, $d): array
    {
        self::need($c);
        [$from, $set] = match ((string) ($d['action'] ?? '')) {
            'pause' => [['scheduled', 'running'], ['status' => 'paused', 'note' => null]],
            'resume' => [['paused'], ['status' => 'scheduled', 'note' => null]],
            'cancel' => [WhatsAppBulk::ACTIVE, ['status' => 'cancelled', 'note' => null]],
            default => throw new RpcException('Invalid action', 422),
        };
        DB::table('whatsapp_campaigns')->where('id', (string) ($d['id'] ?? ''))->whereIn('status', $from)->update($set);
        return ['campaign' => WhatsAppBulk::current()];
    }

    private static function explain(string $result): string
    {
        return match ($result) {
            'not_on_whatsapp' => 'This number is not on WhatsApp.',
            'not_connected' => 'WhatsApp is not connected right now. Check Admin → WhatsApp.',
            default => 'WhatsApp did not confirm the message. Check the phone before sending again.',
        };
    }

    public static function sendTest(Ctx $c, $d): array
    {
        self::need($c);
        $phone = Comms::normalizePhone((string) ($d['phone'] ?? ''));
        if (! $phone) {
            throw new RpcException('Enter a Bangladesh mobile number (01XXXXXXXXX).', 422);
        }
        $r = WhatsApp::sendNow($phone, "Hatmee IT Academy: এটি একটি test message। আপনার WhatsApp সংযোগ কাজ করছে। ✅");
        if ($r !== 'sent') {
            throw new RpcException(self::explain($r));
        }
        return ['ok' => true];
    }

    /** A message a staff member writes to one student. */
    public static function sendNotice(Ctx $c, $d): array
    {
        self::need($c, 'students.manage');
        $text = trim((string) ($d['text'] ?? ''));
        if ($text === '' || mb_strlen($text) > 2000) {
            throw new RpcException('Write a message (up to 2000 characters).', 422);
        }
        if (! WhatsApp::config()['enabled']) {
            throw new RpcException('WhatsApp is turned off. Turn it on in Admin → WhatsApp.', 422);
        }
        $p = DB::table('profiles')->where('id', (string) ($d['id'] ?? ''))->first(['id', 'phone']);
        $phone = Comms::normalizePhone($p->phone ?? null);
        if (! $phone) {
            throw new RpcException('This student has no valid mobile number.', 422);
        }
        $r = WhatsApp::sendNow($phone, $text);
        DB::table('whatsapp_messages')->insert(['id' => $id = (string) Str::uuid(), 'event_key' => 'notice:'.$id, 'kind' => 'notice', 'user_id' => $p->id, 'phone' => $phone, 'body' => $text,
            'status' => $r === 'sent' ? 'sent' : ($r === 'not_on_whatsapp' ? 'no_whatsapp' : 'failed'), 'attempts' => 1, 'sent_at' => $r === 'sent' ? now() : null, 'created_at' => now()]);
        if ($r !== 'sent') {
            throw new RpcException(self::explain($r));
        }
        return ['ok' => true];
    }
}

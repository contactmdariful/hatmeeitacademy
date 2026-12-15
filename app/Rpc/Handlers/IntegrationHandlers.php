<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Creds;
use App\Support\Gateways;
use App\Support\Tracking;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/** Port of integrations.functions.ts. Credential values are write-only. */
class IntegrationHandlers
{
    private const INTEGRATIONS = [
        'email' => ['secrets' => ['SMTP_HOST', 'SMTP_PORT', 'SMTP_ENCRYPTION', 'EMAIL_FROM'], 'optional' => ['SMTP_USERNAME', 'SMTP_PASSWORD', 'EMAIL_FROM_NAME', 'EMAIL_REPLY_TO'], 'setting' => null],
        'sms' => ['secrets' => ['BULKSMSBD_API_KEY', 'BULKSMSBD_SENDER_ID'], 'optional' => ['BULKSMSBD_BASE_URL'], 'setting' => null],
        'bkash' => ['secrets' => ['BKASH_USERNAME', 'BKASH_PASSWORD', 'BKASH_APP_KEY', 'BKASH_APP_SECRET'], 'optional' => ['BKASH_BASE_URL'], 'setting' => null],
        'paystation' => ['secrets' => ['PAYSTATION_MERCHANT_ID', 'PAYSTATION_PASSWORD'], 'optional' => ['PAYSTATION_BASE_URL'], 'setting' => null],
        'meta' => ['secrets' => ['META_CAPI_TOKEN'], 'optional' => [], 'setting' => 'meta_pixel_id'],
        'tiktok' => ['secrets' => ['TIKTOK_EVENTS_TOKEN'], 'optional' => [], 'setting' => 'tiktok_pixel_id'],
        'ga4' => ['secrets' => ['GA4_API_SECRET'], 'optional' => [], 'setting' => 'ga4_id'],
    ];
    private const FAIL = [
        'email' => 'Email test failed. Check the SMTP host, port, encryption, username and password.',
        'sms' => 'SMS test failed. Check the saved key, sender ID, recipient and provider status.',
        'bkash' => 'bKash test failed. Check the saved credentials, environment and provider status.',
        'paystation' => 'PayStation test failed. Check the saved credentials, environment and provider status.',
        'meta' => 'Meta test failed. Check the saved token, pixel ID and test-event code.',
        'tiktok' => 'TikTok test failed. Check the saved token, pixel ID and test-event code.',
    ];

    public static function routes(): array
    {
        $m = [];
        foreach (['getIntegrationStatus', 'getProviderDetails', 'runIntegrationTest', 'saveIntegrationCredentials', 'auditIntegrationCredentials', 'migrateCredentialKey'] as $fn) {
            $m['lib/integrations.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function env(?string $url): string
    {
        return $url && preg_match('/sandbox/i', $url) ? 'sandbox' : 'live';
    }

    public static function getIntegrationStatus(Ctx $c): array
    {
        if (! $c->can('settings.manage')) {
            $c->requirePermission('settings.integrations.manage');
        }
        Creds::load(true);
        $logs = DB::table('audit_logs')->where('action', 'integration.test')->orderByDesc('created_at')->limit(200)->get(['entity_id', 'details', 'created_at']);
        $t = DB::table('tracking_settings')->where('id', 1)->first();
        $out = [];
        foreach (self::INTEGRATIONS as $key => $i) {
            $mk = fn ($name) => ['name' => $name, 'set' => (bool) Creds::source($name), 'source' => Creds::source($name), 'locked' => ! Creds::source($name) && Creds::locked($name)];
            $secrets = array_map($mk, $i['secrets']);
            $optional = array_map($mk, $i['optional']);
            $settingSet = $i['setting'] ? ! empty($t->{$i['setting']} ?? null) : true;
            $last = null;
            foreach ($logs as $l) {
                if ($l->entity_id === $key) {
                    $det = json_decode((string) $l->details, true) ?: [];
                    $last = ['ok' => (bool) ($det['ok'] ?? false), 'message' => (string) ($det['message'] ?? ''), 'at' => \Carbon\CarbonImmutable::parse($l->created_at, 'UTC')->format('Y-m-d\TH:i:s.v\Z')];
                    break;
                }
            }
            $configured = ! in_array(false, array_column($secrets, 'set'), true) && $settingSet;
            $state = ! $configured ? 'not_configured' : (! $last ? 'unverified' : ($last['ok'] ? 'verified' : 'failed'));
            $out[] = ['key' => $key, 'secrets' => $secrets, 'optional' => $optional, 'settingSet' => $settingSet, 'lastTest' => $last, 'keyMissing' => Creds::keyMissing(), 'state' => $state];
        }
        return $out;
    }

    public static function getProviderDetails(Ctx $c): array
    {
        $c->requirePermission('settings.manage');
        $origin = Comms::siteOrigin();
        Creds::load(true);
        $att = DB::table('payment_attempts')->orderByDesc('created_at')->limit(40)->get(['id', 'gateway', 'invoice_number', 'amount', 'status', 'created_at', 'verified_at']);
        return ['emailFrom' => Creds::get('EMAIL_FROM'), 'smtp' => ['host' => Creds::get('SMTP_HOST'), 'port' => Creds::get('SMTP_PORT'), 'encryption' => Creds::get('SMTP_ENCRYPTION') ?: null,
                'username' => Creds::get('SMTP_USERNAME'), 'fromName' => Creds::get('EMAIL_FROM_NAME'), 'replyTo' => Creds::get('EMAIL_REPLY_TO'), 'passwordSet' => (bool) Creds::get('SMTP_PASSWORD')], 'bkashEnv' => self::env(Creds::get('BKASH_BASE_URL')), 'paystationEnv' => self::env(Creds::get('PAYSTATION_BASE_URL')),
            'callbacks' => ['bkash' => $origin.'/api/public/payments/bkash/callback', 'paystation' => $origin.'/api/public/payments/paystation/callback', 'dispatch' => $origin.'/api/public/comms/dispatch'],
            'attempts' => \App\Rpc\Shape::rows('payment_attempts', $att)];
    }

    public static function runIntegrationTest(Ctx $c, $d): array
    {
        $key = $d['key'] ?? '';
        if (! in_array($key, ['email', 'sms', 'bkash', 'paystation', 'meta', 'tiktok'], true)) {
            throw new RpcException('Invalid request', 422);
        }
        $c->requirePermission(in_array($key, ['meta', 'tiktok'], true) ? 'settings.integrations.manage' : 'settings.manage');
        Creds::load(true);
        $ok = false;
        $message = '';
        try {
            if ($key === 'email') {
                if (! Comms::emailConfigured()) {
                    throw new \RuntimeException('SMTP host, port and sender address are not set.');
                }
                $email = strtolower(trim((string) ($d['email'] ?? ''))) ?: DB::table('profiles')->where('id', $c->uid())->value('email');
                if (! $email || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    throw new \RuntimeException('Enter a valid email address.');
                }
                $id = Comms::sendEmail($email, 'Hatmee IT Academy — test email', "Hello,\n\nThis is a test email from your Hatmee IT Academy admin panel. If you can read this with the logo and branding above, your SMTP settings work.\n\n[[Open the website|".Comms::siteOrigin()."]]");
                $ok = true;
                $message = "Accepted by the SMTP server for {$email}. Check the inbox (and spam) to confirm delivery.";
            } elseif ($key === 'sms') {
                if (! Comms::smsConfigured()) {
                    throw new \RuntimeException('not set');
                }
                $to = Comms::normalizePhone((string) ($d['phone'] ?? ''));
                if (! $to) {
                    throw new \RuntimeException('Enter a valid Bangladesh mobile number.');
                }
                $ref = Comms::sendSms($to, 'Hatmee IT Academy test SMS.');
                $ok = true;
                $message = "Accepted by BulkSMS BD ({$ref}). Check the phone to confirm delivery.";
            } elseif ($key === 'bkash') {
                if (! Gateways::configured('bkash')) {
                    throw new \RuntimeException('not set');
                }
                Gateways::bkashToken();
                $ok = true;
                $message = 'bKash accepted the credentials (token granted). No payment was made.';
            } elseif ($key === 'paystation') {
                if (! Gateways::configured('paystation')) {
                    throw new \RuntimeException('not set');
                }
                $inv = Gateways::paystationCredentialCheck(Comms::siteOrigin());
                $ok = true;
                $message = "PayStation accepted the credentials (test invoice {$inv}, unpaid). No payment was made.";
            } else {
                $code = trim((string) ($d['testCode'] ?? ''));
                if ($code === '' || ! preg_match('/^[A-Za-z0-9_-]{1,40}$/', $code)) {
                    throw new \RuntimeException('Enter the test event code from the platform\'s Test Events screen.');
                }
                $message = self::testEvent($c, $key, $code);
                $ok = true;
            }
        } catch (\Throwable $e) {
            $message = self::FAIL[$key];
            if ($key === 'email') {
                // SMTP errors name the host and the server's reply, never the password; admins need the reason to fix it.
                $message .= ' Reason: '.mb_substr(trim(preg_replace('/\s+/', ' ', $e->getMessage())), 0, 220);
            }
        }
        LmsHandlers::audit($c->uid(), 'integration.test', 'integration', $key, ['ok' => $ok, 'message' => $message]);
        return ['ok' => $ok, 'message' => $message];
    }

    private static function testEvent(Ctx $c, string $dest, string $code): string
    {
        $r = $c->meta['request'] ?? request();
        $ua = $r->userAgent() ?: 'Hatmee admin test';
        $ip = $r->header('cf-connecting-ip') ?: $r->ip();
        $s = DB::table('tracking_settings')->where('id', 1)->first(['meta_pixel_id', 'tiktok_pixel_id']);
        $eventId = 'test-'.\Illuminate\Support\Str::uuid();
        if ($dest === 'meta') {
            if (! $s || ! $s->meta_pixel_id || ! ($tok = Creds::get('META_CAPI_TOKEN'))) {
                throw new \RuntimeException('not set');
            }
            $res = Http::timeout(10)->post('https://graph.facebook.com/v21.0/'.$s->meta_pixel_id.'/events?access_token='.urlencode($tok), ['test_event_code' => $code, 'data' => [[
                'event_name' => 'PageView', 'event_time' => time(), 'event_id' => $eventId, 'action_source' => 'website', 'event_source_url' => $r->getSchemeAndHttpHost().'/admin/tracking/meta',
                'user_data' => array_filter(['client_user_agent' => $ua, 'client_ip_address' => $ip])]]]);
            if (! $res->ok() || ! ($res->json('events_received'))) {
                throw new \RuntimeException('Meta rejected the event');
            }
            return 'Meta received '.$res->json('events_received').' test event. Confirm it in Events Manager → Test events.';
        }
        if (! $s || ! $s->tiktok_pixel_id || ! ($tok = Creds::get('TIKTOK_EVENTS_TOKEN'))) {
            throw new \RuntimeException('not set');
        }
        $res = Http::timeout(10)->withHeaders(['Access-Token' => $tok])->post('https://business-api.tiktok.com/open_api/v1.3/event/track/', [
            'event_source' => 'web', 'event_source_id' => $s->tiktok_pixel_id, 'test_event_code' => $code, 'data' => [[
                'event' => 'PageView', 'event_time' => time(), 'event_id' => $eventId, 'user' => array_filter(['user_agent' => $ua, 'ip' => $ip]), 'page' => ['url' => $r->getSchemeAndHttpHost().'/admin/tracking/tiktok']]]]);
        if (! $res->ok() || (int) $res->json('code') !== 0) {
            throw new \RuntimeException('TikTok rejected the event');
        }
        return 'TikTok accepted the test event. Confirm it in Events Manager → Test Events.';
    }

    public static function saveIntegrationCredentials(Ctx $c, $d): array
    {
        $key = $d['key'] ?? '';
        if (! isset(self::INTEGRATIONS[$key]) || ! is_array($d['values'] ?? []) || ! is_array($d['clear'] ?? [])) {
            throw new RpcException('Invalid request', 422);
        }
        $c->requirePermission(in_array($key, ['meta', 'tiktok', 'ga4'], true) ? 'settings.integrations.manage' : 'settings.manage');
        $allowed = array_merge(self::INTEGRATIONS[$key]['secrets'], self::INTEGRATIONS[$key]['optional']);
        $values = [];
        foreach (($d['values'] ?? []) as $name => $v) {
            $v = trim((string) $v);
            if ($v === '') {
                continue;
            }
            if (! in_array($name, $allowed, true)) {
                throw new RpcException("Unknown field {$name}.", 422);
            }
            if (strlen($v) > 2000 || preg_match('/[\r\n]/', $v)) {
                throw new RpcException("{$name}: Value must be a single line.", 422);
            }
            $bad = match ($name) {
                'SMTP_HOST' => preg_match('/^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/', $v) ? null : 'Enter only the server name, like mail.example.com',
                'SMTP_PORT' => ctype_digit($v) && (int) $v >= 1 && (int) $v <= 65535 ? null : 'Port must be a number from 1 to 65535',
                'SMTP_ENCRYPTION' => in_array(strtolower($v), ['ssl', 'tls', 'none'], true) ? null : 'Choose ssl, tls or none',
                'EMAIL_FROM', 'EMAIL_REPLY_TO' => filter_var($v, FILTER_VALIDATE_EMAIL) ? null : 'Enter a valid email address',
                default => null,
            };
            if ($bad) {
                throw new RpcException("{$name}: {$bad}", 422);
            }
            if ($name === 'SMTP_ENCRYPTION') {
                $v = strtolower($v);
            }
            if (str_ends_with($name, '_BASE_URL') && ! preg_match('#^https://[^\s/]+#i', $v)) {
                throw new RpcException("{$name}: Base URL must start with https://", 422);
            }
            $values[$name] = $v;
        }
        $clear = array_values(array_filter(array_slice((array) ($d['clear'] ?? []), 0, 10), fn ($n) => in_array($n, $allowed, true)));
        if (! $values && ! $clear) {
            throw new RpcException('Nothing to save.', 422);
        }
        try {
            if ($values) {
                Creds::save($values, $c->uid());
            }
            if ($clear) {
                Creds::clear($clear);
            }
        } catch (\RuntimeException $e) {
            throw new RpcException($e->getMessage());
        }
        LmsHandlers::audit($c->uid(), 'integration.credentials', 'integration', $key, ['updated' => array_keys($values), 'cleared' => $clear]);
        return ['ok' => true, 'updated' => array_keys($values), 'cleared' => $clear];
    }

    private static function superAdmin(Ctx $c, string $msg): void
    {
        if (! in_array('super_admin', $c->roles(), true)) {
            throw new RpcException($msg, 403);
        }
    }

    public static function auditIntegrationCredentials(Ctx $c): array
    {
        self::superAdmin($c, 'Only Super Admin can run the credential audit.');
        $names = [];
        foreach (self::INTEGRATIONS as $i) {
            $names = array_merge($names, $i['secrets'], $i['optional']);
        }
        $res = Creds::audit($names);
        $n = fn ($e) => count(array_filter($res['rows'], fn ($r) => $r['effective'] === $e));
        LmsHandlers::audit($c->uid(), 'integration.credentials_audit', 'integration', 'all', ['admin' => $n('admin'), 'fallback' => $n('hosting_fallback'), 'unreadable' => $n('admin_unreadable'), 'missing' => $n('missing'), 'nextKeySet' => $res['nextKeySet']]);
        $res['providers'] = array_map(fn ($k, $i) => ['key' => $k, 'names' => array_merge($i['secrets'], $i['optional'])], array_keys(self::INTEGRATIONS), self::INTEGRATIONS);
        return $res;
    }

    public static function migrateCredentialKey(Ctx $c, $d): array
    {
        self::superAdmin($c, 'Only Super Admin can change the credential key.');
        $a = $d['action'] ?? '';
        if (! in_array($a, ['migrate', 'rollback'], true)) {
            throw new RpcException('Invalid request', 422);
        }
        try {
            $r = $a === 'migrate' ? Creds::migrateToNext() : Creds::rollback();
        } catch (\RuntimeException $e) {
            throw new RpcException($e->getMessage());
        }
        LmsHandlers::audit($c->uid(), 'integration.key_'.$a, 'integration', 'all', $r);
        return ['action' => $a] + $r;
    }
}

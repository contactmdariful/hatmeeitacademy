<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Cms;
use App\Support\Creds;
use App\Support\Tracking;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/** Ports of live-support, live-support-admin, support-tracking, privacy, tracking relay and comms admin server functions. */
class SupportHandlers
{
    private const CHAT_COOKIE = 'hatmee-chat';
    private const PRIVACY_COOKIE = 'hatmee-privacy';
    private const NOTICE_VERSION = 'support-privacy-2026-10-24';
    private const REGULATED = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];

    public static function routes(): array
    {
        $m = [];
        $files = [
            'live-support.functions' => ['readStudentChat', 'sendStudentChat', 'readGuestChat', 'sendGuestChat', 'recoverGuestChat'],
            'live-support-admin.functions' => ['supportConfig', 'saveSupportConfig', 'supportPresence', 'savedSupportReplies', 'markSupportRead', 'saveSupportReply'],
            'support-tracking.functions' => ['reportWhatsAppClick'],
            'privacy.functions' => ['visitRegion', 'savePrivacyChoice'],
            'tracking.functions' => ['relayTrackingEvent'],
            'comms.functions' => ['getTrackingConfig', 'adminCommsOverview', 'saveTemplate', 'retryMessage', 'saveTracking', 'adminTrackingOverview'],
        ];
        foreach ($files as $file => $fns) {
            foreach ($fns as $fn) {
                $m['lib/'.$file.':'.$fn] = [self::class, $fn];
            }
        }
        return $m;
    }

    // ---------------- helpers ----------------

    private static function req(Ctx $c): Request
    {
        return $c->meta['request'] ?? request();
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    private static function need(Ctx $c, string $perm, string $msg = 'You do not have permission for this action.'): void
    {
        if (! $c->can($perm)) {
            throw new RpcException($msg, 403);
        }
    }

    private static function secret(): string
    {
        return bin2hex(random_bytes(32));
    }

    private static function digest(string $v): string
    {
        return hash('sha256', $v);
    }

    /** Same-origin check for state-changing public calls. */
    private static function sameOrigin(Request $r): void
    {
        $origin = $r->headers->get('origin');
        if (! $origin || rtrim($origin, '/') !== $r->getSchemeAndHttpHost()) {
            throw new RpcException('Request not allowed.', 403);
        }
    }

    private static function throttle(Request $r, string $action, ?string $identity = null): void
    {
        $ip = $r->header('cf-connecting-ip') ?: ($r->ip() ?: 'unknown');
        $key = 'chat:'.self::digest("chat:{$action}:".($identity ?? $ip));
        $limit = $action === 'send' ? 30 : 5;
        if (RateLimiter::tooManyAttempts($key, $limit)) {
            throw new RpcException('Too many requests. Please try again shortly.', 429);
        }
        RateLimiter::hit($key, 60);
    }

    private static function region(Request $r): string
    {
        $raw = $r->header('cf-ipcountry') ?? $r->header('x-vercel-ip-country') ?? 'XX';
        return preg_match('/^[A-Z0-9]{2}$/', $raw) ? $raw : 'XX';
    }

    private static function categoryAllowed(string $region, ?bool $choice): bool
    {
        $requires = in_array($region, self::REGULATED, true);
        return $choice ?? ! $requires;
    }

    private static function setCookie(Request $r, string $name, string $value, int $days): void
    {
        Cookie::queue(Cookie::make($name, $value, $days * 1440, '/', null, $r->isSecure(), true, false, 'strict'));
    }

    private static function chatEnabled(): void
    {
        if (! DB::table('support_settings')->where('id', 1)->value('enabled')) {
            throw new RpcException('Live chat is currently unavailable.');
        }
    }

    private static function guestAccess(Request $r): ?array
    {
        $token = $r->cookie(self::CHAT_COOKIE);
        if (! is_string($token) || ! preg_match('/^[a-f0-9]{64}$/', $token)) {
            return null;
        }
        $hash = self::digest($token);
        $row = DB::table('support_guest_access')->where('token_hash', $hash)->whereNull('revoked_at')->where('expires_at', '>', now())->first(['ticket_id']);
        return $row ? ['ticketId' => $row->ticket_id, 'hash' => $hash] : null;
    }

    private static function guestThread(string $ticketId): array
    {
        $t = DB::table('support_tickets')->where('id', $ticketId)->where('intake', 'live_chat')->first(['id', 'ticket_number', 'status', 'guest_name', 'customer_seen_at', 'last_activity_at']);
        if (! $t) {
            throw new RpcException('Could not load your conversation.');
        }
        return ['ticket' => Shape::row('support_tickets', $t), 'messages' => Shape::rows('ticket_messages', DB::table('ticket_messages')->where('ticket_id', $ticketId)->where('is_internal', 0)
            ->orderBy('created_at')->limit(500)->get(['id', 'body', 'is_staff', 'created_at']))];
    }

    private static function chatInput($d): array
    {
        $body = trim((string) ($d['body'] ?? ''));
        $email = trim((string) ($d['email'] ?? ''));
        $name = trim((string) ($d['name'] ?? ''));
        if ($body === '' || mb_strlen($body) > 5000 || mb_strlen($name) > 100 || ($email !== '' && (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255)) || (string) ($d['website'] ?? '') !== '') {
            throw new RpcException('Write a message (up to 5000 characters).', 422);
        }
        return ['body' => $body, 'messageId' => self::uuid($d['messageId'] ?? null), 'name' => $name, 'email' => $email];
    }

    // ---------------- Live chat (students & guests) ----------------

    public static function readStudentChat(Ctx $c)
    {
        $c->requireStudent();
        $t = DB::table('support_tickets')->where('user_id', $c->uid())->where('intake', 'live_chat')->first(['id', 'ticket_number', 'status', 'customer_seen_at', 'last_activity_at']);
        if (! $t) {
            return null;
        }
        return ['ticket' => Shape::row('support_tickets', $t), 'messages' => Shape::rows('ticket_messages', DB::table('ticket_messages')->where('ticket_id', $t->id)->where('is_internal', 0)
            ->orderBy('created_at')->limit(500)->get(['id', 'body', 'is_staff', 'created_at']))];
    }

    public static function sendStudentChat(Ctx $c, $d): array
    {
        $c->requireStudent();
        $in = self::chatInput($d);
        $r = self::req($c);
        self::sameOrigin($r);
        self::chatEnabled();
        self::throttle($r, 'send', $c->uid());
        $existing = DB::table('support_tickets')->where('intake', 'live_chat')->where('user_id', $c->uid())->exists();
        DB::transaction(function () use ($c, $in) {
            DB::table('profiles')->where('id', $c->uid())->where('status', 'active')->lockForUpdate()->first();
            $tid = DB::table('support_tickets')->where('user_id', $c->uid())->where('intake', 'live_chat')->value('id');
            if (! $tid) {
                $tid = (string) Str::uuid();
                DB::table('support_tickets')->insert(['id' => $tid, 'ticket_number' => 'CHAT-'.Str::uuid(), 'user_id' => $c->uid(), 'intake' => 'live_chat', 'subject' => 'Live chat', 'category' => 'general']);
            }
            $n = DB::table('ticket_messages')->insertOrIgnore(['id' => (string) Str::uuid(), 'ticket_id' => $tid, 'author_id' => $c->uid(), 'body' => $in['body'], 'client_message_id' => $in['messageId']]);
            if ($n) {
                DB::table('support_tickets')->where('id', $tid)->update(['status' => 'open', 'last_activity_at' => now()]);
            }
        });
        if (! $existing) {
            self::reportContact($r, 'chat_started', $in['messageId']);
        }
        return ['recoveryCode' => null];
    }

    public static function readGuestChat(Ctx $c)
    {
        $a = self::guestAccess(self::req($c));
        return $a ? self::guestThread($a['ticketId']) : null;
    }

    public static function sendGuestChat(Ctx $c, $d): array
    {
        $in = self::chatInput($d);
        $r = self::req($c);
        self::sameOrigin($r);
        self::chatEnabled();
        $a = self::guestAccess($r);
        self::throttle($r, $a ? 'send' : 'start', $a['hash'] ?? null);
        if ($a) {
            $ok = DB::transaction(function () use ($a, $in) {
                $g = DB::table('support_guest_access')->where('token_hash', $a['hash'])->whereNull('revoked_at')->where('expires_at', '>', now())->lockForUpdate()->first();
                if (! $g) {
                    return false;
                }
                $n = DB::table('ticket_messages')->insertOrIgnore(['id' => (string) Str::uuid(), 'ticket_id' => $g->ticket_id, 'body' => $in['body'], 'client_message_id' => $in['messageId']]);
                if ($n) {
                    DB::table('support_tickets')->where('id', $g->ticket_id)->update(['status' => 'open', 'last_activity_at' => now()]);
                }
                return true;
            });
            if (! $ok) {
                throw new RpcException('Your message could not be saved. Please retry.');
            }
            return ['thread' => self::guestThread($a['ticketId']), 'recoveryCode' => null];
        }
        $existingToken = $r->cookie(self::CHAT_COOKIE);
        $token = (is_string($existingToken) && preg_match('/^[a-f0-9]{64}$/', $existingToken)) ? $existingToken : self::secret();
        $recovery = self::secret();
        self::setCookie($r, self::CHAT_COOKIE, $token, 30);
        $tid = DB::transaction(function () use ($token, $recovery, $in) {
            $prior = DB::table('support_guest_access as g')->join('ticket_messages as m', 'm.ticket_id', '=', 'g.ticket_id')->where('m.client_message_id', $in['messageId'])->where('g.token_hash', self::digest($token))->value('g.ticket_id');
            if ($prior) {
                return $prior;
            }
            $tid = (string) Str::uuid();
            DB::table('support_tickets')->insert(['id' => $tid, 'ticket_number' => 'CHAT-'.Str::uuid(), 'intake' => 'live_chat', 'subject' => 'Live chat', 'category' => 'general', 'guest_name' => $in['name'], 'guest_email' => $in['email'] ?: null]);
            DB::table('support_guest_access')->insert(['ticket_id' => $tid, 'token_hash' => self::digest($token), 'recovery_hash' => self::digest($recovery), 'expires_at' => now()->addDays(30)]);
            DB::table('ticket_messages')->insert(['id' => (string) Str::uuid(), 'ticket_id' => $tid, 'body' => $in['body'], 'client_message_id' => $in['messageId']]);
            return $tid;
        });
        self::reportContact($r, 'chat_started', $in['messageId']);
        return ['thread' => self::guestThread($tid), 'recoveryCode' => $recovery];
    }

    public static function recoverGuestChat(Ctx $c, $d): array
    {
        $code = (string) ($d['code'] ?? '');
        if (! preg_match('/^[a-f0-9]{64}$/', $code)) {
            throw new RpcException('Conversation unavailable. Check your recovery code.', 422);
        }
        $r = self::req($c);
        self::sameOrigin($r);
        self::throttle($r, 'recover');
        self::throttle($r, 'recover-code', self::digest($code));
        $token = self::secret();
        $recovery = self::secret();
        $tid = DB::transaction(function () use ($code, $token, $recovery) {
            $g = DB::table('support_guest_access')->where('recovery_hash', self::digest($code))->whereNull('revoked_at')->where('expires_at', '>', now())->lockForUpdate()->first();
            if (! $g) {
                return null;
            }
            DB::table('support_guest_access')->where('ticket_id', $g->ticket_id)->update(['token_hash' => self::digest($token), 'recovery_hash' => self::digest($recovery)]);
            return $g->ticket_id;
        });
        if (! $tid) {
            throw new RpcException('Conversation unavailable. Check your recovery code.');
        }
        self::setCookie($r, self::CHAT_COOKIE, $token, 30);
        return ['thread' => self::guestThread($tid), 'recoveryCode' => $recovery];
    }

    // ---------------- Support admin ----------------

    public static function supportConfig(): array
    {
        $row = DB::table('support_settings')->where('id', 1)->first(['enabled', 'whatsapp_number', 'whatsapp_message', 'ga4_delivery']);
        if (! $row) {
            throw new RpcException('Support configuration unavailable.');
        }
        $online = DB::table('support_presence')->where('available', 1)->where('heartbeat_at', '>', now()->subSeconds(90))->exists();
        return Shape::row('support_settings', $row) + ['online' => $online];
    }

    public static function saveSupportConfig(Ctx $c, $d)
    {
        self::need($c, 'settings.manage', 'Not allowed.');
        $num = (string) ($d['whatsapp_number'] ?? '');
        if (! is_bool($d['enabled'] ?? null) || ($num !== '' && ! preg_match('/^[1-9]\d{7,14}$/', $num)) || mb_strlen((string) ($d['whatsapp_message'] ?? '')) > 500 || ! in_array($d['ga4_delivery'] ?? '', ['direct', 'gtm'], true)) {
            throw new RpcException('Check the support settings.', 422);
        }
        DB::table('support_settings')->where('id', 1)->update(['enabled' => $d['enabled'] ? 1 : 0, 'whatsapp_number' => $num, 'whatsapp_message' => (string) $d['whatsapp_message'], 'ga4_delivery' => $d['ga4_delivery']]);
        return Shape::row('support_settings', DB::table('support_settings')->where('id', 1)->first(['enabled', 'whatsapp_number', 'whatsapp_message', 'ga4_delivery']));
    }

    public static function supportPresence(Ctx $c, $d): array
    {
        self::need($c, 'support.reply', 'Not allowed.');
        if (! is_bool($d['available'] ?? null)) {
            throw new RpcException('Invalid request', 422);
        }
        DB::table('support_presence')->updateOrInsert(['user_id' => $c->uid()], ['available' => $d['available'] ? 1 : 0, 'heartbeat_at' => now()]);
        return ['available' => $d['available']];
    }

    public static function savedSupportReplies(Ctx $c): array
    {
        self::need($c, 'support.reply', 'Saved replies unavailable.');
        return DB::table('support_saved_replies')->orderBy('title')->get(['id', 'title', 'body'])->map(fn ($r) => (array) $r)->all();
    }

    public static function markSupportRead(Ctx $c, $d)
    {
        self::need($c, 'support.view', 'Not allowed.');
        $id = self::uuid($d['ticketId'] ?? null);
        $t = DB::table('support_tickets')->where('id', $id)->first(['id', 'user_id', 'intake', 'assigned_to']);
        if (! $t || ! ($t->user_id === $c->uid() || $t->intake === 'membership' || $t->assigned_to === $c->uid() || $c->can('support.assign'))) {
            throw new RpcException('Conversation unavailable.');
        }
        DB::table('support_tickets')->where('id', $id)->update(['staff_seen_at' => now()]);
        return Shape::row('support_tickets', DB::table('support_tickets')->where('id', $id)->first(), ['id', 'staff_seen_at']);
    }

    public static function saveSupportReply(Ctx $c, $d)
    {
        self::need($c, 'support.reply', 'Not allowed.');
        $title = trim((string) ($d['title'] ?? ''));
        $body = trim((string) ($d['body'] ?? ''));
        if ($title === '' || mb_strlen($title) > 100 || $body === '' || mb_strlen($body) > 5000) {
            throw new RpcException('Add a title and a reply.', 422);
        }
        $id = (string) Str::uuid();
        DB::table('support_saved_replies')->insert(['id' => $id, 'title' => $title, 'body' => $body, 'created_by' => $c->uid()]);
        return ['id' => $id, 'title' => $title, 'body' => $body];
    }

    // ---------------- Privacy & support tracking ----------------

    public static function visitRegion(Ctx $c): string
    {
        return self::region(self::req($c));
    }

    public static function savePrivacyChoice(Ctx $c, $d): array
    {
        if (! is_bool($d['analytics'] ?? null) || ! is_bool($d['advertising'] ?? null)) {
            throw new RpcException('Invalid request', 422);
        }
        $r = self::req($c);
        self::sameOrigin($r);
        $visitor = $r->cookie(self::PRIVACY_COOKIE);
        if (! is_string($visitor) || ! preg_match('/^[a-f0-9]{64}$/', $visitor)) {
            $visitor = self::secret();
        }
        self::setCookie($r, self::PRIVACY_COOKIE, $visitor, 365);
        $region = self::region($r);
        DB::table('visitor_consent')->insert(['id' => (string) Str::uuid(), 'visitor_hash' => self::digest($visitor), 'analytics' => $d['analytics'] ? 1 : 0, 'advertising' => $d['advertising'] ? 1 : 0, 'region' => $region, 'notice_version' => self::NOTICE_VERSION]);
        return ['analytics' => $d['analytics'], 'advertising' => $d['advertising'], 'region' => $region, 'version' => self::NOTICE_VERSION, 'at' => now('UTC')->format('Y-m-d\TH:i:s.v\Z')];
    }

    public static function reportWhatsAppClick(Ctx $c, $d): array
    {
        $r = self::req($c);
        self::sameOrigin($r);
        self::throttle($r, 'contact');
        self::reportContact($r, 'whatsapp_click', self::uuid($d['eventId'] ?? null));
        return ['recorded' => true];
    }

    private static function reportContact(Request $r, string $action, string $eventId): void
    {
        $region = self::region($r);
        $visitor = $r->cookie(self::PRIVACY_COOKIE);
        if (! is_string($visitor) || ! preg_match('/^[a-f0-9]{64}$/', $visitor)) {
            $visitor = self::secret();
            self::setCookie($r, self::PRIVACY_COOKIE, $visitor, 365);
        }
        $hash = self::digest($visitor);
        $consent = DB::table('visitor_consent')->where('visitor_hash', $hash)->orderByDesc('created_at')->first(['id', 'advertising']);
        $n = DB::table('support_contact_events')->insertOrIgnore(['event_id' => $eventId, 'action' => $action, 'consent_id' => $consent->id ?? null, 'visitor_hash' => $hash, 'region' => $region]);
        if (! $n) {
            return;
        }
        $cfg = DB::table('tracking_settings')->where('id', 1)->first(['enabled', 'meta_pixel_id']);
        if (! $cfg || ! $cfg->enabled || ! $cfg->meta_pixel_id || ! self::categoryAllowed($region, $consent ? (bool) $consent->advertising : null)) {
            return;
        }
        $latest = DB::table('visitor_consent')->where('visitor_hash', $hash)->orderByDesc('created_at')->value('advertising');
        if (! self::categoryAllowed($region, $latest === null ? null : (bool) $latest)) {
            return;
        }
        Creds::load();
        $token = Creds::get('META_CAPI_TOKEN');
        $ua = $r->userAgent();
        if (! $token || ! $ua) {
            return;
        }
        try {
            $res = Http::timeout(8)->withToken($token)->post("https://graph.facebook.com/v26.0/{$cfg->meta_pixel_id}/events", ['partner_agent' => 'hatmee-laravel', 'data' => [[
                'event_name' => 'Contact', 'event_time' => time(), 'event_id' => $eventId, 'action_source' => 'website', 'event_source_url' => Comms::siteOrigin().'/',
                'user_data' => array_filter(['client_user_agent' => $ua, 'client_ip_address' => $r->header('cf-connecting-ip') ?: $r->ip()])]]]);
            DB::table('tracking_events')->insertOrIgnore(['event_id' => $eventId, 'event_name' => 'Contact', 'destination' => 'meta', 'status' => $res->ok() ? 'sent' : 'failed', 'detail' => $res->ok() ? '' : 'HTTP '.$res->status()]);
        } catch (\Throwable) {
            DB::table('tracking_events')->insertOrIgnore(['event_id' => $eventId, 'event_name' => 'Contact', 'destination' => 'meta', 'status' => 'failed', 'detail' => 'Support reporting unavailable']);
        }
    }

    // ---------------- Meta CAPI relay ----------------

    public static function relayTrackingEvent(Ctx $c, $d): array
    {
        $name = $d['name'] ?? '';
        $eventId = (string) ($d['eventId'] ?? '');
        $url = (string) ($d['url'] ?? '');
        $p = is_array($d['params'] ?? null) ? $d['params'] : [];
        if (! in_array($name, ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Lead', 'CompleteRegistration', 'Search', 'AddPaymentInfo', 'Contact'], true) || ! preg_match('/^[A-Za-z0-9_-]{8,80}$/', $eventId)
            || ! filter_var($url, FILTER_VALIDATE_URL) || strlen($url) > 500) {
            throw new RpcException('Invalid event', 422);
        }
        $r = self::req($c);
        $origin = $r->getSchemeAndHttpHost();
        $uo = parse_url($url);
        if (rtrim((string) $r->headers->get('origin'), '/') !== $origin || ($uo['scheme'] ?? '').'://'.($uo['host'] ?? '').(isset($uo['port']) ? ':'.$uo['port'] : '') !== $origin) {
            return ['sent' => false];
        }
        $s = DB::table('tracking_settings')->where('id', 1)->first(['enabled', 'meta_pixel_id', 'meta_test_event_code']);
        $fail = fn ($why) => ['sent' => false, 'reason' => $why];
        if (! $s || ! $s->enabled || ! $s->meta_pixel_id) {
            return $fail('disabled');
        }
        Creds::load();
        $token = Creds::get('META_CAPI_TOKEN');
        if (! $token) {
            return $fail('no_token');
        }
        $region = self::region($r);
        $visitor = $r->cookie(self::PRIVACY_COOKIE);
        $choice = null;
        if (is_string($visitor) && preg_match('/^[a-f0-9]{64}$/', $visitor)) {
            $v = DB::table('visitor_consent')->where('visitor_hash', self::digest($visitor))->orderByDesc('created_at')->value('advertising');
            $choice = $v === null ? null : (bool) $v;
        }
        if (! self::categoryAllowed($region, $choice)) {
            return $fail('consent');
        }
        if ($c->userId && Tracking::staffBlocked($c->accessType())) {
            return $fail('staff');
        }
        $ip = $r->header('cf-connecting-ip') ?: ($r->ip() ?: null);
        $rl = 'capi:'.self::digest('capi:'.($ip ?? 'unknown'));
        if (RateLimiter::tooManyAttempts($rl, 60)) {
            return $fail('rate_limited');
        }
        RateLimiter::hit($rl, 60);
        $fbp = $r->cookie('_fbp') ?: ($d['fbp'] ?? null);
        $fbc = $r->cookie('_fbc') ?: ($d['fbc'] ?? null);
        if (! $ip && ! $fbp && ! $fbc) {
            return $fail('no_match_data');
        }
        $custom = null;
        if (isset($p['value']) || ! empty($p['content_ids']) || ! empty($p['content_name'])) {
            $custom = array_filter(['value' => $p['value'] ?? null, 'currency' => $p['currency'] ?? null, 'content_ids' => $p['content_ids'] ?? null, 'content_name' => $p['content_name'] ?? null,
                'content_type' => ! empty($p['content_ids']) ? 'product' : null], fn ($x) => $x !== null);
        }
        $hint = is_array($d['ud'] ?? null) ? $d['ud'] : [];
        $hint['vid'] = $r->cookie('hatmee_vid') ?: ($hint['vid'] ?? null);
        $userData = Tracking::metaUserData($c->userId, $hint, $region, $ip, $r->userAgent(), $fbp, $fbc, $url);
        try {
            $res = Http::timeout(8)->post('https://graph.facebook.com/v26.0/'.$s->meta_pixel_id.'/events?access_token='.urlencode($token), array_filter(['partner_agent' => 'hatmee-laravel', 'test_event_code' => $s->meta_test_event_code ?: null,
                'data' => [array_filter(['event_name' => $name, 'event_time' => time(), 'event_id' => $eventId, 'action_source' => 'website', 'event_source_url' => $url,
                    'user_data' => $userData, 'custom_data' => $custom])]]));
            if (! $res->ok()) {
                DB::table('tracking_events')->insertOrIgnore(['event_id' => $eventId, 'event_name' => $name, 'destination' => 'meta', 'status' => 'failed', 'detail' => mb_substr($res->status().' '.$res->body(), 0, 500)]);
                return $fail('meta_error');
            }
            return ['sent' => true];
        } catch (\Throwable $e) {
            DB::table('tracking_events')->insertOrIgnore(['event_id' => $eventId, 'event_name' => $name, 'destination' => 'meta', 'status' => 'failed', 'detail' => mb_substr((string) $e->getMessage(), 0, 500)]);
            return $fail('network');
        }
    }

    // ---------------- Comms admin ----------------

    public static function getTrackingConfig(): array
    {
        $row = DB::table('tracking_settings')->where('id', 1)->first(['ga4_id', 'gtm_id', 'meta_pixel_id', 'tiktok_pixel_id', 'clarity_id', 'google_ads_id', 'google_ads_label', 'meta_test_event_code', 'enabled', 'require_consent']);
        return $row ? Shape::row('tracking_settings', $row) : ['ga4_id' => null, 'gtm_id' => null, 'meta_pixel_id' => null, 'tiktok_pixel_id' => null, 'clarity_id' => null, 'google_ads_id' => null, 'google_ads_label' => null,
            'meta_test_event_code' => null, 'enabled' => false, 'require_consent' => true];
    }

    public static function adminCommsOverview(Ctx $c): array
    {
        self::need($c, 'settings.manage');
        Creds::load();
        return [
            'templates' => Shape::rows('message_templates', DB::table('message_templates')->where('key', '<>', 'staff_enrollment')->orderBy('key')->orderBy('channel')->get(['key', 'channel', 'name', 'subject', 'body', 'is_active'])),
            'outbox' => Shape::rows('message_outbox', DB::table('message_outbox')->orderByDesc('created_at')->limit(200)->get(['id', 'channel', 'template_key', 'recipient', 'subject', 'status', 'attempts', 'last_error', 'sent_at', 'created_at'])),
            'events' => Shape::rows('tracking_events', DB::table('tracking_events')->orderByDesc('created_at')->limit(100)->get(['id', 'event_id', 'event_name', 'destination', 'status', 'detail', 'created_at'])),
            'providers' => ['email' => Comms::emailConfigured(), 'sms' => Comms::smsConfigured()] + Tracking::serverStatus(),
        ];
    }

    public static function saveTemplate(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        $key = (string) ($d['key'] ?? '');
        $channel = $d['channel'] ?? '';
        $subject = trim((string) ($d['subject'] ?? ''));
        $body = trim((string) ($d['body'] ?? ''));
        if (mb_strlen($key) > 60 || ! in_array($channel, ['email', 'sms'], true) || mb_strlen($subject) > 300 || $body === '' || mb_strlen($body) > 20000 || ! is_bool($d['is_active'] ?? null)) {
            throw new RpcException('Check the template fields.', 422);
        }
        if ($key === 'staff_enrollment') {
            throw new RpcException('Use staff enrollment notification settings to edit this template.');
        }
        if ($channel === 'email' && $subject === '') {
            throw new RpcException('Email needs a subject.');
        }
        $n = DB::table('message_templates')->where('key', $key)->where('channel', $channel)->update(['subject' => $subject, 'body' => $body, 'is_active' => $d['is_active'] ? 1 : 0]);
        if (! DB::table('message_templates')->where('key', $key)->where('channel', $channel)->exists()) {
            throw new RpcException('Could not save template');
        }
        return ['ok' => true];
    }

    public static function retryMessage(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        $r = DB::table('message_outbox')->where('id', self::uuid($d['id'] ?? null))->first(['id', 'channel', 'recipient', 'subject', 'body', 'attempts', 'status']);
        if (! $r || $r->status === 'sent') {
            throw new RpcException('This message was already sent.');
        }
        $r->attempts = min((int) $r->attempts, 3);
        return ['status' => Comms::deliver($r)];
    }

    public static function saveTracking(Ctx $c, $d)
    {
        self::need($c, 'settings.integrations.manage');
        $rules = ['ga4_id' => ['/^G-[A-Z0-9]+$/', 40, 'GA4 IDs look like G-XXXXXXX'], 'gtm_id' => ['/^GTM-[A-Z0-9]+$/', 40, 'GTM IDs look like GTM-XXXXXX'], 'meta_pixel_id' => ['/^\d{8,20}$/', 40, 'Meta Pixel IDs are 8–20 digits'],
            'tiktok_pixel_id' => ['/^[A-Za-z0-9-]*$/', 40, 'Letters, numbers and dashes only'], 'clarity_id' => ['/^[a-z0-9]{4,20}$/', 20, 'Clarity Project IDs are 4–20 lowercase letters and numbers (e.g. abcd1234ef)'], 'google_ads_id' => ['/^AW-\d+$/', 40, 'Google Ads IDs look like AW-123456789'],
            'google_ads_label' => ['/^[A-Za-z0-9_-]*$/', 60, 'Letters, numbers, dashes and underscores only'], 'meta_test_event_code' => ['/^[A-Za-z0-9_-]*$/', 40, 'Letters, numbers, dashes and underscores only']];
        $row = [];
        foreach ($rules as $k => [$re, $max, $msg]) {
            if (! array_key_exists($k, $d)) {
                continue;
            }
            $v = trim((string) $d[$k]);
            if (mb_strlen($v) > $max || ($v !== '' && ! preg_match($re, $v)) || ($k !== 'tiktok_pixel_id' && $v !== '' && ! preg_match('/^[A-Za-z0-9-_]*$/', $v))) {
                throw new RpcException($msg, 422);
            }
            $row[$k] = $v === '' ? null : $v;
        }
        foreach (['enabled', 'require_consent'] as $k) {
            if (array_key_exists($k, $d)) {
                if (! is_bool($d[$k])) {
                    throw new RpcException('Invalid setting', 422);
                }
                $row[$k] = $d[$k] ? 1 : 0;
            }
        }
        if (! $row) {
            throw new RpcException('Nothing to save.');
        }
        if (! DB::table('tracking_settings')->where('id', 1)->exists()) {
            DB::table('tracking_settings')->insert(['id' => 1]);
        }
        DB::table('tracking_settings')->where('id', 1)->update($row);
        return Shape::row('tracking_settings', DB::table('tracking_settings')->where('id', 1)->first());
    }

    public static function adminTrackingOverview(Ctx $c): array
    {
        self::need($c, 'settings.integrations.manage');
        return ['events' => Shape::rows('tracking_events', DB::table('tracking_events')->orderByDesc('created_at')->limit(200)->get(['id', 'event_id', 'event_name', 'destination', 'status', 'detail', 'created_at'])), 'tokens' => Tracking::serverStatus()];
    }
}

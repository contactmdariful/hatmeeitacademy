<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/**
 * Turns a lesson's video link into what the Hatmee player needs, per hosting provider.
 *
 *  - YouTube (unlisted)     → our own player drives the YouTube IFrame API; the id is only sent to
 *                             a student allowed to watch that lesson, lightly obfuscated.
 *  - Bunny Stream           → "bunny:<videoId>" or an iframe.mediadelivery.net link; signed,
 *                             short-lived URLs when a token key is set (Admin → Video hosting).
 *  - VdoCipher              → "vdocipher:<videoId>"; one-time OTP with the student's name and
 *                             phone burned into the stream as a watermark (real DRM).
 *  - Vimeo / direct file    → iframe / <video>.
 *
 * YouTube cannot be made copy-proof; Bunny (token auth) and VdoCipher (DRM) can be switched on later
 * per lesson simply by changing the lesson's video link.
 */
class Video
{
    public static function settings(): array
    {
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'video_hosting')->value('config'), true) ?: [];
        $dec = function ($v) {
            try {
                return $v ? \Illuminate\Support\Facades\Crypt::decryptString($v) : '';
            } catch (\Throwable) {
                return '';
            }
        };
        return [
            'bunny_library_id' => (string) ($cfg['bunny_library_id'] ?? ''),
            // Secrets are stored encrypted with the app key, never returned to the browser.
            'bunny_token_key' => $dec($cfg['bunny_token_key'] ?? null),
            'vdocipher_api_secret' => $dec($cfg['vdocipher_api_secret'] ?? null),
        ];
    }

    /** @return array{provider:string, ...} | null */
    public static function parse(?string $url): ?array
    {
        $url = trim((string) $url);
        if ($url === '') {
            return null;
        }
        if (preg_match('/^bunny:([\w-]{8,64})$/i', $url, $m)) {
            return ['provider' => 'bunny', 'id' => $m[1], 'library' => null];
        }
        if (preg_match('/^vdocipher:([a-f0-9]{16,64})$/i', $url, $m)) {
            return ['provider' => 'vdocipher', 'id' => $m[1]];
        }
        $u = parse_url($url);
        if (! $u || ! in_array($u['scheme'] ?? '', ['https', 'http'], true)) {
            return null;
        }
        $host = preg_replace('/^(www\.|m\.)/', '', strtolower($u['host'] ?? ''));
        parse_str($u['query'] ?? '', $q);
        $path = $u['path'] ?? '';
        $start = (int) ($q['t'] ?? $q['start'] ?? 0);
        $yt = fn ($id) => $id && preg_match('/^[\w-]{6,20}$/', $id) ? ['provider' => 'youtube', 'id' => $id, 'start' => max(0, $start)] : null;
        if ($host === 'youtu.be') {
            return $yt(ltrim($path, '/'));
        }
        if (in_array($host, ['youtube.com', 'youtube-nocookie.com'], true)) {
            return $yt($q['v'] ?? (preg_match('#^/(?:embed|shorts|live)/([\w-]+)#', $path, $m) ? $m[1] : null));
        }
        if (in_array($host, ['iframe.mediadelivery.net', 'player.mediadelivery.net'], true) && preg_match('#^/(?:embed|play)/(\d+)/([\w-]+)#', $path, $m)) {
            return ['provider' => 'bunny', 'id' => $m[2], 'library' => $m[1]];
        }
        if ($host === 'vimeo.com' && preg_match('#^/(\d+)#', $path, $m)) {
            return ['provider' => 'iframe', 'src' => 'https://player.vimeo.com/video/'.$m[1]];
        }
        if ($host === 'player.vimeo.com') {
            return ['provider' => 'iframe', 'src' => $url];
        }
        if (preg_match('/\.(mp4|webm|m3u8)$/i', $path) || str_starts_with($path, '/media/')) {
            return ['provider' => 'file', 'src' => $url];
        }
        return null;
    }

    /** Light obfuscation so the id isn't sitting in plain text in the JSON (not security — see class doc). */
    public static function scramble(string $id, string $userId): string
    {
        $k = substr(hash('sha256', $userId.'|hatmee'), 0, 16);
        $out = '';
        for ($i = 0, $n = strlen($id); $i < $n; $i++) {
            $out .= chr(ord($id[$i]) ^ ord($k[$i % 16]));
        }
        return rtrim(strtr(base64_encode(strrev($out)), '+/', '-_'), '=');
    }

    /** What the browser gets for one lesson, for one student. */
    public static function playback(array $v, string $userId, array $viewer): array
    {
        switch ($v['provider']) {
            case 'youtube':
                return ['provider' => 'youtube', 'ref' => self::scramble($v['id'], $userId), 'start' => $v['start'] ?? 0];
            case 'bunny':
                $s = self::settings();
                $lib = $v['library'] ?: $s['bunny_library_id'];
                if (! $lib) {
                    return ['provider' => 'unavailable', 'reason' => 'Bunny Stream library is not set in Admin → Video hosting.'];
                }
                $src = "https://iframe.mediadelivery.net/embed/{$lib}/{$v['id']}?autoplay=false&preload=true&responsive=true";
                if ($s['bunny_token_key'] !== '') {
                    $exp = time() + 4 * 3600;
                    $src .= '&token='.hash('sha256', $s['bunny_token_key'].$v['id'].$exp).'&expires='.$exp;
                }
                return ['provider' => 'iframe', 'src' => $src];
            case 'vdocipher':
                $secret = self::settings()['vdocipher_api_secret'];
                if ($secret === '') {
                    return ['provider' => 'unavailable', 'reason' => 'VdoCipher is not connected yet (Admin → Video hosting).'];
                }
                $text = trim(($viewer['name'] ?? '').' '.($viewer['phone'] ?? $viewer['email'] ?? ''));
                $annotate = json_encode([['type' => 'rtext', 'text' => $text ?: 'Hatmee IT Academy', 'alpha' => '0.45', 'color' => '0xFFFFFF', 'size' => '14', 'interval' => '8000']]);
                try {
                    $r = Http::timeout(10)->withHeaders(['Authorization' => 'Apisecret '.$secret, 'Accept' => 'application/json'])
                        ->post("https://dev.vdocipher.com/api/videos/{$v['id']}/otp", ['ttl' => 4 * 3600, 'annotate' => $annotate]);
                    if (! $r->ok() || ! $r->json('otp')) {
                        return ['provider' => 'unavailable', 'reason' => 'The video service did not respond. Please try again.'];
                    }
                    return ['provider' => 'iframe', 'src' => 'https://player.vdocipher.com/v2/?otp='.urlencode($r->json('otp')).'&playbackInfo='.urlencode($r->json('playbackInfo'))];
                } catch (\Throwable $e) {
                    report($e);
                    return ['provider' => 'unavailable', 'reason' => 'The video service did not respond. Please try again.'];
                }
            default:
                return $v;
        }
    }
}

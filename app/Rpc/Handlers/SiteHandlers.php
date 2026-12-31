<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Illuminate\Support\Facades\DB;

/** Port of lib/site.functions.ts. */
class SiteHandlers
{
    private const COLS = ['site_name', 'tagline', 'logo_url', 'contact_email', 'contact_phone', 'address', 'footer_text', 'social_links', 'updated_at', 'theme_settings', 'favicon_url', 'contact_page', 'admin_logo_url', 'student_logo_url'];

    public static function routes(): array
    {
        $p = 'lib/site.functions:';
        return [
            $p.'getSiteSettings' => [self::class, 'get'],
            $p.'updateSiteSettings' => [self::class, 'updateSite'],
            $p.'updateContactSettings' => [self::class, 'updateContact'],
            $p.'updateThemeSettings' => [self::class, 'updateTheme'],
        ];
    }

    public static function get(): array
    {
        $row = DB::table('site_settings')->where('id', 1)->first(self::COLS);
        if (! $row) {
            throw new RpcException('Could not load site settings');
        }
        return Shape::row('site_settings', $row);
    }

    private static function str($d, string $k, int $min, int $max, string $msg = 'Invalid value'): string
    {
        $v = trim((string) ($d[$k] ?? ''));
        if (mb_strlen($v) < $min || mb_strlen($v) > $max) {
            throw new RpcException($msg, 422);
        }
        return $v;
    }

    private static function mediaUrl($d, string $k): ?string
    {
        $v = self::str($d, $k, 0, 500);
        if ($v !== '' && ! preg_match('#^(https://\S+|/media/uploads/[\w.-]+)$#', $v)) {
            throw new RpcException('Use an uploaded image or an https:// link', 422);
        }
        return $v === '' ? null : $v;
    }

    public static function updateSite(Ctx $c, $d): array
    {
        $c->requirePermission('settings.manage');
        DB::table('site_settings')->where('id', 1)->update([
            'site_name' => self::str($d, 'site_name', 2, 120), 'tagline' => self::str($d, 'tagline', 0, 240),
            'logo_url' => self::mediaUrl($d, 'logo_url'), 'favicon_url' => self::mediaUrl($d, 'favicon_url'),
            'admin_logo_url' => self::mediaUrl($d, 'admin_logo_url'), 'student_logo_url' => self::mediaUrl($d, 'student_logo_url'),
            'footer_text' => self::str($d, 'footer_text', 0, 500), 'updated_by' => $c->uid(),
        ]);
        return self::get();
    }

    public static function updateContact(Ctx $c, $d): array
    {
        $c->requirePermission('settings.manage');
        $email = self::str($d, 'contact_email', 0, 255);
        if ($email !== '' && ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new RpcException('Enter a valid email address', 422);
        }
        $upd = ['contact_email' => $email === '' ? null : $email, 'contact_phone' => self::str($d, 'contact_phone', 0, 40), 'address' => self::str($d, 'address', 0, 400), 'updated_by' => $c->uid()];
        if (isset($d['contact_page']) && is_array($d['contact_page'])) {
            $upd['contact_page'] = json_encode($d['contact_page'], JSON_UNESCAPED_UNICODE);
        }
        if (isset($d['social_links']) && is_array($d['social_links'])) {
            $links = [];
            foreach (['facebook', 'youtube', 'instagram', 'linkedin', 'tiktok'] as $k) {
                $u = trim((string) ($d['social_links'][$k] ?? ''));
                if ($u === '') {
                    continue;
                }
                if (mb_strlen($u) > 300 || ! preg_match('~^https://[^\s]+$~', $u)) {
                    throw new RpcException('Social links must be full https:// links', 422);
                }
                $links[$k] = $u;
            }
            $upd['social_links'] = json_encode((object) $links);
        }
        DB::table('site_settings')->where('id', 1)->update($upd);
        return self::get();
    }

    public static function updateTheme(Ctx $c, $d): array
    {
        $c->requirePermission('settings.manage');
        if (! is_bool($d['glow'] ?? null) || ! in_array($d['density'] ?? null, ['comfortable', 'compact'], true)) {
            throw new RpcException('Invalid theme settings', 422);
        }
        DB::table('site_settings')->where('id', 1)->update(['theme_settings' => json_encode(['glow' => $d['glow'], 'density' => $d['density']]), 'updated_by' => $c->uid()]);
        return self::get();
    }
}

<?php

namespace App\Support;

use App\Rpc\RpcException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** CMS resource registry, input validation (port of buildSchema) and the DB-trigger behaviours the old Postgres project had. */
class Cms
{
    public const RESERVED_PAGE_SLUGS = ['courses', 'bundles', 'checkout', 'learn', 'orders', 'settings', 'mentor', 'membership', 'mentors', 'blog', 'faq', 'contact', 'search', 'auth', 'admin', 'dashboard', 'categories', 'media', 'sitemap.xml', 'robots.txt', 'forgot-password', 'reset-password'];
    public const POLICY_SLUGS = ['privacy', 'terms', 'refund-policy'];
    private const ABOUT_KEYS = ['eyebrow', 'intro', 'story_eyebrow', 'story_title', 'founder_name', 'founder_caption', 'image_url', 'image_alt', 'values_eyebrow', 'values_title', 'value1_title', 'value1_text',
        'value2_title', 'value2_text', 'value3_title', 'value3_text', 'cta_eyebrow', 'cta_title', 'cta_text', 'cta_label', 'cta_url', 'cta2_label', 'cta2_url'];
    public const HOME_ICONS = ['globe', 'store', 'trending', 'palette', 'target', 'briefcase', 'clock', 'lifebuoy', 'megaphone', 'video', 'cpu', 'layers', 'users', 'chart'];

    public static function resources(): array
    {
        static $r = null;
        return $r ??= require __DIR__.'/cms_resources.php';
    }

    public static function resource(string $name): array
    {
        return self::resources()[$name] ?? throw new RpcException('Unknown section', 400);
    }

    public static function validImageRef(string $v): bool
    {
        return str_starts_with($v, 'https://') || (str_starts_with($v, '/') && ! str_starts_with($v, '//') && ! preg_match('/\s/', $v));
    }

    public static function safeRedirectPath($p): bool
    {
        return is_string($p) && $p !== '' && mb_strlen($p) <= 300 && str_starts_with($p, '/') && ! str_starts_with($p, '//')
            && ! preg_match('/[\s\\\\\x00-\x1f\x7f]/', $p) && ! preg_match('/%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)/i', $p);
    }

    private static function fail(string $msg): never
    {
        throw new RpcException($msg, 422);
    }

    private static function str($v, int $max, string $label = 'Value'): string
    {
        if (! is_string($v)) {
            self::fail('Invalid input');
        }
        $v = trim($v);
        if (mb_strlen($v) > $max) {
            self::fail("{$label} is too long (max {$max} characters).");
        }
        return $v;
    }

    /** @return array<string,mixed> validated values keyed by field, ready for storage (arrays not yet encoded). */
    public static function validate(array $def, array $in): array
    {
        $out = [];
        foreach ($def['fields'] as $f) {
            $k = $f['key'];
            $v = array_key_exists($k, $in) ? $in[$k] : null;
            $has = array_key_exists($k, $in);
            switch ($f['type']) {
                case 'tags':
                    $tags = [];
                    if (is_string($v)) {
                        foreach (explode(',', $v) as $t) {
                            $t = trim($t);
                            if ($t === '') {
                                continue;
                            }
                            if (mb_strlen($t) > 60 || count($tags) >= 30) {
                                self::fail('Use at most 30 tags of 60 characters each.');
                            }
                            $tags[] = $t;
                        }
                    } elseif (is_array($v)) {
                        if (count($v) > 30) {
                            self::fail('Use at most 30 tags.');
                        }
                        foreach ($v as $t) {
                            $tags[] = self::str($t, 60);
                        }
                        $tags = array_values(array_filter($tags, fn ($t) => $t !== ''));
                    } elseif ($v !== null) {
                        self::fail('Invalid tags');
                    }
                    $out[$k] = array_values(array_unique($tags));
                    break;
                case 'datetime':
                    if ($v === '' || $v === null) {
                        $out[$k] = null;
                        break;
                    }
                    if (! is_string($v) || ! preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/', $v)) {
                        self::fail('Enter a valid date and time');
                    }
                    $out[$k] = CarbonImmutable::parse($v)->setTimezone('UTC');
                    break;
                case 'date':
                    if ($v === '' || $v === null) {
                        $out[$k] = null;
                        break;
                    }
                    if (! is_string($v) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) || ! checkdate((int) substr($v, 5, 2), (int) substr($v, 8, 2), (int) substr($v, 0, 4))) {
                        self::fail('Enter a valid date');
                    }
                    $out[$k] = $v;
                    break;
                case 'about-content':
                    $out[$k] = ($v === '' || $v === null) ? null : self::about($v);
                    break;
                case 'number':
                    if ($v === '' || $v === null) {
                        if (! empty($f['required'])) {
                            self::fail(($f['key']).': Required');
                        }
                        $out[$k] = $k === 'sort_order' ? 0 : null;
                        break;
                    }
                    if (! is_numeric($v) || (float) $v < 0 || (float) $v > 100000000) {
                        self::fail('Enter a number between 0 and 100,000,000');
                    }
                    $out[$k] = $v + 0;
                    break;
                case 'switch':
                    if ($has && $v !== null && ! is_bool($v)) {
                        self::fail('Invalid switch value');
                    }
                    $out[$k] = (bool) $v;
                    break;
                case 'select':
                    if (! is_string($v) || ! in_array($v, $f['options'], true)) {
                        self::fail('Choose a valid option for '.$k);
                    }
                    $out[$k] = $v;
                    break;
                case 'relation':
                    $v = ($v === '' || $v === 'none') ? null : $v;
                    if ($v !== null && (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v))) {
                        self::fail('Invalid selection');
                    }
                    $out[$k] = $v ? strtolower($v) : null;
                    break;
                case 'mentors':
                    $v = $v ?? [];
                    if (! is_array($v) || count($v) > 20) {
                        self::fail('Choose up to 20 mentors');
                    }
                    foreach ($v as $m) {
                        if (! is_string($m) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $m)) {
                            self::fail('Invalid mentor');
                        }
                    }
                    $out[$k] = array_values(array_unique(array_map('strtolower', $v)));
                    break;
                case 'image':
                    $v = ($v === '' || $v === null) ? null : self::str($v, 500);
                    if ($v === '') {
                        $v = null;
                    }
                    if ($v !== null && ! self::validImageRef($v)) {
                        self::fail('Upload an image or paste an https:// link');
                    }
                    $out[$k] = $v;
                    break;
                case 'slug':
                    $s = mb_strtolower(self::str($v ?? '', 120, 'Web address'));
                    if ($s === '') {
                        self::fail('Web address: Required');
                    }
                    if (! preg_match('/^[a-z0-9\x{0980}-\x{09FF}]+(?:-[a-z0-9\x{0980}-\x{09FF}]+)*$/u', $s)) {
                        self::fail('Use lowercase letters, numbers and dashes only');
                    }
                    if ($def['table'] === 'pages' && in_array($s, self::RESERVED_PAGE_SLUGS, true)) {
                        self::fail('This address is reserved');
                    }
                    $out[$k] = $s;
                    break;
                default:
                    $max = $f['max'] ?? ($f['type'] === 'markdown' ? 100000 : 2000);
                    $s = $has && $v !== null ? self::str($v, $max, $k) : (! empty($f['required']) ? '' : '');
                    if (! empty($f['required']) && $s === '') {
                        self::fail($k.': Required');
                    }
                    $out[$k] = $s;
            }
        }
        if ($def['table'] === 'redirects') {
            if (! self::safeRedirectPath($out['from_path']) || ! self::safeRedirectPath($out['to_path']) || $out['from_path'] === $out['to_path']) {
                self::fail('Both addresses must be distinct Hatmee paths starting with /');
            }
        }
        if ($def['table'] === 'courses') {
            if ($out['access_days'] !== null && (! is_int($out['access_days']) || $out['access_days'] <= 0)) {
                self::fail('Enter a positive whole number of access days');
            }
            if ($out['status'] === 'scheduled' && (! $out['scheduled_at'] || $out['scheduled_at']->lte(now('UTC')))) {
                self::fail('Choose a future publication time');
            }
            if ($out['sale_price'] !== null && ! ($out['sale_price'] < $out['price'])) {
                self::fail('Sale price must be lower than the price');
            }
        }
        return $out;
    }

    public static function about(mixed $v): array
    {
        if (! is_array($v)) {
            self::fail('Invalid About page content');
        }
        $o = [];
        foreach (self::ABOUT_KEYS as $k) {
            $s = self::str($v[$k] ?? null, in_array($k, ['image_url', 'cta_url', 'cta2_url'], true) ? 500 : 2000, 'About text');
            if ($k === 'image_url' && $s !== '' && ! preg_match('#^https://\S+$#', $s) && ! preg_match('#^/media/uploads/[\w.-]+$#', $s)) {
                self::fail('Upload an image or use an https:// link');
            }
            if (in_array($k, ['cta_url', 'cta2_url'], true) && $s !== '' && ! preg_match('#^https://\S+$#', $s) && ! preg_match('#^/(?!/)[^\s\\\\]*$#', $s)) {
                self::fail('Use a site path or an https:// link');
            }
            $o[$k] = $s;
        }
        return $o;
    }

    public static function isPolicy($slug): bool
    {
        return in_array($slug, self::POLICY_SLUGS, true);
    }

    /** Whether a save changes public visibility (needs the publish permission). */
    public static function changesPublication(array $def, ?array $before, array $after): bool
    {
        if ($def['table'] === 'courses') {
            foreach ([$before['status'] ?? null, $after['status'] ?? null] as $s) {
                if ($s === 'published' || $s === 'scheduled') {
                    return true;
                }
            }
            return false;
        }
        if ($def['table'] === 'pages' || $def['table'] === 'blog_posts') {
            return ($before['status'] ?? null) === 'published' || ($after['status'] ?? null) === 'published';
        }
        if (empty($def['statusField']) || empty($def['publishPerm'])) {
            return false;
        }
        return (($before[$def['statusField']] ?? null) === 'published') !== (($after[$def['statusField']] ?? null) === 'published');
    }

    // ---- Trigger replacements ----

    /** bump_course_public_revision(): invalidates cached public course data. */
    public static function bumpRevision(): void
    {
        DB::table('course_public_revision')->where('id', 1)->update(['version' => DB::raw('version + 1'), 'updated_at' => now()]);
    }

    /** audit_row_change(). */
    public static function auditRow(?string $actor, string $op, string $table, ?string $id, ?string $status = null): void
    {
        DB::table('audit_logs')->insert(['actor_id' => $actor, 'action' => $op, 'entity_type' => $table, 'entity_id' => $id ?? '',
            'details' => json_encode($op === 'update' ? ['status' => $status] : (object) [])]);
    }

    /** slug_redirect(prefix). */
    public static function slugRedirect(string $prefix, ?string $old, ?string $new): void
    {
        if ($old === null || $new === null || $old === $new) {
            return;
        }
        DB::table('redirects')->updateOrInsert(['from_path' => $prefix.$old], ['to_path' => $prefix.$new]);
        DB::table('redirects')->where('to_path', $prefix.$old)->where('from_path', '<>', $prefix.$old)->update(['to_path' => $prefix.$new]);
        DB::table('redirects')->where('from_path', $prefix.$new)->delete();
    }

    public static function slugPrefix(string $table): ?string
    {
        return ['courses' => '/courses/', 'blog_posts' => '/blog/', 'mentors' => '/mentors/', 'pages' => '/'][$table] ?? null;
    }
}

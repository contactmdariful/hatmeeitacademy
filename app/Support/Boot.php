<?php

namespace App\Support;

use App\Rpc\Ctx;
use App\Rpc\Registry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * First-paint data for the SPA shell.
 *
 * The React app used to boot with an empty page and then fire ~10 RPC calls in three waves
 * (site settings, nav, footer, then the page's own data). Here the same public, user-independent
 * calls run on the server and their results are embedded in the HTML as `window.__BOOT__`, keyed
 * exactly like the client would send them (`<id>|<json data>`). The client consumes each entry once
 * (resources/js/shims/rpc.ts), so later refetches still go to the network.
 *
 * Results are cached briefly per path; any staff write bumps the epoch (see RpcController).
 */
class Boot
{
    private const TTL = 120;

    private const COMMON = [
        ['lib/site.functions:getSiteSettings', null],
        ['lib/public.functions:getNav', null],
        ['lib/public.functions:getFooter', null],
        ['lib/app-settings.functions:getPublicAppSettings', null],
        ['lib/live-support-admin.functions:supportConfig', null],
        ['lib/comms.functions:getTrackingConfig', null],
        ['public:courseRevision', null],
    ];

    /** @return list<array{0:string,1:mixed}> */
    public static function calls(string $path): array
    {
        $path = '/'.trim($path, '/');
        $calls = self::COMMON;
        if ($path === '/') {
            $calls[] = ['lib/public.functions:getHomePayload', null];
        } elseif ($path === '/courses') {
            $calls[] = ['lib/public.functions:listCourses', new \stdClass];
            $calls[] = ['lib/public.functions:listCategories', null];
        } elseif (preg_match('#^/courses/([a-z0-9-]{1,120})$#', $path, $m)) {
            $calls[] = ['lib/public.functions:getCourse', ['slug' => $m[1]]];
            $calls[] = ['lib/payments.functions:getGateways', null];
        } elseif ($path === '/bundles') {
            $calls[] = ['lib/commerce.functions:listBundles', null];
        } elseif ($path === '/blog') {
            $calls[] = ['lib/public.functions:listPosts', new \stdClass];
        }
        return $calls;
    }

    public static function epoch(): int
    {
        return (int) Cache::get('boot:epoch', 0);
    }

    /** Called after any staff write so the next page load re-reads fresh data. */
    public static function bump(): void
    {
        Cache::forever('boot:epoch', self::epoch() + 1);
    }

    /** @return array<string, mixed> */
    public static function payload(Request $request): array
    {
        $path = '/'.trim($request->path(), '/');
        if (strlen($path) > 200) {
            return [];
        }
        $key = 'boot:'.self::epoch().':'.md5($path);
        try {
            return Cache::remember($key, self::TTL, fn () => self::compute($request, $path));
        } catch (\Throwable $e) {
            report($e);
            return [];
        }
    }

    private static function compute(Request $request, string $path): array
    {
        $handlers = Registry::handlers();
        $out = [];
        foreach (self::calls($path) as [$id, $data]) {
            $handler = $handlers[$id] ?? null;
            if (! $handler) {
                continue;
            }
            try {
                $out[$id.'|'.self::key($data)] = $handler(new Ctx(null, ['request' => $request]), is_object($data) ? [] : $data);
            } catch (\Throwable) {
                // Missing course, etc. — the client will make the call itself and show its own error.
            }
        }
        // Round-trip so cached values are plain arrays (same shape the RPC endpoint returns).
        return json_decode(json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION), true) ?? [];
    }

    /** Session + privacy region for this visitor (not cached, HTML is sent `private`). */
    public static function personal(Request $request): array
    {
        $handlers = Registry::handlers();
        $user = \Illuminate\Support\Facades\Auth::user();
        $out = [];
        $ids = ['auth:session', 'lib/privacy.functions:visitRegion'];
        if ($user) {
            $ids[] = 'lib/access.functions:getMyAccess';
        }
        foreach ($ids as $id) {
            if (! isset($handlers[$id])) {
                continue;
            }
            try {
                $out[$id.'|null'] = $handlers[$id](new Ctx($user?->getAuthIdentifier(), ['request' => $request]), null);
            } catch (\Throwable) {
            }
        }
        return json_decode(json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION), true) ?? [];
    }

    /** Must match `JSON.stringify(data ?? null)` in the browser. */
    public static function key(mixed $data): string
    {
        return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /** Server-side <head> tags so crawlers and link previews see real titles without running JS. */
    public static function seo(array $boot, Request $request): array
    {
        $site = $boot['lib/site.functions:getSiteSettings|null'] ?? [];
        $name = (string) ($site['site_name'] ?? config('app.name'));
        $origin = rtrim((string) config('app.url'), '/');
        $path = '/'.trim($request->path(), '/');
        $seo = [
            'title' => $name,
            'description' => (string) ($site['tagline'] ?? ''),
            'canonical' => $origin.($path === '/' ? '/' : $path),
            'image' => null,
            'type' => 'website',
            'site' => $name,
            'favicon' => ($site['favicon_url'] ?? null) ?: null,
        ];
        foreach ($boot as $k => $v) {
            if (str_starts_with($k, 'lib/public.functions:getCourse|') && is_array($v)) {
                $c = $v['course'] ?? $v;
                if (! empty($c['title'])) {
                    $seo['title'] = ($c['seo_title'] ?? null) ?: $c['title'];
                    $seo['description'] = ($c['seo_description'] ?? null) ?: (string) ($c['subtitle'] ?? '');
                    $cover = (string) ($c['cover_url'] ?? '');
                    $seo['image'] = $cover === '' ? null : (str_starts_with($cover, '/') ? $origin.$cover : $cover);
                    $seo['type'] = 'product';
                }
            }
        }
        if ($path === '/courses') {
            $seo['title'] = 'Courses';
        } elseif ($path === '/bundles') {
            $calls[] = ['lib/commerce.functions:listBundles', null];
        } elseif ($path === '/blog') {
            $seo['title'] = 'Blog';
        }
        if (! str_contains($seo['title'], $name)) {
            $seo['title'] .= ' — '.$name;
        }
        $seo['description'] = mb_substr(trim(preg_replace('/\s+/', ' ', strip_tags($seo['description']))), 0, 170);
        return $seo;
    }
}

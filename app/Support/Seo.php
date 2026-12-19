<?php

namespace App\Support;

use App\Rpc\Handlers\AdminHandlers;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Server-side <head> for every SPA URL. WhatsApp, Facebook and most crawlers never run JavaScript,
 * so title, description, share image, canonical, robots and verification tags must be in the HTML.
 */
class Seo
{
    private const DEFAULT_ORIGIN = 'https://hatmeeitacademy.com';

    /** First path segments that belong to signed-in or utility screens: never indexed. */
    private const PRIVATE_AREAS = ['admin', 'admin-login', 'auth', 'dashboard', 'forgot-password', 'login', 'mentor', 'orders', 'register',
        'reset-password', 'search', 'settings', 'support', 'payment', 'learn', 'checkout', 'certificates'];

    private const STATIC_PAGES = [
        '/courses' => ['All courses', 'Browse practical business-growth courses from Hatmee IT Academy — e-commerce, marketing, design and more.'],
        '/mentors' => ['Our mentors', 'Meet the experienced mentors who teach at Hatmee IT Academy.'],
        '/blog' => ['Blog', 'Guides, tips and news from Hatmee IT Academy.'],
        '/bundles' => ['Course bundles', 'Save more by learning several Hatmee IT Academy courses together.'],
        '/membership' => ['Business support membership', 'Monthly, six-monthly and yearly support plans from Hatmee IT Academy with fast, dedicated help.'],
        '/faq' => ['Frequently asked questions', 'Answers to common questions about courses, payments and membership at Hatmee IT Academy.'],
        '/contact' => ['Contact us', 'Get in touch with Hatmee IT Academy for courses, payments and support.'],
    ];

    /** @return array<string, mixed> */
    public static function for(array $boot, Request $request): array
    {
        $site = $boot['lib/site.functions:getSiteSettings|null'] ?? [];
        $name = (string) ($site['site_name'] ?? config('app.name'));
        $path = '/'.trim($request->path(), '/');
        $seo = ['status' => 200, 'title' => $name, 'description' => (string) ($site['tagline'] ?? ''), 'canonical' => null, 'image' => null,
            'type' => 'website', 'site' => $name, 'noindex' => false, 'jsonld' => [], 'verify' => [],
            'favicon' => ($site['favicon_url'] ?? null) ?: null];
        try {
            $cfg = AdminHandlers::getPublicAppSettings()['seo'];
            $origin = rtrim(trim((string) $cfg['canonical_origin']), '/') ?: self::DEFAULT_ORIGIN;
            foreach (['google_verification' => 'google-site-verification', 'bing_verification' => 'msvalidate.01'] as $k => $meta) {
                if (! empty($cfg[$k])) {
                    $seo['verify'][$meta] = $cfg[$k];
                }
            }
            $image = null;
            $segments = explode('/', trim($path, '/'));
            if (in_array($segments[0], self::PRIVATE_AREAS, true)) {
                $seo['noindex'] = true;
            } elseif (! self::describe($path, $segments, $origin, $seo, $image)) {
                $seo['status'] = 404;
                $seo['noindex'] = true;
                $seo['title'] = 'Page not found';
            }
            if (! $cfg['indexing_enabled']) {
                $seo['noindex'] = true;
            }
            if (! $seo['noindex']) {
                $seo['canonical'] = $origin.($path === '/' ? '/' : implode('/', array_map('rawurlencode', explode('/', $path))));
            }
            $seo['image'] = self::shareImage($image ?: ($cfg['share_image'] ?: null), $site['logo_url'] ?? null, $origin);
        } catch (\Throwable $e) {
            report($e);
        }
        if (! str_contains($seo['title'], $name)) {
            $seo['title'] .= ' — '.$name;
        }
        $seo['description'] = self::plain($seo['description'], 170);
        return $seo;
    }

    /** Fills title/description/JSON-LD for a public path. False = nothing lives at this URL. */
    private static function describe(string $path, array $s, string $origin, array &$seo, ?string &$image): bool
    {
        $org = ['@type' => 'EducationalOrganization', 'name' => $seo['site'], 'url' => $origin.'/'];
        if ($path === '/') {
            $seo['title'] = $seo['site'].' — Digital Skills to Grow Your Business';
            $seo['description'] = 'উদ্যোক্তাদের জন্য practical digital skills: Website, E-commerce, Digital Marketing, Design ও Business Technology শিখুন Hatmee IT Academy-তে।';
            $seo['jsonld'][] = ['@context' => 'https://schema.org'] + $org + ['logo' => $origin.'/icons/icon-512.png'];
            $seo['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'WebSite', 'name' => $seo['site'], 'url' => $origin.'/'];
            return true;
        }
        if (isset(self::STATIC_PAGES[$path])) {
            [$seo['title'], $seo['description']] = self::STATIC_PAGES[$path];
            return true;
        }
        $find = fn (string $table, string $slug, array $where) => DB::table($table)->where('slug', $slug)->where($where)->first();
        $published = ['status' => 'published'];
        $n = count($s);
        if ($n === 1 && ($p = $find('pages', $s[0], $published))) {
            $about = json_decode((string) ($p->about_content ?? ''), true);
            $intro = is_array($about) && is_string($about['intro'] ?? null) ? $about['intro'] : '';
            $seo['title'] = $p->seo_title ?: $p->title;
            $seo['description'] = $p->seo_description ?: ($intro ?: self::plain((string) $p->body, 170) ?: $p->title);
            $image = $p->og_image_url ?: null;
            return true;
        }
        if ($n === 2 && $s[0] === 'courses' && ($c = $find('courses', $s[1], $published))) {
            $seo['title'] = $c->seo_title ?: $c->title;
            $seo['description'] = $c->seo_description ?: ($c->subtitle ?: $c->title);
            $seo['type'] = 'product';
            $image = $c->cover_url ?: null;
            // The page's biggest picture: let the browser start fetching it from the HTML, before any script runs.
            $seo['preload'] = $c->cover_url && preg_match('#^(https://|/media/)#i', (string) $c->cover_url) ? (string) $c->cover_url : null;
            $price = $c->sale_price ?? $c->price;
            $seo['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'Course', 'name' => $c->title, 'description' => self::plain($seo['description'], 300), 'provider' => $org,
                'offers' => ['@type' => 'Offer', 'price' => (float) $price, 'priceCurrency' => 'BDT', 'category' => (float) $price > 0 ? 'Paid' : 'Free']];
            $seo['jsonld'][] = self::crumbs($origin, [['Courses', '/courses'], [$c->title, $path]]);
            return true;
        }
        if ($n === 2 && $s[0] === 'blog' && ($p = $find('blog_posts', $s[1], $published))) {
            $seo['title'] = $p->seo_title ?: $p->title;
            $seo['description'] = $p->seo_description ?: (($p->excerpt ?? '') ?: $p->title);
            $seo['type'] = 'article';
            $image = $p->cover_url ?: null;
            $seo['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'Article', 'headline' => $p->title, 'datePublished' => $p->published_at, 'dateModified' => $p->updated_at, 'publisher' => $org];
            $seo['jsonld'][] = self::crumbs($origin, [['Blog', '/blog'], [$p->title, $path]]);
            return true;
        }
        if ($n === 3 && $s[0] === 'blog' && $s[1] === 'category' && ($c = $find('blog_categories', $s[2], []))) {
            $seo['title'] = $c->name.' articles';
            $seo['description'] = 'Blog articles about '.$c->name.'.';
            return true;
        }
        if ($n === 2 && $s[0] === 'categories' && ($c = $find('course_categories', $s[1], []))) {
            $seo['title'] = $c->name.' courses';
            $seo['description'] = ($c->description ?? '') ?: 'Courses in '.$c->name.'.';
            return true;
        }
        if ($n === 2 && $s[0] === 'mentors' && ($m = $find('mentors', $s[1], ['is_published' => 1]))) {
            $seo['title'] = $m->name;
            $seo['description'] = $m->headline ?: 'Mentor at Hatmee IT Academy';
            $seo['type'] = 'profile';
            $image = $m->photo_url ?: null;
            $seo['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'Person', 'name' => $m->name, 'jobTitle' => $m->headline, 'worksFor' => $org];
            return true;
        }
        if ($n === 2 && $s[0] === 'bundles' && ($b = $find('bundles', $s[1], $published))) {
            $seo['title'] = $b->title;
            $seo['description'] = ($b->subtitle ?? '') ?: $b->title;
            $image = ($b->cover_url ?? null) ?: null;
            return true;
        }
        if ($n === 2 && $s[0] === 'membership' && ($m = $find('membership_plans', $s[1], ['is_published' => 1]))) {
            $seo['title'] = $m->name.' membership';
            $seo['description'] = ($m->summary ?? '') ?: 'Business support membership from Hatmee IT Academy.';
            return true;
        }
        return false;
    }

    private static function crumbs(string $origin, array $items): array
    {
        $list = [];
        foreach (array_merge([['Home', '/']], $items) as $i => [$label, $path]) {
            $list[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $label, 'item' => $origin.$path];
        }
        return ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => $list];
    }

    private static function plain(string $text, int $max): string
    {
        return mb_substr(trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8'))), 0, $max);
    }

    /**
     * Absolute URL of the picture for link previews: the page's own image (or the one from SEO settings),
     * else a 1200x630 card made from the site logo, else the built-in icon.
     */
    private static function shareImage(?string $url, ?string $logo, string $origin): string
    {
        if ($url && preg_match('#^https://#i', $url)) {
            return $url;
        }
        $local = fn (?string $u) => $u && preg_match('#^/media/uploads/([\w.-]+)$#', $u, $m) && is_file($p = Storage::disk('local')->path('media/uploads/'.$m[1])) ? $p : null;
        if ($path = $local($url)) {
            return $origin.(self::render($path, false) ?? $url);
        }
        if ($path = $local($logo)) {
            if ($made = self::render($path, true)) {
                return $origin.$made;
            }
        }
        return $origin.'/icons/icon-512.png';
    }

    /** JPEG copy sized for WhatsApp/Facebook (they are picky about WebP and large files). Made once per source file. */
    private static function render(string $path, bool $asLogoCard): ?string
    {
        if (! function_exists('imagecreatefromstring')) {
            return null;
        }
        $name = ($asLogoCard ? 'share-logo-' : 'share-').substr(md5(basename($path).'|'.filemtime($path)), 0, 16).'.jpg';
        $out = dirname($path).'/'.$name;
        if (! is_file($out)) {
            $size = @getimagesize($path);
            if (! $size || $size[0] * $size[1] > 40_000_000) {
                return null;
            }
            $src = @imagecreatefromstring((string) file_get_contents($path));
            if (! $src) {
                return null;
            }
            [$w, $h] = [imagesx($src), imagesy($src)];
            if ($asLogoCard) {
                [$cw, $ch] = [1200, 630];
                $k = min(760 / $w, 340 / $h);
            } else {
                $k = min(1, 1200 / $w);
                [$cw, $ch] = [(int) round($w * $k), (int) round($h * $k)];
            }
            [$dw, $dh] = [(int) round($w * $k), (int) round($h * $k)];
            $dst = imagecreatetruecolor($cw, $ch);
            imagefill($dst, 0, 0, imagecolorallocate($dst, 12, 11, 10));
            imagecopyresampled($dst, $src, intdiv($cw - $dw, 2), intdiv($ch - $dh, 2), 0, 0, $dw, $dh, $w, $h);
            if (! @imagejpeg($dst, $out, 84)) {
                return null;
            }
        }
        return '/media/uploads/'.$name;
    }
}

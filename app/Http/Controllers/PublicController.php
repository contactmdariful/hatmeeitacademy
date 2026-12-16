<?php

namespace App\Http\Controllers;

use App\Rpc\Comms;
use App\Rpc\Handlers\AdminHandlers;
use App\Support\Creds;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** sitemap.xml, robots.txt, manifest, health, cron dispatch and the guest-chat refresh stream. */
class PublicController extends Controller
{
    private const PUBLIC_ORIGIN = 'https://hatmeeitacademy.com';

    private static function origin(?string $configured): string
    {
        return rtrim(trim((string) $configured), '/') ?: self::PUBLIC_ORIGIN;
    }

    private static function isLiveHost(Request $r): bool
    {
        return in_array($r->getHost(), ['hatmeeitacademy.com', 'www.hatmeeitacademy.com'], true);
    }

    public function sitemap()
    {
        $seo = AdminHandlers::getPublicAppSettings()['seo'];
        $origin = self::origin($seo['canonical_origin']);
        $urls = [['/', null], ['/courses', null], ['/categories', null], ['/mentors', null], ['/blog', null], ['/faq', null], ['/contact', null], ['/membership', null]];
        $add = function (string $table, string $prefix, array $where = []) use (&$urls) {
            $q = DB::table($table);
            foreach ($where as $k => $v) {
                $q->where($k, $v);
            }
            foreach ($q->orderBy('id')->get(['slug', 'updated_at']) as $r) {
                $urls[] = [$prefix.$r->slug, $r->updated_at ? substr((string) $r->updated_at, 0, 10) : null];
            }
        };
        $add('courses', '/courses/', ['status' => 'published']);
        $add('course_categories', '/categories/');
        $add('mentors', '/mentors/', ['is_published' => 1]);
        $add('blog_posts', '/blog/', ['status' => 'published']);
        $add('pages', '/', ['status' => 'published']);
        if (\Illuminate\Support\Facades\Schema::hasTable('bundles') && DB::table('bundles')->where('status', 'published')->exists()) {
            $urls[] = ['/bundles', null];
            $add('bundles', '/bundles/', ['status' => 'published']);
        }
        $esc = fn ($s) => str_replace(['&', '<'], ['&amp;', '&lt;'], $s);
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        foreach ($urls as [$loc, $mod]) {
            $xml .= '  <url><loc>'.$esc($origin.implode('/', array_map('rawurlencode', explode('/', $loc)))).'</loc>'.($mod ? "<lastmod>{$mod}</lastmod>" : '')."</url>\n";
        }
        return response($xml.'</urlset>', 200, ['Content-Type' => 'application/xml', 'Cache-Control' => 'public, max-age=600']);
    }

    public function robots(Request $r)
    {
        $seo = AdminHandlers::getPublicAppSettings()['seo'];
        $h = ['Content-Type' => 'text/plain', 'Cache-Control' => 'public, max-age=300'];
        // Staging/demo hosts must never be indexed, whatever the production setting is.
        if (! $seo['indexing_enabled'] || ! self::isLiveHost($r)) {
            return response("User-agent: *\nDisallow: /\n", 200, $h);
        }
        $extra = '';
        foreach (explode("\n", (string) $seo['extra_disallow']) as $l) {
            $l = trim($l);
            if (str_starts_with($l, '/')) {
                $extra .= "Disallow: {$l}\n";
            }
        }
        return response("User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /login\nDisallow: /admin-login\nDisallow: /register\n{$extra}\nSitemap: ".self::origin($seo['canonical_origin'])."/sitemap.xml\n", 200, $h);
    }

    /** Search Console's "HTML file" method: serves the file name saved in SEO settings. */
    public function googleVerificationFile(string $file)
    {
        abort_unless(AdminHandlers::getPublicAppSettings()['seo']['google_file'] === $file, 404);
        return response('google-site-verification: '.$file, 200, ['Content-Type' => 'text/html; charset=utf-8']);
    }

    public function manifest()
    {
        $c = AdminHandlers::getPublicAppSettings()['pwa'];
        $body = ['name' => $c['name'], 'short_name' => $c['short_name'], 'description' => $c['description'], 'start_url' => '/', 'scope' => '/', 'display' => 'standalone',
            'background_color' => $c['background_color'], 'theme_color' => $c['theme_color'], 'icons' => \App\Support\Branding::manifestIcons() ?? [
            ['src' => '/icons/icon-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
            ['src' => '/icons/icon-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
            ['src' => '/icons/maskable-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable'],
        ]];
        return response(json_encode($body, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), 200, ['Content-Type' => 'application/manifest+json', 'Cache-Control' => 'public, max-age=300']);
    }

    public function health()
    {
        $t = microtime(true);
        try {
            DB::table('site_settings')->limit(1)->value('id');
            $db = true;
        } catch (\Throwable) {
            $db = false;
        }
        return response()->json(['ok' => $db, 'db' => $db, 'ms' => (int) ((microtime(true) - $t) * 1000), 'at' => now('UTC')->format('Y-m-d\TH:i:s.v\Z')], $db ? 200 : 503, ['Cache-Control' => 'no-store']);
    }

    public function dispatch(Request $r)
    {
        Creds::load();
        $secret = Creds::envName('CRON_SECRET') ?: Creds::envName('LOVABLE_CRON_SECRET');
        if (! $secret || ! hash_equals('Bearer '.$secret, (string) $r->header('authorization'))) {
            return response('Unauthorized', 401);
        }
        return response()->json(Comms::dispatchDue(25));
    }

    /** Invalidation signals only (never message content). Short polling window; the browser reconnects. */
    public function supportEvents(Request $r)
    {
        $token = $r->cookie('hatmee-chat');
        if (! is_string($token) || ! preg_match('/^[a-f0-9]{64}$/', $token)) {
            return response('Conversation unavailable', 401);
        }
        $hash = hash('sha256', $token);
        $ticket = DB::table('support_guest_access')->where('token_hash', $hash)->whereNull('revoked_at')->where('expires_at', '>', now())->value('ticket_id');
        if (! $ticket) {
            return response('Conversation unavailable', 401);
        }
        $state = function () use ($ticket, $hash) {
            $ok = DB::table('support_guest_access')->where('ticket_id', $ticket)->where('token_hash', $hash)->whereNull('revoked_at')->where('expires_at', '>', now())->exists();
            if (! $ok) {
                return null;
            }
            return DB::table('ticket_messages')->where('ticket_id', $ticket)->where('is_internal', 0)->count().'|'.DB::table('support_tickets')->where('id', $ticket)->value('updated_at');
        };
        return response()->stream(function () use ($state) {
            echo ": connected\n\n";
            $last = null;
            for ($i = 0; $i < 10; $i++) {
                $s = $state();
                if ($s === null) {
                    break;
                }
                if ($s !== $last) {
                    echo "event: refresh\ndata: {}\n\n";
                    $last = $s;
                }
                @ob_flush();
                flush();
                if (connection_aborted()) {
                    break;
                }
                sleep(2);
            }
        }, 200, ['Content-Type' => 'text/event-stream', 'Cache-Control' => 'no-store', 'X-Accel-Buffering' => 'no']);
    }
}

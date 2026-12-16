<?php

namespace Tests\Feature;

use App\Rpc\Ctx;
use App\Rpc\Handlers\AdminHandlers;
use App\Support\Boot;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/** What crawlers and link previews get without running JavaScript. Needs MySQL/MariaDB. */
class SeoTest extends TestCase
{
    use DatabaseTruncation;

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql') {
            $this->markTestSkipped('Requires MySQL/MariaDB');
        }
        parent::setUp();
        $this->withoutVite();
        Storage::fake('local');
        Storage::disk('local')->makeDirectory('media/uploads');
        DB::table('site_settings')->updateOrInsert(['id' => 1], ['site_name' => 'Hatmee IT Academy', 'logo_url' => null, 'favicon_url' => null]);
        DB::table('app_settings')->whereIn('section', ['seo'])->delete();
        Boot::bump();
    }

    private function seo(array $cfg): void
    {
        DB::table('app_settings')->updateOrInsert(['section' => 'seo'], ['config' => json_encode($cfg)]);
    }

    public function test_share_image_is_made_from_the_logo(): void
    {
        $img = imagecreatetruecolor(400, 120);
        imagepng($img, Storage::disk('local')->path('media/uploads/logo.png'));
        DB::table('site_settings')->where('id', 1)->update(['logo_url' => '/media/uploads/logo.png']);
        Boot::bump();
        $html = $this->get('/')->assertOk()->getContent();
        preg_match('#property="og:image" content="https://hatmeeitacademy.com/media/uploads/(share-logo-\w+\.jpg)"#', $html, $m);
        $this->assertNotEmpty($m);
        [$w, $h] = getimagesize(Storage::disk('local')->path('media/uploads/'.$m[1]));
        $this->assertSame([1200, 630], [$w, $h]);
    }

    public function test_share_image_from_seo_settings_wins(): void
    {
        $this->seo(['share_image' => 'https://cdn.example.test/share.jpg']);
        $this->get('/')->assertSee('property="og:image" content="https://cdn.example.test/share.jpg"', false);
    }

    public function test_course_page_has_its_own_tags(): void
    {
        DB::table('courses')->insert(['id' => (string) Str::uuid(), 'title' => 'Landing Page Course', 'slug' => 'lp', 'status' => 'published', 'subtitle' => 'Build pages that sell', 'cover_url' => 'https://cdn.example.test/lp.jpg']);
        $this->get('/courses/lp')->assertOk()
            ->assertSee('Landing Page Course — Hatmee IT Academy</title>', false)
            ->assertSee('content="Build pages that sell"', false)
            ->assertSee('content="https://cdn.example.test/lp.jpg"', false)
            ->assertSee('href="https://hatmeeitacademy.com/courses/lp"', false)
            ->assertSee('"@type":"Course"', false)
            ->assertSee('"@type":"BreadcrumbList"', false);
    }

    public function test_blog_post_and_cms_page(): void
    {
        DB::table('blog_posts')->insert(['id' => (string) Str::uuid(), 'title' => 'First post', 'slug' => 'first', 'status' => 'published', 'body' => 'x']);
        DB::table('pages')->insert(['id' => (string) Str::uuid(), 'title' => 'About us', 'slug' => 'about', 'status' => 'published', 'body' => 'Who we are']);
        $this->get('/blog/first')->assertOk()->assertSee('"@type":"Article"', false);
        $this->get('/about')->assertOk()->assertSee('About us — Hatmee IT Academy</title>', false);
    }

    public function test_missing_pages_return_404(): void
    {
        foreach (['/no-such-page', '/courses/no-such-course', '/blog/no-such-post', '/a/b/c'] as $p) {
            $this->get($p)->assertNotFound()->assertSee('content="noindex"', false);
        }
    }

    public function test_saved_redirect_is_a_real_301(): void
    {
        DB::table('redirects')->insert(['id' => (string) Str::uuid(), 'from_path' => '/old-course', 'to_path' => '/courses']);
        $this->get('/old-course')->assertStatus(301)->assertRedirect('/courses');
    }

    public function test_www_goes_to_main_domain(): void
    {
        $this->get('https://www.hatmeeitacademy.com/faq?x=1')->assertStatus(301)->assertRedirect('https://hatmeeitacademy.com/faq?x=1');
    }

    public function test_private_screens_are_noindex(): void
    {
        foreach (['/login', '/register', '/dashboard', '/admin/settings', '/checkout/lp', '/search'] as $p) {
            $this->get($p)->assertOk()->assertSee('name="robots" content="noindex"', false)->assertDontSee('rel="canonical"', false);
        }
    }

    public function test_public_pages_are_indexable_until_indexing_is_switched_off(): void
    {
        $this->get('/faq')->assertOk()->assertDontSee('content="noindex"', false);
        $this->seo(['indexing_enabled' => false]);
        $this->get('/faq')->assertSee('content="noindex"', false);
    }

    public function test_verification_codes_are_in_the_raw_html(): void
    {
        $this->seo(['google_verification' => 'abc123XYZ', 'bing_verification' => 'BING99']);
        $this->get('/')->assertSee('<meta data-ssr name="google-site-verification" content="abc123XYZ">', false)
            ->assertSee('<meta data-ssr name="msvalidate.01" content="BING99">', false);
    }

    public function test_google_verification_file(): void
    {
        $this->get('/google1234abcd.html')->assertNotFound();
        $this->seo(['google_file' => 'google1234abcd.html']);
        $r = $this->get('/google1234abcd.html')->assertOk();
        $this->assertSame('google-site-verification: google1234abcd.html', $r->getContent());
        $this->get('/google9999.html')->assertNotFound();
    }

    public function test_whole_meta_tag_can_be_pasted(): void
    {
        DB::table('users')->insert(['id' => $u = (string) Str::uuid(), 'email' => 'a@example.test', 'password' => 'x']);
        $ctx = new class($u) extends Ctx {
            public function can(string $permission): bool { return true; }
        };
        AdminHandlers::saveAppSettings($ctx, ['section' => 'seo', 'config' => ['indexing_enabled' => true, 'canonical_origin' => '', 'extra_disallow' => '',
            'google_verification' => '<meta name="google-site-verification" content="Abc_123-xyz" />', 'bing_verification' => '', 'google_file' => 'google55aa.html', 'share_image' => '']]);
        $s = AdminHandlers::getPublicAppSettings()['seo'];
        $this->assertSame('Abc_123-xyz', $s['google_verification']);
        $this->assertSame('google55aa.html', $s['google_file']);
    }

    public function test_settings_save_over_http_with_empty_fields(): void
    {
        DB::table('users')->insert(['id' => $u = (string) Str::uuid(), 'email' => 'a@example.test', 'password' => 'x']);
        DB::table('profiles')->insert(['id' => $u, 'full_name' => 'A', 'email' => 'a@example.test']);
        DB::table('roles')->insert(['id' => $r = (string) Str::uuid(), 'key' => 'super_admin', 'name' => 'sa']);
        DB::table('user_roles')->insert(['user_id' => $u, 'role_id' => $r]);
        DB::table('permissions')->insert(['key' => 'seo.manage', 'module' => 'seo']);
        $this->actingAs(\App\Models\User::find($u))
            ->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class)
            ->postJson('/_rpc', ['id' => 'lib/app-settings.functions:saveAppSettings', 'data' => ['section' => 'seo', 'config' => [
                'indexing_enabled' => true, 'canonical_origin' => '', 'extra_disallow' => '', 'google_verification' => 'onlyThis1', 'bing_verification' => '', 'google_file' => '', 'share_image' => '']]])
            ->assertOk()->assertJsonMissingPath('error');
        $this->assertSame('onlyThis1', AdminHandlers::getPublicAppSettings()['seo']['google_verification']);
    }
}

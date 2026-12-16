<?php

namespace Tests\Feature;

use App\Support\Boot;
use App\Support\MailLayout;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Favicon and logo from Site settings must reach every place that shows them. Needs MySQL/MariaDB. */
class BrandingTest extends TestCase
{
    use DatabaseTruncation;

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql') {
            $this->markTestSkipped('Requires MySQL/MariaDB');
        }
        parent::setUp();
        Storage::fake('local');
        Storage::disk('local')->makeDirectory('media/uploads');
        DB::table('site_settings')->updateOrInsert(['id' => 1], ['site_name' => 'Hatmee IT Academy']);
        $this->set(null, null);
    }

    private function set(?string $logo, ?string $favicon): void
    {
        DB::table('site_settings')->where('id', 1)->update(['logo_url' => $logo, 'favicon_url' => $favicon]);
        Boot::bump();
    }

    private function upload(string $name, int $w, int $h): string
    {
        $img = imagecreatetruecolor($w, $h);
        $path = Storage::disk('local')->path('media/uploads/'.$name);
        str_ends_with($name, '.webp') ? imagewebp($img, $path) : imagepng($img, $path);
        return '/media/uploads/'.$name;
    }

    public function test_html_uses_favicon_from_settings(): void
    {
        $this->withoutVite();
        $this->set(null, '/media/uploads/fav.png');
        $this->get('/')->assertOk()
            ->assertSee('<link rel="icon" href="/media/uploads/fav.png">', false)
            ->assertSee('<link rel="apple-touch-icon" href="/media/uploads/fav.png">', false);
    }

    public function test_html_falls_back_to_default_icons(): void
    {
        $this->withoutVite();
        $this->get('/')->assertOk()
            ->assertSee('<link rel="icon" href="/favicon.png">', false)
            ->assertSee('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">', false);
    }

    public function test_favicon_ico_follows_settings(): void
    {
        $this->get('/favicon.ico')->assertRedirect('/favicon.png');
        $this->set(null, '/media/uploads/fav.png');
        $this->get('/favicon.ico')->assertRedirect('/media/uploads/fav.png');
    }

    public function test_manifest_uses_big_square_favicon(): void
    {
        $this->set(null, $this->upload('big.png', 512, 512));
        $icons = $this->get('/manifest.webmanifest')->json('icons');
        $this->assertSame(['/media/uploads/big.png'], array_values(array_unique(array_column($icons, 'src'))));
    }

    public function test_manifest_keeps_defaults_for_small_or_wide_favicon(): void
    {
        foreach ([[64, 64], [600, 200]] as $i => [$w, $h]) {
            $this->set(null, $this->upload("f$i.png", $w, $h));
            $this->assertSame('/icons/icon-192.png', $this->get('/manifest.webmanifest')->json('icons.0.src'));
        }
    }

    public function test_email_shows_webp_logo_as_png(): void
    {
        $this->set($this->upload('logo.webp', 200, 60), null);
        $html = MailLayout::wrap('Hi', 'Body');
        $this->assertStringContainsString('/media/uploads/email-logo.png', $html);
        $this->assertSame(IMAGETYPE_PNG, getimagesize(Storage::disk('local')->path('media/uploads/email-logo.png'))[2]);
    }
}

<?php

namespace Tests\Feature;

use Tests\TestCase;

class AppDownloadTest extends TestCase
{
    public function test_the_android_app_downloads_as_an_apk(): void
    {
        $this->get('/download/app')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.android.package-archive')
            ->assertDownload('Hatmee-iT-Academy.apk');
    }
}

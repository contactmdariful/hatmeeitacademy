<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Cron on the server runs `php artisan schedule:run` every minute.
Illuminate\Support\Facades\Schedule::command('hatmee:publish-due')->everyMinute()->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Rpc\Comms::dispatchDue(25))->everyFiveMinutes()->name('comms-dispatch')->withoutOverlapping();

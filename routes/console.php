<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Cron on the server runs `php artisan schedule:run` every minute.
Illuminate\Support\Facades\Schedule::command('hatmee:publish-due')->everyMinute()->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Rpc\Comms::dispatchDue(3))->everyMinute()->name('comms-dispatch')->withoutOverlapping();
Illuminate\Support\Facades\Schedule::command('hatmee:backup')->dailyAt('03:17')->timezone('Asia/Dhaka')->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Rpc\Handlers\CommerceHandlers::remindAbandoned())->everyFiveMinutes()->name('abandoned-orders')->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Rpc\Handlers\StudyHandlers::sendReminders())->dailyAt('10:07')->timezone('Asia/Dhaka')->name('study-reminders')->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Support\Gateways::reconcilePaystation())->everyTenMinutes()->name('paystation-reconcile')->withoutOverlapping();
Illuminate\Support\Facades\Schedule::call(fn () => App\Support\WhatsApp::watch())->everyMinute()->name('whatsapp-watch')->withoutOverlapping(10);
Illuminate\Support\Facades\Schedule::call(fn () => App\Support\WhatsApp::dispatchDue())->everyMinute()->name('whatsapp-dispatch')->withoutOverlapping(10);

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
// Bulk messages need second-level spacing, so this runs in its own process for most of each minute.
Illuminate\Support\Facades\Artisan::command('hatmee:whatsapp-bulk', function () {
    $until = time() + 55;
    do {
        $r = App\Support\WhatsAppBulk::tick();
        if (in_array($r, ['off', 'done', 'daily_limit', 'not_connected'], true)) {
            break;
        }
        if ($r === 'idle' && ! Illuminate\Support\Facades\DB::table('whatsapp_campaigns')->whereIn('status', ['scheduled', 'running'])->where('next_send_at', '<=', now()->addMinute())->exists()) {
            break;
        }
        sleep(1);
    } while (time() < $until);
})->purpose('Send due bulk WhatsApp messages');
Illuminate\Support\Facades\Schedule::command('hatmee:whatsapp-bulk')->everyMinute()->withoutOverlapping(5)->runInBackground();

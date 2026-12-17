<?php

use App\Http\Controllers\BackupController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\PaymentCallbackController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\RpcController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::post('/_rpc', RpcController::class)->middleware('throttle:240,1');

Route::get('/api/public/payments/bkash/callback', [PaymentCallbackController::class, 'bkash']);
Route::match(['GET', 'POST'], '/api/public/payments/paystation/callback', [PaymentCallbackController::class, 'paystation']);

// Android app for students. Replace the file in resources/app-download to publish a new version.
Route::get('/download/app', fn () => response()->download(resource_path('app-download/hatmee-it-academy.apk'), 'Hatmee-iT-Academy.apk', ['Content-Type' => 'application/vnd.android.package-archive']));
Route::get('/sitemap.xml', [PublicController::class, 'sitemap']);
Route::get('/robots.txt', [PublicController::class, 'robots']);
Route::get('/manifest.webmanifest', [PublicController::class, 'manifest']);
Route::get('/favicon.ico', fn () => redirect(\App\Support\Branding::faviconSetting() ?? '/favicon.png'));
Route::get('/{file}', [PublicController::class, 'googleVerificationFile'])->where('file', 'google[a-z0-9]+\.html');
Route::get('/api/public/health', [PublicController::class, 'health']);
Route::post('/api/public/comms/dispatch', [PublicController::class, 'dispatch']);
Route::get('/api/public/support/events', [PublicController::class, 'supportEvents']);

Route::get('/_backup/{name}', BackupController::class)->where('name', '[\w.-]+')->middleware('throttle:20,1');

Route::get('/media/uploads/{name}', [MediaController::class, 'show'])->where('name', '[\w.-]+');

// The Learning Paths page was removed; the Courses page replaces it.
Route::permanentRedirect('/categories', '/courses');

// Everything else is the single-page React app (client-side TanStack Router).
Route::get('/{any?}', SpaController::class)->where('any', '^(?!_rpc|_backup/|api/|build/|storage/|media/|sitemap\.xml|robots\.txt|manifest\.webmanifest).*$');

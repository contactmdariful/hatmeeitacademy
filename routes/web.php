<?php

use App\Http\Controllers\PaymentCallbackController;
use App\Http\Controllers\RpcController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::post('/_rpc', RpcController::class)->middleware('throttle:240,1');

Route::get('/api/public/payments/bkash/callback', [PaymentCallbackController::class, 'bkash']);
Route::match(['GET', 'POST'], '/api/public/payments/paystation/callback', [PaymentCallbackController::class, 'paystation']);

// Everything else is the single-page React app (client-side TanStack Router).
Route::get('/{any?}', SpaController::class)->where('any', '^(?!_rpc|api/|build/|storage/).*$');

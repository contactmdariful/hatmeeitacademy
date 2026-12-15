<?php

use App\Http\Controllers\RpcController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::post('/_rpc', RpcController::class)->middleware('throttle:240,1');

// Everything else is the single-page React app (client-side TanStack Router).
Route::get('/{any?}', SpaController::class)->where('any', '^(?!_rpc|build/|storage/).*$');

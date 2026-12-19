<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Same-origin SPA: the CSRF token travels in the XSRF-TOKEN cookie (read by resources/js/shims/rpc.ts).
        $middleware->trustProxies(at: '*');
        // Meta's browser cookies are written by JavaScript, so they are plain (not Laravel-encrypted).
        $middleware->encryptCookies(except: ['_fbp', '_fbc', 'hatmee_vid']);
        // Payment gateways POST here without our CSRF token; every payload is re-verified with the gateway.
        $middleware->preventRequestForgery(except: ['api/public/*']);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->report(function (\Throwable $e) {
            $r = request();
            \App\Support\ErrorAlerts::capture($e, (string) ($r->attributes->get('rpc_id') ?: $r->path()));
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('_rpc') || $request->expectsJson(),
        );
    })->create();

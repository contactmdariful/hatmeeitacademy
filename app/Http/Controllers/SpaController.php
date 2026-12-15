<?php

namespace App\Http\Controllers;

use App\Support\Boot;
use Illuminate\Http\Request;

class SpaController extends Controller
{
    public function __invoke(Request $request)
    {
        $boot = Boot::payload($request);
        $seo = Boot::seo($boot, $request);
        // Per-visitor entries (never cached): who is signed in, and the privacy region.
        $boot += Boot::personal($request);
        return response()->view('app', ['seo' => $seo, 'boot' => $boot, 'imp' => $request->session()->has('impersonator_id') ? (string) optional($request->user())->email : null])
            ->header('Cache-Control', 'no-cache, private');
    }
}

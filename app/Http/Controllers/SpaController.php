<?php

namespace App\Http\Controllers;

use App\Rpc\Ctx;
use App\Rpc\Handlers\PublicHandlers;
use App\Support\Boot;
use App\Support\Seo;
use Illuminate\Http\Request;

class SpaController extends Controller
{
    public function __invoke(Request $request)
    {
        if ($request->getHost() === 'www.hatmeeitacademy.com') {
            $query = $request->getQueryString();
            return redirect()->away('https://hatmeeitacademy.com'.$request->getPathInfo().($query ? '?'.$query : ''), 301);
        }
        $boot = Boot::payload($request);
        $seo = Seo::for($boot, $request);
        if ($seo['status'] === 404) {
            $to = PublicHandlers::resolveRedirect(new Ctx(null), ['path' => '/'.trim($request->path(), '/')]);
            if ($to) {
                return redirect($to, 301);
            }
        }
        // Per-visitor entries (never cached): who is signed in, and the privacy region.
        $boot += Boot::personal($request);
        return response()->view('app', ['seo' => $seo, 'boot' => $boot, 'imp' => $request->session()->has('impersonator_id') ? (string) optional($request->user())->email : null], $seo['status'])
            ->header('Cache-Control', 'no-cache, private');
    }
}

<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class SpaController extends Controller
{
    public function __invoke(Request $request)
    {
        return response()->view('app', ['seo' => ['title' => config('app.name')]])
            ->header('Cache-Control', 'no-cache');
    }
}

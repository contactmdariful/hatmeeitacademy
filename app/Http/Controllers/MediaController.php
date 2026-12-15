<?php

namespace App\Http\Controllers;

use App\Rpc\Handlers\CmsHandlers;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/** Serves uploaded images (port of routes/media.$.ts): raster only, sniffed from magic bytes, locked-down headers. */
class MediaController extends Controller
{
    public function show(string $name): Response
    {
        if (! CmsHandlers::safeName($name)) {
            abort(404);
        }
        $path = Storage::disk('local')->path('media/uploads/'.$name);
        if (! is_file($path) || filesize($path) > CmsHandlers::MAX_IMAGE_BYTES) {
            abort(404);
        }
        $bytes = file_get_contents($path);
        $mime = CmsHandlers::rasterMime($bytes);
        if (! $mime) {
            abort(404);
        }
        return response($bytes, 200, [
            'Content-Type' => $mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cross-Origin-Resource-Policy' => 'same-origin',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}

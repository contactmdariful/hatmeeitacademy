<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Where the favicon / logo from Site settings are turned into what browsers, phones and email apps need. */
class Branding
{
    public static function faviconSetting(): ?string
    {
        return DB::table('site_settings')->where('id', 1)->value('favicon_url') ?: null;
    }

    /** Local file behind an uploaded-image URL, or null. */
    private static function localPath(?string $url): ?string
    {
        if (! $url || ! preg_match('#^/media/uploads/([\w.-]+)$#', $url, $m)) {
            return null;
        }
        $p = Storage::disk('local')->path('media/uploads/'.$m[1]);
        return is_file($p) ? $p : null;
    }

    /**
     * Home-screen (PWA) icons from the uploaded favicon. Only a square image of 192px or more works there;
     * otherwise null and the built-in icons stay.
     *
     * @return list<array<string,string>>|null
     */
    public static function manifestIcons(): ?array
    {
        $url = self::faviconSetting();
        $path = self::localPath($url);
        $info = $path ? @getimagesize($path) : false;
        if (! $info || $info[0] !== $info[1] || $info[0] < 192) {
            return null;
        }
        return [['src' => $url, 'sizes' => $info[0].'x'.$info[1], 'type' => $info['mime'], 'purpose' => 'any']];
    }

    /** Email apps don't show WebP, so an uploaded WebP logo gets a PNG twin (made once, next to the original). */
    public static function emailLogo(?string $url): ?string
    {
        $path = self::localPath($url);
        if (! $path || ! preg_match('/^(.+)\.webp$/i', basename($path), $m) || ! function_exists('imagecreatefromwebp')) {
            return $url;
        }
        $name = 'email-'.$m[1].'.png';
        $out = dirname($path).'/'.$name;
        if (! is_file($out)) {
            $img = @imagecreatefromwebp($path);
            if (! $img) {
                return $url;
            }
            imagepalettetotruecolor($img);
            imagesavealpha($img, true);
            if (! @imagepng($img, $out)) {
                return $url;
            }
        }
        return '/media/uploads/'.$name;
    }
}

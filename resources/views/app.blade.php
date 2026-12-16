<!DOCTYPE html>
<html lang="en" class="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $seo['title'] ?? config('app.name') }}</title>
    @if(!empty($seo['description']))<meta name="description" content="{{ $seo['description'] }}">
    <meta property="og:description" content="{{ $seo['description'] }}">@endif
    @isset($seo['canonical'])<link rel="canonical" href="{{ $seo['canonical'] }}">
    <meta property="og:url" content="{{ $seo['canonical'] }}">@endisset
    <meta property="og:title" content="{{ $seo['title'] ?? config('app.name') }}">
    <meta property="og:type" content="{{ $seo['type'] ?? 'website' }}">
    <meta property="og:site_name" content="{{ $seo['site'] ?? config('app.name') }}">
    @if(!empty($seo['image']))<meta property="og:image" content="{{ $seo['image'] }}">
    <meta name="twitter:card" content="summary_large_image">@endif
    <meta name="theme-color" content="#0C0B0A">
    <link rel="icon" href="{{ $seo['favicon'] ?? '/favicon.png' }}">
    <link rel="apple-touch-icon" href="{{ $seo['favicon'] ?? '/icons/apple-touch-icon.png' }}">
    <link rel="manifest" href="/manifest.webmanifest">
    @if (!empty($imp))<script>window.__IMP__={!! json_encode($imp, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!};</script>@endif
    <script>window.__BOOT__={!! json_encode((object) ($boot ?? []), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION) !!};</script>
    @viteReactRefresh
    @vite(['resources/js/main.tsx'])
</head>
<body style="background:#090909">
    <div id="root"></div>
</body>
</html>

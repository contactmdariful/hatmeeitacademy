<!DOCTYPE html>
<html lang="en" class="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title data-ssr>{{ $seo['title'] ?? config('app.name') }}</title>
    @if(!empty($seo['description']))<meta data-ssr name="description" content="{{ $seo['description'] }}">
    <meta data-ssr property="og:description" content="{{ $seo['description'] }}">
    <meta data-ssr name="twitter:description" content="{{ $seo['description'] }}">@endif
    @if(!empty($seo['noindex']))<meta data-ssr name="robots" content="noindex">@endif
    @if(!empty($seo['canonical']))<link data-ssr rel="canonical" href="{{ $seo['canonical'] }}">
    <meta data-ssr property="og:url" content="{{ $seo['canonical'] }}">@endif
    <meta data-ssr property="og:title" content="{{ $seo['title'] ?? config('app.name') }}">
    <meta data-ssr name="twitter:title" content="{{ $seo['title'] ?? config('app.name') }}">
    <meta data-ssr property="og:type" content="{{ $seo['type'] ?? 'website' }}">
    <meta data-ssr property="og:site_name" content="{{ $seo['site'] ?? config('app.name') }}">
    @if(!empty($seo['image']))<meta data-ssr property="og:image" content="{{ $seo['image'] }}">
    <meta data-ssr name="twitter:image" content="{{ $seo['image'] }}">
    <meta data-ssr name="twitter:card" content="summary_large_image">@endif
    @foreach(($seo['verify'] ?? []) as $verifyName => $verifyCode)<meta data-ssr name="{{ $verifyName }}" content="{{ $verifyCode }}">
    @endforeach
    @foreach(($seo['jsonld'] ?? []) as $ld)<script data-ssr type="application/ld+json">{!! json_encode($ld, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) !!}</script>
    @endforeach
    <meta name="theme-color" content="#0C0B0A">
    @if(!empty($seo['preload']))<link data-ssr rel="preload" as="image" href="{{ $seo['preload'] }}" fetchpriority="high">@endif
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

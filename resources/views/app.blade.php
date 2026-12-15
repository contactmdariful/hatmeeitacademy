<!DOCTYPE html>
<html lang="en" class="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $seo['title'] ?? config('app.name') }}</title>
    @isset($seo['description'])<meta name="description" content="{{ $seo['description'] }}">@endisset
    @isset($seo['canonical'])<link rel="canonical" href="{{ $seo['canonical'] }}">@endisset
    <link rel="icon" href="/favicon.png">
    <link rel="manifest" href="/manifest.webmanifest">
    @viteReactRefresh
    @vite(['resources/js/main.tsx'])
</head>
<body>
    <div id="root"></div>
</body>
</html>

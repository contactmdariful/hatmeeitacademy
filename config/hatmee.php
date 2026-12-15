<?php

// Provider secrets are read through config() so they keep working after `php artisan config:cache`.
$names = [
    'BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_BASE_URL', 'BKASH_PASSWORD', 'BKASH_USERNAME',
    'PAYSTATION_BASE_URL', 'PAYSTATION_MERCHANT_ID', 'PAYSTATION_PASSWORD',
    'BULKSMSBD_API_KEY', 'BULKSMSBD_BASE_URL', 'BULKSMSBD_SENDER_ID', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_ENCRYPTION', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'EMAIL_FROM', 'EMAIL_FROM_NAME', 'EMAIL_REPLY_TO',
    'META_CAPI_TOKEN', 'TIKTOK_EVENTS_TOKEN', 'GA4_API_SECRET',
    'CREDENTIALS_ENCRYPTION_KEY', 'CREDENTIALS_ENCRYPTION_KEY_NEXT', 'CRON_SECRET',
];

return [
    'email_hourly_cap' => (int) env('EMAIL_HOURLY_CAP', 100),
    'env' => array_combine($names, array_map(fn ($n) => env($n), $names)),
    'site_url' => env('SITE_URL', env('APP_URL')),
];

<?php

namespace App\Support;

use App\Rpc\Comms;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

/** Six-digit codes sent on WhatsApp (SMS when WhatsApp cannot deliver and SMS is configured). Phones are 01XXXXXXXXX. */
class WhatsAppOtp
{
    public const TTL_MINUTES = 5;
    public const MAX_TRIES = 5;

    private static function hash(string $phone, string $purpose, string $code): string
    {
        return hash_hmac('sha256', "{$phone}|{$purpose}|{$code}", (string) config('app.key'));
    }

    /** Counts one request against the per-phone, per-address and site-wide limits. False = over a limit. */
    public static function allow(string $phone, string $purpose): bool
    {
        $limits = [["otp:min:{$purpose}:{$phone}", 1, 60], ["otp:hour:{$purpose}:{$phone}", 5, 3600], ['otp:ip:'.sha1((string) request()->ip()), 15, 3600], ['otp:site', 300, 86400]];
        foreach ($limits as [$k, $max]) {
            if (RateLimiter::tooManyAttempts($k, $max)) {
                return false;
            }
        }
        foreach ($limits as [$k, , $secs]) {
            RateLimiter::hit($k, $secs);
        }
        return true;
    }

    /** Creates a fresh code (replacing any older one) and delivers it. Returns 'whatsapp', 'sms' or null if it could not be delivered. */
    public static function issue(string $phone, string $purpose): ?string
    {
        $code = (string) random_int(100000, 999999);
        DB::table('whatsapp_otps')->where('expires_at', '<', now()->subDay())->delete();
        DB::table('whatsapp_otps')->updateOrInsert(['phone' => $phone, 'purpose' => $purpose],
            ['code_hash' => self::hash($phone, $purpose, $code), 'attempts' => 0, 'expires_at' => now()->addMinutes(self::TTL_MINUTES)]);
        $text = "{$code} আপনার Hatmee IT Academy verification code। ".self::TTL_MINUTES." মিনিট পর্যন্ত কাজ করবে। এই code কাউকে বলবেন না।";
        if (WhatsApp::sendNow($phone, $text) === 'sent') {
            return 'whatsapp';
        }
        Creds::load();
        if (Comms::smsConfigured()) {
            try {
                Comms::sendSms((string) Comms::normalizePhone($phone), $text);
                return 'sms';
            } catch (\Throwable $e) {
                report($e);
            }
        }
        DB::table('whatsapp_otps')->where('phone', $phone)->where('purpose', $purpose)->delete();
        return null;
    }

    /** True exactly once for the right code, within its lifetime and try limit. */
    public static function consume(string $phone, string $purpose, string $code): bool
    {
        $q = fn () => DB::table('whatsapp_otps')->where('phone', $phone)->where('purpose', $purpose);
        // Count the try first, atomically, so parallel guesses cannot share one slot.
        if (! $q()->where('expires_at', '>', now())->where('attempts', '<', self::MAX_TRIES)->increment('attempts')) {
            return false;
        }
        $row = $q()->first();
        if (! $row || ! preg_match('/^\d{6}$/', $code) || ! hash_equals($row->code_hash, self::hash($phone, $purpose, $code))) {
            return false;
        }
        return (bool) $q()->where('code_hash', $row->code_hash)->delete();
    }
}

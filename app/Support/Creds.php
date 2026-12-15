<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/** Port of lib/server/credentials.server.ts + credential-crypto.ts (AES-256-GCM, key = SHA-256 of the raw secret, WebCrypto layout). */
class Creds
{
    private static ?array $cache = null;
    private static float $at = 0;
    private static array $locked = [];
    private const TTL = 30;

    public static function envName(string $n): ?string
    {
        $v = config('hatmee.env.'.$n);
        return ($v === null || $v === '') ? null : (string) $v;
    }

    private static function key(string $name): ?string
    {
        $raw = self::envName($name);
        return $raw ? hash('sha256', $raw, true) : null;
    }

    public static function keyMissing(): bool
    {
        return ! self::envName('CREDENTIALS_ENCRYPTION_KEY') && ! self::envName('CREDENTIALS_ENCRYPTION_KEY_NEXT');
    }

    public static function decrypt(?string $key, ?string $ciphertext, ?string $iv): ?string
    {
        if (! $key || ! $ciphertext || ! $iv) {
            return null;
        }
        $ct = base64_decode($ciphertext, true);
        $ivb = base64_decode($iv, true);
        if ($ct === false || $ivb === false || strlen($ct) < 17) {
            return null;
        }
        $plain = openssl_decrypt(substr($ct, 0, -16), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $ivb, substr($ct, -16));
        return $plain === false ? null : $plain;
    }

    public static function encrypt(string $key, string $value): array
    {
        $iv = random_bytes(12);
        $tag = '';
        $ct = openssl_encrypt($value, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
        return ['ciphertext' => base64_encode($ct.$tag), 'iv' => base64_encode($iv)];
    }

    public static function readRow(object $r, ?string $old, ?string $next): ?string
    {
        if ((int) $r->key_version === 2) {
            $v = self::decrypt($next, $r->ciphertext_next, $r->iv_next);
            if ($v !== null) {
                return $v;
            }
        }
        return self::decrypt($old, $r->ciphertext, $r->iv);
    }

    public static function load(bool $force = false): void
    {
        if (! $force && self::$cache !== null && microtime(true) - self::$at < self::TTL) {
            return;
        }
        $old = self::key('CREDENTIALS_ENCRYPTION_KEY');
        $next = self::key('CREDENTIALS_ENCRYPTION_KEY_NEXT');
        $map = [];
        $locked = [];
        foreach (DB::table('integration_credentials')->get(['name', 'ciphertext', 'iv', 'ciphertext_next', 'iv_next', 'key_version', 'row_version']) as $r) {
            $v = self::readRow($r, $old, $next);
            if ($v === null) {
                $locked[$r->name] = true;
            } else {
                $map[$r->name] = $v;
            }
        }
        self::$cache = $map;
        self::$locked = $locked;
        self::$at = microtime(true);
    }

    /** Admin-saved value first, hosting secret second. */
    public static function get(string $name): ?string
    {
        self::load();
        return (self::$cache[$name] ?? null) ?: self::envName($name);
    }

    public static function source(string $name): ?string
    {
        self::load();
        return ! empty(self::$cache[$name]) ? 'admin' : (self::envName($name) ? 'secret' : null);
    }

    public static function locked(string $name): bool
    {
        self::load();
        return isset(self::$locked[$name]);
    }
}

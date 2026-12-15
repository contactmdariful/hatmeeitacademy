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

    // ---- admin write side ----
    public static function oldKey(): ?string { return self::key('CREDENTIALS_ENCRYPTION_KEY'); }
    public static function nextKey(): ?string { return self::key('CREDENTIALS_ENCRYPTION_KEY_NEXT'); }

    public static function rows(): array
    {
        return DB::table('integration_credentials')->get(['name', 'ciphertext', 'iv', 'ciphertext_next', 'iv_next', 'key_version', 'row_version'])->all();
    }

    /** Compare-and-swap on row_version so concurrent saves are never silently overwritten. */
    public static function save(array $values, string $userId): void
    {
        $ok = self::oldKey();
        $nk = self::nextKey();
        if (! $ok && ! $nk) {
            throw new \RuntimeException('Encryption key not set on this server, so credentials cannot be saved here.');
        }
        foreach ($values as $name => $value) {
            $cur = DB::table('integration_credentials')->where('name', $name)->first(['row_version']);
            $patch = ['updated_by' => $userId, 'updated_at' => now()];
            if ($ok) {
                $e = self::encrypt($ok, $value);
                $patch += ['ciphertext' => $e['ciphertext'], 'iv' => $e['iv']];
            }
            if ($nk) {
                $e = self::encrypt($nk, $value);
                $patch += ['ciphertext_next' => $e['ciphertext'], 'iv_next' => $e['iv'], 'key_version' => 2];
            }
            if (! $cur) {
                $patch += ['name' => $name, 'row_version' => 1];
                $patch += ['ciphertext' => '', 'iv' => ''];
                DB::table('integration_credentials')->insert($patch);
                continue;
            }
            $q = DB::table('integration_credentials')->where('name', $name);
            $cur->row_version === null ? $q->whereNull('row_version') : $q->where('row_version', $cur->row_version);
            $patch['row_version'] = ((int) $cur->row_version) + 1;
            if (! $q->update($patch)) {
                throw new \RuntimeException('This credential was just changed by someone else. Reload and try again.');
            }
        }
        self::load(true);
    }

    public static function clear(array $names): void
    {
        DB::table('integration_credentials')->whereIn('name', $names)->delete();
        self::load(true);
    }

    public static function migrateToNext(): array
    {
        $ok = self::oldKey();
        $nk = self::nextKey();
        if (! $ok) {
            throw new \RuntimeException('The current encryption key is not set on this server. Run this on the site that has it.');
        }
        if (! $nk) {
            throw new \RuntimeException('CREDENTIALS_ENCRYPTION_KEY_NEXT is not set on this server.');
        }
        $res = ['migrated' => [], 'already' => [], 'unreadable' => [], 'verifyFailed' => [], 'conflicts' => []];
        foreach (self::rows() as $r) {
            if ((int) $r->key_version === 2 && self::decrypt($nk, $r->ciphertext_next, $r->iv_next) !== null) {
                $res['already'][] = $r->name;
                continue;
            }
            $plain = self::decrypt($ok, $r->ciphertext, $r->iv);
            if ($plain === null) {
                $res['unreadable'][] = $r->name;
                continue;
            }
            $e = self::encrypt($nk, $plain);
            if (self::decrypt($nk, $e['ciphertext'], $e['iv']) !== $plain) {
                $res['verifyFailed'][] = $r->name;
                continue;
            }
            $q = DB::table('integration_credentials')->where('name', $r->name)->where('ciphertext', $r->ciphertext);
            $r->row_version === null ? $q->whereNull('row_version') : $q->where('row_version', $r->row_version);
            $n = $q->update(['ciphertext_next' => $e['ciphertext'], 'iv_next' => $e['iv'], 'key_version' => 2, 'row_version' => ((int) $r->row_version) + 1]);
            $res[$n ? 'migrated' : 'conflicts'][] = $r->name;
        }
        self::load(true);
        return $res;
    }

    public static function rollback(): array
    {
        $ok = self::oldKey();
        if (! $ok) {
            throw new \RuntimeException('The current encryption key is not set on this server. Run this on the site that has it.');
        }
        $res = ['reverted' => [], 'kept' => []];
        foreach (self::rows() as $r) {
            if ((int) $r->key_version !== 2) {
                continue;
            }
            if (self::decrypt($ok, $r->ciphertext, $r->iv) === null) {
                $res['kept'][] = $r->name;
                continue;
            }
            $q = DB::table('integration_credentials')->where('name', $r->name);
            $r->row_version === null ? $q->whereNull('row_version') : $q->where('row_version', $r->row_version);
            $n = $q->update(['key_version' => null, 'row_version' => ((int) $r->row_version) + 1]);
            $res[$n ? 'reverted' : 'kept'][] = $r->name;
        }
        self::load(true);
        return $res;
    }

    public static function audit(array $names): array
    {
        $ok = self::oldKey();
        $nk = self::nextKey();
        $by = [];
        foreach (self::rows() as $r) {
            $by[$r->name] = $r;
        }
        $out = [];
        foreach ($names as $n) {
            $r = $by[$n] ?? null;
            $oldOk = $r && $ok ? self::decrypt($ok, $r->ciphertext, $r->iv) !== null : null;
            $newOk = $r && $nk && $r->ciphertext_next ? self::decrypt($nk, $r->ciphertext_next, $r->iv_next) !== null : ($r && $nk ? false : null);
            $readable = $r ? self::readRow($r, $ok, $nk) !== null : false;
            $host = (bool) self::envName($n);
            $out[] = ['name' => $n, 'stored' => (bool) $r, 'decryptsWithCurrentKey' => $oldOk, 'decryptsWithNextKey' => $newOk, 'migrated' => $r && (int) $r->key_version === 2, 'hostingSecret' => $host,
                'effective' => $readable ? 'admin' : ($host ? 'hosting_fallback' : ($r ? 'admin_unreadable' : 'missing'))];
        }
        return ['currentKeySet' => (bool) self::envName('CREDENTIALS_ENCRYPTION_KEY'), 'nextKeySet' => (bool) self::envName('CREDENTIALS_ENCRYPTION_KEY_NEXT'), 'rows' => $out];
    }
}

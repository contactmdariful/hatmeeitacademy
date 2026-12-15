<?php

namespace App\Support;

use PDO;

/** Read-only connection to the old Supabase Postgres (via the pooler URL in SUPABASE_DB_URL). */
class SupabaseSource
{
    public static function pdo(): PDO
    {
        $url = getenv('SUPABASE_DB_URL') ?: config('services.supabase.db_url');
        if (! $url) {
            throw new \RuntimeException('SUPABASE_DB_URL is not set.');
        }
        $u = parse_url($url);
        $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=require', $u['host'], $u['port'] ?? 5432, ltrim($u['path'] ?? '/postgres', '/'));
        $pdo = new PDO($dsn, urldecode($u['user']), urldecode($u['pass']), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_TIMEOUT => 30,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $pdo->exec('set default_transaction_read_only = on');   // this tool can never write to Supabase
        $pdo->exec("set timezone = 'UTC'");

        return $pdo;
    }

    /** Postgres text[] literal -> PHP array. */
    public static function parsePgArray(?string $s): array
    {
        if ($s === null || $s === '' || $s === '{}') {
            return [];
        }
        $s = substr($s, 1, -1);
        $out = [];
        preg_match_all('/"((?:[^"\\\\]|\\\\.)*)"|([^,]+)/', $s, $m, PREG_SET_ORDER);
        foreach ($m as $x) {
            $out[] = isset($x[2]) && $x[2] !== '' ? ($x[2] === 'NULL' ? null : $x[2]) : stripcslashes($x[1]);
        }

        return $out;
    }
}

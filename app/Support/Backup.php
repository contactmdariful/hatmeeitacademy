<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Gzipped SQL dumps of the app database only (never any other site's database), kept in
 * storage/app/private/backups — outside the web root. The newest KEEP files are retained.
 */
class Backup
{
    public const KEEP = 14;

    public static function dir(): string
    {
        $d = storage_path('app/private/backups');
        if (! is_dir($d)) {
            mkdir($d, 0700, true);
        }
        return $d;
    }

    public static function safeName(string $n): bool
    {
        return (bool) preg_match('/^hatmee-\d{8}-\d{6}\.sql\.gz$/', $n);
    }

    /** @return list<array{name:string,size:int,created_at:string}> */
    public static function list(): array
    {
        $out = [];
        foreach (scandir(self::dir()) ?: [] as $f) {
            $p = self::dir().'/'.$f;
            if (self::safeName($f) && is_file($p)) {
                $out[] = ['name' => $f, 'size' => filesize($p), 'created_at' => gmdate('Y-m-d\TH:i:s\Z', filemtime($p))];
            }
        }
        usort($out, fn ($a, $b) => strcmp($b['name'], $a['name']));
        return $out;
    }

    public static function create(): array
    {
        $name = 'hatmee-'.now('Asia/Dhaka')->format('Ymd-His').'.sql.gz';
        $path = self::dir().'/'.$name;
        $ok = self::viaMysqldump($path) || self::viaPhp($path);
        if (! $ok || ! is_file($path) || filesize($path) < 100) {
            @unlink($path);
            throw new \RuntimeException('Backup failed');
        }
        @chmod($path, 0600);
        foreach (array_slice(self::list(), self::KEEP) as $old) {
            @unlink(self::dir().'/'.$old['name']);
        }
        return ['name' => $name, 'size' => filesize($path)];
    }

    private static function viaMysqldump(string $path): bool
    {
        $bin = trim((string) @shell_exec('command -v mysqldump 2>/dev/null'));
        if ($bin === '' || ! function_exists('proc_open')) {
            return false;
        }
        $c = config('database.connections.'.config('database.default'));
        $cmd = [$bin, '--single-transaction', '--quick', '--skip-lock-tables', '--no-tablespaces', '--default-character-set=utf8mb4',
            '-h', (string) ($c['host'] ?? '127.0.0.1'), '-P', (string) ($c['port'] ?? 3306), '-u', (string) $c['username'], (string) $c['database']];
        $gz = gzopen($path, 'wb6');
        // Password goes through the environment, never the command line (visible in `ps`).
        $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, ['MYSQL_PWD' => (string) $c['password'], 'PATH' => getenv('PATH') ?: '/usr/bin:/bin']);
        if (! is_resource($p)) {
            gzclose($gz);
            return false;
        }
        while (! feof($pipes[1])) {
            gzwrite($gz, (string) fread($pipes[1], 1 << 16));
        }
        fclose($pipes[1]);
        stream_get_contents($pipes[2]);
        fclose($pipes[2]);
        gzclose($gz);
        return proc_close($p) === 0;
    }

    /** Fallback when mysqldump is unavailable: plain INSERT statements per table. */
    private static function viaPhp(string $path): bool
    {
        $gz = gzopen($path, 'wb6');
        $pdo = DB::connection()->getPdo();
        gzwrite($gz, "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");
        foreach (DB::select('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"') as $row) {
            $t = array_values((array) $row)[0];
            $create = array_values((array) DB::selectOne('SHOW CREATE TABLE `'.$t.'`'))[1];
            gzwrite($gz, "\nDROP TABLE IF EXISTS `{$t}`;\n{$create};\n");
            // Generated columns can't be inserted; list the real ones explicitly.
            $cols = array_map(fn ($c) => $c->COLUMN_NAME, DB::select("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND EXTRA NOT LIKE '%GENERATED%' ORDER BY ORDINAL_POSITION", [$t]));
            $colSql = '`'.implode('`,`', $cols).'`';
            foreach (DB::table($t)->select($cols)->cursor() as $r) {
                $vals = array_map(fn ($v) => $v === null ? 'NULL' : $pdo->quote((string) $v), (array) $r);
                gzwrite($gz, 'INSERT INTO `'.$t.'` ('.$colSql.') VALUES ('.implode(',', $vals).");\n");
            }
        }
        gzwrite($gz, "SET FOREIGN_KEY_CHECKS=1;\n");
        return gzclose($gz);
    }
}

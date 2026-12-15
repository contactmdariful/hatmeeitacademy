<?php

namespace App\Console\Commands;

use App\Support\RowNormalizer;
use App\Support\SupabaseSource;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ImportSupabase extends Command
{
    protected $signature = 'hatmee:import-supabase {--fresh : Empty the target tables first} {--verify-only : Do not copy, only compare}';
    protected $description = 'Copy all data from the old Supabase project into MySQL and verify every table (read-only on Supabase).';

    private const SKIP = ['migrations', 'sessions', 'cache', 'cache_locks', 'jobs', 'job_batches', 'failed_jobs', 'password_reset_tokens'];

    public function handle(): int
    {
        $pg = SupabaseSource::pdo();
        $tables = collect(Schema::getTables())->pluck('name')->reject(fn ($t) => in_array($t, self::SKIP, true))->sort()->values();

        if (! $this->option('verify-only')) {
            DB::statement('SET FOREIGN_KEY_CHECKS=0');
            if ($this->option('fresh')) {
                foreach ($tables as $t) {
                    DB::table($t)->truncate();
                }
            }
            foreach ($tables as $t) {
                $this->copyTable($pg, $t);
            }
            DB::statement('SET FOREIGN_KEY_CHECKS=1');
        }

        return $this->verify($pg, $tables->all()) ? self::SUCCESS : self::FAILURE;
    }

    private function sourceSelect(string $t): string
    {
        if ($t === 'users') {
            return 'select id, email, phone, encrypted_password as password, email_confirmed_at as email_verified_at, raw_user_meta_data, raw_app_meta_data, last_sign_in_at, banned_until, created_at, updated_at from auth.users';
        }

        return 'select * from public."'.$t.'"';
    }

    private function copyTable(\PDO $pg, string $t): void
    {
        $myCols = collect(Schema::getColumns($t))->keyBy('name');
        $stmt = $pg->query($this->sourceSelect($t));
        $meta = [];
        for ($i = 0; $i < $stmt->columnCount(); $i++) {
            $m = $stmt->getColumnMeta($i);
            $meta[$m['name']] = $m['native_type'] ?? 'text';
        }
        $batch = [];
        $n = 0;
        while ($row = $stmt->fetch(\PDO::FETCH_ASSOC)) {
            $out = [];
            foreach ($row as $c => $v) {
                if (! $myCols->has($c)) {
                    $this->warn("  $t.$c not in MySQL schema — skipped");
                    continue;
                }
                $val = RowNormalizer::toMysql($v, $myCols[$c]['type_name'], $meta[$c] ?? 'text');
                if ($t === 'users' && $c === 'password' && $val === null) {
                    $val = '';
                }
                $out[$c] = $val;
            }
            $batch[] = $out;
            $n++;
            if (count($batch) >= 200) {
                DB::table($t)->insert($batch);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table($t)->insert($batch);
        }
        $this->line(sprintf('  copied %-28s %d rows', $t, $n));
    }

    /** @param string[] $tables */
    private function verify(\PDO $pg, array $tables): bool
    {
        $ok = true;
        $this->info('Verifying…');
        foreach ($tables as $t) {
            $myCols = collect(Schema::getColumns($t))->keyBy('name');
            // Generated flag columns exist only in MySQL.
            $stmt = $pg->query($this->sourceSelect($t));
            $pgMeta = $this->nativeTypes($stmt);
            $pgHashes = [];
            while ($row = $stmt->fetch(\PDO::FETCH_ASSOC)) {
                $pgHashes[] = $this->rowHash($row, $myCols, $pgMeta);
            }
            $srcCols = $this->sourceColumns($pg, $t);
            $myHashes = [];
            foreach (DB::table($t)->select($srcCols)->cursor() as $r) {
                $myHashes[] = $this->rowHash((array) $r, $myCols);
            }
            sort($pgHashes);
            sort($myHashes);
            $same = $pgHashes === $myHashes;
            $ok = $ok && $same;
            $this->line(sprintf('  %-28s pg=%-5d mysql=%-5d %s', $t, count($pgHashes), count($myHashes), $same ? 'OK' : 'MISMATCH'));
            if (! $same) {
                $this->explainMismatch($pg, $t, $myCols);
            }
        }
        $this->line($ok ? 'ALL TABLES MATCH' : 'SOME TABLES DO NOT MATCH');

        return $ok;
    }

    /** Prints which column of which row differs (only for tables that failed; values truncated). */
    private function explainMismatch(\PDO $pg, string $t, $myCols): void
    {
        $srcCols = $this->sourceColumns($pg, $t);
        $mine = [];
        foreach (DB::table($t)->select($srcCols)->cursor() as $r) {
            $r = (array) $r;
            $mine[$r['id'] ?? md5(json_encode($r))] = $r;
        }
        $stmt = $pg->query($this->sourceSelect($t));
        $pgMeta = $this->nativeTypes($stmt);
        while ($row = $stmt->fetch(\PDO::FETCH_ASSOC)) {
            $id = $row['id'] ?? null;
            $other = $mine[$id] ?? null;
            if (! $other) {
                $this->warn("    row $id missing in MySQL");
                continue;
            }
            foreach ($row as $c => $v) {
                if (! $myCols->has($c)) {
                    continue;
                }
                $type = $myCols[$c]['type_name'];
                $scale = null;
                if ($type === 'decimal' && preg_match('/,(\d+)\)/', $myCols[$c]['type'], $m)) {
                    $scale = (int) $m[1];
                }
                if (($pgMeta[$c] ?? '') === '_text' && $v !== null) {
                    $v = json_encode(SupabaseSource::parsePgArray((string) $v), JSON_UNESCAPED_UNICODE);
                }
                $a = RowNormalizer::canon($v, $type, $scale);
                $b = RowNormalizer::canon($other[$c] ?? null, $type, $scale);
                if ($a !== $b) {
                    $this->warn(sprintf('    row %s column %s (%s): pg=%s | mysql=%s', $id, $c, $type, mb_substr($a, 0, 90), mb_substr($b, 0, 90)));
                }
            }
        }
    }

    private function sourceColumns(\PDO $pg, string $t): array
    {
        $stmt = $pg->query($this->sourceSelect($t).' limit 0');
        $cols = [];
        for ($i = 0; $i < $stmt->columnCount(); $i++) {
            $cols[] = $stmt->getColumnMeta($i)['name'];
        }

        return array_values(array_intersect($cols, array_column(Schema::getColumns($t), 'name')));
    }

    private function nativeTypes(\PDOStatement $stmt): array
    {
        $m = [];
        for ($i = 0; $i < $stmt->columnCount(); $i++) {
            $x = $stmt->getColumnMeta($i);
            $m[$x['name']] = $x['native_type'] ?? 'text';
        }

        return $m;
    }

    private function rowHash(array $row, $myCols, array $pgMeta = []): string
    {
        ksort($row);
        $parts = [];
        foreach ($row as $c => $v) {
            if (! $myCols->has($c)) {
                continue;
            }
            if (($pgMeta[$c] ?? '') === '_text' && $v !== null) {
                $v = json_encode(SupabaseSource::parsePgArray((string) $v), JSON_UNESCAPED_UNICODE);
            }
            $type = $myCols[$c]['type_name'];
            $scale = null;
            if ($type === 'decimal' && preg_match('/,(\d+)\)/', $myCols[$c]['type'], $m)) {
                $scale = (int) $m[1];
            }
            $parts[] = $c.'='.RowNormalizer::canon($v, $type, $scale);
        }

        return md5(implode("\x1f", $parts));
    }
}

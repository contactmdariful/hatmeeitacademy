<?php

namespace App\Rpc;

use Carbon\CarbonImmutable;

/** Converts MariaDB rows to the exact JSON types the old PostgREST API returned. */
class Shape
{
    private static ?array $cols = null;

    public static function kinds(string $table): array
    {
        self::$cols ??= require __DIR__.'/columns.php';
        return self::$cols[$table] ?? [];
    }

    public static function row(string $table, object|array|null $row, ?array $only = null): ?array
    {
        if ($row === null) {
            return null;
        }
        $row = (array) $row;
        $kinds = self::kinds($table);
        foreach ($row as $k => $v) {
            if ($v === null || ! isset($kinds[$k])) {
                continue;
            }
            $row[$k] = self::cast($kinds[$k], $v);
        }
        return $only ? array_intersect_key($row, array_flip($only)) : $row;
    }

    public static function rows(string $table, iterable $rows, ?array $only = null): array
    {
        $out = [];
        foreach ($rows as $r) {
            $out[] = self::row($table, $r, $only);
        }
        return $out;
    }

    public static function cast(string $kind, mixed $v): mixed
    {
        return match ($kind) {
            'json' => is_string($v) ? json_decode($v, true) : $v,
            'bool' => (bool) $v,
            'int' => is_numeric($v) ? (int) $v : $v,
            'num' => is_numeric($v) ? (float) $v : $v,
            'ts' => self::ts($v),
            default => $v,
        };
    }

    public static function ts(mixed $v): ?string
    {
        if ($v === null || $v === '') {
            return null;
        }
        return CarbonImmutable::parse($v, 'UTC')->setTimezone('UTC')->format('Y-m-d\TH:i:s.uP');
    }
}

<?php

namespace App\Support;

use DateTimeImmutable;
use DateTimeZone;

/** Converts Postgres values to MySQL values, and canonicalises values so both sides can be compared. */
class RowNormalizer
{
    /** @param string $myType MySQL column type_name (datetime, json, tinyint, decimal, ...) @param string $pgType PDO native_type */
    public static function toMysql(mixed $v, string $myType, string $pgType): mixed
    {
        if ($v === null) {
            return null;
        }
        if ($pgType === '_text' || $pgType === '_varchar') {
            return json_encode(SupabaseSource::parsePgArray((string) $v), JSON_UNESCAPED_UNICODE);
        }
        if ($myType === 'json' || $myType === 'longtext' && in_array($pgType, ['jsonb', 'json'], true)) {
            return is_string($v) ? $v : json_encode($v, JSON_UNESCAPED_UNICODE);
        }
        if (in_array($myType, ['datetime', 'timestamp'], true)) {
            return (new DateTimeImmutable((string) $v))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
        }
        if ($myType === 'tinyint' || $myType === 'boolean') {
            return is_bool($v) ? (int) $v : ($v === 't' || $v === '1' || $v === 1 ? 1 : (int) $v);
        }

        return $v;
    }

    /** Canonical string for one value (used on both Postgres-derived and MySQL-read rows). */
    public static function canon(mixed $v, string $myType, ?int $scale = null): string
    {
        if ($v === null) {
            return "\x00NULL";
        }
        if ($myType === 'json' || $myType === 'longtext' && is_string($v) && isset($v[0]) && ($v[0] === '{' || $v[0] === '[') && json_validate($v)) {
            $d = json_decode((string) $v, true);

            return 'J:'.json_encode(self::ksortDeep($d), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        if (in_array($myType, ['datetime', 'timestamp'], true)) {
            return 'T:'.(new DateTimeImmutable((string) $v, new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
        }
        if ($myType === 'tinyint' || $myType === 'boolean') {
            return 'B:'.(is_bool($v) ? (int) $v : (($v === 't') ? 1 : (int) $v));
        }
        if ($myType === 'decimal' && is_numeric($v)) {
            return 'D:'.number_format((float) $v, $scale ?? 2, '.', '');
        }
        if (is_bool($v)) {
            return 'B:'.(int) $v;
        }

        return 'S:'.(string) $v;
    }

    private static function ksortDeep(mixed $d): mixed
    {
        if (is_array($d)) {
            $isList = array_is_list($d);
            $d = array_map([self::class, 'ksortDeep'], $d);
            if (! $isList) {
                ksort($d);
            }
        }

        return $d;
    }
}

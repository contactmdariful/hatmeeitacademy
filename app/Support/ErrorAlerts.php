<?php

namespace App\Support;

use App\Rpc\Comms;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Records server errors (grouped by where they happen) and emails the super admins, at most once per hour per problem. */
class ErrorAlerts
{
    public static function capture(\Throwable $e, string $where = ''): void
    {
        try {
            $file = str_replace(base_path().'/', '', $e->getFile()).':'.$e->getLine();
            $sig = sha1(get_class($e).'|'.$file);
            $msg = mb_substr(get_class($e).': '.$e->getMessage(), 0, 500);
            $row = DB::table('error_logs')->where('signature', $sig)->first();
            if ($row) {
                DB::table('error_logs')->where('id', $row->id)->update(['occurrences' => $row->occurrences + 1, 'last_at' => now(), 'resolved' => 0, 'message' => $msg]);
            } else {
                DB::table('error_logs')->insert(['signature' => $sig, 'message' => $msg, 'where_at' => mb_substr($where !== '' ? $where.' — '.$file : $file, 0, 255)]);
                $row = DB::table('error_logs')->where('signature', $sig)->first();
            }
            $due = ! $row->notified_at || now()->diffInMinutes($row->notified_at, true) >= 60;
            if ($due && Cache::add('error-alert-budget:'.now()->format('YmdH'), 0, 3700) !== null && Cache::increment('error-alert-budget:'.now()->format('YmdH')) <= 8) {
                DB::table('error_logs')->where('id', $row->id)->update(['notified_at' => now()]);
                self::email($row, $msg, $where, $file);
            }
        } catch (\Throwable) {
            // Alerting must never make an error worse.
        }
    }

    private static function email(object $row, string $msg, string $where, string $file): void
    {
        if (! Comms::emailConfigured()) {
            return;
        }
        $to = DB::table('profiles as p')->join('user_roles as ur', 'ur.user_id', '=', 'p.id')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'super_admin')
            ->where('p.status', 'active')->pluck('p.email')->unique()->take(3);
        $body = "A problem happened on the website.\n\nWhat: {$msg}\nWhere: ".($where ?: $file)."\nTimes so far: {$row->occurrences}\n\nOpen Admin → System → Errors to see details. You will not get another email about this same problem for an hour.";
        foreach ($to as $addr) {
            Comms::sendEmail($addr, '⚠ Website error — '.mb_substr($msg, 0, 60), $body);
        }
    }
}

<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Gives (or extends) a student's access to a course. Call inside a transaction. */
class Grants
{
    public static function course(string $userId, string $courseId, ?int $days, string $source, string $note): void
    {
        $now = CarbonImmutable::now('UTC');
        $days = $days ?? (int) DB::table('courses')->where('id', $courseId)->value('access_days');
        $exp = $days > 0 ? $now->addDays($days) : null;
        $e = DB::table('enrollments')->where('user_id', $userId)->where('course_id', $courseId)->lockForUpdate()->first();
        if ($e) {
            $newExp = $exp === null ? null : max($exp, ($e->expires_at ? CarbonImmutable::parse($e->expires_at, 'UTC') : $now)->addDays($days));
            // Already owned for life: leave it untouched, including source/note, so refunding
            // a later order (e.g. a bundle containing this course) cannot revoke it.
            if ($e->status === 'active' && $e->expires_at === null) {
                return;
            }
            DB::table('enrollments')->where('id', $e->id)->update(['status' => 'active', 'source' => $source, 'note' => $note, 'expires_at' => $newExp]);
        } else {
            DB::table('enrollments')->insert(['id' => (string) Str::uuid(), 'user_id' => $userId, 'course_id' => $courseId, 'status' => 'active', 'source' => $source, 'expires_at' => $exp, 'note' => $note]);
        }
    }

    /** All courses in a bundle; the bundle's own access length (if set) overrides each course's. */
    public static function bundle(string $userId, string $bundleId, string $source, string $note): void
    {
        $days = DB::table('bundles')->where('id', $bundleId)->value('access_days');
        foreach (DB::table('bundle_courses')->where('bundle_id', $bundleId)->orderBy('sort_order')->pluck('course_id') as $cid) {
            self::course($userId, $cid, $days !== null ? (int) $days : null, $source, $note);
        }
    }
}

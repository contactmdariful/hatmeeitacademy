<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Gives (or extends) a student's access to a course. Call inside a transaction. */
class Grants
{
    public static function course(string $userId, string $courseId, ?int $days, string $source, string $note, bool $autoBatch = true): void
    {
        self::grantCourse($userId, $courseId, $days, $source, $note);
        if ($autoBatch) {
            self::autoBatch($userId, $courseId);
        }
    }

    private static function grantCourse(string $userId, string $courseId, ?int $days, string $source, string $note): void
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

    /** The batch new students of a live/hybrid course join: the earliest upcoming/running one that still has room. */
    public static function openBatch(string $courseId): ?object
    {
        $delivery = DB::table('courses')->where('id', $courseId)->value('delivery');
        if (! in_array($delivery, ['live', 'hybrid'], true)) {
            return null;
        }
        foreach (DB::table('batches')->where('course_id', $courseId)->whereIn('status', ['upcoming', 'running'])->orderByRaw('starts_on is null, starts_on')->orderBy('created_at')
            ->get(['id', 'name', 'starts_on', 'schedule_text', 'status', 'capacity']) as $b) {
            if ($b->capacity === null || DB::table('batch_students')->where('batch_id', $b->id)->count() < (int) $b->capacity) {
                return $b;
            }
        }
        return null;
    }

    /**
     * Puts a newly enrolled student into the course's open batch. A student already in any batch of
     * this course stays where they are, so batches never mix and renewals keep the original batch.
     */
    public static function autoBatch(string $userId, string $courseId): ?string
    {
        $inBatch = DB::table('batch_students as bs')->join('batches as b', 'b.id', '=', 'bs.batch_id')->where('b.course_id', $courseId)->where('bs.user_id', $userId)->exists();
        if ($inBatch) {
            return null;
        }
        $b = self::openBatch($courseId);
        if (! $b) {
            return null;
        }
        DB::table('batch_students')->insertOrIgnore(['batch_id' => $b->id, 'user_id' => $userId]);
        return $b->id;
    }

    /** Throws when new sign-ups for this course are paused. Admin grants deliberately skip this check. */
    public static function assertEnrollmentOpen(string $courseId): void
    {
        $c = DB::table('courses')->where('id', $courseId)->first(['title', 'enrollment_closed', 'enrollment_closed_note']);
        if ($c && $c->enrollment_closed) {
            throw new \App\Rpc\RpcException(trim((string) $c->enrollment_closed_note) !== '' ? (string) $c->enrollment_closed_note : 'এই কোর্সের এনরোলমেন্ট আপাতত বন্ধ রয়েছে।', 403);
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

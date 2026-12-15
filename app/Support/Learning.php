<?php

namespace App\Support;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of lib/server/learning.server.ts. */
class Learning
{
    public static function getEnrollment(string $userId, string $courseId): ?object
    {
        if ((new Ctx($userId))->accessType() !== 'student') {
            return null;
        }
        $e = DB::table('enrollments')->where('user_id', $userId)->where('course_id', $courseId)->first(['id', 'status', 'expires_at', 'created_at']);
        if (! $e || $e->status !== 'active' || ($e->expires_at && CarbonImmutable::parse($e->expires_at, 'UTC')->lte(now('UTC')))) {
            return null;
        }
        return $e;
    }

    public static function assertLessonOpen(string $userId, object $lesson): void
    {
        if (! $lesson->is_published) {
            throw new RpcException('Lesson not found.', 404);
        }
        $e = self::getEnrollment($userId, $lesson->course_id);
        if (! $e) {
            throw new RpcException('Enroll in this course to continue.', 403);
        }
        $at = Rules::dripUnlocksAt($e->created_at, $lesson->drip_days);
        if ($at->gt(now('UTC'))) {
            throw new RpcException('This lesson unlocks on '.$at->format('n/j/Y').'.', 403);
        }
    }

    public static function recordProgress(string $userId, string $lessonId, string $courseId, bool $done, bool $recheckOnly = false): array
    {
        if ($recheckOnly) {
            // nothing to record: just re-evaluate completion (e.g. after passing a required exam)
        } elseif ($done) {
            DB::table('lesson_progress')->updateOrInsert(['user_id' => $userId, 'lesson_id' => $lessonId], ['course_id' => $courseId]);
        } else {
            DB::table('lesson_progress')->where('user_id', $userId)->where('lesson_id', $lessonId)->delete();
        }
        $complete = self::courseComplete($userId, $courseId);
        DB::table('enrollments')->where('user_id', $userId)->where('course_id', $courseId)->update(['completed_at' => $complete ? now() : null]);
        return ['complete' => $complete, 'certificateCode' => $complete ? self::issueCertificate($userId, $courseId) : null];
    }

    public static function courseComplete(string $userId, string $courseId): bool
    {
        $lessons = DB::table('lessons')->where('course_id', $courseId)->where('is_published', 1)->get(['id', 'lesson_type']);
        $done = DB::table('lesson_progress')->where('user_id', $userId)->where('course_id', $courseId)->pluck('lesson_id')->flip();
        $reviewed = DB::table('assignment_submissions')->where('user_id', $userId)->where('course_id', $courseId)->where('status', 'graded')
            ->whereNotNull('grade')->whereNotNull('graded_by')->whereNotNull('graded_at')->pluck('lesson_id')->flip();
        if ($lessons->isEmpty()) {
            return false;
        }
        foreach ($lessons as $l) {
            if (! isset($done[$l->id]) || ($l->lesson_type === 'assignment' && ! isset($reviewed[$l->id]))) {
                return false;
            }
        }
        // Exams flagged "required for certificate" must be passed too.
        $required = DB::table('exams')->where('course_id', $courseId)->where('is_published', 1)->where('required_for_certificate', 1)->pluck('id');
        if ($required->isNotEmpty()) {
            $passed = DB::table('exam_attempts')->where('user_id', $userId)->whereIn('exam_id', $required)->where('passed', 1)->distinct()->count('exam_id');
            if ($passed < $required->count()) {
                return false;
            }
        }
        return true;
    }

    public static function issueCertificate(string $userId, string $courseId): string
    {
        $existing = DB::table('certificates')->where('user_id', $userId)->where('course_id', $courseId)->value('code');
        if ($existing) {
            return $existing;
        }
        $name = DB::table('profiles')->where('id', $userId)->value('full_name') ?: 'Student';
        $title = DB::table('courses')->where('id', $courseId)->value('title') ?: 'Course';
        for ($i = 0; $i < 3; $i++) {
            $code = Rules::certificateCode();
            try {
                DB::table('certificates')->insert(['id' => (string) Str::uuid(), 'code' => $code, 'user_id' => $userId, 'course_id' => $courseId, 'student_name' => $name, 'course_title' => $title]);
                return $code;
            } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
                $again = DB::table('certificates')->where('user_id', $userId)->where('course_id', $courseId)->value('code');
                if ($again) {
                    return $again;
                }
            }
        }
        throw new RpcException('Could not issue certificate');
    }
}

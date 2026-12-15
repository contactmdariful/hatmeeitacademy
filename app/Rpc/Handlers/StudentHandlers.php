<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Port of lib/student.functions.ts. */
class StudentHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['getMyStudentFeed', 'markMessagesSeen', 'listMyWishlist', 'toggleWishlist'] as $fn) {
            $m['lib/student.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function safeUrl(?string $u): ?string
    {
        return ($u && str_starts_with(strtolower($u), 'https://') && filter_var($u, FILTER_VALIDATE_URL)) ? $u : null;
    }

    public static function getMyStudentFeed(Ctx $c): array
    {
        $c->requireStudent();
        $uid = $c->uid();
        $ids = DB::table('enrollments')->where('user_id', $uid)->where('status', 'active')->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->pluck('course_id')->all();
        $courseInfo = fn ($rows, $key) => $rows;
        $live = $ids ? BatchHandlers::visibleToStudent(DB::table('live_sessions as l')->leftJoin('courses as co', 'co.id', '=', 'l.course_id')->whereIn('l.course_id', $ids), $uid)->orderBy('l.starts_at')
            ->get(['l.id', 'l.title', 'l.starts_at', 'l.duration_minutes', 'l.join_url', 'l.recording_url', 'co.title as ct', 'co.slug as cs']) : collect();
        $ann = $ids ? DB::table('announcements as a')->leftJoin('courses as co', 'co.id', '=', 'a.course_id')->whereIn('a.course_id', $ids)->orderByDesc('a.created_at')->limit(50)
            ->get(['a.id', 'a.title', 'a.body', 'a.created_at', 'co.title as ct', 'co.slug as cs']) : collect();
        $progress = DB::table('lesson_progress as p')->leftJoin('lessons as l', 'l.id', '=', 'p.lesson_id')->leftJoin('courses as co', 'co.id', '=', 'p.course_id')->where('p.user_id', $uid)
            ->orderByDesc('p.completed_at')->limit(20)->get(['p.lesson_id', 'p.completed_at', 'l.title as lt', 'co.title as ct', 'co.slug as cs']);
        $assignments = DB::table('assignment_submissions as s')->leftJoin('lessons as l', 'l.id', '=', 's.lesson_id')->leftJoin('courses as co', 'co.id', '=', 's.course_id')->where('s.user_id', $uid)
            ->orderByDesc('s.updated_at')->limit(20)->get(['s.id', 's.updated_at', 's.status', 'l.title as lt', 'co.title as ct', 'co.slug as cs']);
        $certs = DB::table('certificates')->where('user_id', $uid)->where('revoked', 0)->orderByDesc('issued_at')->limit(20)->get(['code', 'issued_at', 'course_title']);
        $seenAt = DB::table('student_message_reads')->where('user_id', $uid)->value('seen_at');
        $replies = DB::table('ticket_messages as m')->join('support_tickets as t', 't.id', '=', 'm.ticket_id')->where('t.user_id', $uid)->where('m.is_staff', 1)->where('m.is_internal', 0)
            ->orderByDesc('m.created_at')->limit(100)->pluck('m.created_at');

        $activity = [];
        foreach ($progress as $r) {
            $activity[] = ['id' => 'lesson-'.$r->lesson_id, 'kind' => 'lesson', 'title' => $r->lt ?: 'Lesson completed', 'course' => $r->ct ?: '', 'slug' => $r->cs ?: null, 'lessonId' => $r->lesson_id, 'date' => Shape::ts($r->completed_at), 'code' => null];
        }
        foreach ($assignments as $r) {
            $activity[] = ['id' => 'assignment-'.$r->id, 'kind' => 'assignment', 'title' => ($r->status === 'graded' ? 'Assignment graded' : 'Assignment submitted').': '.($r->lt ?: 'Assignment'), 'course' => $r->ct ?: '', 'slug' => $r->cs ?: null, 'lessonId' => null, 'date' => Shape::ts($r->updated_at), 'code' => null];
        }
        foreach ($certs as $r) {
            $activity[] = ['id' => 'certificate-'.$r->code, 'kind' => 'certificate', 'title' => 'Certificate earned', 'course' => $r->course_title, 'slug' => null, 'lessonId' => null, 'date' => Shape::ts($r->issued_at), 'code' => $r->code];
        }
        usort($activity, fn ($a, $b) => strcmp($b['date'], $a['date']));

        $seen = $seenAt ? CarbonImmutable::parse($seenAt, 'UTC') : null;
        $unread = 0;
        foreach ([...$ann->pluck('created_at'), ...$replies] as $d) {
            if (! $seen || CarbonImmutable::parse($d, 'UTC')->gt($seen)) {
                $unread++;
            }
        }
        return [
            'unread' => $unread,
            'live' => $live->map(fn ($r) => ['id' => $r->id, 'title' => $r->title, 'starts_at' => Shape::ts($r->starts_at), 'duration_minutes' => (int) $r->duration_minutes, 'join_url' => null, 'has_link' => self::safeUrl($r->join_url) !== null,
                'recording_url' => self::safeUrl($r->recording_url), 'course' => $r->ct !== null ? ['title' => $r->ct, 'slug' => $r->cs] : null])->all(),
            'announcements' => $ann->map(fn ($r) => ['id' => $r->id, 'title' => $r->title, 'body' => $r->body, 'created_at' => Shape::ts($r->created_at), 'course' => $r->ct !== null ? ['title' => $r->ct, 'slug' => $r->cs] : null])->all(),
            'activity' => array_slice($activity, 0, 30),
        ];
    }

    public static function markMessagesSeen(Ctx $c): array
    {
        $c->requireStudent();
        DB::table('student_message_reads')->updateOrInsert(['user_id' => $c->uid()], ['seen_at' => now()]);
        return ['ok' => true];
    }

    public static function listMyWishlist(Ctx $c): array
    {
        $c->requireStudent();
        return DB::table('wishlist_items as w')->join('courses as co', 'co.id', '=', 'w.course_id')->where('w.user_id', $c->uid())->orderByDesc('w.created_at')
            ->get(['w.course_id', 'w.created_at', 'co.id', 'co.title', 'co.slug', 'co.subtitle', 'co.cover_url', 'co.price', 'co.sale_price'])
            ->map(fn ($r) => ['course_id' => $r->course_id, 'created_at' => Shape::ts($r->created_at),
                'course' => Shape::row('courses', $r, ['id', 'title', 'slug', 'subtitle', 'cover_url', 'price', 'sale_price'])])->all();
    }

    public static function toggleWishlist(Ctx $c, $d): array
    {
        $c->requireStudent();
        $cid = (string) ($d['courseId'] ?? '');
        if (! preg_match('/^[0-9a-f-]{36}$/i', $cid)) {
            throw new RpcException('Invalid course', 422);
        }
        $saved = (bool) ($d['saved'] ?? false);
        if ($saved) {
            if (! DB::table('courses')->where('id', $cid)->exists()) {
                throw new RpcException('Could not update your wishlist.');
            }
            DB::table('wishlist_items')->updateOrInsert(['user_id' => $c->uid(), 'course_id' => $cid], []);
        } else {
            DB::table('wishlist_items')->where('user_id', $c->uid())->where('course_id', $cid)->delete();
        }
        return ['courseId' => $cid, 'saved' => $saved];
    }
}

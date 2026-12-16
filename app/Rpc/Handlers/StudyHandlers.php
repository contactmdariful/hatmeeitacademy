<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Learning;
use App\Support\Rules;
use App\Support\Video;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Lesson playback, resume positions, personal notes, "continue learning" and study reminders. */
class StudyHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['playback', 'saveWatch', 'courseWatch', 'continueLearning', 'listNotes', 'saveNote', 'deleteNote',
            'videoSettings', 'saveVideoSettings', 'reminderSettings', 'saveReminderSettings'] as $fn) {
            $m['lib/study.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! Str::isUuid($v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    /** Same visibility rules as the course player: enrolled (and drip-open), free preview, or staff/mentor. */
    private static function lessonFor(Ctx $c, string $lessonId): object
    {
        $l = DB::table('lessons')->where('id', $lessonId)->first(['id', 'course_id', 'video_url', 'is_preview', 'is_published', 'drip_days']);
        if (! $l || ! $l->is_published) {
            throw new RpcException('Lesson not found.', 404);
        }
        if ($c->can('courses.view') || $c->canTeach($l->course_id, 'mentor.dashboard')) {
            return $l;
        }
        if ($c->isEnrolled($l->course_id)) {
            Learning::assertLessonOpen($c->uid(), $l);
            return $l;
        }
        $published = DB::table('courses')->where('id', $l->course_id)->value('status') === 'published';
        if ($l->is_preview && $published) {
            return $l;
        }
        throw new RpcException('Enroll in this course to watch this lesson.', 403);
    }

    public static function playback(Ctx $c, $d): array
    {
        if (! $c->userId) {
            throw new RpcException('Unauthorized', 401);
        }
        $l = self::lessonFor($c, self::uuid($d['lessonId'] ?? null));
        $v = Video::parse($l->video_url);
        if (! $v) {
            return ['provider' => 'none'];
        }
        $p = DB::table('profiles')->where('id', $c->uid())->first(['full_name', 'phone', 'email']);
        $out = Video::playback($v, $c->uid(), ['name' => $p->full_name ?? '', 'phone' => $p->phone ?? null, 'email' => $p->email ?? null]);
        $w = DB::table('lesson_watch')->where('user_id', $c->uid())->where('lesson_id', $l->id)->first(['position', 'duration']);
        $out['resume'] = $w && $w->duration > 0 && $w->position < $w->duration - 15 ? (int) $w->position : 0;
        $out['watermark'] = trim(($p->full_name ?? '').' · '.($p->phone ?: $p->email ?? ''), ' ·');
        return $out;
    }

    /** Called every ~15s while playing. Auto-completes the lesson at 90% actually watched. */
    public static function saveWatch(Ctx $c, $d): array
    {
        if (! $c->userId) {
            throw new RpcException('Unauthorized', 401);
        }
        $lid = self::uuid($d['lessonId'] ?? null);
        $l = DB::table('lessons')->where('id', $lid)->first(['id', 'course_id', 'lesson_type', 'is_published', 'drip_days']);
        if (! $l || ! $c->isEnrolled($l->course_id)) {
            return ['ok' => false];
        }
        $pos = max(0, min(86400, (int) ($d['position'] ?? 0)));
        $dur = max(0, min(86400, (int) ($d['duration'] ?? 0)));
        $delta = max(0, min(60, (int) ($d['watchedDelta'] ?? 0)));
        $prev = DB::table('lesson_watch')->where('user_id', $c->uid())->where('lesson_id', $lid)->first(['watched']);
        $watched = min($dur ?: 86400, (int) ($prev->watched ?? 0) + $delta);
        DB::table('lesson_watch')->updateOrInsert(['user_id' => $c->uid(), 'lesson_id' => $lid], ['course_id' => $l->course_id, 'position' => $pos, 'duration' => $dur, 'watched' => $watched, 'updated_at' => now()]);
        $completed = null;
        if ($dur >= 30 && $watched >= 0.9 * $dur && ! in_array($l->lesson_type, ['quiz', 'assignment'], true)
            && ! DB::table('lesson_progress')->where('user_id', $c->uid())->where('lesson_id', $lid)->exists()) {
            try {
                Learning::assertLessonOpen($c->uid(), $l);
                $r = Learning::recordProgress($c->uid(), $lid, $l->course_id, true);
                $completed = ['lessonId' => $lid, 'certificateCode' => $r['certificateCode']];
            } catch (\Throwable) {
            }
        }
        return ['ok' => true, 'completed' => $completed];
    }

    /** Resume positions for every lesson of a course (sidebar "x% watched"). */
    public static function courseWatch(Ctx $c, $d): array
    {
        if (! $c->userId) {
            return [];
        }
        return DB::table('lesson_watch')->where('user_id', $c->uid())->where('course_id', self::uuid($d['courseId'] ?? null))->get(['lesson_id', 'position', 'duration', 'watched', 'updated_at'])
            ->mapWithKeys(fn ($w) => [$w->lesson_id => ['position' => (int) $w->position, 'duration' => (int) $w->duration, 'pct' => $w->duration ? min(100, (int) round($w->watched * 100 / $w->duration)) : 0, 'at' => (string) $w->updated_at]])->all();
    }

    /** The lesson each active course was last watched at — powers "Continue where you left off". */
    public static function continueLearning(Ctx $c): array
    {
        if (! $c->userId) {
            return [];
        }
        $rows = DB::table('lesson_watch as w')->join('lessons as l', 'l.id', '=', 'w.lesson_id')->join('courses as c', 'c.id', '=', 'w.course_id')
            ->join('enrollments as e', fn ($j) => $j->on('e.course_id', '=', 'w.course_id')->on('e.user_id', '=', 'w.user_id'))
            ->where('w.user_id', $c->uid())->where('e.status', 'active')->whereNull('e.completed_at')
            ->orderByDesc('w.updated_at')->limit(20)
            ->get(['w.course_id', 'w.lesson_id', 'w.position', 'w.duration', 'w.updated_at', 'l.title as lesson_title', 'c.title as course_title', 'c.slug', 'c.cover_url']);
        $seen = [];
        $out = [];
        foreach ($rows as $r) {
            if (isset($seen[$r->course_id])) {
                continue;
            }
            $seen[$r->course_id] = true;
            $total = DB::table('lessons')->where('course_id', $r->course_id)->where('is_published', 1)->count();
            $done = DB::table('lesson_progress')->where('user_id', $c->uid())->where('course_id', $r->course_id)->count();
            $out[] = ['course_id' => $r->course_id, 'slug' => $r->slug, 'course_title' => $r->course_title, 'cover_url' => $r->cover_url, 'lesson_id' => $r->lesson_id,
                'lesson_title' => $r->lesson_title, 'position' => (int) $r->position, 'duration' => (int) $r->duration, 'progress' => $total ? (int) round($done * 100 / $total) : 0, 'updated_at' => $r->updated_at];
            if (count($out) >= 3) {
                break;
            }
        }
        return $out;
    }

    public static function listNotes(Ctx $c, $d): array
    {
        if (! $c->userId) {
            return [];
        }
        $q = DB::table('lesson_notes as n')->join('lessons as l', 'l.id', '=', 'n.lesson_id')->where('n.user_id', $c->uid());
        if (! empty($d['lessonId'])) {
            $q->where('n.lesson_id', self::uuid($d['lessonId']));
        } else {
            $q->where('n.course_id', self::uuid($d['courseId'] ?? null));
        }
        return $q->orderBy('n.lesson_id')->orderBy('n.position')->orderBy('n.created_at')->limit(500)
            ->get(['n.id', 'n.lesson_id', 'n.position', 'n.body', 'n.created_at', 'l.title as lesson_title'])->map(fn ($r) => (array) $r)->all();
    }

    public static function saveNote(Ctx $c, $d): array
    {
        if (! $c->userId) {
            throw new RpcException('Unauthorized', 401);
        }
        $body = trim((string) ($d['body'] ?? ''));
        if (mb_strlen($body) < 1 || mb_strlen($body) > 5000) {
            throw new RpcException('Write something (max 5000 characters).', 422);
        }
        $pos = isset($d['position']) && $d['position'] !== null ? max(0, (int) $d['position']) : null;
        if (! empty($d['id'])) {
            $n = DB::table('lesson_notes')->where('id', self::uuid($d['id']))->where('user_id', $c->uid())->update(['body' => $body, 'updated_at' => now()]);
            if (! $n) {
                throw new RpcException('Note not found.', 404);
            }
            return ['id' => $d['id']];
        }
        $l = self::lessonFor($c, self::uuid($d['lessonId'] ?? null));
        if (DB::table('lesson_notes')->where('user_id', $c->uid())->count() >= 2000) {
            throw new RpcException('Note limit reached. Delete some old notes first.', 422);
        }
        $id = (string) Str::uuid();
        DB::table('lesson_notes')->insert(['id' => $id, 'user_id' => $c->uid(), 'course_id' => $l->course_id, 'lesson_id' => $l->id, 'position' => $pos, 'body' => $body, 'created_at' => now(), 'updated_at' => now()]);
        return ['id' => $id];
    }

    public static function deleteNote(Ctx $c, $d): array
    {
        DB::table('lesson_notes')->where('id', self::uuid($d['id'] ?? null))->where('user_id', $c->uid())->delete();
        return ['ok' => true];
    }

    // ---------------------------------------------------------------- admin: video hosting

    private static function need(Ctx $c): void
    {
        if (! $c->userId || ! $c->can('settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    public static function videoSettings(Ctx $c): array
    {
        self::need($c);
        $s = Video::settings();
        $usage = DB::table('lessons')->whereNotNull('video_url')->where('video_url', '<>', '')->pluck('video_url')
            ->map(fn ($u) => Video::parse($u)['provider'] ?? 'unknown')->countBy()->all();
        return ['bunny_library_id' => $s['bunny_library_id'], 'bunny_token_key_set' => $s['bunny_token_key'] !== '', 'vdocipher_set' => $s['vdocipher_api_secret'] !== '', 'usage' => $usage];
    }

    public static function saveVideoSettings(Ctx $c, $d): array
    {
        self::need($c);
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'video_hosting')->value('config'), true) ?: [];
        $lib = trim((string) ($d['bunny_library_id'] ?? ''));
        if ($lib !== '' && ! ctype_digit($lib)) {
            throw new RpcException('Bunny library ID is a number.', 422);
        }
        $cfg['bunny_library_id'] = $lib;
        foreach (['bunny_token_key', 'vdocipher_api_secret'] as $k) {
            if (array_key_exists($k, $d) && $d[$k] !== null) {
                $v = trim((string) $d[$k]);
                $cfg[$k] = $v === '' ? null : Crypt::encryptString(mb_substr($v, 0, 300));
            }
        }
        DB::table('app_settings')->updateOrInsert(['section' => 'video_hosting'], ['config' => json_encode($cfg), 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'settings.video_hosting', 'app_settings', 'video_hosting', ['bunny_library_id' => $lib]);
        return ['ok' => true];
    }

    // ---------------------------------------------------------------- study reminders

    public static function reminderConfig(): array
    {
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'study_reminders')->value('config'), true) ?: [];
        return [
            'enabled' => (bool) ($cfg['enabled'] ?? false),
            'inactive_days' => max(2, min(60, (int) ($cfg['inactive_days'] ?? 5))),
            'channel' => in_array($cfg['channel'] ?? 'sms', ['sms', 'email', 'both'], true) ? ($cfg['channel'] ?? 'sms') : 'sms',
            'sms_text' => (string) ($cfg['sms_text'] ?? 'প্রিয় {{first_name}}, "{{course}}" কোর্সে আপনার {{progress}}% শেষ হয়েছে। চলুন বাকিটা শেষ করি: {{url}} — Hatmee IT Academy'),
            'email_subject' => (string) ($cfg['email_subject'] ?? 'আপনার কোর্সটি অপেক্ষা করছে'),
            'email_body' => (string) ($cfg['email_body'] ?? "প্রিয় {{first_name}},\n\n\"{{course}}\" কোর্সে আপনি {{progress}}% এগিয়েছেন। প্রতিদিন অল্প অল্প করে দেখলেই কোর্সটি শেষ হয়ে যাবে।\n\n[[যেখানে থেমেছিলেন সেখান থেকে শুরু করুন|{{url}}]]"),
        ];
    }

    public static function reminderSettings(Ctx $c): array
    {
        self::need($c);
        $sent = DB::table('message_outbox')->where('template_key', 'study_reminder')->where('created_at', '>=', now()->subDays(30))->count();
        return self::reminderConfig() + ['sent_30d' => $sent];
    }

    public static function saveReminderSettings(Ctx $c, $d): array
    {
        self::need($c);
        $cfg = [
            'enabled' => (bool) ($d['enabled'] ?? false),
            'inactive_days' => max(2, min(60, (int) ($d['inactive_days'] ?? 5))),
            'channel' => in_array($d['channel'] ?? 'sms', ['sms', 'email', 'both'], true) ? $d['channel'] : 'sms',
            'sms_text' => mb_substr(trim((string) ($d['sms_text'] ?? '')), 0, 640),
            'email_subject' => mb_substr(trim((string) ($d['email_subject'] ?? '')), 0, 200),
            'email_body' => mb_substr((string) ($d['email_body'] ?? ''), 0, 10000),
        ];
        DB::table('app_settings')->updateOrInsert(['section' => 'study_reminders'], ['config' => json_encode($cfg, JSON_UNESCAPED_UNICODE), 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'settings.study_reminders', 'app_settings', 'study_reminders', ['enabled' => $cfg['enabled']]);
        return ['ok' => true];
    }

    /**
     * Daily: students with an unfinished active course who haven't watched or completed anything for N days.
     * At most one reminder per student per 7 days, and at most 3 per course enrollment.
     */
    public static function sendReminders(): int
    {
        $s = self::reminderConfig();
        if (! $s['enabled']) {
            return 0;
        }
        $cut = now()->subDays($s['inactive_days']);
        $rows = DB::table('enrollments as e')->join('courses as c', 'c.id', '=', 'e.course_id')->join('profiles as p', 'p.id', '=', 'e.user_id')
            ->where('e.status', 'active')->whereNull('e.completed_at')->where('e.created_at', '<=', $cut)
            ->where(fn ($q) => $q->whereNull('e.expires_at')->orWhere('e.expires_at', '>', now()))
            ->where('p.status', 'active')
            ->whereNotExists(fn ($q) => $q->from('lesson_watch as w')->whereColumn('w.user_id', 'e.user_id')->where('w.updated_at', '>', $cut))
            ->whereNotExists(fn ($q) => $q->from('lesson_progress as lp')->whereColumn('lp.user_id', 'e.user_id')->where('lp.completed_at', '>', $cut))
            ->whereNotExists(fn ($q) => $q->from('message_outbox as m')->whereColumn('m.user_id', 'e.user_id')->where('m.template_key', 'study_reminder')->where('m.created_at', '>', now()->subDays(7)))
            ->orderBy('e.created_at')->limit(40)
            ->get(['e.user_id', 'e.course_id', 'c.title', 'c.slug', 'p.full_name', 'p.phone', 'p.email']);
        $n = 0;
        $done = [];
        foreach ($rows as $r) {
            if (isset($done[$r->user_id])) {
                continue;
            }
            $prior = DB::table('message_outbox')->where('user_id', $r->user_id)->where('template_key', 'study_reminder')->where('event_key', 'like', 'study:'.$r->course_id.':%')->distinct()->count('event_key');
            if ($prior >= 3 * 2) {
                continue;
            }
            $done[$r->user_id] = true;
            $total = DB::table('lessons')->where('course_id', $r->course_id)->where('is_published', 1)->count();
            $doneN = DB::table('lesson_progress')->where('user_id', $r->user_id)->where('course_id', $r->course_id)->count();
            $vars = ['{{name}}' => (string) $r->full_name, '{{first_name}}' => explode(' ', trim((string) $r->full_name))[0] ?: 'শিক্ষার্থী', '{{course}}' => (string) $r->title,
                '{{progress}}' => (string) ($total ? (int) round($doneN * 100 / $total) : 0), '{{url}}' => Comms::siteOrigin().'/learn/'.$r->slug];
            $week = now()->format('o-W');
            \App\Support\WhatsApp::event('study_reminder', $r->user_id, "study:{$r->course_id}:{$week}:whatsapp:{$r->user_id}", ['course' => $vars['{{course}}'], 'progress' => $vars['{{progress}}'], 'url' => $vars['{{url}}']]);
            $msgs = [];
            if (in_array($s['channel'], ['sms', 'both'], true) && $r->phone) {
                $msgs[] = ['channel' => 'sms', 'recipient' => $r->phone, 'subject' => '', 'body' => strtr($s['sms_text'], $vars)];
            }
            if (in_array($s['channel'], ['email', 'both'], true) && $r->email) {
                $msgs[] = ['channel' => 'email', 'recipient' => $r->email, 'subject' => strtr($s['email_subject'], $vars), 'body' => strtr($s['email_body'], $vars)];
            }
            foreach ($msgs as $m) {
                $n += DB::table('message_outbox')->insertOrIgnore($m + ['id' => (string) Str::uuid(), 'user_id' => $r->user_id, 'event_key' => "study:{$r->course_id}:{$week}:{$m['channel']}:{$r->user_id}",
                    'template_key' => 'study_reminder', 'status' => 'queued', 'attempts' => 0, 'next_attempt_at' => now()->subSecond()]);
            }
        }
        return $n;
    }
}

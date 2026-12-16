<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\Comms;
use App\Rpc\RpcException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Student rules (device limit, referral reward), referral program, and points / streaks / badges / leaderboard. */
class RewardsHandlers
{
    public const RULES = ['device_limit' => 0, 'referral_enabled' => false, 'referral_reward' => 200, 'gamification' => true];

    public static function routes(): array
    {
        $m = [];
        foreach (['studentRules', 'saveStudentRules', 'myRewards', 'errorLogs', 'resolveError'] as $fn) {
            $m['lib/rewards.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    public static function rules(): array
    {
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'student_rules')->value('config'), true) ?: [];
        return array_merge(self::RULES, array_intersect_key($cfg, self::RULES));
    }

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->userId || ! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    public static function studentRules(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        return self::rules();
    }

    public static function saveStudentRules(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        $cfg = ['device_limit' => max(0, min(10, (int) ($d['device_limit'] ?? 0))), 'referral_enabled' => (bool) ($d['referral_enabled'] ?? false),
            'referral_reward' => max(10, min(100000, (int) ($d['referral_reward'] ?? 200))), 'gamification' => (bool) ($d['gamification'] ?? true)];
        DB::table('app_settings')->updateOrInsert(['section' => 'student_rules'], ['config' => json_encode($cfg), 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'settings.student_rules', 'app_settings', null, $cfg);
        return $cfg;
    }

    // ---------------------------------------------------------------- device limit

    /** After a student signs in: keep only the newest N sessions (the one just created always survives). */
    public static function enforceDeviceLimit(string $userId, string $currentSessionId): void
    {
        $limit = (int) self::rules()['device_limit'];
        if ($limit < 1 || ! (new Ctx($userId))->isStudentOnly()) {
            return;
        }
        $keep = DB::table('sessions')->where('user_id', $userId)->orderByDesc('last_activity')->limit($limit)->pluck('id')->all();
        if (! in_array($currentSessionId, $keep, true)) {
            $keep = array_slice($keep, 0, max(0, $limit - 1));
            $keep[] = $currentSessionId;
        }
        DB::table('sessions')->where('user_id', $userId)->whereNotIn('id', $keep)->delete();
    }

    // ---------------------------------------------------------------- referral

    public static function codeFor(string $userId): string
    {
        $code = DB::table('profiles')->where('id', $userId)->value('referral_code');
        if ($code) {
            return $code;
        }
        for ($i = 0; $i < 6; $i++) {
            $code = strtoupper(Str::random(7));
            $code = strtr($code, ['O' => 'X', '0' => '7', 'I' => 'K', '1' => '9', 'L' => 'M']);
            try {
                DB::table('profiles')->where('id', $userId)->whereNull('referral_code')->update(['referral_code' => $code]);
                return (string) DB::table('profiles')->where('id', $userId)->value('referral_code');
            } catch (\Throwable) {
            }
        }
        throw new RpcException('Could not create a referral code. Try again.');
    }

    /** At sign-up: remember who referred this student (ignored for unknown codes). */
    public static function attachReferrer(string $newUserId, ?string $code): void
    {
        $code = strtoupper(trim((string) $code));
        if ($code === '' || strlen($code) > 12 || ! self::rules()['referral_enabled']) {
            return;
        }
        $ref = DB::table('profiles')->where('referral_code', $code)->where('status', 'active')->value('id');
        if ($ref && $ref !== $newUserId) {
            DB::table('profiles')->where('id', $newUserId)->update(['referred_by' => $ref]);
        }
    }

    /** Called when an order is paid: the referrer earns a one-time coupon for the friend's first purchase. Never throws. */
    public static function onPaid(string $orderId): void
    {
        try {
            $rules = self::rules();
            $o = DB::table('orders')->where('id', $orderId)->first(['id', 'user_id', 'amount']);
            if (! $rules['referral_enabled'] || ! $o || (float) $o->amount <= 0) {
                return;
            }
            $referrer = DB::table('profiles')->where('id', $o->user_id)->value('referred_by');
            if (! $referrer || DB::table('referral_rewards')->where('referred_id', $o->user_id)->exists()
                || DB::table('orders')->where('user_id', $o->user_id)->where('status', 'paid')->where('id', '<>', $o->id)->where('amount', '>', 0)->exists()) {
                return;
            }
            $amount = (float) $rules['referral_reward'];
            $code = 'REF'.strtoupper(Str::random(6));
            DB::transaction(function () use ($referrer, $o, $amount, $code) {
                DB::table('coupons')->insert(['id' => (string) Str::uuid(), 'code' => $code, 'description' => 'Referral reward', 'type' => 'fixed', 'value' => $amount, 'applies_to' => 'all',
                    'course_ids' => json_encode([]), 'bundle_ids' => json_encode([]), 'max_uses' => 1, 'per_user_limit' => 1, 'is_active' => 1, 'ends_at' => now()->addMonths(6)]);
                DB::table('referral_rewards')->insert(['id' => (string) Str::uuid(), 'referrer_id' => $referrer, 'referred_id' => $o->user_id, 'order_id' => $o->id, 'coupon_code' => $code, 'amount' => $amount]);
            });
            \App\Support\WhatsApp::event('referral_reward', $referrer, 'referral:'.$o->user_id.':whatsapp', ['code' => $code, 'amount' => (string) (int) $amount, 'url' => Comms::siteOrigin().'/courses']);
            $to = DB::table('profiles')->where('id', $referrer)->first(['full_name', 'email']);
            if ($to && $to->email) {
                $first = explode(' ', trim((string) $to->full_name))[0] ?: 'there';
                DB::table('message_outbox')->insertOrIgnore(['id' => (string) Str::uuid(), 'event_key' => 'referral:'.$o->user_id.':email', 'channel' => 'email', 'template_key' => 'referral_reward',
                    'user_id' => $referrer, 'recipient' => $to->email, 'subject' => 'Your friend joined — here is your reward',
                    'body' => "Hi {$first},\n\nA friend you referred just enrolled. Thank you! Here is your reward: use code {$code} at checkout to take ৳".(int) $amount." off your next course (valid for 6 months, one use).\n\n".Comms::siteOrigin().'/courses']);
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    // ---------------------------------------------------------------- points, streak, badges

    private static function stats(string $uid): array
    {
        $lessons = (int) DB::table('lesson_progress')->where('user_id', $uid)->count();
        $exams = (int) DB::table('exam_attempts')->where('user_id', $uid)->where('passed', 1)->distinct()->count('exam_id');
        $certs = (int) DB::table('certificates')->where('user_id', $uid)->where('revoked', 0)->count();
        $live = (int) DB::table('live_attendance')->where('user_id', $uid)->whereIn('status', ['present', 'late'])->count();
        $days = DB::table('lesson_progress')->where('user_id', $uid)->whereNotNull('completed_at')->selectRaw('date(convert_tz(completed_at, "+00:00", "+06:00")) d')
            ->union(DB::table('lesson_watch')->where('user_id', $uid)->selectRaw('date(convert_tz(updated_at, "+00:00", "+06:00")) d'))->pluck('d')->unique()->sort()->values();
        return ['lessons' => $lessons, 'exams' => $exams, 'certs' => $certs, 'live' => $live, 'days' => $days, 'points' => $lessons * 10 + $exams * 50 + $certs * 100 + $live * 5];
    }

    private static function streak($days): array
    {
        $set = $days->flip();
        $today = CarbonImmutable::now('Asia/Dhaka')->startOfDay();
        $cur = 0;
        $d = isset($set[$today->toDateString()]) ? $today : $today->subDay();
        while (isset($set[$d->toDateString()])) {
            $cur++;
            $d = $d->subDay();
        }
        $best = 0;
        $run = 0;
        $prev = null;
        foreach ($days as $x) {
            $dt = CarbonImmutable::parse($x);
            $run = $prev && $prev->addDay()->equalTo($dt) ? $run + 1 : 1;
            $best = max($best, $run);
            $prev = $dt;
        }
        return [$cur, $best];
    }

    public static function myRewards(Ctx $c, $d): array
    {
        $uid = $c->uid();
        $rules = self::rules();
        $out = ['referral' => null, 'gamification' => null];
        if ($rules['referral_enabled']) {
            $code = self::codeFor($uid);
            $out['referral'] = ['code' => $code, 'link' => Comms::siteOrigin().'/register?ref='.$code, 'reward' => (int) $rules['referral_reward'],
                'joined' => (int) DB::table('profiles')->where('referred_by', $uid)->count(),
                'rewards' => DB::table('referral_rewards')->where('referrer_id', $uid)->orderByDesc('created_at')->get(['coupon_code', 'amount', 'created_at'])
                    ->map(fn ($r) => ['code' => $r->coupon_code, 'amount' => (float) $r->amount, 'created_at' => $r->created_at,
                        'used' => (bool) DB::table('coupons')->where('code', $r->coupon_code)->where('used_count', '>', 0)->exists()])->all()];
        }
        if ($rules['gamification']) {
            $s = self::stats($uid);
            [$cur, $best] = self::streak($s['days']);
            $badges = [
                ['key' => 'first', 'label' => 'First lesson', 'earned' => $s['lessons'] >= 1], ['key' => 'ten', 'label' => '10 lessons', 'earned' => $s['lessons'] >= 10],
                ['key' => 'fifty', 'label' => '50 lessons', 'earned' => $s['lessons'] >= 50], ['key' => 'streak3', 'label' => '3-day streak', 'earned' => $best >= 3],
                ['key' => 'streak7', 'label' => '7-day streak', 'earned' => $best >= 7], ['key' => 'exam', 'label' => 'Passed an exam', 'earned' => $s['exams'] >= 1],
                ['key' => 'cert', 'label' => 'Certified', 'earned' => $s['certs'] >= 1], ['key' => 'live', 'label' => 'Live class regular', 'earned' => $s['live'] >= 5],
            ];
            $board = DB::table('profiles as p')->join('user_roles as ur', 'ur.user_id', '=', 'p.id')->join('roles as r', function ($j) {
                $j->on('r.id', '=', 'ur.role_id')->where('r.key', 'student');
            })->where('p.status', 'active')->get(['p.id', 'p.full_name']);
            $pts = DB::table('lesson_progress')->selectRaw('user_id, count(*)*10 pts')->groupBy('user_id')->pluck('pts', 'user_id');
            $ranked = $board->map(fn ($p) => ['id' => $p->id, 'name' => Str::limit(explode(' ', trim($p->full_name))[0] ?: 'Student', 14, ''), 'points' => (int) ($pts[$p->id] ?? 0)])
                ->filter(fn ($r) => $r['points'] > 0)->sortByDesc('points')->values();
            $out['gamification'] = ['points' => $s['points'], 'streak' => $cur, 'best_streak' => $best, 'lessons' => $s['lessons'], 'badges' => $badges,
                'leaderboard' => $ranked->take(10)->map(fn ($r) => ['name' => $r['name'], 'points' => $r['points'], 'me' => $r['id'] === $uid])->all(),
                'my_rank' => ($i = $ranked->search(fn ($r) => $r['id'] === $uid)) === false ? null : $i + 1];
        }
        return $out;
    }

    // ---------------------------------------------------------------- errors

    public static function errorLogs(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        return DB::table('error_logs')->orderBy('resolved')->orderByDesc('last_at')->limit(100)->get()->all();
    }

    public static function resolveError(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        DB::table('error_logs')->where('id', (int) ($d['id'] ?? 0))->update(['resolved' => 1]);
        return ['ok' => true];
    }
}

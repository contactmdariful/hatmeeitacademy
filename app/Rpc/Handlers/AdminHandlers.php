<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Cms;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Port of admin-dashboard, course-builder, app-settings and staff-email server functions. */
class AdminHandlers
{
    private const SEO_DEFAULTS = ['indexing_enabled' => true, 'canonical_origin' => '', 'extra_disallow' => '', 'google_verification' => '', 'bing_verification' => '', 'google_file' => '', 'share_image' => ''];
    private const PWA_DEFAULTS = ['name' => 'Hatmee IT Academy', 'short_name' => 'Hatmee', 'description' => 'Practical courses, mentors and business support.', 'theme_color' => '#F26B1D', 'background_color' => '#090909'];

    public static function routes(): array
    {
        $m = [];
        foreach (['admin-dashboard.functions' => ['getDashboardDetails'], 'course-builder.functions' => ['listBuilderCourses', 'duplicateBuilderCourse', 'setCourseHomePin'],
            'app-settings.functions' => ['getPublicAppSettings', 'saveAppSettings'], 'staff-email.functions' => ['getStaffEmailSettings', 'saveStaffEmailSettings']] as $file => $fns) {
            foreach ($fns as $fn) {
                $m['lib/'.$file.':'.$fn] = [self::class, $fn];
            }
        }
        return $m;
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    // ---------------- Dashboard ----------------

    private static function bounds(string $from, string $to): array
    {
        $s = CarbonImmutable::parse($from.' 00:00:00', '+06:00')->setTimezone('UTC');
        $e = CarbonImmutable::parse($to.' 00:00:00', '+06:00')->addDay()->setTimezone('UTC');
        return [$s->format('Y-m-d H:i:s.u'), $e->format('Y-m-d H:i:s.u')];
    }

    private static function validRange($from, $to): bool
    {
        return is_string($from) && is_string($to) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) && $from <= $to
            && (strtotime($to) - strtotime($from)) / 86400 <= 366;
    }

    private static function gatewayVerified(string $alias = 'o'): string
    {
        return "exists (select 1 from payment_attempts a where a.order_id = {$alias}.id and a.status='success' and a.verified_at is not null and a.trx_id is not null and a.trx_id <> '' and round(a.amount,2) = round({$alias}.amount,2))";
    }

    private static function stats(Ctx $c, string $start, string $end): array
    {
        $res = [];
        if ($c->can('students.view')) {
            $studentIds = DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'student')->select('ur.user_id');
            $q = DB::table('profiles as p')->whereIn('p.id', $studentIds)->whereNotIn('p.id', DB::table('user_roles as u2')->join('roles as r2', 'r2.id', '=', 'u2.role_id')->where('r2.key', '!=', 'student')->select('u2.user_id'));
            $active = "exists (select 1 from enrollments e where e.user_id = p.id and e.status='active' and (e.expires_at is null or e.expires_at > ?))";
            $reg = (clone $q)->count();
            $enr = (clone $q)->whereRaw($active, [now()])->count();
            $res['registered'] = $reg;
            $res['enrolled'] = $enr;
            $res['notEnrolled'] = $reg - $enr;
            $res['newRegistrations'] = (clone $q)->where('p.created_at', '>=', $start)->where('p.created_at', '<', $end)->count();
        }
        if ($c->can('courses.view')) {
            $res['activeCourses'] = DB::table('courses')->where('status', 'published')->count();
            $res['totalCourses'] = DB::table('courses')->count();
        }
        if ($c->can('enrollments.view')) {
            $base = DB::table('enrollments')->where('created_at', '>=', $start)->where('created_at', '<', $end);
            $res['newEnrollments'] = (clone $base)->count();
            $res['enrollmentSeries'] = (clone $base)->selectRaw("DATE_FORMAT(DATE_ADD(created_at, INTERVAL 6 HOUR), '%Y-%m-%d') d, count(*) n")->groupBy('d')->orderBy('d')->get()->map(fn ($r) => ['day' => $r->d, 'count' => (int) $r->n])->all();
        }
        if ($c->can('payments.view')) {
            $ver = self::gatewayVerified();
            $res['orders'] = DB::table('orders')->where('created_at', '>=', $start)->where('created_at', '<', $end)->count();
            $res['revenue'] = (float) DB::table('orders as o')->where('o.status', 'paid')->whereRaw($ver)->where('o.paid_at', '>=', $start)->where('o.paid_at', '<', $end)->sum('o.amount');
            $res['refunded'] = (float) DB::table('orders as o')->where('o.status', 'refunded')->whereRaw($ver)->where('o.refunded_at', '>=', $start)->where('o.refunded_at', '<', $end)->sum('o.amount');
            $pend = DB::table('orders')->where('status', 'pending')->where('created_at', '>=', $start)->where('created_at', '<', $end);
            $res['pendingPayments'] = (clone $pend)->count();
            $res['pendingAmount'] = (float) (clone $pend)->sum('amount');
            $res['revenueSeries'] = DB::table('orders as o')->where('o.status', 'paid')->whereRaw($ver)->where('o.paid_at', '>=', $start)->where('o.paid_at', '<', $end)
                ->selectRaw("DATE_FORMAT(DATE_ADD(o.paid_at, INTERVAL 6 HOUR), '%Y-%m-%d') d, sum(o.amount) n")->groupBy('d')->orderBy('d')->get()->map(fn ($r) => ['day' => $r->d, 'count' => (float) $r->n])->all();
        }
        if ($c->can('memberships.manage')) {
            $res['activeMemberships'] = DB::table('memberships')->where('status', 'active')->where('expires_at', '>', now())->count();
            $res['expiringMemberships'] = DB::table('memberships')->where('status', 'active')->where('expires_at', '>', now())->where('expires_at', '<=', now()->addDays(7))->count();
        }
        return $res;
    }

    private static function fill(array $rows, string $from, string $to): array
    {
        $map = [];
        foreach ($rows as $r) {
            $map[$r['day']] = $r['count'] + 0;
        }
        $out = [];
        for ($d = CarbonImmutable::parse($from, 'UTC'); $d->format('Y-m-d') <= $to; $d = $d->addDay()) {
            $out[] = ['day' => $d->format('Y-m-d'), 'count' => $map[$d->format('Y-m-d')] ?? 0];
        }
        return $out;
    }

    /** Extra dashboard blocks: student journey, course progress, order status, course performance, attention counts. Each block only when the admin may see its data. */
    private static function insights(Ctx $c, string $start, string $end): array
    {
        $out = [];
        if ($c->can('enrollments.view')) {
            $active = DB::table('enrollments')->where('status', 'active');
            $total = (clone $active)->count();
            $done = (clone $active)->whereNotNull('completed_at')->count();
            $started = (clone $active)->whereNull('completed_at')->whereExists(fn ($q) => $q->select(DB::raw(1))->from('lesson_progress as p')->whereColumn('p.user_id', 'enrollments.user_id')->whereColumn('p.course_id', 'enrollments.course_id'))->count();
            $out['progress'] = ['completed' => $done, 'inProgress' => $started, 'notStarted' => max(0, $total - $done - $started), 'total' => $total];
            $out['journey'] = [
                'active7' => (int) DB::table('lesson_progress')->where('completed_at', '>=', now()->subDays(7))->distinct()->count('user_id'),
                'completedStudents' => (int) DB::table('enrollments')->whereNotNull('completed_at')->distinct()->count('user_id'),
            ];
        }
        if ($c->can('payments.view')) {
            $rows = DB::table('orders')->where('created_at', '>=', $start)->where('created_at', '<', $end)->selectRaw('status, count(*) n')->groupBy('status')->get();
            $out['orderStatus'] = $rows->mapWithKeys(fn ($r) => [(string) $r->status => (int) $r->n])->all();
        }
        if ($c->can('courses.view') && $c->can('enrollments.view')) {
            $out['courses'] = DB::table('courses as co')->leftJoin('enrollments as e', function ($j) {
                $j->on('e.course_id', '=', 'co.id')->where('e.status', '=', 'active');
            })->where('co.status', 'published')->groupBy('co.id', 'co.title', 'co.price', 'co.sale_price')->orderByRaw('count(e.id) desc')->limit(6)
                ->selectRaw('co.id, co.title, co.price, co.sale_price, count(e.id) enrolled, sum(e.completed_at is not null) done')->get()
                ->map(fn ($r) => ['id' => $r->id, 'title' => $r->title, 'price' => (float) ($r->sale_price ?? $r->price), 'enrolled' => (int) $r->enrolled, 'completed' => (int) $r->done])->all();
        }
        try {
            $out['ops'] = FinanceHandlers::getOpsOverview($c);
        } catch (\Throwable $e) {
            $out['ops'] = [];
        }
        return $out;
    }

    public static function getDashboardDetails(Ctx $c, $d): array
    {
        if (! $c->can('dashboard.view')) {
            throw new RpcException('You do not have permission for this dashboard.', 403);
        }
        $from = $d['from'] ?? null;
        $to = $d['to'] ?? null;
        if (! self::validRange($from, $to)) {
            throw new RpcException('Invalid date range', 422);
        }
        $cap = ['users' => $c->can('students.view'), 'courses' => $c->can('courses.view'), 'orders' => $c->can('payments.view'), 'enrollments' => $c->can('enrollments.view'),
            'classes' => $c->can('learning.announce'), 'activity' => $c->can('audit_logs.view')];
        [$s, $e] = self::bounds($from, $to);
        $stats = self::stats($c, $s, $e);
        if (isset($stats['enrollmentSeries'])) {
            $stats['enrollmentSeries'] = self::fill($stats['enrollmentSeries'], $from, $to);
        }
        if (isset($stats['revenueSeries'])) {
            $stats['revenueSeries'] = self::fill($stats['revenueSeries'], $from, $to);
        }
        // This month to date vs the same days of last month (Dhaka days).
        $today = CarbonImmutable::now('UTC')->addHours(6);
        $prevStart = $today->startOfMonth()->subMonthNoOverflow();
        $prevTo = $prevStart->setDay(min($today->day, $prevStart->daysInMonth));
        $pick = function ($f, $t) use ($c) {
            [$a, $b] = self::bounds($f, $t);
            $v = self::stats($c, $a, $b);
            return array_intersect_key($v, array_flip(['newRegistrations', 'newEnrollments', 'orders', 'revenue']));
        };
        $users = [];
        if ($cap['users']) {
            $users = array_map(fn ($u) => array_intersect_key($u, array_flip(['id', 'full_name', 'email', 'status', 'created_at'])), StudentsHandlers::listStudents($c, ['search' => '', 'segment' => 'all', 'page' => 1, 'pageSize' => 5])['rows']);
        }
        $orders = $cap['orders'] ? DB::table('orders as o')->leftJoin('profiles as p', 'p.id', '=', 'o.user_id')->orderByDesc('o.created_at')->limit(5)
            ->get(['o.id', 'o.order_number', 'o.item_title', 'o.amount', 'o.status', 'o.created_at', 'p.full_name'])
            ->map(fn ($o) => Shape::row('orders', $o, ['id', 'order_number', 'item_title', 'amount', 'status', 'created_at']) + ['student' => $o->full_name !== null ? ['full_name' => $o->full_name] : null])->all() : [];
        $classes = $cap['classes'] ? DB::table('live_sessions as l')->leftJoin('courses as co', 'co.id', '=', 'l.course_id')->where('l.starts_at', '>=', now())->orderBy('l.starts_at')->limit(3)
            ->get(['l.id', 'l.title', 'l.starts_at', 'l.duration_minutes', 'l.join_url', 'co.title as ct'])
            ->map(fn ($l) => Shape::row('live_sessions', $l, ['id', 'title', 'starts_at', 'duration_minutes', 'join_url']) + ['course' => $l->ct !== null ? ['title' => $l->ct] : null])->all() : [];
        $activity = $cap['activity'] ? Shape::rows('audit_logs', DB::table('audit_logs')->orderByDesc('created_at')->orderByDesc('id')->limit(5)->get(['id', 'action', 'entity_type', 'created_at'])) : [];
        return ['capabilities' => $cap, 'insights' => (object) self::insights($c, $s, $e), 'from' => $from, 'to' => $to, 'stats' => (object) $stats,
            'month' => ['cur' => (object) $pick($today->format('Y-m-01'), $today->format('Y-m-d')), 'prev' => (object) $pick($prevStart->format('Y-m-d'), $prevTo->format('Y-m-d'))],
            'users' => $users, 'orders' => $orders, 'classes' => $classes, 'activity' => $activity];
    }

    // ---------------- Course builder ----------------

    public static function listBuilderCourses(Ctx $c, $d): array
    {
        if (! $c->can('courses.update')) {
            throw new RpcException('Course editing permission required.', 403);
        }
        $page = max(1, (int) ($d['page'] ?? 1));
        $q = DB::table('courses');
        $term = trim(preg_replace('/[%_,()\\\\]/', ' ', mb_substr((string) ($d['search'] ?? ''), 0, 100)));
        if ($term !== '') {
            $q->where('title', 'like', '%'.$term.'%');
        }
        foreach (['status' => 'status', 'delivery' => 'delivery', 'category' => 'category_id'] as $k => $col) {
            $v = (string) ($d[$k] ?? 'all');
            if ($v !== 'all' && $v !== '') {
                $q->where($col, $v);
            }
        }
        $count = (clone $q)->count();
        $rows = $q->orderByDesc('created_at')->orderBy('id')->offset(($page - 1) * 20)->limit(20)->get();
        $ments = [];
        foreach (DB::table('course_mentors')->whereIn('course_id', $rows->pluck('id'))->get(['course_id', 'mentor_id']) as $m) {
            $ments[$m->course_id][] = $m->mentor_id;
        }
        $ids = $rows->pluck('id');
        $enr = DB::table('enrollments')->whereIn('course_id', $ids)->where('status', 'active')
            ->groupBy('course_id')->selectRaw('course_id, count(*) as n, sum(completed_at is not null) as done')->get()->keyBy('course_id');
        $less = DB::table('lessons')->whereIn('course_id', $ids)->groupBy('course_id')->selectRaw('course_id, count(*) as n')->pluck('n', 'course_id');
        return ['rows' => $rows->map(fn ($r) => Shape::row('courses', $r) + ['mentor_ids' => $ments[$r->id] ?? [], 'stats' => (object) ['enrolled' => (int) ($enr[$r->id]->n ?? 0), 'completed' => (int) ($enr[$r->id]->done ?? 0), 'lessons' => (int) ($less[$r->id] ?? 0)]])->all(), 'count' => $count];
    }

    public static function duplicateBuilderCourse(Ctx $c, $d)
    {
        if (! $c->can('courses.update') || ! $c->can('courses.view')) {
            throw new RpcException('Could not duplicate the course.', 403);
        }
        $id = self::uuid($d['id'] ?? null);
        $new = (string) Str::uuid();
        DB::transaction(function () use ($id, $new) {
            $src = DB::table('courses')->where('id', $id)->lockForUpdate()->first();
            if (! $src) {
                throw new RpcException('Course not found', 404);
            }
            $row = (array) $src;
            $row['id'] = $new;
            $row['title'] = mb_substr($src->title, 0, 185).' (copy)';
            $row['slug'] = mb_substr($src->slug, 0, 100).'-copy-'.substr(str_replace('-', '', (string) Str::uuid()), 0, 8);
            $row['status'] = 'draft';
            $row['published_at'] = null;
            $row['scheduled_at'] = null;
            $row['is_featured'] = 0;
            unset($row['created_at'], $row['updated_at']);
            DB::table('courses')->insert($row);
            foreach (DB::table('course_mentors')->where('course_id', $id)->pluck('mentor_id') as $m) {
                DB::table('course_mentors')->insert(['course_id' => $new, 'mentor_id' => $m]);
            }
            $copyLesson = function ($l, $sectionId) use ($new) {
                $old = $l->id;
                $nl = (array) $l;
                $nl['id'] = (string) Str::uuid();
                $nl['course_id'] = $new;
                $nl['section_id'] = $sectionId;
                unset($nl['created_at'], $nl['updated_at']);
                DB::table('lessons')->insert($nl);
                foreach (DB::table('quiz_questions')->where('lesson_id', $old)->get() as $q) {
                    $nq = (array) $q;
                    $nq['id'] = (string) Str::uuid();
                    $nq['lesson_id'] = $nl['id'];
                    unset($nq['created_at'], $nq['updated_at']);
                    DB::table('quiz_questions')->insert($nq);
                }
            };
            foreach (DB::table('course_sections')->where('course_id', $id)->get() as $s) {
                $ns = (string) Str::uuid();
                DB::table('course_sections')->insert(['id' => $ns, 'course_id' => $new, 'title' => $s->title, 'sort_order' => $s->sort_order]);
                foreach (DB::table('lessons')->where('section_id', $s->id)->where('course_id', $id)->get() as $l) {
                    $copyLesson($l, $ns);
                }
            }
            foreach (DB::table('lessons')->where('course_id', $id)->whereNull('section_id')->get() as $l) {
                $copyLesson($l, null);
            }
            Cms::auditRow(null, 'insert', 'courses', $new);
            Cms::bumpRevision();
        });
        return Shape::row('courses', DB::table('courses')->where('id', $new)->first());
    }

    public static function setCourseHomePin(Ctx $c, $d)
    {
        if (! $c->can('courses.update') || ! $c->can('courses.publish')) {
            throw new RpcException('Could not update the homepage pin. Course editing and publication permissions are required.', 403);
        }
        $id = self::uuid($d['id'] ?? null);
        $pos = $d['position'] ?? null;
        if (! is_bool($d['pinned'] ?? null) || ! is_int($pos) || $pos < 1 || $pos > 100000) {
            throw new RpcException('Enter a positive whole-number position', 422);
        }
        $pinned = $d['pinned'];
        DB::transaction(function () use ($id, $pinned, $pos) {
            if (! DB::table('courses')->where('id', $id)->lockForUpdate()->exists()) {
                throw new RpcException('Course not found', 404);
            }
            $ranked = DB::table('courses')->where('is_featured', 1)->where('id', '<>', $id)->orderBy('home_order')->orderByRaw('published_at is null, published_at desc')->orderBy('id')->pluck('id');
            foreach ($ranked as $i => $cid) {
                $p = $i + 1;
                DB::table('courses')->where('id', $cid)->update(['home_order' => ($pinned && $p >= $pos) ? $p + 1 : $p]);
            }
            DB::table('courses')->where('id', $id)->update(['is_featured' => $pinned ? 1 : 0, 'home_order' => $pos]);
            Cms::bumpRevision();
        });
        return Shape::row('courses', DB::table('courses')->where('id', $id)->first());
    }

    // ---------------- App settings (SEO / PWA) ----------------

    public static function getPublicAppSettings(): array
    {
        $by = [];
        foreach (DB::table('app_settings')->get(['section', 'config']) as $r) {
            $by[$r->section] = json_decode($r->config, true) ?: [];
        }
        return ['seo' => array_merge(self::SEO_DEFAULTS, $by['seo'] ?? []), 'pwa' => array_merge(self::PWA_DEFAULTS, $by['pwa'] ?? [])];
    }

    private static function str($v, int $max, int $min = 0): string
    {
        if (! is_string($v)) {
            throw new RpcException('Invalid settings', 422);
        }
        $v = trim($v);
        if (mb_strlen($v) < $min || mb_strlen($v) > $max) {
            throw new RpcException('Check the length of the settings fields.', 422);
        }
        return $v;
    }

    public static function saveAppSettings(Ctx $c, $d)
    {
        $section = $d['section'] ?? '';
        $cfg = $d['config'] ?? null;
        if (! in_array($section, ['seo', 'pwa'], true) || ! is_array($cfg)) {
            throw new RpcException('Invalid settings', 422);
        }
        // Laravel turns empty form fields into null before they get here; an empty field is valid.
        $cfg = array_map(fn ($v) => $v ?? '', $cfg);
        if (! $c->can($section === 'seo' ? 'seo.manage' : 'settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        if ($section === 'seo') {
            $origin = self::str($cfg['canonical_origin'] ?? null, 200);
            if ($origin !== '' && ! preg_match('#^https://[a-z0-9.-]+$#i', $origin)) {
                throw new RpcException('Use a full address like https://hatmeeitacademy.com (no trailing slash)', 422);
            }
            $extra = $cfg['extra_disallow'] ?? null;
            if (! is_string($extra) || mb_strlen($extra) > 2000) {
                throw new RpcException('Invalid disallow list', 422);
            }
            foreach (explode("\n", $extra) as $l) {
                if (trim($l) !== '' && ! str_starts_with(trim($l), '/')) {
                    throw new RpcException('Each line must start with /', 422);
                }
            }
            $out = ['indexing_enabled' => (bool) ($cfg['indexing_enabled'] ?? false), 'canonical_origin' => $origin, 'extra_disallow' => $extra];
            foreach (['google_verification', 'bing_verification'] as $k) {
                $v = self::str($cfg[$k] ?? null, 500);
                // People usually paste the whole <meta ...> tag Google gives them; keep just the code.
                if (preg_match('/content\s*=\s*["\']([^"\']*)["\']/i', $v, $m)) {
                    $v = trim($m[1]);
                }
                $v = self::str($v, 120);
                if (! preg_match('/^[A-Za-z0-9_\-=.]*$/', $v)) {
                    throw new RpcException('Paste only the code inside content="…"', 422);
                }
                $out[$k] = $v;
            }
            $file = strtolower(self::str($cfg['google_file'] ?? '', 120));
            if ($file !== '' && ! preg_match('/^google[a-z0-9]+\.html$/', $file)) {
                throw new RpcException('The Google file name looks like google1234abcd.html', 422);
            }
            $share = self::str($cfg['share_image'] ?? '', 500);
            if ($share !== '' && ! preg_match('#^(https://\S+|/media/uploads/[\w.-]+)$#', $share)) {
                throw new RpcException('Use an uploaded image or an https:// link for the share image', 422);
            }
            $out += ['google_file' => $file, 'share_image' => $share];
        } else {
            $out = ['name' => self::str($cfg['name'] ?? null, 60, 2), 'short_name' => self::str($cfg['short_name'] ?? null, 20, 1), 'description' => self::str($cfg['description'] ?? null, 200)];
            foreach (['theme_color', 'background_color'] as $k) {
                $v = self::str($cfg[$k] ?? null, 20);
                if (! preg_match('/^#[0-9A-Fa-f]{6}$/', $v)) {
                    throw new RpcException('Use a colour like #F26B1D', 422);
                }
                $out[$k] = $v;
            }
        }
        DB::table('app_settings')->updateOrInsert(['section' => $section], ['config' => json_encode($out, JSON_UNESCAPED_UNICODE), 'updated_by' => $c->uid()]);
        Cms::auditRow($c->uid(), 'update', 'app_settings', null);
        return ['section' => $section, 'config' => $out];
    }

    // ---------------- Staff enrollment email ----------------

    private const STAFF_KEY = 'staff_enrollment';
    private const STAFF_DEFAULTS = ['enabled' => false, 'recipients' => [], 'subject' => 'New enrollment — {{item}}',
        'message' => "A student has enrolled.\n\nStudent: {{student_name}}\nEmail: {{student_email}}\nCourse: {{item}}\nEnrollment type: {{source}}\n\nView enrollments: {{url}}\n\n— Hatmee IT Academy"];
    private const STAFF_WA_MESSAGE = "🎉 নতুন enrollment!\n\nস্টুডেন্ট: {{student_name}}\nফোন: {{student_phone}}\nকোর্স: {{item}}\nধরন: {{source}}\n\n{{url}}";
    private const STAFF_SMS_MESSAGE = 'Hatmee: new enrollment - {{student_name}} ({{student_phone}}) - {{item}}';

    private static function staffConfig(?object $row): array
    {
        $body = $row ? json_decode($row->body, true) : [];
        if ($row && ! is_array($body)) {
            throw new RpcException('Invalid staff email settings.');
        }
        $chan = fn (string $k, string $msg) => ['enabled' => (bool) ($body[$k]['enabled'] ?? false), 'numbers' => array_values($body[$k]['numbers'] ?? []), 'message' => (string) (($body[$k]['message'] ?? '') ?: $msg)];
        $base = $row ? ['enabled' => (bool) $row->is_active, 'recipients' => array_values($body['recipients'] ?? []), 'subject' => $row->subject, 'message' => (string) ($body['message'] ?? '')] : self::STAFF_DEFAULTS;
        return $base + [
            'whatsapp' => $chan('whatsapp', self::STAFF_WA_MESSAGE),
            'sms' => $chan('sms', self::STAFF_SMS_MESSAGE),
            'ready' => ['email' => \App\Rpc\Comms::emailConfigured(), 'sms' => \App\Rpc\Comms::smsConfigured(), 'whatsapp' => \App\Support\WhatsApp::config()['enabled']],
        ];
    }

    public static function getStaffEmailSettings(Ctx $c): array
    {
        if (! $c->can('settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        return self::staffConfig(DB::table('message_templates')->where('key', self::STAFF_KEY)->where('channel', 'email')->first(['subject', 'body', 'is_active']));
    }

    /** Valid Bangladeshi mobile numbers only, normalised to 8801XXXXXXXXX, no duplicates. */
    private static function staffNumbers($list, string $label): array
    {
        $out = [];
        foreach ((array) $list as $n) {
            $p = \App\Rpc\Comms::normalizePhone((string) $n);
            if (! $p) {
                throw new RpcException("{$label}: ‘".mb_substr((string) $n, 0, 20)."’ সঠিক মোবাইল নাম্বার নয় (যেমন 01XXXXXXXXX)।", 422);
            }
            $out[$p] = $p;
        }
        if (count($out) > 10) {
            throw new RpcException("{$label}: সর্বোচ্চ ১০টি নাম্বার দেওয়া যায়।", 422);
        }
        return array_values($out);
    }

    public static function saveStaffEmailSettings(Ctx $c, $d): array
    {
        if (! $c->can('settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $recipients = [];
        foreach (($d['recipients'] ?? []) as $r) {
            $r = strtolower(trim((string) $r));
            if (! filter_var($r, FILTER_VALIDATE_EMAIL) || strlen($r) > 255) {
                throw new RpcException('Enter valid recipient email addresses.', 422);
            }
            $recipients[$r] = $r;
        }
        $recipients = array_values($recipients);
        $subject = trim((string) ($d['subject'] ?? ''));
        $message = trim((string) ($d['message'] ?? ''));
        $enabled = (bool) ($d['enabled'] ?? false);
        if ($subject === '' || mb_strlen($subject) > 300 || $message === '' || mb_strlen($message) > 20000) {
            throw new RpcException('Add a subject and a message.', 422);
        }
        if ($enabled && ! $recipients) {
            throw new RpcException('Add at least one recipient before enabling alerts.', 422);
        }
        $extra = [];
        foreach (['whatsapp' => ['WhatsApp', self::STAFF_WA_MESSAGE, 4000], 'sms' => ['SMS', self::STAFF_SMS_MESSAGE, 1000]] as $k => [$label, $default, $max]) {
            $on = (bool) ($d[$k]['enabled'] ?? false);
            $msg = trim((string) ($d[$k]['message'] ?? '')) ?: $default;
            $nums = self::staffNumbers($d[$k]['numbers'] ?? [], $label);
            if ($on && ! $nums) {
                throw new RpcException("{$label} চালু করার আগে অন্তত একটি নাম্বার দিন।", 422);
            }
            if (mb_strlen($msg) > $max) {
                throw new RpcException("{$label} মেসেজ অনেক বড় (সর্বোচ্চ {$max} অক্ষর)।", 422);
            }
            $extra[$k] = ['enabled' => $on, 'numbers' => $nums, 'message' => $msg];
        }
        DB::table('message_templates')->updateOrInsert(['key' => self::STAFF_KEY, 'channel' => 'email'],
            ['name' => 'Staff enrollment alert', 'subject' => $subject, 'body' => json_encode(['recipients' => $recipients, 'message' => $message] + $extra, JSON_UNESCAPED_UNICODE), 'is_active' => $enabled ? 1 : 0]);
        LmsHandlers::audit($c->uid(), 'notification.staff_settings', 'message_template', self::STAFF_KEY, ['email' => $enabled, 'whatsapp' => $extra['whatsapp']['enabled'], 'sms' => $extra['sms']['enabled'],
            'recipient_count' => count($recipients), 'whatsapp_numbers' => count($extra['whatsapp']['numbers']), 'sms_numbers' => count($extra['sms']['numbers'])]);
        return self::staffConfig(DB::table('message_templates')->where('key', self::STAFF_KEY)->where('channel', 'email')->first(['subject', 'body', 'is_active']));
    }
}

<?php

namespace App\Rpc\Handlers;

use App\Models\User;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** Port of lib/students.functions.ts (admin student management). */
class StudentsHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['listStudents', 'getStudent', 'createStudent', 'updateStudent', 'setStudentStatus', 'setStudentPassword', 'setStudentEmail', 'deleteStudent'] as $fn) {
            $m['lib/students.functions:'.$fn] = [self::class, $fn];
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

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    /** '' => null; otherwise the 01XXXXXXXXX form stored in profiles. */
    private static function phone(?string $in, bool $required = false): ?string
    {
        $in = trim((string) $in);
        if ($in === '') {
            return null;
        }
        $p = AuthHandlers::normalizePhone($in);
        if (! $p) {
            throw new RpcException('Enter a valid Bangladesh mobile number.', 422);
        }
        return $p;
    }

    private static function studentOnly(string $id, string $self, string $msg): void
    {
        if ($id === $self) {
            throw new RpcException('You cannot change your own account here.');
        }
        if (! (new Ctx($id))->isStudentOnly()) {
            throw new RpcException($msg);
        }
    }

    private static function reason($v): string
    {
        $r = trim((string) $v);
        if (mb_strlen($r) < 3 || mb_strlen($r) > 500) {
            throw new RpcException('Enter a reason (3–500 characters).', 422);
        }
        return $r;
    }

    public static function listStudents(Ctx $c, $d): array
    {
        self::need($c, 'students.view');
        $segment = $d['segment'] ?? 'all';
        $size = (int) ($d['pageSize'] ?? 20);
        $page = (int) ($d['page'] ?? 1);
        if (! in_array($segment, ['all', 'enrolled', 'not_enrolled', 'suspended'], true) || $size < 5 || $size > 100 || $page < 1 || $page > 10000 || mb_strlen((string) ($d['search'] ?? '')) > 100) {
            throw new RpcException('Invalid request', 422);
        }
        $active = fn ($q) => $q->select(DB::raw('count(*)'))->from('enrollments as e')->whereColumn('e.user_id', 'p.id')->where('e.status', 'active')
            ->where(fn ($w) => $w->whereNull('e.expires_at')->orWhere('e.expires_at', '>', now()));
        $q = DB::table('profiles as p')->whereIn('p.id', DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'student')->select('ur.user_id'))
            ->whereNotIn('p.id', DB::table('user_roles as ur2')->join('roles as r2', 'r2.id', '=', 'ur2.role_id')->where('r2.key', '!=', 'student')->select('ur2.user_id'));
        $s = trim((string) ($d['search'] ?? ''));
        if ($s !== '') {
            $like = '%'.addcslashes($s, '%_\\').'%';
            $q->where(fn ($w) => $w->where('p.full_name', 'like', $like)->orWhere('p.email', 'like', $like)->orWhere('p.phone', 'like', $like));
        }
        if ($segment === 'suspended') {
            $q->where('p.status', '<>', 'active');
        }
        $outer = DB::query()->fromSub($q->select('p.id', 'p.full_name', 'p.email', 'p.phone', 'p.status', 'p.created_at')->selectSub($active, 'ac'), 't');
        if ($segment === 'enrolled') {
            $outer->where('ac', '>', 0);
        } elseif ($segment === 'not_enrolled') {
            $outer->where('ac', 0);
        }
        $total = (clone $outer)->count();
        $rows = $outer->orderByDesc('created_at')->offset(($page - 1) * $size)->limit($size)->get()->map(fn ($r) => Shape::row('profiles', $r, ['id', 'full_name', 'email', 'phone', 'status', 'created_at'])
            + ['active_courses' => (int) $r->ac, 'enrolled' => $r->ac > 0, 'total_count' => $total])->all();
        return ['rows' => $rows, 'total' => $total];
    }

    public static function getStudent(Ctx $c, $d): array
    {
        self::need($c, 'students.view');
        $id = self::uuid($d['id'] ?? null);
        $profile = DB::table('profiles')->where('id', $id)->first(['id', 'full_name', 'email', 'phone', 'status', 'created_at']);
        if (! $profile || ! (new Ctx($id))->isStudentOnly()) {
            throw new RpcException('Student not found.', 404);
        }
        $enr = DB::table('enrollments as e')->leftJoin('courses as co', 'co.id', '=', 'e.course_id')->where('e.user_id', $id)->orderByDesc('e.created_at')
            ->get(['e.id', 'e.status', 'e.source', 'e.note', 'e.expires_at', 'e.completed_at', 'e.created_at', 'e.granted_by', 'co.id as cid', 'co.title as ct', 'co.slug as cs']);
        $orders = $c->can('payments.view') ? Shape::rows('orders', DB::table('orders')->where('user_id', $id)->orderByDesc('created_at')->limit(50)->get(['id', 'order_number', 'item_title', 'amount', 'status', 'created_at', 'paid_at'])) : null;
        $certs = Shape::rows('certificates', DB::table('certificates')->where('user_id', $id)->get(['code', 'course_title', 'issued_at', 'revoked']));
        $done = DB::table('lesson_progress')->where('user_id', $id)->selectRaw('course_id, count(*) n')->groupBy('course_id')->pluck('n', 'course_id');
        $audit = null;
        if ($c->can('audit_logs.view')) {
            $audit = DB::table('audit_logs')->where(fn ($w) => $w->where('entity_id', $id)->orWhere(DB::raw("JSON_UNQUOTE(JSON_EXTRACT(details, '$.user_id'))"), $id))
                ->orderByDesc('created_at')->limit(30)->get(['id', 'action', 'details', 'created_at', 'actor_id'])->all();
        }
        $actorIds = collect($enr->pluck('granted_by'))->merge($audit ? collect($audit)->pluck('actor_id') : [])->filter()->unique()->values();
        $actors = $actorIds->isEmpty() ? collect() : DB::table('profiles')->whereIn('id', $actorIds)->get(['id', 'full_name', 'email'])->keyBy('id');
        $name = fn ($aid) => ($a = $actors[$aid] ?? null) ? ($a->full_name ?: $a->email) : null;
        return [
            'profile' => Shape::row('profiles', $profile),
            'enrollments' => $enr->map(fn ($e) => Shape::row('enrollments', $e, ['id', 'status', 'source', 'note', 'expires_at', 'completed_at', 'created_at', 'granted_by'])
                + ['course' => $e->cid ? ['id' => $e->cid, 'title' => $e->ct, 'slug' => $e->cs] : null, 'lessonsDone' => (int) ($done[$e->cid] ?? 0), 'grantedBy' => $name($e->granted_by)])->all(),
            'orders' => $orders,
            'certificates' => $certs,
            'audit' => $audit ? collect(Shape::rows('audit_logs', $audit))->map(fn ($a) => $a + ['actor' => $name($a['actor_id'])])->all() : null,
            'canManage' => $c->can('students.manage'),
            'canGrant' => $c->can('enrollments.manage'),
        ];
    }

    public static function createStudent(Ctx $c, $d): array
    {
        self::need($c, 'students.manage');
        $name = trim((string) ($d['fullName'] ?? ''));
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        $pw = (string) ($d['password'] ?? '');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100 || ! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255 || mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Check the name, email and password (8+ characters).', 422);
        }
        $phone = self::phone($d['phone'] ?? '');
        if ($phone && DB::table('profiles')->where('phone', $phone)->exists()) {
            throw new RpcException('That mobile number is already registered.');
        }
        if (User::where('email', $email)->exists()) {
            throw new RpcException('That email is already registered.');
        }
        $id = (string) Str::uuid();
        DB::transaction(function () use ($id, $name, $email, $phone, $pw, $c) {
            DB::table('users')->insert(['id' => $id, 'email' => $email, 'phone' => null, 'password' => Hash::make($pw), 'email_verified_at' => now(),
                'raw_user_meta_data' => json_encode(['full_name' => $name, 'phone' => $phone ?? '']), 'raw_app_meta_data' => json_encode(['provider' => 'email', 'providers' => ['email']]),
                'created_at' => now(), 'updated_at' => now()]);
            DB::table('profiles')->insert(['id' => $id, 'full_name' => $name, 'email' => $email, 'phone' => $phone]);
            DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => DB::table('roles')->where('key', 'student')->value('id')]);
            LmsHandlers::audit($c->uid(), 'student.create', 'profile', $id, ['user_id' => $id, 'email' => $email]);
        });
        return ['id' => $id];
    }

    public static function updateStudent(Ctx $c, $d)
    {
        self::need($c, 'students.manage');
        $id = self::uuid($d['id'] ?? null);
        $name = trim((string) ($d['fullName'] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
            throw new RpcException('Enter the full name', 422);
        }
        if (! (new Ctx($id))->isStudentOnly()) {
            throw new RpcException('Only student accounts can be edited here.');
        }
        $phone = self::phone($d['phone'] ?? '');
        if ($phone && DB::table('profiles')->where('phone', $phone)->where('id', '<>', $id)->exists()) {
            throw new RpcException('That mobile number belongs to another account.');
        }
        DB::table('profiles')->where('id', $id)->update(['full_name' => $name, 'phone' => $phone]);
        LmsHandlers::audit($c->uid(), 'student.update', 'profile', $id, ['user_id' => $id]);
        return Shape::row('profiles', DB::table('profiles')->where('id', $id)->first(), ['id', 'full_name', 'phone']);
    }

    public static function setStudentStatus(Ctx $c, $d)
    {
        self::need($c, 'students.manage');
        $id = self::uuid($d['id'] ?? null);
        $status = $d['status'] ?? '';
        if (! in_array($status, ['active', 'suspended'], true)) {
            throw new RpcException('Invalid status', 422);
        }
        $reason = self::reason($d['reason'] ?? '');
        if ($id === $c->uid()) {
            throw new RpcException('You cannot change your own account status.');
        }
        if (! (new Ctx($id))->isStudentOnly()) {
            throw new RpcException('Only student accounts can be suspended here.');
        }
        DB::transaction(function () use ($id, $status) {
            DB::table('users')->where('id', $id)->update(['banned_until' => $status === 'suspended' ? now()->addYears(100) : null]);
            DB::table('profiles')->where('id', $id)->update(['status' => $status]);
            if ($status === 'suspended') {
                DB::table('sessions')->where('user_id', $id)->delete();
            }
        });
        LmsHandlers::audit($c->uid(), $status === 'suspended' ? 'student.suspend' : 'student.reactivate', 'profile', $id, ['user_id' => $id, 'reason' => $reason]);
        return Shape::row('profiles', DB::table('profiles')->where('id', $id)->first(), ['id', 'status']);
    }

    public static function setStudentPassword(Ctx $c, $d): array
    {
        self::need($c, 'students.manage');
        $id = self::uuid($d['id'] ?? null);
        $pw = (string) ($d['password'] ?? '');
        if (mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Password must be at least 8 characters.', 422);
        }
        self::studentOnly($id, $c->uid(), 'Only student accounts can be changed here.');
        DB::table('users')->where('id', $id)->update(['password' => Hash::make($pw), 'alt_password' => null]);
        DB::table('sessions')->where('user_id', $id)->delete();
        LmsHandlers::audit($c->uid(), 'student.password_reset', 'profile', $id, ['user_id' => $id]);
        return ['ok' => true];
    }

    public static function setStudentEmail(Ctx $c, $d)
    {
        self::need($c, 'students.manage');
        $id = self::uuid($d['id'] ?? null);
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) {
            throw new RpcException('Enter a valid email', 422);
        }
        self::studentOnly($id, $c->uid(), 'Only student accounts can be changed here.');
        if (DB::table('profiles')->where('email', $email)->where('id', '<>', $id)->exists() || DB::table('users')->where('email', $email)->where('id', '<>', $id)->exists()) {
            throw new RpcException('That email belongs to another account.');
        }
        DB::transaction(function () use ($id, $email) {
            DB::table('users')->where('id', $id)->update(['email' => $email, 'email_verified_at' => now()]);
            DB::table('profiles')->where('id', $id)->update(['email' => $email]);
        });
        LmsHandlers::audit($c->uid(), 'student.email_change', 'profile', $id, ['user_id' => $id, 'email' => $email]);
        return Shape::row('profiles', DB::table('profiles')->where('id', $id)->first(), ['id', 'email']);
    }

    public static function deleteStudent(Ctx $c, $d): array
    {
        self::need($c, 'students.manage');
        $id = self::uuid($d['id'] ?? null);
        $reason = self::reason($d['reason'] ?? '');
        self::studentOnly($id, $c->uid(), 'Only student accounts can be changed here.');
        $p = DB::table('profiles')->where('id', $id)->first(['email', 'full_name']);
        $blocked = DB::table('orders as o')->where('o.user_id', $id)->where(fn ($w) => $w->whereNotNull('o.paid_at')->orWhereNotNull('o.refunded_at')->orWhereIn('o.status', ['paid', 'refunded', 'refund_pending'])
            ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('mentor_earnings as e')->whereColumn('e.order_id', 'o.id'))
            ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('finance_adjustments as f')->whereColumn('f.order_id', 'o.id'))
            ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('payment_attempts as a')->whereColumn('a.order_id', 'o.id')->whereNotNull('a.verified_at')))->exists()
            || DB::table('certificates')->where('user_id', $id)->exists();
        if ($blocked) {
            throw new RpcException('This student has paid orders or certificates. Suspend the account instead to keep financial records.');
        }
        try {
            DB::transaction(function () use ($id) {
                DB::table('orders')->where('user_id', $id)->delete();
                DB::table('sessions')->where('user_id', $id)->delete();
                DB::table('users')->where('id', $id)->delete();
            });
        } catch (\Throwable $e) {
            throw new RpcException('Could not delete this student.');
        }
        LmsHandlers::audit($c->uid(), 'student.delete', 'profile', $id, ['user_id' => $id, 'email' => $p->email ?? null, 'name' => $p->full_name ?? null, 'reason' => $reason]);
        return ['ok' => true];
    }
}

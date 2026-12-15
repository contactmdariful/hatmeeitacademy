<?php

namespace App\Rpc;

use Illuminate\Support\Facades\DB;

/** Per-request context handed to every RPC handler (the Laravel replacement for requireSupabaseAuth's context). */
class Ctx
{
    private ?array $roles = null;
    private ?array $perms = null;

    public function __construct(public ?string $userId, public array $meta = [])
    {
    }

    public function uid(): string
    {
        if (! $this->userId) {
            throw new RpcException('Unauthorized', 401);
        }
        return $this->userId;
    }

    public function roles(): array
    {
        return $this->roles ??= $this->userId
            ? DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('ur.user_id', $this->userId)->pluck('r.key')->all()
            : [];
    }

    public function activeProfile(): bool
    {
        return $this->userId && DB::table('profiles')->where('id', $this->userId)->where('status', 'active')->exists();
    }

    /** Port of public.has_permission(auth.uid(), key). */
    public function can(string $key): bool
    {
        return in_array($key, $this->permissions(), true);
    }

    public function permissions(): array
    {
        if ($this->perms !== null) {
            return $this->perms;
        }
        if (! $this->userId || ! $this->activeProfile()) {
            return $this->perms = [];
        }
        $roles = $this->roles();
        if (in_array('super_admin', $roles, true)) {
            return $this->perms = DB::table('permissions')->pluck('key')->all();
        }
        $mentorOnly = ['learning.announce', 'learning.grade', 'mentor.dashboard', 'mentor.earnings.view', 'mentor.curriculum.manage', 'mentor.students.view', 'mentor.profile.update'];
        $rows = DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->join('role_permissions as rp', 'rp.role_id', '=', 'r.id')
            ->where('ur.user_id', $this->userId)->where('r.key', '<>', 'student')->get(['r.key as role', 'rp.permission_key as perm']);
        $out = [];
        foreach ($rows as $r) {
            if ($r->role === 'mentor' && ! in_array($r->perm, $mentorOnly, true)) {
                continue;
            }
            $out[$r->perm] = true;
        }
        return $this->perms = array_keys($out);
    }

    public function isStudentOnly(): bool
    {
        $r = $this->roles();
        return in_array('student', $r, true) && count(array_diff($r, ['student'])) === 0;
    }

    /** Port of is_enrolled(auth.uid(), course): active student with a live enrollment. */
    public function isEnrolled(string $courseId): bool
    {
        return $this->userId && $this->activeProfile() && $this->isStudentOnly()
            && DB::table('enrollments')->where('user_id', $this->userId)->where('course_id', $courseId)->where('status', 'active')
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->exists();
    }

    /** Port of can_teach(): staff, or the mentor assigned to the course, holding the permission. */
    public function canTeach(string $courseId, string $permission): bool
    {
        if (! $this->can($permission)) {
            return false;
        }
        $type = $this->accessType();
        if (in_array($type, ['staff', 'super_admin'], true)) {
            return true;
        }
        return $type === 'mentor' && DB::table('course_mentors as cm')->join('mentors as m', 'm.id', '=', 'cm.mentor_id')
            ->where('cm.course_id', $courseId)->where('m.user_id', $this->userId)->exists();
    }

    /** Course ids this account may act on with $permission: null = every course (staff), [] = none. */
    public function teachScope(string $permission): ?array
    {
        if (! $this->can($permission)) {
            return [];
        }
        $type = $this->accessType();
        if (in_array($type, ['staff', 'super_admin'], true)) {
            return null;
        }
        return $type === 'mentor'
            ? DB::table('course_mentors as cm')->join('mentors as m', 'm.id', '=', 'cm.mentor_id')->where('m.user_id', $this->userId)->pluck('cm.course_id')->all()
            : [];
    }

    public function requireTeach(string $courseId, string $permission): void
    {
        if (! $this->canTeach($courseId, $permission)) {
            throw new RpcException('You do not have permission for this course.', 403);
        }
    }

    public function requireStudent(): void
    {
        if ($this->accessType() !== 'student') {
            throw new RpcException('Only Student accounts can use this learning action.', 403);
        }
    }

    public function requirePermission(string $key): void
    {
        if (! $this->can($key)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    /** Port of account_access_type(): super_admin | staff | mentor | student | none. */
    public function accessType(): string
    {
        return self::typeFromRoles($this->roles());
    }

    public static function typeFromRoles(array $roles): string
    {
        $kinds = [];
        foreach ($roles as $r) {
            $kinds[in_array($r, ['super_admin', 'mentor', 'student'], true) ? $r : 'staff'] = true;
        }
        return count($kinds) === 1 ? array_key_first($kinds) : 'none';
    }
}

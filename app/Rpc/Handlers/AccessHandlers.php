<?php

namespace App\Rpc\Handlers;

use App\Models\User;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AccessHandlers
{
    public static function routes(): array
    {
        $p = 'lib/access.functions:';
        return [
            $p.'getMyAccess' => [self::class, 'getMyAccess'],
            $p.'updateMyProfile' => [self::class, 'updateMyProfile'],
            $p.'listMentorAccounts' => [self::class, 'listMentorAccounts'],
            $p.'linkMentorAccount' => [self::class, 'linkMentorAccount'],
            $p.'getRoleMatrix' => [self::class, 'getRoleMatrix'],
            $p.'listUsersWithRoles' => [self::class, 'listUsersWithRoles'],
            $p.'setUserRole' => [self::class, 'setUserRole'],
            $p.'listAuditLogs' => [self::class, 'listAuditLogs'],
            'lib/account.functions:getAccountStatus' => [self::class, 'getAccountStatus'],
            'lib/account.functions:changeMyPassword' => [self::class, 'changeMyPassword'],
        ];
    }

    public static function getMyAccess(Ctx $c): array
    {
        $profile = DB::table('profiles')->where('id', $c->uid())->first(['id', 'full_name', 'email', 'phone', 'avatar_url', 'status']);
        if (! $profile || $profile->status !== 'active') {
            throw new RpcException('This account is unavailable.', 403);
        }
        return ['profile' => $profile, 'roles' => $c->roles(), 'permissions' => $c->permissions(), 'accessType' => $c->accessType()];
    }

    public static function updateMyProfile(Ctx $c, $d)
    {
        $name = trim((string) ($d['fullName'] ?? ''));
        $phone = AuthHandlers::normalizePhone((string) ($d['phone'] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100 || ! $phone) {
            throw new RpcException('Enter a valid Bangladesh mobile number (01XXXXXXXXX)', 422);
        }
        if (DB::table('profiles')->where('phone', $phone)->where('id', '<>', $c->uid())->exists()) {
            throw new RpcException('This phone number is already used by another account.');
        }
        // When a code on this number can reset the password, changing the number needs the password.
        $wa = \App\Support\WhatsApp::config();
        if ($wa['enabled'] && $wa['otp_reset']) {
            $current = DB::table('profiles')->where('id', $c->uid())->value('phone');
            if (\App\Rpc\Comms::normalizePhone($current) !== \App\Rpc\Comms::normalizePhone($phone)) {
                $u = \App\Models\User::find($c->uid());
                if (! $u || ! AuthHandlers::checkPassword($u, (string) ($d['currentPassword'] ?? ''))) {
                    throw new RpcException('Enter your current password to change your mobile number.', 422);
                }
            }
        }
        DB::table('profiles')->where('id', $c->uid())->update(['full_name' => $name, 'phone' => $phone, 'updated_at' => now()]);
        return DB::table('profiles')->where('id', $c->uid())->first(['id', 'full_name', 'email', 'phone', 'avatar_url', 'status']);
    }

    public static function listMentorAccounts(Ctx $c)
    {
        $c->requirePermission('mentors.manage');
        $ids = DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'mentor')->pluck('ur.user_id');
        return $ids->isEmpty() ? [] : DB::table('profiles')->whereIn('id', $ids)->where('status', 'active')->get(['id', 'full_name', 'email']);
    }

    public static function linkMentorAccount(Ctx $c, $d)
    {
        $c->requirePermission('mentors.manage');
        $uid = (string) ($d['userId'] ?? '');
        $mid = (string) ($d['mentorId'] ?? '');
        if ((new Ctx($uid))->accessType() !== 'mentor' || ! DB::table('profiles')->where('id', $uid)->where('status', 'active')->exists()) {
            throw new RpcException('Only an authorized Mentor account can be linked.');
        }
        if (! DB::table('mentors')->where('id', $mid)->update(['user_id' => $uid])) {
            if (! DB::table('mentors')->where('id', $mid)->exists()) {
                throw new RpcException('Mentor not found.', 404);
            }
        }
        DB::table('audit_logs')->insert(['actor_id' => $c->uid(), 'action' => 'mentor.account.link', 'entity_type' => 'mentor', 'entity_id' => $mid, 'details' => json_encode(['user_id' => $uid])]);
        return ['id' => $mid, 'user_id' => $uid];
    }

    public static function getRoleMatrix(Ctx $c): array
    {
        $c->requirePermission('dashboard.view');
        return [
            'roles' => DB::table('roles')->orderBy('created_at')->get(['id', 'key', 'name', 'description']),
            'permissions' => DB::table('permissions')->orderBy('module')->get(['key', 'module', 'description']),
            'rolePermissions' => DB::table('role_permissions')->get(['role_id', 'permission_key']),
        ];
    }

    public static function listUsersWithRoles(Ctx $c): array
    {
        $c->requirePermission('staff.permissions.manage');
        $profiles = DB::table('profiles')->orderByDesc('created_at')->limit(200)->get(['id', 'full_name', 'email', 'phone', 'status', 'created_at']);
        $map = [];
        foreach (DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->get(['ur.user_id', 'r.key', 'r.name']) as $r) {
            $map[$r->user_id][] = ['key' => $r->key, 'name' => $r->name];
        }
        return $profiles->map(fn ($p) => array_merge(Shape::row('profiles', $p), ['roles' => $map[$p->id] ?? []]))->all();
    }

    /** Port of change_account_role(). */
    public static function setUserRole(Ctx $c, $d)
    {
        $c->requirePermission('staff.permissions.manage');
        $uid = (string) ($d['userId'] ?? '');
        $key = (string) ($d['roleKey'] ?? '');
        $grant = (bool) ($d['grant'] ?? false);
        if ($uid === $c->uid() && $key === 'super_admin' && ! $grant) {
            throw new RpcException('You cannot remove your own Super Admin role.');
        }
        return DB::transaction(function () use ($c, $uid, $key, $grant) {
            if (! DB::table('profiles')->where('id', $uid)->lockForUpdate()->exists()) {
                throw new RpcException('Account not found');
            }
            $rid = DB::table('roles')->where('key', $key)->value('id');
            if (! $rid) {
                throw new RpcException('Unknown role');
            }
            $isActorSuper = in_array('super_admin', $c->roles(), true);
            $targetSuper = in_array('super_admin', (new Ctx($uid))->roles(), true);
            if (($key === 'super_admin' || $targetSuper) && ! $isActorSuper) {
                throw new RpcException('Only Super Admin can change Super Admin access');
            }
            if ($grant) {
                if (in_array($key, ['super_admin', 'mentor', 'student'], true)) {
                    DB::table('user_roles')->where('user_id', $uid)->where('role_id', '<>', $rid)->delete();
                } else {
                    $exclusive = DB::table('roles')->whereIn('key', ['student', 'mentor', 'super_admin'])->pluck('id');
                    DB::table('user_roles')->where('user_id', $uid)->whereIn('role_id', $exclusive)->delete();
                }
                DB::table('user_roles')->insertOrIgnore(['user_id' => $uid, 'role_id' => $rid, 'assigned_by' => $c->uid()]);
            } else {
                DB::table('user_roles')->where('user_id', $uid)->where('role_id', $rid)->delete();
            }
            $hasSuper = DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'super_admin')->exists();
            if (! $hasSuper) {
                throw new RpcException('Cannot remove the last Super Admin');
            }
            if ($uid === $c->uid() && ! $isActorSuper) {
                throw new RpcException('Cannot change your own Super Admin access');
            }
            DB::table('audit_logs')->insert(['actor_id' => $c->uid(), 'action' => 'role.change', 'entity_type' => 'user', 'entity_id' => $uid, 'details' => json_encode(['role' => $key, 'grant' => $grant])]);
            return ['id' => $uid, 'roles' => (new Ctx($uid))->roles()];
        });
    }

    public static function listAuditLogs(Ctx $c): array
    {
        $c->requirePermission('audit_logs.view');
        return Shape::rows('audit_logs', DB::table('audit_logs')->orderByDesc('created_at')->limit(100)->get(['id', 'actor_id', 'action', 'entity_type', 'entity_id', 'created_at']));
    }

    public static function getAccountStatus(Ctx $c): array
    {
        $u = User::find($c->uid());
        if (! $u) {
            throw new RpcException('Could not load your account.');
        }
        return ['email' => $u->email, 'emailConfirmed' => (bool) $u->email_verified_at, 'phoneConfirmed' => false];
    }

    public static function changeMyPassword(Ctx $c, $d): array
    {
        $u = User::find($c->uid());
        $new = (string) ($d['password'] ?? '');
        if (! $u || ! AuthHandlers::checkPassword($u, (string) ($d['currentPassword'] ?? ''))) {
            throw new RpcException('Current password is incorrect.');
        }
        if (mb_strlen($new) < 8 || mb_strlen($new) > 72) {
            throw new RpcException('Password must be at least 8 characters');
        }
        $u->forceFill(['password' => Hash::make($new)])->save();
        return ['id' => $u->id, 'updatedAt' => now()->toIso8601String()];
    }
}

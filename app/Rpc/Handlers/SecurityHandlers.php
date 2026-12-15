<?php

namespace App\Rpc\Handlers;

use App\Models\User;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Backup;
use App\Support\Totp;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** Two-step sign-in (authenticator app) for any account, and database backups for super admins. */
class SecurityHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['twoFactorStatus', 'twoFactorSetup', 'twoFactorEnable', 'twoFactorDisable', 'listBackups', 'createBackup', 'impersonateStart', 'impersonateStop'] as $fn) {
            $m['lib/security.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    /** Super admin only: see the site exactly as a student does. Always audited; the banner offers a one-click return. */
    public static function impersonateStart(Ctx $c, $d): array
    {
        $admin = self::user($c);
        if (! in_array('super_admin', $c->roles(), true) || session('impersonator_id')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $id = $d['userId'] ?? null;
        if (! is_string($id) || ! Str::isUuid($id) || $id === $admin->id) {
            throw new RpcException('Invalid request', 422);
        }
        $target = User::find($id);
        if (! $target || ! (new Ctx($id))->isStudentOnly() || ! DB::table('profiles')->where('id', $id)->where('status', 'active')->exists()) {
            throw new RpcException('You can only view active student accounts.', 422);
        }
        LmsHandlers::audit($admin->id, 'impersonate.start', 'profile', $id, ['user_id' => $id]);
        Auth::login($target);
        session()->regenerate();
        session(['impersonator_id' => $admin->id]);
        return ['ok' => true];
    }

    public static function impersonateStop(Ctx $c, $d): array
    {
        $orig = session('impersonator_id');
        $admin = $orig ? User::find($orig) : null;
        if (! $admin || ! (new Ctx($admin->id))->activeProfile() || ! in_array('super_admin', (new Ctx($admin->id))->roles(), true)) {
            Auth::logout();
            session()->invalidate();
            throw new RpcException('Session ended. Please sign in again.', 401);
        }
        LmsHandlers::audit($admin->id, 'impersonate.stop', 'profile', $c->userId, ['user_id' => $c->userId]);
        Auth::login($admin);
        session()->regenerate();
        session()->forget('impersonator_id');
        return ['ok' => true];
    }

    private static function user(Ctx $c): User
    {
        $u = $c->userId ? User::find($c->userId) : null;
        if (! $u) {
            throw new RpcException('Unauthorized', 401);
        }
        return $u;
    }

    public static function twoFactorStatus(Ctx $c): array
    {
        $u = self::user($c);
        $codes = self::recoveryCodes($u);
        return ['enabled' => (bool) $u->two_factor_confirmed_at, 'confirmed_at' => $u->two_factor_confirmed_at, 'recovery_left' => count($codes)];
    }

    /** Creates a new secret (not active until confirmed with a code). */
    public static function twoFactorSetup(Ctx $c): array
    {
        $u = self::user($c);
        if ($u->two_factor_confirmed_at) {
            throw new RpcException('Two-step sign-in is already on. Turn it off first to set it up again.', 409);
        }
        $secret = Totp::secret();
        Cache::put('2fa-setup:'.$u->id, Crypt::encryptString($secret), now()->addMinutes(15));
        return ['secret' => $secret, 'uri' => Totp::uri($secret, $u->email, 'Hatmee IT Academy')];
    }

    public static function twoFactorEnable(Ctx $c, $d): array
    {
        $u = self::user($c);
        $enc = Cache::get('2fa-setup:'.$u->id);
        if (! $enc) {
            throw new RpcException('Setup expired. Start again.', 410);
        }
        $secret = Crypt::decryptString($enc);
        $step = Totp::verify($secret, (string) ($d['code'] ?? ''));
        if ($step === null) {
            throw new RpcException('That code is not correct. Check the time on your phone and try the newest code.', 422);
        }
        $codes = [];
        for ($i = 0; $i < 8; $i++) {
            $codes[] = strtolower(Str::random(5).'-'.Str::random(5));
        }
        $u->forceFill([
            'two_factor_secret' => Crypt::encryptString($secret),
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode(array_map(fn ($x) => hash('sha256', $x), $codes))),
            'two_factor_confirmed_at' => now(),
        ])->save();
        Cache::forget('2fa-setup:'.$u->id);
        Cache::put('2fa-step:'.$u->id, $step, now()->addMinutes(3));
        self::audit($c, 'security.2fa_enabled');
        return ['ok' => true, 'recovery_codes' => $codes];
    }

    public static function twoFactorDisable(Ctx $c, $d): array
    {
        $u = self::user($c);
        if (! Hash::check((string) ($d['password'] ?? ''), $u->password)) {
            throw new RpcException('Password is not correct.', 422);
        }
        $u->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        self::audit($c, 'security.2fa_disabled');
        return ['ok' => true];
    }

    /** @return list<string> sha256 hashes of unused recovery codes */
    private static function recoveryCodes(User $u): array
    {
        try {
            return $u->two_factor_recovery_codes ? (json_decode(Crypt::decryptString($u->two_factor_recovery_codes), true) ?: []) : [];
        } catch (\Throwable) {
            return [];
        }
    }

    /**
     * Sign-in check used by AuthHandlers. Returns null when the user has no 2FA or the code is valid;
     * otherwise an error message. Codes are single-use; 5 wrong tries lock the account's 2FA for 10 minutes.
     */
    public static function signInChallenge(User $u, ?string $code): ?string
    {
        if (! $u->two_factor_confirmed_at || ! $u->two_factor_secret) {
            return null;
        }
        $code = trim((string) $code);
        if ($code === '') {
            return 'two_factor_required';
        }
        $lockKey = '2fa-fail:'.$u->id;
        if ((int) Cache::get($lockKey, 0) >= 5) {
            return 'Too many wrong codes. Wait 10 minutes and try again.';
        }
        $secret = Crypt::decryptString($u->two_factor_secret);
        $step = Totp::verify($secret, $code);
        if ($step !== null && $step > (int) Cache::get('2fa-step:'.$u->id, 0)) {
            Cache::put('2fa-step:'.$u->id, $step, now()->addMinutes(3));
            Cache::forget($lockKey);
            return null;
        }
        $norm = strtolower(preg_replace('/\s+/', '', $code));
        $codes = self::recoveryCodes($u);
        $i = array_search(hash('sha256', $norm), $codes, true);
        if ($i !== false) {
            array_splice($codes, $i, 1);
            $u->forceFill(['two_factor_recovery_codes' => Crypt::encryptString(json_encode($codes))])->save();
            Cache::forget($lockKey);
            return null;
        }
        Cache::put($lockKey, (int) Cache::get($lockKey, 0) + 1, now()->addMinutes(10));
        return 'That code is not correct.';
    }

    private static function superAdmin(Ctx $c): void
    {
        if (! in_array('super_admin', $c->roles(), true)) {
            throw new RpcException('Only a super admin can manage backups.', 403);
        }
    }

    public static function listBackups(Ctx $c): array
    {
        self::superAdmin($c);
        return ['backups' => Backup::list(), 'keep' => Backup::KEEP];
    }

    public static function createBackup(Ctx $c): array
    {
        self::superAdmin($c);
        if (! Cache::add('backup-running', 1, 300)) {
            throw new RpcException('A backup is already running.', 409);
        }
        try {
            $r = Backup::create();
        } catch (\Throwable $e) {
            report($e);
            throw new RpcException('Backup failed. Please try again.', 500);
        } finally {
            Cache::forget('backup-running');
        }
        self::audit($c, 'security.backup_created');
        return $r;
    }

    private static function audit(Ctx $c, string $action): void
    {
        try {
            DB::table('audit_logs')->insert(['actor_id' => $c->userId, 'action' => $action, 'entity_type' => 'security', 'entity_id' => $c->userId, 'details' => '{}', 'created_at' => now()]);
        } catch (\Throwable) {
        }
    }
}

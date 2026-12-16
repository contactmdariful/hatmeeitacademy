<?php

namespace App\Rpc\Handlers;

use App\Models\User;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AuthHandlers
{
    public const GENERIC_LOGIN = 'Incorrect login details. Please check and try again.';
    public const GENERIC_SIGNUP = 'Could not create your account. Please sign in or try again.';

    public static function routes(): array
    {
        return [
            'auth:session' => fn (Ctx $c) => ['user' => self::sessionUser(Auth::user())],
            'auth:signIn' => [self::class, 'signIn'],
            'auth:signOut' => [self::class, 'signOut'],
            'auth:updateUser' => [self::class, 'updateUser'],
            'auth:requestPasswordReset' => [self::class, 'requestPasswordReset'],
            'auth:resetPassword' => [self::class, 'resetPassword'],
            'auth:resendVerification' => fn () => ['ok' => true],
            'auth:requestPhoneReset' => [self::class, 'requestPhoneReset'],
            'auth:resetPasswordWithPhone' => [self::class, 'resetPasswordWithPhone'],
            'lib/auth.functions:registerAccount' => [self::class, 'registerAccount'],
            'lib/auth.functions:signInWithIdentifier' => [self::class, 'signInWithIdentifier'],
        ];
    }

    // ---------- validation helpers (ports of src/lib/validation.ts) ----------

    public static function normalizePhone(string $input): ?string
    {
        $d = preg_replace('/\D/', '', $input);
        if (str_starts_with($d, '880')) {
            $d = substr($d, 2);
        } elseif (str_starts_with($d, '88')) {
            $d = substr($d, 2);
        }
        return preg_match('/^01[3-9]\d{8}$/', $d) ? $d : null;
    }

    public static function parseIdentifier(string $raw): ?array
    {
        $v = trim($raw);
        if (str_contains($v, '@')) {
            $e = strtolower($v);
            return filter_var($e, FILTER_VALIDATE_EMAIL) ? ['email', $e] : null;
        }
        $p = self::normalizePhone($v);
        return $p ? ['phone', $p] : null;
    }

    public static function sessionUser(?User $u): ?array
    {
        if (! $u) {
            return null;
        }
        $meta = $u->raw_user_meta_data ?? [];
        return [
            'id' => $u->id,
            'email' => $u->email,
            'phone' => $u->phone,
            'email_confirmed_at' => $u->email_verified_at?->toIso8601String(),
            'user_metadata' => (object) $meta,
            'app_metadata' => (object) ($u->raw_app_meta_data ?? []),
        ];
    }

    /** Verifies a bcrypt hash (imported hashes use the $2a$ prefix, which Laravel's Hash::check rejects). */
    public static function checkPassword(User $u, string $plain): bool
    {
        if (! password_verify($plain, $u->password)) {
            // Optional second password (imported students: phone-as-password and email-as-password both work until changed).
            $alt = $u->alt_password ?? null;
            return $alt && (password_verify($plain, $alt) || password_verify(strtolower(trim($plain)), $alt));
        }
        if (! str_starts_with($u->password, '$2y$')) {
            $u->forceFill(['password' => Hash::make($plain)])->save();
        }
        return true;
    }

    private static function loginAllowed(?User $u): bool
    {
        if (! $u || ($u->banned_until && $u->banned_until->isFuture())) {
            return false;
        }
        return DB::table('profiles')->where('id', $u->id)->where('status', 'active')->exists();
    }

    public const TOO_MANY = 'Too many wrong tries. Please wait 15 minutes and try again, or reset your password.';

    /** Failed-password counters: tight per account+address, looser per account (the address can be spoofed). */
    private static function failKeys(string $account): array
    {
        $h = sha1(strtolower($account));
        return ['login-fail:'.$h.':'.sha1((string) request()->ip()) => 10, 'login-fail:'.$h => 40];
    }

    private static function tooManyFails(string $account): bool
    {
        foreach (self::failKeys($account) as $key => $max) {
            if ((int) Cache::get($key, 0) >= $max) {
                return true;
            }
        }
        return false;
    }

    private static function noteFail(string $account): void
    {
        foreach (self::failKeys($account) as $key => $max) {
            Cache::add($key, 0, now()->addMinutes(15));
            Cache::increment($key);
        }
    }

    private static function startSession(User $u): void
    {
        Auth::login($u);
        request()->session()->regenerate();
        $u->forceFill(['last_sign_in_at' => now()])->save();
        // Device limit: written to the sessions table at the end of the request, so trim after the response is sent.
        $sid = request()->session()->getId();
        app()->terminating(fn () => RewardsHandlers::enforceDeviceLimit($u->id, $sid));
    }

    private static function accessPayload(Ctx $c): array
    {
        $profile = DB::table('profiles')->where('id', $c->userId)->first(['id', 'full_name', 'email', 'phone', 'avatar_url', 'status']);
        return ['profile' => $profile, 'roles' => $c->roles(), 'permissions' => $c->permissions(), 'accessType' => $c->accessType()];
    }

    // ---------- handlers ----------

    public static function signIn(Ctx $c, $d): array
    {
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        if (self::tooManyFails($email)) {
            throw new RpcException(self::TOO_MANY, 429);
        }
        $u = User::where('email', $email)->first();
        if (! $u || ! self::checkPassword($u, (string) ($d['password'] ?? '')) || ! self::loginAllowed($u)) {
            self::noteFail($email);
            throw new RpcException('Invalid login credentials', 400);
        }
        if ($why = SecurityHandlers::signInChallenge($u, $d['otp'] ?? null)) {
            throw new RpcException($why === 'two_factor_required' ? 'Enter the 6-digit code from your authenticator app.' : $why, 400);
        }
        self::startSession($u);
        return ['ok' => true];
    }

    public static function signOut(): array
    {
        Auth::logout();
        request()->session()->invalidate();
        request()->session()->regenerateToken();
        return ['ok' => true];
    }

    public static function updateUser(Ctx $c, $d): array
    {
        $u = Auth::user();
        if (! $u) {
            throw new RpcException('Unauthorized', 401);
        }
        $pw = (string) ($d['password'] ?? '');
        if (mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Password must be at least 8 characters');
        }
        if (! self::checkPassword($u, (string) ($d['current_password'] ?? ''))) {
            throw new RpcException('Current password is incorrect.', 422);
        }
        $u->forceFill(['password' => Hash::make($pw), 'alt_password' => null])->save();
        return ['ok' => true];
    }

    public static function requestPasswordReset(Ctx $c, $d): array
    {
        // Always succeeds so account existence is never revealed. Delivery goes through the comms outbox.
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        $u = $email ? User::where('email', $email)->first() : null;
        if ($u && self::loginAllowed($u)) {
            $token = Str::random(64);
            DB::table('password_reset_tokens')->updateOrInsert(['email' => $email], ['token' => Hash::make($token), 'created_at' => now()]);
            \App\Rpc\Comms::passwordReset($u, $token);
        }
        return ['ok' => true];
    }

    /** Completes a reset link (token + email from the mailed URL). Tokens are single-use and expire after 60 minutes. */
    public static function resetPassword(Ctx $c, $d): array
    {
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        $token = (string) ($d['token'] ?? '');
        $pw = (string) ($d['password'] ?? '');
        $bad = new RpcException('This reset link is invalid or expired.', 400);
        if ($email === '' || ! preg_match('/^[A-Za-z0-9]{64}$/', $token)) {
            throw $bad;
        }
        if (mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Password must be at least 8 characters', 422);
        }
        $row = DB::table('password_reset_tokens')->where('email', $email)->first();
        $u = User::where('email', $email)->first();
        if (! $row || ! $u || ! Hash::check($token, $row->token) || \Carbon\CarbonImmutable::parse($row->created_at, 'UTC')->addMinutes(60)->isPast() || ! self::loginAllowed($u)) {
            throw $bad;
        }
        DB::table('password_reset_tokens')->where('email', $email)->delete();
        $u->forceFill(['password' => Hash::make($pw), 'alt_password' => null])->save();
        DB::table('sessions')->where('user_id', $u->getAuthIdentifier())->delete();
        // A mailbox alone must not get past two-step sign-in: these accounts sign in normally, with their code.
        if ($u->two_factor_confirmed_at) {
            return ['ok' => true, 'twoFactor' => true];
        }
        self::startSession($u);
        return ['ok' => true];
    }

    /** The one student or mentor account a mobile number may reset by code. Staff accounts never qualify. */
    private static function phoneResetUser(string $phone): ?User
    {
        $ids = DB::table('profiles')->whereIn('phone', [$phone, '88'.$phone])->limit(2)->pluck('id');
        if ($ids->count() !== 1) {
            return null;
        }
        $u = User::find($ids[0]);
        if (! $u || ! self::loginAllowed($u) || ! in_array((new Ctx($u->id))->accessType(), ['student', 'mentor'], true)) {
            return null;
        }
        return $u;
    }

    public static function requestPhoneReset(Ctx $c, $d): array
    {
        $cfg = \App\Support\WhatsApp::config();
        if (! $cfg['enabled'] || ! $cfg['otp_reset']) {
            throw new RpcException('Password reset by WhatsApp is not available. Use your email instead.', 422);
        }
        $phone = self::normalizePhone((string) ($d['phone'] ?? ''));
        if (! $phone) {
            throw new RpcException('Enter a valid Bangladesh mobile number (01XXXXXXXXX)', 422);
        }
        if (! \App\Support\WhatsAppOtp::allow($phone, 'reset')) {
            throw new RpcException('Please wait a little before asking for another code.', 429);
        }
        // Sent after the response, and the answer is the same either way, so nobody can test which numbers have accounts.
        if (self::phoneResetUser($phone)) {
            \Illuminate\Support\defer(fn () => \App\Support\WhatsAppOtp::issue($phone, 'reset'));
        }
        return ['ok' => true];
    }

    public static function resetPasswordWithPhone(Ctx $c, $d): array
    {
        $cfg = \App\Support\WhatsApp::config();
        $phone = self::normalizePhone((string) ($d['phone'] ?? ''));
        $pw = (string) ($d['password'] ?? '');
        if (mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Password must be at least 8 characters', 422);
        }
        $bad = new RpcException('That code is wrong or has expired.', 400);
        if (! $cfg['enabled'] || ! $cfg['otp_reset'] || ! $phone) {
            throw $bad;
        }
        $u = self::phoneResetUser($phone);
        if (! $u || ! \App\Support\WhatsAppOtp::consume($phone, 'reset', (string) ($d['code'] ?? ''))) {
            throw $bad;
        }
        $u->forceFill(['password' => Hash::make($pw), 'alt_password' => null])->save();
        DB::table('password_reset_tokens')->where('email', $u->email)->delete();
        DB::table('sessions')->where('user_id', $u->getAuthIdentifier())->delete();
        if ($u->two_factor_confirmed_at) {
            return ['ok' => true, 'twoFactor' => true];
        }
        self::startSession($u);
        return ['ok' => true];
    }

    public static function registerAccount(Ctx $c, $d): array
    {
        $name = trim((string) ($d['fullName'] ?? ''));
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        $phone = self::normalizePhone((string) ($d['phone'] ?? ''));
        $pw = (string) ($d['password'] ?? '');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100 || ! filter_var($email, FILTER_VALIDATE_EMAIL) || ! $phone || mb_strlen($pw) < 8 || mb_strlen($pw) > 72) {
            throw new RpcException('Please check your details and try again.', 422);
        }
        if (DB::table('profiles')->where('phone', $phone)->exists() || User::where('email', $email)->exists()) {
            return ['ok' => false, 'error' => self::GENERIC_SIGNUP];
        }
        $wa = \App\Support\WhatsApp::config();
        if ($wa['enabled'] && $wa['otp_register']) {
            $code = trim((string) ($d['otp'] ?? ''));
            if ($code !== '') {
                if (! \App\Support\WhatsAppOtp::consume($phone, 'register', $code)) {
                    return ['ok' => false, 'otpRequired' => true, 'error' => 'That code is wrong or has expired.'];
                }
            } elseif (! \App\Support\WhatsAppOtp::allow($phone, 'register')) {
                return ['ok' => false, 'otpRequired' => true, 'error' => 'Please wait a little before asking for another code.'];
            } elseif (\App\Support\WhatsAppOtp::issue($phone, 'register')) {
                return ['ok' => false, 'otpRequired' => true];
            }
            // No code could be delivered (not on WhatsApp, or WhatsApp and SMS both down): don't turn a new student away.
        }
        $id = (string) Str::uuid();
        DB::transaction(function () use ($id, $name, $email, $phone, $pw, $d) {
            DB::table('users')->insert([
                'id' => $id, 'email' => $email, 'phone' => null, 'password' => Hash::make($pw),
                'email_verified_at' => now(), 'raw_user_meta_data' => json_encode(['full_name' => $name, 'phone' => $phone]),
                'raw_app_meta_data' => json_encode(['provider' => 'email', 'providers' => ['email']]), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('profiles')->insert(['id' => $id, 'full_name' => $name, 'email' => $email, 'phone' => $phone]);
            $role = DB::table('roles')->where('key', 'student')->value('id');
            DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $role]);
            RewardsHandlers::attachReferrer($id, isset($d['ref']) ? (string) $d['ref'] : null);
        });
        \App\Rpc\Comms::notify('welcome', $id, "welcome:{$id}", ['url' => rtrim(config('app.url'), '/').'/courses']);
        return ['ok' => true, 'email' => $email];
    }

    public static function signInWithIdentifier(Ctx $c, $d): array
    {
        $portal = in_array($d['portal'] ?? 'student', ['student', 'admin'], true) ? ($d['portal'] ?? 'student') : 'student';
        $id = self::parseIdentifier((string) ($d['identifier'] ?? ''));
        if (! $id) {
            return ['ok' => false, 'error' => self::GENERIC_LOGIN];
        }
        $email = $id[0] === 'email' ? $id[1] : DB::table('profiles')->where('phone', $id[1])->value('email');
        $account = $email ?: $id[1];
        if (self::tooManyFails($account)) {
            return ['ok' => false, 'error' => self::TOO_MANY];
        }
        $u = $email ? User::where('email', $email)->first() : null;
        if (! $u || ! self::checkPassword($u, (string) ($d['password'] ?? ''))) {
            self::noteFail($account);
            return ['ok' => false, 'error' => self::GENERIC_LOGIN];
        }
        $p = DB::table('profiles')->where('id', $u->id)->first();
        if (! $p || $p->status !== 'active' || ! self::loginAllowed($u)) {
            return ['ok' => false, 'error' => 'This account is unavailable. Please contact the Academy.'];
        }
        $ctx = new Ctx($u->id);
        $type = $ctx->accessType();
        $perms = $ctx->permissions();
        $allowed = $portal === 'admin' ? in_array($type, ['super_admin', 'staff'], true) && in_array('dashboard.view', $perms, true) : in_array($type, ['student', 'mentor'], true);
        if (! $allowed) {
            return ['ok' => false, 'error' => $portal === 'admin'
                ? 'This account cannot use admin sign-in. Students and Mentors should use the main sign-in page.'
                : 'Staff and admin accounts must sign in from the admin sign-in page.'];
        }
        if ($why = SecurityHandlers::signInChallenge($u, isset($d['otp']) ? (string) $d['otp'] : null)) {
            return $why === 'two_factor_required'
                ? ['ok' => false, 'twoFactor' => true, 'error' => 'Enter the 6-digit code from your authenticator app.']
                : ['ok' => false, 'twoFactor' => true, 'error' => $why];
        }
        self::startSession($u);
        $dest = $type === 'mentor' ? '/mentor' : (in_array($type, ['staff', 'super_admin'], true) ? '/admin' : '/dashboard');
        return [
            'ok' => true, 'access_token' => 'cookie', 'refresh_token' => 'cookie', 'accessType' => $type, 'destination' => $dest,
            'access' => ['profile' => DB::table('profiles')->where('id', $u->id)->first(['id', 'full_name', 'email', 'phone', 'avatar_url', 'status']), 'roles' => $ctx->roles(), 'permissions' => $perms, 'accessType' => $type],
        ];
    }
}

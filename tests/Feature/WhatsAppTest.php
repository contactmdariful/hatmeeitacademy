<?php

namespace Tests\Feature;

use App\Rpc\Comms;
use App\Support\WhatsApp;
use App\Support\WhatsAppOtp;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Needs MySQL/MariaDB. The Node connector is faked over HTTP. */
class WhatsAppTest extends TestCase
{
    use DatabaseTruncation;

    private string $student;
    private array $sent = [];
    private string $sendResult = 'ok';

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql') {
            $this->markTestSkipped('Requires MySQL/MariaDB');
        }
        parent::setUp();
        Cache::flush();
        config(['hatmee.whatsapp_dir' => sys_get_temp_dir().'/hatmee-wa-test']);
        DB::table('app_settings')->where('section', 'whatsapp')->delete();
        DB::table('whatsapp_messages')->delete();
        DB::table('whatsapp_otps')->delete();
        DB::table('site_settings')->updateOrInsert(['id' => 1], ['site_name' => 'Hatmee IT Academy']);
        $this->student = $this->user('student', 's@example.test', '01711111111');
        Http::fake(function ($request) {
            if (str_ends_with($request->url(), '/status')) {
                return Http::response(['ok' => true, 'state' => 'connected']);
            }
            if (str_ends_with($request->url(), '/send')) {
                if ($this->sendResult !== 'ok') {
                    return Http::response(['ok' => false, 'error' => $this->sendResult]);
                }
                $this->sent[] = $request->data();
                return Http::response(['ok' => true, 'id' => 'x']);
            }
            return Http::response([], 500);
        });
    }

    private function user(string $role, string $email, string $phone): string
    {
        $id = (string) Str::uuid();
        DB::table('users')->insert(['id' => $id, 'email' => $email, 'password' => Hash::make('old-password')]);
        DB::table('profiles')->insert(['id' => $id, 'full_name' => 'Rahim Uddin', 'email' => $email, 'phone' => $phone]);
        $r = DB::table('roles')->where('key', $role)->value('id');
        if (! $r) {
            DB::table('roles')->insert(['id' => $r = (string) Str::uuid(), 'key' => $role, 'name' => $role]);
        }
        DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $r]);
        return $id;
    }

    private function enable(array $over = []): void
    {
        WhatsApp::saveConfig($over + ['enabled' => true], null);
    }

    private function rpc(string $id, $data, ?string $as = null)
    {
        if ($as) {
            $this->actingAs(\App\Models\User::find($as));
        }
        return $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class)->postJson('/_rpc', ['id' => $id, 'data' => $data]);
    }

    private function lastCode(): string
    {
        preg_match('/^(\d{6})/', end($this->sent)['text'], $m);
        return $m[1];
    }

    public function test_nothing_is_queued_while_switched_off(): void
    {
        WhatsApp::event('enrollment', $this->student, 'e:1', ['course' => 'X']);
        $this->assertSame(0, DB::table('whatsapp_messages')->count());
    }

    public function test_enrollment_queues_one_message_with_course_and_login_link(): void
    {
        $this->enable();
        DB::table('courses')->insert(['id' => $c = (string) Str::uuid(), 'title' => 'Landing Page Course', 'slug' => 'lp']);
        DB::table('enrollments')->insert(['id' => $e = (string) Str::uuid(), 'user_id' => $this->student, 'course_id' => $c, 'status' => 'active', 'source' => 'manual']);
        Comms::staffEnrollment($e);
        Comms::staffEnrollment($e);
        $m = DB::table('whatsapp_messages')->get();
        $this->assertCount(1, $m);
        $this->assertSame('8801711111111', $m[0]->phone);
        $this->assertStringContainsString('Landing Page Course', $m[0]->body);
        $this->assertStringContainsString('/login', $m[0]->body);
    }

    public function test_existing_notifications_are_mirrored(): void
    {
        $this->enable();
        Comms::notify('payment_paid', $this->student, 'payment_paid:o1', ['order_number' => 'HT-1', 'amount' => '৳500', 'item' => 'Course A', 'url' => 'https://x.test/o']);
        $this->assertStringContainsString('HT-1', DB::table('whatsapp_messages')->value('body'));
    }

    public function test_reminders_are_off_by_default(): void
    {
        $this->enable();
        WhatsApp::event('study_reminder', $this->student, 's:1');
        WhatsApp::event('abandoned_order', $this->student, 'a:1');
        $this->assertSame(0, DB::table('whatsapp_messages')->count());
    }

    public function test_dispatch_sends_and_never_repeats(): void
    {
        $this->enable();
        WhatsApp::event('welcome', $this->student, 'w:1');
        $this->assertSame(1, WhatsApp::dispatchDue(5, 0));
        $this->assertSame(0, WhatsApp::dispatchDue(5, 0));
        $this->assertCount(1, $this->sent);
        $this->assertSame('sent', DB::table('whatsapp_messages')->value('status'));
    }

    public function test_number_without_whatsapp_is_marked_and_not_retried(): void
    {
        $this->enable();
        $this->sendResult = 'not_on_whatsapp';
        WhatsApp::event('welcome', $this->student, 'w:1');
        WhatsApp::dispatchDue(5, 0);
        $this->assertSame('no_whatsapp', DB::table('whatsapp_messages')->value('status'));
    }

    public function test_disconnected_keeps_the_message_for_later(): void
    {
        $this->enable();
        $this->sendResult = 'not_connected';
        WhatsApp::event('welcome', $this->student, 'w:1');
        WhatsApp::dispatchDue(5, 0);
        $m = DB::table('whatsapp_messages')->first();
        $this->assertSame(['queued', 0], [$m->status, (int) $m->attempts]);
    }

    public function test_daily_limit(): void
    {
        $this->enable(['daily_limit' => 1]);
        WhatsApp::event('welcome', $this->student, 'w:1');
        WhatsApp::event('welcome', $this->student, 'w:2');
        WhatsApp::dispatchDue(5, 0);
        WhatsApp::dispatchDue(5, 0);
        $this->assertCount(1, $this->sent);
    }

    public function test_students_cannot_use_admin_actions(): void
    {
        $this->enable();
        foreach (['overview', 'connect', 'disconnect', 'saveSettings', 'sendTest', 'sendNotice'] as $fn) {
            $this->rpc('lib/whatsapp.functions:'.$fn, ['id' => $this->student, 'text' => 'hi', 'phone' => '01711111111'], $this->student)->assertStatus(403);
        }
        $this->assertSame([], $this->sent);
    }

    public function test_admin_can_save_and_send_a_notice(): void
    {
        $admin = $this->user('super_admin', 'a@example.test', '01722222222');
        foreach (['settings.manage', 'students.manage'] as $k) {
            DB::table('permissions')->insertOrIgnore(['key' => $k, 'module' => 'x']);
        }
        $events = array_map(fn ($e) => ['on' => $e['on'], 'body' => $e['body']], WhatsApp::config()['events']);
        $this->rpc('lib/whatsapp.functions:saveSettings', ['enabled' => true, 'otp_reset' => false, 'otp_register' => false, 'daily_limit' => 100, 'events' => $events], $admin)->assertOk();
        $this->rpc('lib/whatsapp.functions:sendNotice', ['id' => $this->student, 'text' => 'কাল class হবে না'], $admin)->assertOk();
        $this->assertSame('কাল class হবে না', $this->sent[0]['text']);
    }

    public function test_password_reset_by_code(): void
    {
        $this->enable(['otp_reset' => true]);
        $this->rpc('auth:requestPhoneReset', ['phone' => '01711111111'])->assertOk();
        $this->assertCount(1, $this->sent);
        $code = $this->lastCode();
        $wrong = $code === '000000' ? '111111' : '000000';
        $this->rpc('auth:resetPasswordWithPhone', ['phone' => '01711111111', 'code' => $wrong, 'password' => 'brand-new-pass'])->assertStatus(400);
        $this->rpc('auth:resetPasswordWithPhone', ['phone' => '01711111111', 'code' => $code, 'password' => 'brand-new-pass'])->assertOk();
        $this->assertTrue(Hash::check('brand-new-pass', DB::table('users')->where('id', $this->student)->value('password')));
        $this->rpc('auth:resetPasswordWithPhone', ['phone' => '01711111111', 'code' => $code, 'password' => 'another-pass-1'])->assertStatus(400);
    }

    public function test_unknown_number_gets_the_same_answer_and_no_message(): void
    {
        $this->enable(['otp_reset' => true]);
        $this->rpc('auth:requestPhoneReset', ['phone' => '01799999999'])->assertOk()->assertExactJson(['result' => ['ok' => true]]);
        $this->assertSame([], $this->sent);
    }

    public function test_staff_accounts_cannot_be_reset_by_code(): void
    {
        $this->enable(['otp_reset' => true]);
        $this->user('super_admin', 'boss@example.test', '01733333333');
        $this->rpc('auth:requestPhoneReset', ['phone' => '01733333333'])->assertOk();
        $this->assertSame([], $this->sent);
    }

    public function test_reset_by_code_is_off_until_switched_on(): void
    {
        $this->enable();
        $this->rpc('auth:requestPhoneReset', ['phone' => '01711111111'])->assertStatus(422);
    }

    public function test_code_dies_after_five_wrong_tries(): void
    {
        $this->assertSame('whatsapp', WhatsAppOtp::issue('01711111111', 'reset'));
        $code = $this->lastCode();
        for ($i = 0; $i < 5; $i++) {
            $this->assertFalse(WhatsAppOtp::consume('01711111111', 'reset', 'abcdef'));
        }
        $this->assertFalse(WhatsAppOtp::consume('01711111111', 'reset', $code));
    }

    public function test_code_expires(): void
    {
        WhatsAppOtp::issue('01711111111', 'reset');
        $this->travel(6)->minutes();
        $this->assertFalse(WhatsAppOtp::consume('01711111111', 'reset', $this->lastCode()));
    }

    public function test_second_code_within_a_minute_is_refused(): void
    {
        $this->enable(['otp_reset' => true]);
        $this->rpc('auth:requestPhoneReset', ['phone' => '01711111111'])->assertOk();
        $this->rpc('auth:requestPhoneReset', ['phone' => '01711111111'])->assertStatus(429);
    }

    public function test_changing_the_number_needs_the_password_when_reset_by_code_is_on(): void
    {
        $this->enable(['otp_reset' => true]);
        $id = 'lib/access.functions:updateMyProfile';
        $this->rpc($id, ['fullName' => 'Rahim', 'phone' => '01744444444'], $this->student)->assertStatus(422);
        $this->rpc($id, ['fullName' => 'Rahim Khan', 'phone' => '01711111111'], $this->student)->assertOk();
        $this->rpc($id, ['fullName' => 'Rahim', 'phone' => '01744444444', 'currentPassword' => 'old-password'], $this->student)->assertOk();
    }

    public function test_registration_asks_for_a_code_when_switched_on(): void
    {
        $this->enable(['otp_register' => true]);
        DB::table('roles')->insertOrIgnore(['id' => (string) Str::uuid(), 'key' => 'student', 'name' => 'student']);
        $form = ['fullName' => 'Karim', 'email' => 'k@example.test', 'phone' => '01755555555', 'password' => 'a-good-password'];
        $this->rpc('lib/auth.functions:registerAccount', $form)->assertOk()->assertJsonPath('result.otpRequired', true);
        $this->assertFalse(DB::table('users')->where('email', 'k@example.test')->exists());
        $this->rpc('lib/auth.functions:registerAccount', $form + ['otp' => $this->lastCode()])->assertOk()->assertJsonPath('result.ok', true);
        $this->assertTrue(DB::table('users')->where('email', 'k@example.test')->exists());
    }

    public function test_registration_still_works_if_no_code_can_be_delivered(): void
    {
        $this->enable(['otp_register' => true]);
        $this->sendResult = 'not_connected';
        $form = ['fullName' => 'Karim', 'email' => 'k@example.test', 'phone' => '01755555555', 'password' => 'a-good-password'];
        $this->rpc('lib/auth.functions:registerAccount', $form)->assertOk()->assertJsonPath('result.ok', true);
    }

    // ---------- bulk ----------

    private function admin(): string
    {
        foreach (['settings.manage'] as $k) {
            DB::table('permissions')->insertOrIgnore(['key' => $k, 'module' => 'x']);
        }
        return $this->user('super_admin', 'a@example.test', '01722222222');
    }

    private function bulk(int $gap = 30, array $over = [])
    {
        $this->enable();
        DB::table('whatsapp_campaigns')->delete();
        return $this->rpc('lib/whatsapp.functions:bulkStart', $over + ['audience' => 'all', 'text' => 'Hi {{name}} {{email}}', 'gap' => $gap], $this->admin());
    }

    public function test_bulk_sends_one_message_per_gap(): void
    {
        $this->user('student', 's2@example.test', '01766666666');
        $this->bulk()->assertOk()->assertJsonPath('result.campaign.total', 2);
        \App\Support\WhatsAppBulk::tick();
        $this->assertCount(1, $this->sent);
        $this->assertStringContainsString('Rahim Uddin', $this->sent[0]['text']);
        $this->travel(20)->seconds();
        \App\Support\WhatsAppBulk::tick();
        $this->assertCount(1, $this->sent);
        $this->travel(15)->seconds();
        \App\Support\WhatsAppBulk::tick();
        $this->assertCount(2, $this->sent);
        $this->travel(40)->seconds();
        $this->assertSame('done', \App\Support\WhatsAppBulk::tick());
    }

    public function test_bulk_waits_for_the_start_time(): void
    {
        $this->bulk(30, ['startAt' => now()->addHour()->toIso8601String()])->assertOk();
        \App\Support\WhatsAppBulk::tick();
        $this->assertSame([], $this->sent);
        $this->travel(61)->minutes();
        \App\Support\WhatsAppBulk::tick();
        $this->assertCount(1, $this->sent);
    }

    public function test_bulk_pause_resume_cancel(): void
    {
        $id = $this->bulk()->json('result.campaign.id');
        $ctl = fn ($a) => $this->rpc('lib/whatsapp.functions:bulkControl', ['id' => $id, 'action' => $a])->assertOk();
        $ctl('pause');
        \App\Support\WhatsAppBulk::tick();
        $this->assertSame([], $this->sent);
        $ctl('resume');
        $ctl('cancel');
        \App\Support\WhatsAppBulk::tick();
        $this->assertSame([], $this->sent);
    }

    public function test_bulk_excludes_staff_and_filters_never_signed_in(): void
    {
        $seen = $this->user('student', 's3@example.test', '01777777777');
        DB::table('users')->where('id', $seen)->update(['last_sign_in_at' => now()]);
        $this->admin();
        $this->assertSame(['8801711111111'], array_map('strval', array_keys(\App\Support\WhatsAppBulk::recipients('all', null, true))));
        $this->assertCount(2, \App\Support\WhatsAppBulk::recipients('all', null, false));
        $this->assertSame([], \App\Support\WhatsAppBulk::recipients('imported', null, false));
    }

    public function test_bulk_only_one_at_a_time(): void
    {
        $this->bulk()->assertOk();
        $this->rpc('lib/whatsapp.functions:bulkStart', ['audience' => 'all', 'text' => 'again', 'gap' => 30])->assertStatus(409);
    }

    public function test_bulk_respects_daily_limit(): void
    {
        $this->user('student', 's2@example.test', '01766666666');
        $this->bulk()->assertOk();
        $this->enable(['daily_limit' => 1]);
        \App\Support\WhatsAppBulk::tick();
        $this->travel(40)->seconds();
        $this->assertSame('daily_limit', \App\Support\WhatsAppBulk::tick());
        $this->assertCount(1, $this->sent);
    }

    public function test_bulk_keeps_the_recipient_when_whatsapp_drops(): void
    {
        $this->bulk()->assertOk();
        $this->sendResult = 'not_connected';
        \App\Support\WhatsAppBulk::tick();
        $this->assertSame('queued', DB::table('whatsapp_campaign_recipients')->value('status'));
    }

    public function test_bulk_is_admin_only(): void
    {
        $this->enable();
        foreach (['bulkOverview', 'bulkCount', 'bulkStart', 'bulkControl'] as $fn) {
            $this->rpc('lib/whatsapp.functions:'.$fn, ['audience' => 'all'], $this->student)->assertStatus(403);
        }
    }
}

<?php

namespace Tests\Feature;

use App\Rpc\Ctx;
use App\Rpc\Handlers\ExamHandlers;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Needs MySQL/MariaDB: run with DB_CONNECTION=mysql. */
class FeatureSafetyTest extends TestCase
{
    use DatabaseTruncation;

    private string $student;

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql') {
            $this->markTestSkipped('Requires MySQL/MariaDB');
        }
        parent::setUp();
        $this->student = (string) Str::uuid();
        DB::table('users')->insert(['id' => $this->student, 'email' => 's@example.test', 'password' => Hash::make('old-password')]);
        DB::table('profiles')->insert(['id' => $this->student, 'full_name' => 'Test', 'email' => 's@example.test']);
        $role = (string) Str::uuid();
        DB::table('roles')->insert(['id' => $role, 'key' => 'student', 'name' => 'student']);
        DB::table('user_roles')->insert(['user_id' => $this->student, 'role_id' => $role]);
    }

    private function attempt(int $minutesAgo): array
    {
        [$course, $exam, $q, $a] = array_map(fn () => (string) Str::uuid(), range(1, 4));
        DB::table('courses')->insert(['id' => $course, 'title' => 'C', 'slug' => $course]);
        DB::table('enrollments')->insert(['id' => (string) Str::uuid(), 'user_id' => $this->student, 'course_id' => $course, 'status' => 'active', 'source' => 'manual']);
        DB::table('exams')->insert(['id' => $exam, 'course_id' => $course, 'title' => 'E', 'duration_minutes' => 30, 'is_published' => 1]);
        DB::table('bank_questions')->insert(['id' => $q, 'course_id' => $course, 'question' => '?', 'options' => '["a","b"]', 'correct_index' => 1]);
        DB::table('exam_attempts')->insert(['id' => $a, 'exam_id' => $exam, 'user_id' => $this->student, 'question_ids' => json_encode([$q]), 'total' => 1, 'started_at' => now()->subMinutes($minutesAgo)]);
        return [$a, $q];
    }

    public function test_exam_in_time_counts(): void
    {
        [$a, $q] = $this->attempt(10);
        $r = ExamHandlers::submitExam(new Ctx($this->student), ['attemptId' => $a, 'answers' => [$q => 1]]);
        $this->assertTrue($r['passed']);
    }

    public function test_exam_answers_after_time_is_up_do_not_count(): void
    {
        [$a, $q] = $this->attempt(180);
        $r = ExamHandlers::submitExam(new Ctx($this->student), ['attemptId' => $a, 'answers' => [$q => 1]]);
        $this->assertFalse($r['passed']);
        $this->assertSame(0, $r['score']);
    }

    private function login(string $password): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/_rpc', ['id' => 'lib/auth.functions:signInWithIdentifier', 'data' => ['identifier' => 's@example.test', 'password' => $password]]);
    }

    public function test_correct_password_signs_in(): void
    {
        $this->login('old-password')->assertJsonPath('result.ok', true);
    }

    public function test_repeated_wrong_passwords_are_locked_out(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->login('wrong')->assertJsonPath('result.ok', false);
        }
        $this->login('old-password')->assertJsonPath('result.ok', false);
        $this->assertFalse(Auth::check());
        $this->travel(16)->minutes();
        $this->login('old-password')->assertJsonPath('result.ok', true);
    }

    public function test_password_change_needs_the_current_password(): void
    {
        $this->actingAs(\App\Models\User::find($this->student));
        $this->postJson('/_rpc', ['id' => 'auth:updateUser', 'data' => ['password' => 'hijacked-pass']])->assertStatus(422);
        $this->postJson('/_rpc', ['id' => 'auth:updateUser', 'data' => ['password' => 'my-new-password', 'current_password' => 'old-password']])->assertOk();
    }

    private function reset(): \Illuminate\Testing\TestResponse
    {
        $token = Str::random(64);
        DB::table('password_reset_tokens')->insert(['email' => 's@example.test', 'token' => Hash::make($token), 'created_at' => now()]);
        return $this->postJson('/_rpc', ['id' => 'auth:resetPassword', 'data' => ['email' => 's@example.test', 'token' => $token, 'password' => 'brand-new-pass']]);
    }

    public function test_password_reset_signs_in_a_normal_account(): void
    {
        $this->reset()->assertOk();
        $this->assertTrue(Auth::check());
    }

    public function test_password_reset_does_not_bypass_two_factor(): void
    {
        DB::table('users')->where('id', $this->student)->update(['two_factor_secret' => Crypt::encryptString('JBSWY3DPEHPK3PXP'), 'two_factor_confirmed_at' => now()]);
        $this->reset()->assertOk();
        $this->assertFalse(Auth::check());
    }
}

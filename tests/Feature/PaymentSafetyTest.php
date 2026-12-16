<?php

namespace Tests\Feature;

use App\Rpc\Ctx;
use App\Rpc\Handlers\PaymentsHandlers;
use App\Support\Gateways;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Needs MySQL/MariaDB (the schema uses MySQL features): run with DB_CONNECTION=mysql. */
class PaymentSafetyTest extends TestCase
{
    use DatabaseTruncation;

    private string $student;
    private string $course;

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql') {
            $this->markTestSkipped('Requires MySQL/MariaDB');
        }
        parent::setUp();
        config(['hatmee.env.PAYSTATION_MERCHANT_ID' => 'test', 'hatmee.env.PAYSTATION_PASSWORD' => 'test']);
        Http::preventStrayRequests();
        $this->student = $this->user('student');
        $this->course = $this->makeCourse();
    }

    private function user(string $role): string
    {
        $id = (string) Str::uuid();
        DB::table('users')->insert(['id' => $id, 'email' => $id.'@example.test', 'password' => 'x']);
        DB::table('profiles')->insert(['id' => $id, 'full_name' => 'Test']);
        DB::table('roles')->insertOrIgnore(['id' => (string) Str::uuid(), 'key' => $role, 'name' => $role]);
        DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => DB::table('roles')->where('key', $role)->value('id')]);
        return $id;
    }

    private function makeCourse(): string
    {
        $id = (string) Str::uuid();
        DB::table('courses')->insert(['id' => $id, 'title' => 'C', 'slug' => $id, 'price' => 500, 'status' => 'published']);
        return $id;
    }

    private function order(array $extra = [], string $status = 'pending'): array
    {
        $id = (string) Str::uuid();
        $no = 'HIA-261216-'.strtoupper(Str::random(6));
        DB::table('orders')->insert($extra + ['id' => $id, 'order_number' => $no, 'user_id' => $this->student, 'course_id' => $this->course, 'item_title' => 'C', 'amount' => 500, 'gateway' => 'paystation', 'status' => $status]);
        $a = (string) Str::uuid();
        DB::table('payment_attempts')->insert(['id' => $a, 'order_id' => $id, 'gateway' => 'paystation', 'invoice_number' => $no.'-1', 'amount' => 500, 'status' => 'pending',
            'raw' => json_encode(['tracking' => ['ua' => 'TestBrowser', 'ip' => '203.0.113.5', 'fbp' => 'fb.1.1.1', 'fbc' => 'fb.1.1.abc']])]);
        return [$id, $no.'-1', $a];
    }

    private function gateway(string $invoice, string $status, $amount = '500'): void
    {
        Http::fake(['api.paystation.com.bd/transaction-status' => Http::response(['status_code' => '200', 'data' => ['trx_status' => $status, 'invoice_number' => $invoice, 'request_amount' => $amount, 'trx_id' => 'TRX'.$invoice]])]);
    }

    private function enrolled(string $course): bool
    {
        return DB::table('enrollments')->where('user_id', $this->student)->where('course_id', $course)->where('status', 'active')->exists();
    }

    public function test_verified_payment_enrolls_once(): void
    {
        [, $inv] = $this->order();
        $this->gateway($inv, 'success');
        $this->assertSame('paid', Gateways::verifyPaystation($inv)['result']);
        $this->assertTrue($this->enrolled($this->course));
        $this->assertSame('already_paid', Gateways::verifyPaystation($inv)['result']);
    }

    public function test_callback_alone_cannot_enroll(): void
    {
        [, $inv] = $this->order();
        $this->gateway($inv, 'processing');
        $this->get('/api/public/payments/paystation/callback?status=Successful&invoice_number='.$inv);
        $this->assertFalse($this->enrolled($this->course));
    }

    public function test_wrong_amount_cannot_enroll(): void
    {
        [, $inv] = $this->order();
        $this->gateway($inv, 'success', '10');
        $this->assertSame('amount_mismatch', Gateways::verifyPaystation($inv)['result']);
        $this->assertFalse($this->enrolled($this->course));
    }

    public function test_ad_tracking_data_survives_verification(): void
    {
        [, $inv, $a] = $this->order();
        $this->gateway($inv, 'success');
        Gateways::verifyPaystation($inv);
        $raw = json_decode(DB::table('payment_attempts')->where('id', $a)->value('raw'), true);
        $this->assertSame('fb.1.1.abc', $raw['tracking']['fbc'] ?? null);
    }

    public function test_meta_purchase_event_carries_buyer_match_data(): void
    {
        config(['hatmee.env.META_CAPI_TOKEN' => 'test-token']);
        DB::table('tracking_settings')->updateOrInsert(['id' => 1], ['enabled' => 1, 'meta_pixel_id' => '1234567890']);
        [, $inv] = $this->order();
        Http::fake(['graph.facebook.com/*' => Http::response(['events_received' => 1])]);
        $this->gateway($inv, 'success');
        Gateways::verifyPaystation($inv);
        Http::assertSent(function ($r) {
            if (! str_starts_with($r->url(), 'https://graph.facebook.com/v26.0/1234567890/events')) {
                return false;
            }
            $e = $r['data'][0];
            return $e['event_name'] === 'Purchase' && $e['user_data']['fbc'] === 'fb.1.1.abc' && $e['user_data']['client_user_agent'] === 'TestBrowser'
                && $e['custom_data']['content_ids'] === [$this->course] && (float) $e['custom_data']['value'] === 500.0;
        });
    }

    public function test_payment_without_callback_is_picked_up_by_scheduler(): void
    {
        [, $inv, $a] = $this->order();
        DB::table('payment_attempts')->where('id', $a)->update(['created_at' => now()->subMinutes(30)]);
        $this->gateway($inv, 'success');
        $this->assertSame(1, Gateways::reconcilePaystation());
        $this->assertTrue($this->enrolled($this->course));
        $this->assertSame(0, Gateways::reconcilePaystation());
    }

    public function test_bundle_refund_keeps_course_bought_separately(): void
    {
        $other = $this->makeCourse();
        DB::table('enrollments')->insert(['id' => (string) Str::uuid(), 'user_id' => $this->student, 'course_id' => $this->course, 'status' => 'active', 'source' => 'payment', 'note' => 'Order OLD']);
        $b = (string) Str::uuid();
        DB::table('bundles')->insert(['id' => $b, 'title' => 'B', 'slug' => 'b', 'price' => 500]);
        foreach ([$this->course, $other] as $c) {
            DB::table('bundle_courses')->insert(['bundle_id' => $b, 'course_id' => $c]);
        }
        [$oid, $inv] = $this->order(['course_id' => null, 'bundle_id' => $b]);
        $this->gateway($inv, 'success');
        $this->assertSame('paid', Gateways::verifyPaystation($inv)['result']);
        $this->assertTrue($this->enrolled($other));
        $admin = $this->user('super_admin');
        DB::table('permissions')->insertOrIgnore(['key' => 'payments.refund', 'description' => 'x']);
        $r = (string) Str::uuid();
        DB::table('refund_requests')->insert(['id' => $r, 'order_id' => $oid, 'user_id' => $this->student, 'reason' => 'test refund please']);
        PaymentsHandlers::decideRefund(new Ctx($admin), ['requestId' => $r, 'approve' => true, 'manualRefundRef' => 'R1']);
        $this->assertFalse($this->enrolled($other), 'bundle-only course is revoked');
        $this->assertTrue($this->enrolled($this->course), 'separately bought course must stay');
    }
}

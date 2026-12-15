<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Referral codes + rewards, and an error log for admin alerts. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('profiles', 'referral_code')) {
            Schema::table('profiles', function (Blueprint $t) {
                $t->string('referral_code', 12)->nullable()->unique();
                $t->char('referred_by', 36)->nullable()->index();
            });
        }
        if (! Schema::hasTable('referral_rewards')) {
            Schema::create('referral_rewards', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('referrer_id', 36)->index();
                $t->char('referred_id', 36)->unique(); // one reward per referred student
                $t->char('order_id', 36)->nullable();
                $t->string('coupon_code', 40);
                $t->decimal('amount', 10, 2);
                $t->timestamp('created_at')->useCurrent();
            });
        }
        if (! Schema::hasTable('error_logs')) {
            Schema::create('error_logs', function (Blueprint $t) {
                $t->id();
                $t->char('signature', 40)->unique();
                $t->string('message', 500);
                $t->string('where_at', 255)->default('');
                $t->unsignedInteger('occurrences')->default(1);
                $t->timestamp('first_at')->useCurrent();
                $t->timestamp('last_at')->useCurrent();
                $t->timestamp('notified_at')->nullable();
                $t->boolean('resolved')->default(false);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('error_logs');
        Schema::dropIfExists('referral_rewards');
    }
};

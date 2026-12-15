<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Coupons, course bundles, abandoned-order reminders and per-course student reviews. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('coupons')) {
            Schema::create('coupons', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->string('code', 40)->unique();
                $t->string('description', 300)->nullable();
                $t->string('type', 10)->default('percent'); // percent | fixed
                $t->decimal('value', 12, 2);
                $t->string('applies_to', 10)->default('all'); // all | courses | bundles
                $t->json('course_ids')->nullable();
                $t->json('bundle_ids')->nullable();
                $t->decimal('min_amount', 12, 2)->nullable();
                $t->decimal('max_discount', 12, 2)->nullable();
                $t->unsignedInteger('max_uses')->nullable();
                $t->unsignedInteger('per_user_limit')->default(1);
                $t->unsignedInteger('used_count')->default(0);
                $t->timestamp('starts_at')->nullable();
                $t->timestamp('ends_at')->nullable();
                $t->boolean('is_active')->default(true);
                $t->timestamps();
            });
        }
        if (! Schema::hasTable('coupon_redemptions')) {
            Schema::create('coupon_redemptions', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('coupon_id', 36)->index();
                $t->char('order_id', 36)->nullable()->unique(); // null for 100%-off claims (no payment)
                $t->char('user_id', 36)->index();
                $t->decimal('discount', 12, 2);
                $t->timestamp('created_at')->useCurrent();
            });
        }
        if (! Schema::hasTable('bundles')) {
            Schema::create('bundles', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->string('title', 200);
                $t->string('slug', 120)->unique();
                $t->string('subtitle', 300)->nullable();
                $t->text('description')->nullable();
                $t->string('cover_url', 500)->nullable();
                $t->decimal('price', 12, 2)->default(0);
                $t->decimal('sale_price', 12, 2)->nullable();
                $t->unsignedInteger('access_days')->nullable();
                $t->string('status', 12)->default('draft'); // draft | published | archived
                $t->integer('sort_order')->default(0);
                $t->timestamps();
            });
        }
        if (! Schema::hasTable('bundle_courses')) {
            Schema::create('bundle_courses', function (Blueprint $t) {
                $t->char('bundle_id', 36);
                $t->char('course_id', 36)->index();
                $t->integer('sort_order')->default(0);
                $t->primary(['bundle_id', 'course_id']);
            });
        }
        Schema::table('orders', function (Blueprint $t) {
            if (! Schema::hasColumn('orders', 'bundle_id')) {
                $t->char('bundle_id', 36)->nullable()->index();
                $t->char('coupon_id', 36)->nullable();
                $t->string('coupon_code', 40)->nullable();
                $t->decimal('original_amount', 12, 2)->nullable();
                $t->decimal('discount_amount', 12, 2)->default(0);
                $t->timestamp('reminder_sent_at')->nullable();
            }
        });
        // New settings sections (review auto-publish, abandoned-order reminders, and later phases).
        try {
            DB::statement('ALTER TABLE `app_settings` DROP CONSTRAINT `app_settings_section_check`');
        } catch (\Throwable) {
        }
        DB::statement("ALTER TABLE `app_settings` ADD CONSTRAINT `app_settings_section_check` CHECK (section REGEXP '^[a-z_]{2,40}$')");
        // An order is now exactly one of: a course, a membership plan or a bundle.
        try {
            DB::statement('ALTER TABLE `orders` DROP CONSTRAINT `orders_one_item`');
        } catch (\Throwable) {
        }
        DB::statement('ALTER TABLE `orders` ADD CONSTRAINT `orders_one_item` CHECK (((course_id IS NOT NULL) + (plan_id IS NOT NULL) + (bundle_id IS NOT NULL)) = 1)');
        if (! Schema::hasTable('course_reviews')) {
            Schema::create('course_reviews', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('course_id', 36);
                $t->char('user_id', 36);
                $t->unsignedTinyInteger('rating');
                $t->text('body')->nullable();
                $t->string('status', 12)->default('pending'); // pending | published | hidden
                $t->text('reply')->nullable();
                $t->timestamp('replied_at')->nullable();
                $t->timestamps();
                $t->unique(['course_id', 'user_id']);
                $t->index(['course_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('course_reviews');
        DB::statement('ALTER TABLE `orders` DROP CONSTRAINT `orders_one_item`');
        DB::statement('ALTER TABLE `orders` ADD CONSTRAINT `orders_one_item` CHECK (((course_id IS NULL) <> (plan_id IS NULL)))');
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['bundle_id', 'coupon_id', 'coupon_code', 'original_amount', 'discount_amount', 'reminder_sent_at']));
        Schema::dropIfExists('bundle_courses');
        Schema::dropIfExists('bundles');
        Schema::dropIfExists('coupon_redemptions');
        Schema::dropIfExists('coupons');
    }
};

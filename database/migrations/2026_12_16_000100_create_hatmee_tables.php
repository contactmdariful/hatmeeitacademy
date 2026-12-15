<?php

// GENERATED from the live Supabase schema (public.*) — do not edit by hand.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('announcements', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('course_id');
            $t->text('title');
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->uuid('created_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('app_settings', function (Blueprint $t) {
            $t->string('section', 255)->primary();
            $t->json('config')->default(DB::raw('(\'{}\')'));
            $t->uuid('updated_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('assignment_submissions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('lesson_id');
            $t->uuid('course_id');
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->text('link_url')->nullable();
            $t->text('status')->default(DB::raw('(\'submitted\')'));
            $t->integer('grade')->nullable();
            $t->text('feedback')->default(DB::raw('(\'\')'));
            $t->uuid('graded_by')->nullable();
            $t->dateTime('graded_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['user_id', 'lesson_id'], 'assignment_submissions_user_id_lesson_id_unique');
        });

        Schema::create('audit_logs', function (Blueprint $t) {
            $t->bigInteger('id')->primary();
            $t->uuid('actor_id')->nullable();
            $t->text('action');
            $t->text('entity_type');
            $t->text('entity_id')->nullable();
            $t->json('details')->default(DB::raw('(\'{}\')'));
            $t->dateTime('created_at', 6)->useCurrent();
        });

        Schema::create('blog_categories', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('name');
            $t->string('slug', 255);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['slug'], 'blog_categories_slug_unique');
        });

        Schema::create('blog_posts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('title');
            $t->string('slug', 255);
            $t->text('excerpt')->default(DB::raw('(\'\')'));
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->text('cover_url')->nullable();
            $t->uuid('category_id')->nullable();
            $t->text('author_name')->default(DB::raw('(\'\')'));
            $t->string('status', 191)->default('draft');
            $t->text('seo_title')->default(DB::raw('(\'\')'));
            $t->text('seo_description')->default(DB::raw('(\'\')'));
            $t->dateTime('published_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['slug'], 'blog_posts_slug_unique');
        });

        Schema::create('certificates', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('code', 255);
            $t->uuid('user_id');
            $t->uuid('course_id');
            $t->text('student_name');
            $t->text('course_title');
            $t->dateTime('issued_at', 6)->useCurrent();
            $t->boolean('revoked')->default(false);
            $t->unique(['code'], 'certificates_code_unique');
            $t->unique(['user_id', 'course_id'], 'certificates_user_id_course_id_unique');
        });

        Schema::create('contact_messages', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('name');
            $t->text('email');
            $t->text('phone')->default(DB::raw('(\'\')'));
            $t->text('message');
            $t->text('status')->default(DB::raw('(\'new\')'));
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->text('category')->default(DB::raw('(\'general\')'));
        });

        Schema::create('course_categories', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('name');
            $t->string('slug', 255);
            $t->text('description')->default(DB::raw('(\'\')'));
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['slug'], 'course_categories_slug_unique');
        });

        Schema::create('course_mentors', function (Blueprint $t) {
            $t->uuid('course_id');
            $t->uuid('mentor_id');
            $t->primary(['course_id', 'mentor_id']);
        });

        Schema::create('course_posts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('course_id');
            $t->uuid('parent_id')->nullable();
            $t->uuid('user_id');
            $t->text('body');
            $t->boolean('is_staff')->default(false);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('course_public_revision', function (Blueprint $t) {
            $t->integer('id')->primary();
            $t->bigInteger('version')->default(0);
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('course_sections', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('course_id');
            $t->text('title');
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('courses', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('title');
            $t->string('slug', 255);
            $t->text('subtitle')->default(DB::raw('(\'\')'));
            $t->text('description')->default(DB::raw('(\'\')'));
            $t->text('cover_url')->nullable();
            $t->uuid('category_id')->nullable();
            $t->text('level')->default(DB::raw('(\'beginner\')'));
            $t->text('delivery')->default(DB::raw('(\'recorded\')'));
            $t->decimal('price', 10, 2)->default(0);
            $t->decimal('sale_price', 10, 2)->nullable();
            $t->integer('access_days')->nullable();
            $t->text('duration_text')->default(DB::raw('(\'\')'));
            $t->string('status', 191)->default('draft');
            $t->boolean('is_featured')->default(false);
            $t->text('seo_title')->default(DB::raw('(\'\')'));
            $t->text('seo_description')->default(DB::raw('(\'\')'));
            $t->dateTime('published_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->text('preview_video_url')->nullable();
            $t->text('outcomes')->default(DB::raw('(\'\')'));
            $t->text('requirements')->default(DB::raw('(\'\')'));
            $t->text('audience')->default(DB::raw('(\'\')'));
            $t->text('offer_label')->default(DB::raw('(\'\')'));
            $t->dateTime('offer_ends_at', 6)->nullable();
            $t->json('tags')->default(DB::raw('(\'[]\')'));
            $t->dateTime('scheduled_at', 6)->nullable();
            $t->integer('home_order')->default(1);
            $t->unique(['slug'], 'courses_slug_unique');
        });

        Schema::create('enrollments', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('course_id');
            $t->string('status', 191)->default('active');
            $t->text('source')->default(DB::raw('(\'manual\')'));
            $t->dateTime('expires_at', 6)->nullable();
            $t->uuid('granted_by')->nullable();
            $t->text('note')->default(DB::raw('(\'\')'));
            $t->dateTime('completed_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['user_id', 'course_id'], 'enrollments_user_id_course_id_unique');
        });

        Schema::create('faqs', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('question');
            $t->text('answer');
            $t->integer('sort_order')->default(0);
            $t->boolean('is_published')->default(true);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('finance_adjustments', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('kind');
            $t->decimal('amount', 12, 2);
            $t->uuid('order_id')->nullable();
            $t->text('reason');
            $t->date('occurred_on')->default(DB::raw('(CURDATE())'));
            $t->uuid('created_by');
            $t->dateTime('created_at', 6)->useCurrent();
        });

        Schema::create('home_sections', function (Blueprint $t) {
            $t->string('key', 255)->primary();
            $t->text('label');
            $t->integer('sort_order')->default(0);
            $t->boolean('is_enabled')->default(true);
            $t->text('eyebrow')->default(DB::raw('(\'\')'));
            $t->text('heading')->default(DB::raw('(\'\')'));
            $t->text('subheading')->default(DB::raw('(\'\')'));
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->text('footnote')->default(DB::raw('(\'\')'));
            $t->text('image_url')->nullable();
            $t->text('cta_label')->default(DB::raw('(\'\')'));
            $t->text('cta_url')->default(DB::raw('(\'\')'));
            $t->text('cta2_label')->default(DB::raw('(\'\')'));
            $t->text('cta2_url')->default(DB::raw('(\'\')'));
            $t->json('items')->default(DB::raw('(\'[]\')'));
            $t->uuid('updated_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('integration_credentials', function (Blueprint $t) {
            $t->string('name', 255)->primary();
            $t->text('ciphertext');
            $t->text('iv');
            $t->uuid('updated_by')->nullable();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->text('ciphertext_next')->nullable();
            $t->text('iv_next')->nullable();
            $t->smallInteger('key_version')->nullable();
            $t->bigInteger('row_version')->nullable();
        });

        Schema::create('lesson_progress', function (Blueprint $t) {
            $t->uuid('user_id');
            $t->uuid('lesson_id');
            $t->uuid('course_id');
            $t->dateTime('completed_at', 6)->useCurrent();
            $t->primary(['user_id', 'lesson_id']);
        });

        Schema::create('lessons', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('course_id');
            $t->uuid('section_id')->nullable();
            $t->text('title');
            $t->text('lesson_type')->default(DB::raw('(\'video\')'));
            $t->text('video_url')->nullable();
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->text('attachment_url')->nullable();
            $t->integer('duration_minutes')->nullable();
            $t->boolean('is_preview')->default(false);
            $t->boolean('is_published')->default(true);
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->integer('pass_percent')->default(60);
            $t->integer('drip_days')->default(0);
        });

        Schema::create('live_sessions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('course_id');
            $t->text('title');
            $t->dateTime('starts_at', 6);
            $t->integer('duration_minutes')->default(60);
            $t->text('join_url')->nullable();
            $t->text('recording_url')->nullable();
            $t->uuid('created_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('membership_plans', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('name');
            $t->string('slug', 255);
            $t->text('summary')->default(DB::raw('(\'\')'));
            $t->text('description')->default(DB::raw('(\'\')'));
            $t->text('period')->default(DB::raw('(\'monthly\')'));
            $t->decimal('price', 14, 2)->default(0);
            $t->integer('ticket_limit')->nullable();
            $t->integer('response_hours')->default(24);
            $t->boolean('is_published')->default(false);
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['slug'], 'membership_plans_slug_unique');
        });

        Schema::create('memberships', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('plan_id');
            $t->text('status')->default(DB::raw('(\'active\')'));
            $t->text('source')->default(DB::raw('(\'payment\')'));
            $t->dateTime('starts_at', 6)->useCurrent();
            $t->dateTime('expires_at', 6);
            $t->uuid('granted_by')->nullable();
            $t->text('note')->default(DB::raw('(\'\')'));
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['user_id', 'plan_id'], 'memberships_user_id_plan_id_unique');
        });

        Schema::create('mentor_compensation_terms', function (Blueprint $t) {
            $t->uuid('course_id');
            $t->uuid('mentor_id');
            $t->decimal('percentage', 5, 2)->default(0);
            $t->integer('hold_days')->default(0);
            $t->integer('settlement_days')->default(30);
            $t->boolean('enabled')->default(false);
            $t->uuid('updated_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->primary(['course_id', 'mentor_id']);
        });

        Schema::create('mentor_earnings', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('mentor_id');
            $t->uuid('course_id');
            $t->uuid('order_id');
            $t->uuid('attempt_id');
            $t->string('event_type', 191);
            $t->uuid('source_id')->nullable();
            $t->decimal('percentage', 5, 2);
            $t->decimal('eligible_revenue', 14, 2);
            $t->decimal('amount', 14, 2);
            $t->text('currency')->default(DB::raw('(\'BDT\')'));
            $t->dateTime('eligible_at', 6);
            $t->dateTime('approved_at', 6)->nullable();
            $t->uuid('approved_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['order_id', 'mentor_id', 'event_type'], 'mentor_earnings_order_id_mentor_id_event_type_unique');
        });

        Schema::create('mentor_payout_accounts', function (Blueprint $t) {
            $t->uuid('mentor_id')->primary();
            $t->text('method');
            $t->text('account_name');
            $t->text('account_number');
            $t->text('bank_name')->default(DB::raw('(\'\')'));
            $t->text('routing_number')->default(DB::raw('(\'\')'));
            $t->uuid('updated_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('mentor_payouts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('mentor_id');
            $t->uuid('course_id')->nullable();
            $t->date('period_start');
            $t->date('period_end');
            $t->decimal('amount', 12, 2);
            $t->text('basis')->default(DB::raw('(\'\')'));
            $t->text('status')->default(DB::raw('(\'pending\')'));
            $t->dateTime('paid_at', 6)->nullable();
            $t->text('reference')->default(DB::raw('(\'\')'));
            $t->text('note')->default(DB::raw('(\'\')'));
            $t->uuid('created_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->dateTime('approved_at', 6)->nullable();
            $t->uuid('approved_by')->nullable();
            $t->boolean('ledger_backed')->default(false);
        });

        Schema::create('mentors', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id')->nullable();
            $t->text('name');
            $t->string('slug', 255);
            $t->text('headline')->default(DB::raw('(\'\')'));
            $t->text('bio')->default(DB::raw('(\'\')'));
            $t->text('photo_url')->nullable();
            $t->text('expertise')->default(DB::raw('(\'\')'));
            $t->boolean('is_published')->default(false);
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['slug'], 'mentors_slug_unique');
        });

        Schema::create('message_outbox', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('event_key', 255);
            $t->text('channel');
            $t->text('template_key');
            $t->uuid('user_id')->nullable();
            $t->text('recipient');
            $t->text('subject')->default(DB::raw('(\'\')'));
            $t->text('body');
            $t->string('status', 191)->default('queued');
            $t->integer('attempts')->default(0);
            $t->dateTime('next_attempt_at', 6)->useCurrent();
            $t->text('provider')->nullable();
            $t->text('provider_ref')->nullable();
            $t->text('last_error')->nullable();
            $t->dateTime('sent_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['event_key'], 'message_outbox_event_key_unique');
        });

        Schema::create('message_templates', function (Blueprint $t) {
            $t->string('key', 191);
            $t->string('channel', 191);
            $t->text('name');
            $t->text('subject')->default(DB::raw('(\'\')'));
            $t->text('body');
            $t->boolean('is_active')->default(true);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->primary(['key', 'channel']);
        });

        Schema::create('nav_items', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('location');
            $t->text('label');
            $t->text('url');
            $t->integer('sort_order')->default(0);
            $t->boolean('is_active')->default(true);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('orders', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('order_number', 255);
            $t->uuid('user_id');
            $t->uuid('course_id')->nullable();
            $t->text('item_title');
            $t->decimal('amount', 12, 2);
            $t->text('currency')->default(DB::raw('(\'BDT\')'));
            $t->text('status')->default(DB::raw('(\'pending\')'));
            $t->text('gateway');
            $t->dateTime('paid_at', 6)->nullable();
            $t->dateTime('refunded_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->uuid('plan_id')->nullable();
            $t->unique(['order_number'], 'orders_order_number_unique');
        });

        Schema::create('page_versions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('page_id');
            $t->integer('version');
            $t->json('snapshot');
            $t->uuid('changed_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->unique(['page_id', 'version'], 'page_versions_page_id_version_unique');
        });

        Schema::create('pages', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('title');
            $t->string('slug', 255);
            $t->text('body')->default(DB::raw('(\'\')'));
            $t->text('status')->default(DB::raw('(\'draft\')'));
            $t->text('seo_title')->default(DB::raw('(\'\')'));
            $t->text('seo_description')->default(DB::raw('(\'\')'));
            $t->text('og_image_url')->nullable();
            $t->dateTime('published_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->date('effective_date')->nullable();
            $t->json('about_content')->nullable();
            $t->unique(['slug'], 'pages_slug_unique');
        });

        Schema::create('payment_attempts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('order_id');
            $t->string('gateway', 191);
            $t->string('invoice_number', 255);
            $t->string('gateway_payment_id', 191)->nullable();
            $t->decimal('amount', 12, 2);
            $t->text('status')->default(DB::raw('(\'initiated\')'));
            $t->string('trx_id', 191)->nullable();
            $t->json('raw')->default(DB::raw('(\'{}\')'));
            $t->dateTime('verified_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['invoice_number'], 'payment_attempts_invoice_number_unique');
        });

        Schema::create('permissions', function (Blueprint $t) {
            $t->string('key', 255)->primary();
            $t->text('module');
            $t->text('description')->default(DB::raw('(\'\')'));
        });

        Schema::create('profiles', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('full_name')->default(DB::raw('(\'\')'));
            $t->text('email')->nullable();
            $t->string('phone', 255)->nullable();
            $t->text('avatar_url')->nullable();
            $t->text('status')->default(DB::raw('(\'active\')'));
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['phone'], 'profiles_phone_unique');
        });

        Schema::create('quiz_attempts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('lesson_id');
            $t->uuid('course_id');
            $t->integer('score');
            $t->integer('total');
            $t->boolean('passed');
            $t->json('answers')->default(DB::raw('(\'[]\')'));
            $t->dateTime('created_at', 6)->useCurrent();
        });

        Schema::create('quiz_questions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('lesson_id');
            $t->text('question');
            $t->json('options')->default(DB::raw('(\'[]\')'));
            $t->integer('correct_index')->default(0);
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('redirects', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('from_path', 255);
            $t->text('to_path');
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['from_path'], 'redirects_from_path_unique');
        });

        Schema::create('refund_requests', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('order_id');
            $t->uuid('user_id');
            $t->text('reason');
            $t->string('status', 255)->default('pending');
            $t->text('staff_note')->default(DB::raw('(\'\')'));
            $t->text('refund_trx_id')->nullable();
            $t->uuid('reviewed_by')->nullable();
            $t->dateTime('reviewed_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('role_permissions', function (Blueprint $t) {
            $t->uuid('role_id');
            $t->string('permission_key', 191);
            $t->primary(['role_id', 'permission_key']);
        });

        Schema::create('roles', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('key', 255);
            $t->text('name');
            $t->text('description')->nullable();
            $t->boolean('is_system')->default(false);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['key'], 'roles_key_unique');
        });

        Schema::create('site_settings', function (Blueprint $t) {
            $t->smallInteger('id')->default(1)->primary();
            $t->text('site_name')->default(DB::raw('(\'Hatmee IT Academy\')'));
            $t->text('tagline')->default(DB::raw('(\'Practical skills for entrepreneurs, students and professionals\')'));
            $t->text('logo_url')->nullable();
            $t->text('favicon_url')->nullable();
            $t->text('contact_email')->nullable();
            $t->text('contact_phone')->nullable();
            $t->text('address')->nullable();
            $t->json('social_links')->default(DB::raw('(\'{}\')'));
            $t->text('footer_text')->default(DB::raw('(\'\')'));
            $t->uuid('updated_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->json('theme_settings')->default(DB::raw('(\'{"glow": true, "density": "comfortable"}\')'));
            $t->json('contact_page')->default(DB::raw('(\'{}\')'));
        });

        Schema::create('student_message_reads', function (Blueprint $t) {
            $t->uuid('user_id')->primary();
            $t->dateTime('seen_at', 6)->useCurrent();
        });

        Schema::create('support_abuse_windows', function (Blueprint $t) {
            $t->string('key_hash', 255)->primary();
            $t->dateTime('window_start', 6)->useCurrent();
            $t->integer('hits')->default(1);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('support_contact_events', function (Blueprint $t) {
            $t->uuid('event_id')->primary();
            $t->text('action');
            $t->uuid('consent_id')->nullable();
            $t->text('visitor_hash');
            $t->text('region');
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('support_guest_access', function (Blueprint $t) {
            $t->uuid('ticket_id')->primary();
            $t->string('token_hash', 255);
            $t->string('recovery_hash', 255);
            $t->dateTime('expires_at', 6);
            $t->dateTime('revoked_at', 6)->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->unique(['recovery_hash'], 'support_guest_access_recovery_hash_unique');
            $t->unique(['token_hash'], 'support_guest_access_token_hash_unique');
        });

        Schema::create('support_presence', function (Blueprint $t) {
            $t->uuid('user_id')->primary();
            $t->boolean('available')->default(false);
            $t->dateTime('heartbeat_at', 6)->useCurrent();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('support_saved_replies', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('title');
            $t->text('body');
            $t->uuid('created_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('support_settings', function (Blueprint $t) {
            $t->smallInteger('id')->default(1)->primary();
            $t->boolean('enabled')->default(true);
            $t->text('whatsapp_number')->default(DB::raw('(\'\')'));
            $t->text('whatsapp_message')->default(DB::raw('(\'\')'));
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->text('ga4_delivery')->default(DB::raw('(\'direct\')'));
        });

        Schema::create('support_tickets', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('ticket_number', 255);
            $t->uuid('user_id')->nullable();
            $t->uuid('membership_id')->nullable();
            $t->text('subject');
            $t->text('category')->default(DB::raw('(\'general\')'));
            $t->text('priority')->default(DB::raw('(\'normal\')'));
            $t->text('status')->default(DB::raw('(\'open\')'));
            $t->uuid('assigned_to')->nullable();
            $t->dateTime('due_at', 6)->nullable();
            $t->dateTime('first_response_at', 6)->nullable();
            $t->dateTime('last_activity_at', 6)->useCurrent();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->string('intake', 191)->default('membership');
            $t->text('guest_name')->default(DB::raw('(\'\')'));
            $t->text('guest_email')->nullable();
            $t->boolean('email_notifications')->default(false);
            $t->dateTime('customer_seen_at', 6)->nullable();
            $t->dateTime('staff_seen_at', 6)->nullable();
            $t->unique(['ticket_number'], 'support_tickets_ticket_number_unique');
        });

        Schema::create('testimonials', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('kind')->default(DB::raw('(\'text\')'));
            $t->text('name');
            $t->text('course_name')->default(DB::raw('(\'\')'));
            $t->text('quote')->default(DB::raw('(\'\')'));
            $t->text('photo_url')->nullable();
            $t->text('video_url')->nullable();
            $t->text('thumbnail_url')->nullable();
            $t->boolean('is_featured')->default(false);
            $t->boolean('is_published')->default(false);
            $t->integer('sort_order')->default(0);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('ticket_messages', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('ticket_id');
            $t->uuid('author_id')->nullable();
            $t->text('body');
            $t->boolean('is_staff')->default(false);
            $t->boolean('is_internal')->default(false);
            $t->dateTime('created_at', 6)->useCurrent();
            $t->uuid('client_message_id')->nullable();
        });

        Schema::create('tracking_events', function (Blueprint $t) {
            $t->bigInteger('id')->primary();
            $t->string('event_id', 191);
            $t->string('event_name', 191);
            $t->string('destination', 191);
            $t->text('status');
            $t->text('detail')->default(DB::raw('(\'\')'));
            $t->dateTime('created_at', 6)->useCurrent();
            $t->unique(['event_id', 'event_name', 'destination'], 'tracking_events_event_id_event_name_destination_unique');
        });

        Schema::create('tracking_settings', function (Blueprint $t) {
            $t->smallInteger('id')->default(1)->primary();
            $t->text('ga4_id')->nullable();
            $t->text('gtm_id')->nullable();
            $t->text('meta_pixel_id')->nullable();
            $t->text('tiktok_pixel_id')->nullable();
            $t->boolean('enabled')->default(false);
            $t->boolean('require_consent')->default(true);
            $t->dateTime('updated_at', 6)->useCurrent();
            $t->text('google_ads_id')->nullable();
            $t->text('google_ads_label')->nullable();
            $t->text('meta_test_event_code')->nullable();
        });

        Schema::create('user_roles', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('role_id');
            $t->uuid('assigned_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
            $t->unique(['user_id', 'role_id'], 'user_roles_user_id_role_id_unique');
        });

        Schema::create('visitor_consent', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('visitor_hash', 191);
            $t->boolean('analytics');
            $t->boolean('advertising');
            $t->text('region');
            $t->text('notice_version');
            $t->dateTime('created_at', 6)->useCurrent();
            $t->dateTime('updated_at', 6)->useCurrent();
        });

        Schema::create('wishlist_items', function (Blueprint $t) {
            $t->uuid('user_id');
            $t->uuid('course_id');
            $t->dateTime('created_at', 6)->useCurrent();
            $t->primary(['user_id', 'course_id']);
        });

        // ---- non-constraint indexes ----
        Schema::table('audit_logs', fn (Blueprint $t) => $t->index(['created_at'], 'audit_logs_created_at_index'));
        Schema::table('blog_posts', fn (Blueprint $t) => $t->index(['status', 'published_at'], 'blog_posts_status_published_at_index'));
        Schema::table('course_posts', fn (Blueprint $t) => $t->index(['course_id', 'created_at'], 'course_posts_course_id_created_at_index'));
        Schema::table('course_sections', fn (Blueprint $t) => $t->index(['course_id', 'sort_order'], 'course_sections_course_id_sort_order_index'));
        Schema::table('courses', fn (Blueprint $t) => $t->index(['category_id'], 'courses_category_id_index'));
        Schema::table('courses', fn (Blueprint $t) => $t->index(['status', 'published_at'], 'courses_status_published_at_index'));
        Schema::table('enrollments', fn (Blueprint $t) => $t->index(['created_at'], 'enrollments_created_at_index'));
        Schema::table('enrollments', fn (Blueprint $t) => $t->index(['user_id', 'status', 'expires_at'], 'enrollments_user_id_status_expires_at_index'));
        Schema::table('finance_adjustments', fn (Blueprint $t) => $t->index(['occurred_on'], 'finance_adjustments_occurred_on_index'));
        Schema::table('lessons', fn (Blueprint $t) => $t->index(['course_id', 'sort_order'], 'lessons_course_id_sort_order_index'));
        Schema::table('mentor_earnings', fn (Blueprint $t) => $t->index(['mentor_id', 'approved_at', 'eligible_at'], 'mentor_earnings_mentor_id_approved_at_eligible_at_index'));
        Schema::table('mentor_earnings', fn (Blueprint $t) => $t->index(['order_id'], 'mentor_earnings_order_id_index'));
        Schema::table('mentor_payouts', fn (Blueprint $t) => $t->index(['mentor_id', 'period_start'], 'mentor_payouts_mentor_id_period_start_index'));
        Schema::table('message_outbox', fn (Blueprint $t) => $t->index(['status', 'next_attempt_at'], 'message_outbox_status_next_attempt_at_index'));
        Schema::table('orders', fn (Blueprint $t) => $t->index(['created_at'], 'orders_created_at_index'));
        Schema::table('orders', fn (Blueprint $t) => $t->index(['paid_at'], 'orders_paid_at_index'));
        Schema::table('orders', fn (Blueprint $t) => $t->index(['user_id', 'created_at'], 'orders_user_id_created_at_index'));
        Schema::table('payment_attempts', fn (Blueprint $t) => $t->unique(['gateway', 'gateway_payment_id'], 'payment_attempts_gateway_gateway_payment_id_unique'));  // partial index WHERE NOT NULL == plain unique in MySQL
        Schema::table('payment_attempts', fn (Blueprint $t) => $t->unique(['gateway', 'trx_id'], 'payment_attempts_gateway_trx_id_unique'));  // partial index WHERE NOT NULL == plain unique in MySQL
        Schema::table('profiles', fn (Blueprint $t) => $t->index(['created_at'], 'profiles_created_at_index'));
        Schema::table('support_tickets', fn (Blueprint $t) => $t->index(['intake', 'last_activity_at'], 'support_tickets_intake_last_activity_at_index'));
        Schema::table('support_tickets', fn (Blueprint $t) => $t->index(['user_id', 'created_at'], 'support_tickets_user_id_created_at_index'));
        Schema::table('ticket_messages', fn (Blueprint $t) => $t->unique(['client_message_id'], 'ticket_messages_client_message_id_unique'));  // partial index WHERE NOT NULL == plain unique in MySQL
        Schema::table('ticket_messages', fn (Blueprint $t) => $t->unique(['ticket_id', 'client_message_id'], 'ticket_messages_ticket_id_client_message_id_unique'));  // partial index WHERE NOT NULL == plain unique in MySQL
        Schema::table('ticket_messages', fn (Blueprint $t) => $t->index(['ticket_id', 'created_at'], 'ticket_messages_ticket_id_created_at_index'));
        Schema::table('user_roles', fn (Blueprint $t) => $t->index(['user_id'], 'user_roles_user_id_index'));
        Schema::table('visitor_consent', fn (Blueprint $t) => $t->index(['visitor_hash', 'created_at'], 'visitor_consent_visitor_hash_created_at_index'));
        $this->specialUniques();
    }

    private function specialUniques(): void
    {
        // refund_requests_order_id_idx: unique order_id WHERE (status = ANY (ARRAY['pending'::text, 'approved'::text]))  ->  flag column (1 when condition holds, else NULL) + UNIQUE(order_id, flag); NULL flags never collide
        DB::statement('ALTER TABLE `refund_requests` ADD COLUMN `uq_refund_requests_order_id_idx` TINYINT AS (CASE WHEN status IN (\'pending\', \'approved\') THEN 1 ELSE NULL END) STORED');
        DB::statement('ALTER TABLE `refund_requests` ADD UNIQUE INDEX `uq_refund_requests_order_id_idx_unique` (`order_id`, `uq_refund_requests_order_id_idx`)');
        // support_student_live_unique: unique user_id WHERE ((intake = 'live_chat'::text) AND (user_id IS NOT NULL))  ->  flag column (1 when condition holds, else NULL) + UNIQUE(user_id, flag); NULL flags never collide
        DB::statement('ALTER TABLE `support_tickets` ADD COLUMN `uq_support_student_live_unique` TINYINT AS (CASE WHEN ((intake = \'live_chat\') AND (user_id IS NOT NULL)) THEN 1 ELSE NULL END) STORED');
        DB::statement('ALTER TABLE `support_tickets` ADD UNIQUE INDEX `uq_support_student_live_unique_unique` (`user_id`, `uq_support_student_live_unique`)');
    }

    public function down(): void
    {
        Schema::dropIfExists('wishlist_items');
        Schema::dropIfExists('visitor_consent');
        Schema::dropIfExists('user_roles');
        Schema::dropIfExists('tracking_settings');
        Schema::dropIfExists('tracking_events');
        Schema::dropIfExists('ticket_messages');
        Schema::dropIfExists('testimonials');
        Schema::dropIfExists('support_tickets');
        Schema::dropIfExists('support_settings');
        Schema::dropIfExists('support_saved_replies');
        Schema::dropIfExists('support_presence');
        Schema::dropIfExists('support_guest_access');
        Schema::dropIfExists('support_contact_events');
        Schema::dropIfExists('support_abuse_windows');
        Schema::dropIfExists('student_message_reads');
        Schema::dropIfExists('site_settings');
        Schema::dropIfExists('roles');
        Schema::dropIfExists('role_permissions');
        Schema::dropIfExists('refund_requests');
        Schema::dropIfExists('redirects');
        Schema::dropIfExists('quiz_questions');
        Schema::dropIfExists('quiz_attempts');
        Schema::dropIfExists('profiles');
        Schema::dropIfExists('permissions');
        Schema::dropIfExists('payment_attempts');
        Schema::dropIfExists('pages');
        Schema::dropIfExists('page_versions');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('nav_items');
        Schema::dropIfExists('message_templates');
        Schema::dropIfExists('message_outbox');
        Schema::dropIfExists('mentors');
        Schema::dropIfExists('mentor_payouts');
        Schema::dropIfExists('mentor_payout_accounts');
        Schema::dropIfExists('mentor_earnings');
        Schema::dropIfExists('mentor_compensation_terms');
        Schema::dropIfExists('memberships');
        Schema::dropIfExists('membership_plans');
        Schema::dropIfExists('live_sessions');
        Schema::dropIfExists('lessons');
        Schema::dropIfExists('lesson_progress');
        Schema::dropIfExists('integration_credentials');
        Schema::dropIfExists('home_sections');
        Schema::dropIfExists('finance_adjustments');
        Schema::dropIfExists('faqs');
        Schema::dropIfExists('enrollments');
        Schema::dropIfExists('courses');
        Schema::dropIfExists('course_sections');
        Schema::dropIfExists('course_public_revision');
        Schema::dropIfExists('course_posts');
        Schema::dropIfExists('course_mentors');
        Schema::dropIfExists('course_categories');
        Schema::dropIfExists('contact_messages');
        Schema::dropIfExists('certificates');
        Schema::dropIfExists('blog_posts');
        Schema::dropIfExists('blog_categories');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('assignment_submissions');
        Schema::dropIfExists('app_settings');
        Schema::dropIfExists('announcements');
    }
};

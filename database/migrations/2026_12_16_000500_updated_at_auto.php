<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Postgres had set_updated_at triggers; MariaDB does the same with ON UPDATE. */
return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            'announcements',
            'app_settings',
            'assignment_submissions',
            'blog_categories',
            'blog_posts',
            'contact_messages',
            'course_categories',
            'course_posts',
            'course_public_revision',
            'course_sections',
            'courses',
            'enrollments',
            'faqs',
            'home_sections',
            'integration_credentials',
            'lessons',
            'live_sessions',
            'membership_plans',
            'memberships',
            'mentor_compensation_terms',
            'mentor_earnings',
            'mentor_payout_accounts',
            'mentor_payouts',
            'mentors',
            'message_outbox',
            'message_templates',
            'nav_items',
            'orders',
            'pages',
            'payment_attempts',
            'profiles',
            'quiz_questions',
            'redirects',
            'refund_requests',
            'roles',
            'site_settings',
            'support_abuse_windows',
            'support_contact_events',
            'support_guest_access',
            'support_presence',
            'support_saved_replies',
            'support_settings',
            'support_tickets',
            'testimonials',
            'tracking_settings',
            'visitor_consent',
        ] as $table) {
            DB::statement("ALTER TABLE `{$table}` MODIFY `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)");
        }
    }

    public function down(): void
    {
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Postgres gen_random_uuid() defaults -> MariaDB expression defaults, so inserts without an id keep working. */
return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            ['announcements', 'id'],
            ['assignment_submissions', 'id'],
            ['blog_categories', 'id'],
            ['blog_posts', 'id'],
            ['certificates', 'id'],
            ['contact_messages', 'id'],
            ['course_categories', 'id'],
            ['course_posts', 'id'],
            ['course_sections', 'id'],
            ['courses', 'id'],
            ['enrollments', 'id'],
            ['faqs', 'id'],
            ['finance_adjustments', 'id'],
            ['lessons', 'id'],
            ['live_sessions', 'id'],
            ['membership_plans', 'id'],
            ['memberships', 'id'],
            ['mentor_earnings', 'id'],
            ['mentor_payouts', 'id'],
            ['mentors', 'id'],
            ['message_outbox', 'id'],
            ['nav_items', 'id'],
            ['orders', 'id'],
            ['page_versions', 'id'],
            ['pages', 'id'],
            ['payment_attempts', 'id'],
            ['quiz_attempts', 'id'],
            ['quiz_questions', 'id'],
            ['redirects', 'id'],
            ['refund_requests', 'id'],
            ['roles', 'id'],
            ['support_saved_replies', 'id'],
            ['support_tickets', 'id'],
            ['testimonials', 'id'],
            ['ticket_messages', 'id'],
            ['user_roles', 'id'],
            ['visitor_consent', 'id'],
        ] as [$table, $column]) {
            DB::statement("ALTER TABLE `{$table}` ALTER COLUMN `{$column}` SET DEFAULT (UUID())");
        }
    }

    public function down(): void
    {
    }
};

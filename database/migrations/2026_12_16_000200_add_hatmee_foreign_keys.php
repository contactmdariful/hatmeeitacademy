<?php

// GENERATED from live Supabase foreign keys.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('announcements', function (Blueprint $t) { $t->foreign(['course_id'], 'announcements_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('assignment_submissions', function (Blueprint $t) { $t->foreign(['course_id'], 'assignment_submissions_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('assignment_submissions', function (Blueprint $t) { $t->foreign(['lesson_id'], 'assignment_submissions_lesson_id_fk')->references(['id'])->on('lessons')->cascadeOnDelete(); });
        Schema::table('assignment_submissions', function (Blueprint $t) { $t->foreign(['user_id'], 'assignment_submissions_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('blog_posts', function (Blueprint $t) { $t->foreign(['category_id'], 'blog_posts_category_id_fk')->references(['id'])->on('blog_categories')->nullOnDelete(); });
        Schema::table('certificates', function (Blueprint $t) { $t->foreign(['course_id'], 'certificates_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('certificates', function (Blueprint $t) { $t->foreign(['user_id'], 'certificates_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('course_mentors', function (Blueprint $t) { $t->foreign(['course_id'], 'course_mentors_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('course_mentors', function (Blueprint $t) { $t->foreign(['mentor_id'], 'course_mentors_mentor_id_fk')->references(['id'])->on('mentors')->cascadeOnDelete(); });
        Schema::table('course_posts', function (Blueprint $t) { $t->foreign(['course_id'], 'course_posts_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('course_posts', function (Blueprint $t) { $t->foreign(['parent_id'], 'course_posts_parent_id_fk')->references(['id'])->on('course_posts')->cascadeOnDelete(); });
        Schema::table('course_posts', function (Blueprint $t) { $t->foreign(['user_id'], 'course_posts_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('course_sections', function (Blueprint $t) { $t->foreign(['course_id'], 'course_sections_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('courses', function (Blueprint $t) { $t->foreign(['category_id'], 'courses_category_id_fk')->references(['id'])->on('course_categories')->nullOnDelete(); });
        Schema::table('enrollments', function (Blueprint $t) { $t->foreign(['course_id'], 'enrollments_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('enrollments', function (Blueprint $t) { $t->foreign(['user_id'], 'enrollments_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('finance_adjustments', function (Blueprint $t) { $t->foreign(['order_id'], 'finance_adjustments_order_id_fk')->references(['id'])->on('orders')->restrictOnDelete(); });
        Schema::table('lesson_progress', function (Blueprint $t) { $t->foreign(['course_id'], 'lesson_progress_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('lesson_progress', function (Blueprint $t) { $t->foreign(['lesson_id'], 'lesson_progress_lesson_id_fk')->references(['id'])->on('lessons')->cascadeOnDelete(); });
        Schema::table('lesson_progress', function (Blueprint $t) { $t->foreign(['user_id'], 'lesson_progress_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('lessons', function (Blueprint $t) { $t->foreign(['course_id'], 'lessons_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('lessons', function (Blueprint $t) { $t->foreign(['section_id'], 'lessons_section_id_fk')->references(['id'])->on('course_sections')->nullOnDelete(); });
        Schema::table('live_sessions', function (Blueprint $t) { $t->foreign(['course_id'], 'live_sessions_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('memberships', function (Blueprint $t) { $t->foreign(['plan_id'], 'memberships_plan_id_fk')->references(['id'])->on('membership_plans')->restrictOnDelete(); });
        Schema::table('memberships', function (Blueprint $t) { $t->foreign(['user_id'], 'memberships_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('mentor_compensation_terms', function (Blueprint $t) { $t->foreign(['course_id'], 'mentor_compensation_terms_course_id_fk')->references(['id'])->on('courses')->restrictOnDelete(); });
        Schema::table('mentor_compensation_terms', function (Blueprint $t) { $t->foreign(['mentor_id'], 'mentor_compensation_terms_mentor_id_fk')->references(['id'])->on('mentors')->restrictOnDelete(); });
        Schema::table('mentor_earnings', function (Blueprint $t) { $t->foreign(['attempt_id'], 'mentor_earnings_attempt_id_fk')->references(['id'])->on('payment_attempts')->restrictOnDelete(); });
        Schema::table('mentor_earnings', function (Blueprint $t) { $t->foreign(['course_id'], 'mentor_earnings_course_id_fk')->references(['id'])->on('courses')->restrictOnDelete(); });
        Schema::table('mentor_earnings', function (Blueprint $t) { $t->foreign(['mentor_id'], 'mentor_earnings_mentor_id_fk')->references(['id'])->on('mentors')->restrictOnDelete(); });
        Schema::table('mentor_earnings', function (Blueprint $t) { $t->foreign(['order_id'], 'mentor_earnings_order_id_fk')->references(['id'])->on('orders')->restrictOnDelete(); });
        Schema::table('mentor_earnings', function (Blueprint $t) { $t->foreign(['source_id'], 'mentor_earnings_source_id_fk')->references(['id'])->on('mentor_earnings')->restrictOnDelete(); });
        Schema::table('mentor_payout_accounts', function (Blueprint $t) { $t->foreign(['mentor_id'], 'mentor_payout_accounts_mentor_id_fk')->references(['id'])->on('mentors')->restrictOnDelete(); });
        Schema::table('mentor_payouts', function (Blueprint $t) { $t->foreign(['course_id'], 'mentor_payouts_course_id_fk')->references(['id'])->on('courses')->nullOnDelete(); });
        Schema::table('mentor_payouts', function (Blueprint $t) { $t->foreign(['mentor_id'], 'mentor_payouts_mentor_id_fk')->references(['id'])->on('mentors')->restrictOnDelete(); });
        Schema::table('message_outbox', function (Blueprint $t) { $t->foreign(['user_id'], 'message_outbox_user_id_fk')->references(['id'])->on('profiles')->nullOnDelete(); });
        Schema::table('orders', function (Blueprint $t) { $t->foreign(['course_id'], 'orders_course_id_fk')->references(['id'])->on('courses')->restrictOnDelete(); });
        Schema::table('orders', function (Blueprint $t) { $t->foreign(['plan_id'], 'orders_plan_id_fk')->references(['id'])->on('membership_plans'); });
        Schema::table('orders', function (Blueprint $t) { $t->foreign(['user_id'], 'orders_user_id_fk')->references(['id'])->on('profiles')->restrictOnDelete(); });
        Schema::table('payment_attempts', function (Blueprint $t) { $t->foreign(['order_id'], 'payment_attempts_order_id_fk')->references(['id'])->on('orders')->cascadeOnDelete(); });
        Schema::table('profiles', function (Blueprint $t) { $t->foreign(['id'], 'profiles_id_fk')->references(['id'])->on('users')->cascadeOnDelete(); });
        Schema::table('quiz_attempts', function (Blueprint $t) { $t->foreign(['course_id'], 'quiz_attempts_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('quiz_attempts', function (Blueprint $t) { $t->foreign(['lesson_id'], 'quiz_attempts_lesson_id_fk')->references(['id'])->on('lessons')->cascadeOnDelete(); });
        Schema::table('quiz_attempts', function (Blueprint $t) { $t->foreign(['user_id'], 'quiz_attempts_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('quiz_questions', function (Blueprint $t) { $t->foreign(['lesson_id'], 'quiz_questions_lesson_id_fk')->references(['id'])->on('lessons')->cascadeOnDelete(); });
        Schema::table('refund_requests', function (Blueprint $t) { $t->foreign(['order_id'], 'refund_requests_order_id_fk')->references(['id'])->on('orders')->cascadeOnDelete(); });
        Schema::table('refund_requests', function (Blueprint $t) { $t->foreign(['user_id'], 'refund_requests_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('role_permissions', function (Blueprint $t) { $t->foreign(['permission_key'], 'role_permissions_permission_key_fk')->references(['key'])->on('permissions')->cascadeOnDelete(); });
        Schema::table('role_permissions', function (Blueprint $t) { $t->foreign(['role_id'], 'role_permissions_role_id_fk')->references(['id'])->on('roles')->cascadeOnDelete(); });
        Schema::table('student_message_reads', function (Blueprint $t) { $t->foreign(['user_id'], 'student_message_reads_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('support_contact_events', function (Blueprint $t) { $t->foreign(['consent_id'], 'support_contact_events_consent_id_fk')->references(['id'])->on('visitor_consent'); });
        Schema::table('support_guest_access', function (Blueprint $t) { $t->foreign(['ticket_id'], 'support_guest_access_ticket_id_fk')->references(['id'])->on('support_tickets')->cascadeOnDelete(); });
        Schema::table('support_presence', function (Blueprint $t) { $t->foreign(['user_id'], 'support_presence_user_id_fk')->references(['id'])->on('profiles'); });
        Schema::table('support_tickets', function (Blueprint $t) { $t->foreign(['assigned_to'], 'support_tickets_assigned_to_fk')->references(['id'])->on('profiles')->nullOnDelete(); });
        Schema::table('support_tickets', function (Blueprint $t) { $t->foreign(['membership_id'], 'support_tickets_membership_id_fk')->references(['id'])->on('memberships')->nullOnDelete(); });
        Schema::table('support_tickets', function (Blueprint $t) { $t->foreign(['user_id'], 'support_tickets_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
        Schema::table('ticket_messages', function (Blueprint $t) { $t->foreign(['author_id'], 'ticket_messages_author_id_fk')->references(['id'])->on('profiles')->nullOnDelete(); });
        Schema::table('ticket_messages', function (Blueprint $t) { $t->foreign(['ticket_id'], 'ticket_messages_ticket_id_fk')->references(['id'])->on('support_tickets')->cascadeOnDelete(); });
        Schema::table('user_roles', function (Blueprint $t) { $t->foreign(['role_id'], 'user_roles_role_id_fk')->references(['id'])->on('roles')->cascadeOnDelete(); });
        Schema::table('user_roles', function (Blueprint $t) { $t->foreign(['user_id'], 'user_roles_user_id_fk')->references(['id'])->on('users')->cascadeOnDelete(); });
        Schema::table('wishlist_items', function (Blueprint $t) { $t->foreign(['course_id'], 'wishlist_items_course_id_fk')->references(['id'])->on('courses')->cascadeOnDelete(); });
        Schema::table('wishlist_items', function (Blueprint $t) { $t->foreign(['user_id'], 'wishlist_items_user_id_fk')->references(['id'])->on('profiles')->cascadeOnDelete(); });
    }

    public function down(): void
    {
        // foreign keys are dropped together with their tables
    }
};

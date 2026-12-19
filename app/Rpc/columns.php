<?php

// Generated from the live Supabase schema: column kinds that need conversion between MariaDB and the JSON the UI expects.
return [
"announcements" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"app_settings" => [
"config" => "json",
"created_at" => "ts",
"updated_at" => "ts"
],
"assignment_submissions" => [
"grade" => "int",
"graded_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"audit_logs" => [
"id" => "int",
"details" => "json",
"created_at" => "ts"
],
"blog_categories" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"blog_posts" => [
"published_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"certificates" => [
"issued_at" => "ts",
"revoked" => "bool"
],
"contact_messages" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"course_categories" => [
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"course_posts" => [
"is_staff" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"course_public_revision" => [
"id" => "int",
"version" => "int",
"updated_at" => "ts"
],
"course_sections" => [
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"courses" => [
"enrollment_closed" => "bool",
"page_sections" => "json",
"price" => "num",
"sale_price" => "num",
"access_days" => "int",
"is_featured" => "bool",
"published_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts",
"offer_ends_at" => "ts",
"tags" => "json",
"scheduled_at" => "ts",
"home_order" => "int"
],
"enrollments" => [
"expires_at" => "ts",
"completed_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"faqs" => [
"sort_order" => "int",
"is_published" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"finance_adjustments" => [
"amount" => "num",
"created_at" => "ts"
],
"home_sections" => [
"sort_order" => "int",
"is_enabled" => "bool",
"items" => "json",
"created_at" => "ts",
"updated_at" => "ts"
],
"integration_credentials" => [
"updated_at" => "ts",
"key_version" => "int",
"row_version" => "int"
],
"lesson_progress" => [
"completed_at" => "ts"
],
"lessons" => [
"duration_minutes" => "int",
"is_preview" => "bool",
"is_published" => "bool",
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts",
"pass_percent" => "int",
"drip_days" => "int"
],
"live_sessions" => [
"starts_at" => "ts",
"duration_minutes" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"membership_plans" => [
"price" => "num",
"ticket_limit" => "int",
"response_hours" => "int",
"is_published" => "bool",
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"memberships" => [
"starts_at" => "ts",
"expires_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"mentor_compensation_terms" => [
"percentage" => "num",
"hold_days" => "int",
"settlement_days" => "int",
"enabled" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"mentor_earnings" => [
"percentage" => "num",
"eligible_revenue" => "num",
"amount" => "num",
"eligible_at" => "ts",
"approved_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"mentor_payout_accounts" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"mentor_payouts" => [
"amount" => "num",
"paid_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts",
"approved_at" => "ts",
"ledger_backed" => "bool"
],
"mentors" => [
"is_published" => "bool",
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"message_outbox" => [
"attempts" => "int",
"next_attempt_at" => "ts",
"sent_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"message_templates" => [
"is_active" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"nav_items" => [
"sort_order" => "int",
"is_active" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"orders" => [
"amount" => "num",
"paid_at" => "ts",
"refunded_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"page_versions" => [
"version" => "int",
"snapshot" => "json",
"created_at" => "ts"
],
"pages" => [
"published_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts",
"about_content" => "json"
],
"payment_attempts" => [
"amount" => "num",
"raw" => "json",
"verified_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"profiles" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"quiz_attempts" => [
"score" => "int",
"total" => "int",
"passed" => "bool",
"answers" => "json",
"created_at" => "ts"
],
"quiz_questions" => [
"options" => "json",
"correct_index" => "int",
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"redirects" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"refund_requests" => [
"reviewed_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"roles" => [
"is_system" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"site_settings" => [
"id" => "int",
"social_links" => "json",
"created_at" => "ts",
"updated_at" => "ts",
"theme_settings" => "json",
"contact_page" => "json"
],
"student_message_reads" => [
"seen_at" => "ts"
],
"support_abuse_windows" => [
"window_start" => "ts",
"hits" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"support_contact_events" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"support_guest_access" => [
"expires_at" => "ts",
"revoked_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"support_presence" => [
"available" => "bool",
"heartbeat_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts"
],
"support_saved_replies" => [
"created_at" => "ts",
"updated_at" => "ts"
],
"support_settings" => [
"id" => "int",
"enabled" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"support_tickets" => [
"due_at" => "ts",
"first_response_at" => "ts",
"last_activity_at" => "ts",
"created_at" => "ts",
"updated_at" => "ts",
"email_notifications" => "bool",
"customer_seen_at" => "ts",
"staff_seen_at" => "ts"
],
"testimonials" => [
"is_featured" => "bool",
"is_published" => "bool",
"sort_order" => "int",
"created_at" => "ts",
"updated_at" => "ts"
],
"ticket_messages" => [
"is_staff" => "bool",
"is_internal" => "bool",
"created_at" => "ts"
],
"tracking_events" => [
"id" => "int",
"created_at" => "ts"
],
"tracking_settings" => [
"id" => "int",
"enabled" => "bool",
"require_consent" => "bool",
"updated_at" => "ts"
],
"user_roles" => [
"created_at" => "ts"
],
"visitor_consent" => [
"analytics" => "bool",
"advertising" => "bool",
"created_at" => "ts",
"updated_at" => "ts"
],
"wishlist_items" => [
"created_at" => "ts"
]
];

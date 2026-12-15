<?php

// GENERATED from live CHECK constraints (translated to MySQL/MariaDB syntax).

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE `app_settings` ADD CONSTRAINT `app_settings_section_check` CHECK ((section IN (\'seo\', \'pwa\')))');
        DB::statement('ALTER TABLE `blog_posts` ADD CONSTRAINT `blog_posts_status_check` CHECK ((status IN (\'draft\', \'published\', \'archived\')))');
        DB::statement('ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_email_check` CHECK (((char_length(email) >= 5) AND (char_length(email) <= 255)))');
        DB::statement('ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_message_check` CHECK (((char_length(message) >= 5) AND (char_length(message) <= 3000)))');
        DB::statement('ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_name_check` CHECK (((char_length(name) >= 2) AND (char_length(name) <= 100)))');
        DB::statement('ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_phone_check` CHECK ((char_length(phone) <= 30))');
        DB::statement('ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_status_check` CHECK ((status IN (\'new\', \'read\', \'closed\')))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_access_days_check` CHECK (((access_days IS NULL) OR (access_days > 0)))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_delivery_check` CHECK ((delivery IN (\'recorded\', \'live\', \'hybrid\')))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_home_order_check` CHECK ((home_order > 0))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_level_check` CHECK ((level IN (\'beginner\', \'intermediate\', \'advanced\', \'all\')))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_price_check` CHECK ((price >= 0))');
        DB::statement('ALTER TABLE `courses` ADD CONSTRAINT `courses_sale_price_check` CHECK (((sale_price IS NULL) OR (sale_price >= 0)))');
        DB::statement('ALTER TABLE `finance_adjustments` ADD CONSTRAINT `finance_adjustments_amount_check` CHECK ((amount <> 0))');
        DB::statement('ALTER TABLE `finance_adjustments` ADD CONSTRAINT `finance_adjustments_kind_check` CHECK ((kind IN (\'income\', \'expense\', \'correction\')))');
        DB::statement('ALTER TABLE `finance_adjustments` ADD CONSTRAINT `finance_adjustments_reason_check` CHECK ((char_length(trim(reason)) >= 5))');
        DB::statement('ALTER TABLE `home_sections` ADD CONSTRAINT `home_sections_items_check` CHECK ((JSON_TYPE(items) = \'ARRAY\'))');
        DB::statement('ALTER TABLE `integration_credentials` ADD CONSTRAINT `integration_credentials_name_check` CHECK ((name REGEXP \'^[A-Z0-9_]{2,64}$\'))');
        DB::statement('ALTER TABLE `membership_plans` ADD CONSTRAINT `membership_plans_period_check` CHECK ((period IN (\'monthly\', \'six_monthly\', \'yearly\')))');
        DB::statement('ALTER TABLE `membership_plans` ADD CONSTRAINT `membership_plans_price_check` CHECK ((price >= 0))');
        DB::statement('ALTER TABLE `membership_plans` ADD CONSTRAINT `membership_plans_response_hours_check` CHECK ((response_hours > 0))');
        DB::statement('ALTER TABLE `membership_plans` ADD CONSTRAINT `membership_plans_ticket_limit_check` CHECK (((ticket_limit IS NULL) OR (ticket_limit > 0)))');
        DB::statement('ALTER TABLE `memberships` ADD CONSTRAINT `memberships_source_check` CHECK ((source IN (\'payment\', \'staff\')))');
        DB::statement('ALTER TABLE `memberships` ADD CONSTRAINT `memberships_status_check` CHECK ((status IN (\'active\', \'cancelled\')))');
        DB::statement('ALTER TABLE `mentor_payouts` ADD CONSTRAINT `mentor_payouts_amount_check` CHECK ((amount >= 0))');
        DB::statement('ALTER TABLE `mentor_payouts` ADD CONSTRAINT `mentor_payouts_check` CHECK ((period_end >= period_start))');
        DB::statement('ALTER TABLE `message_outbox` ADD CONSTRAINT `message_outbox_channel_check` CHECK ((channel IN (\'email\', \'sms\')))');
        DB::statement('ALTER TABLE `message_outbox` ADD CONSTRAINT `message_outbox_status_check` CHECK ((status IN (\'queued\', \'sent\', \'failed\', \'skipped\')))');
        DB::statement('ALTER TABLE `message_templates` ADD CONSTRAINT `message_templates_channel_check` CHECK ((channel IN (\'email\', \'sms\')))');
        DB::statement('ALTER TABLE `nav_items` ADD CONSTRAINT `nav_items_location_check` CHECK ((location IN (\'header\', \'footer\', \'footer_explore\', \'footer_support\', \'footer_policies\')))');
        DB::statement('ALTER TABLE `orders` ADD CONSTRAINT `orders_amount_check` CHECK ((amount > 0))');
        DB::statement('ALTER TABLE `orders` ADD CONSTRAINT `orders_one_item` CHECK (((course_id IS NULL) <> (plan_id IS NULL)))');
        DB::statement('ALTER TABLE `pages` ADD CONSTRAINT `about_content_object` CHECK (((about_content IS NULL) OR (JSON_TYPE(about_content) = \'OBJECT\')))');
        DB::statement('ALTER TABLE `pages` ADD CONSTRAINT `pages_status_check` CHECK ((status IN (\'draft\', \'published\', \'archived\')))');
        DB::statement('ALTER TABLE `site_settings` ADD CONSTRAINT `contact_page_object` CHECK ((JSON_TYPE(contact_page) = \'OBJECT\'))');
        DB::statement('ALTER TABLE `site_settings` ADD CONSTRAINT `site_settings_id_check` CHECK ((id = 1))');
        DB::statement('ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_priority_check` CHECK ((priority IN (\'low\', \'normal\', \'high\', \'urgent\')))');
        DB::statement('ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_status_check` CHECK ((status IN (\'open\', \'waiting_customer\', \'resolved\', \'closed\')))');
        DB::statement('ALTER TABLE `testimonials` ADD CONSTRAINT `testimonials_kind_check` CHECK ((kind IN (\'text\', \'video\')))');
        DB::statement('ALTER TABLE `tracking_settings` ADD CONSTRAINT `tracking_settings_id_check` CHECK ((id = 1))');
    }

    public function down(): void
    {
    }
};

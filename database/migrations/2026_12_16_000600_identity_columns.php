<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Postgres identity columns -> MariaDB AUTO_INCREMENT. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['audit_logs', 'tracking_events'] as $table) {
            DB::statement("ALTER TABLE `{$table}` MODIFY `id` BIGINT NOT NULL AUTO_INCREMENT");
        }
    }

    public function down(): void
    {
    }
};

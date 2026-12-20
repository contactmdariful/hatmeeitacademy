<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tracking_settings', 'clarity_id')) {
            Schema::table('tracking_settings', fn (Blueprint $t) => $t->string('clarity_id', 40)->nullable());
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('tracking_settings', 'clarity_id')) {
            Schema::table('tracking_settings', fn (Blueprint $t) => $t->dropColumn('clarity_id'));
        }
    }
};

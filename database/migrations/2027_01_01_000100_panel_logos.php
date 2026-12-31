<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Separate logos for the admin and student panels (the website logo is white artwork for dark pages). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('site_settings', 'admin_logo_url')) {
            Schema::table('site_settings', function (Blueprint $t) {
                $t->string('admin_logo_url', 500)->nullable();
                $t->string('student_logo_url', 500)->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::table('site_settings', fn (Blueprint $t) => $t->dropColumn(['admin_logo_url', 'student_logo_url']));
    }
};

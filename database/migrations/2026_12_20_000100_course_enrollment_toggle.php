<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Lets admins pause new enrolments for one course, with an optional note shown on its page. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('courses', 'enrollment_closed')) {
            Schema::table('courses', function (Blueprint $t) {
                $t->boolean('enrollment_closed')->default(false);
                $t->string('enrollment_closed_note', 300)->default('');
            });
        }
    }

    public function down(): void
    {
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn(['enrollment_closed', 'enrollment_closed_note']));
    }
};

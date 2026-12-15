<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Cohorts (batches) for live courses, per-batch live classes and attendance. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('batches')) {
            Schema::create('batches', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('course_id', 36);
                $t->string('name', 150);
                $t->date('starts_on')->nullable();
                $t->date('ends_on')->nullable();
                $t->unsignedInteger('capacity')->nullable();
                $t->string('status', 20)->default('upcoming'); // upcoming | running | completed
                $t->string('schedule_text', 255)->default(''); // e.g. "Sat & Tue, 8:30 PM"
                $t->timestamp('created_at')->useCurrent();
                $t->timestamp('updated_at')->useCurrent()->useCurrentOnUpdate();
                $t->foreign('course_id')->references('id')->on('courses')->cascadeOnDelete();
                $t->index(['course_id', 'status']);
            });
        }
        if (! Schema::hasTable('batch_students')) {
            Schema::create('batch_students', function (Blueprint $t) {
                $t->char('batch_id', 36);
                $t->char('user_id', 36);
                $t->timestamp('joined_at')->useCurrent();
                $t->primary(['batch_id', 'user_id']);
                $t->index('user_id');
                $t->foreign('batch_id')->references('id')->on('batches')->cascadeOnDelete();
                $t->foreign('user_id')->references('id')->on('profiles')->cascadeOnDelete();
            });
        }
        if (! Schema::hasColumn('live_sessions', 'batch_id')) {
            Schema::table('live_sessions', function (Blueprint $t) {
                $t->char('batch_id', 36)->nullable()->after('course_id');
                $t->index('batch_id');
            });
        }
        if (! Schema::hasTable('live_attendance')) {
            Schema::create('live_attendance', function (Blueprint $t) {
                $t->char('session_id', 36);
                $t->char('user_id', 36);
                $t->string('status', 10)->default('present'); // present | late | absent
                $t->string('source', 10)->default('join');    // join (clicked Join) | manual
                $t->timestamp('joined_at')->nullable();
                $t->primary(['session_id', 'user_id']);
                $t->index('user_id');
                $t->foreign('session_id')->references('id')->on('live_sessions')->cascadeOnDelete();
                $t->foreign('user_id')->references('id')->on('profiles')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('live_attendance');
        Schema::dropIfExists('batch_students');
        Schema::dropIfExists('batches');
    }
};

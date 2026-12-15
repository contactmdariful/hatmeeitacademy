<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Resume positions, personal notes/bookmarks, and lesson-level questions in the course discussion. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('lesson_watch')) {
            Schema::create('lesson_watch', function (Blueprint $t) {
                $t->char('user_id', 36);
                $t->char('lesson_id', 36);
                $t->char('course_id', 36);
                $t->unsignedInteger('position')->default(0);
                $t->unsignedInteger('duration')->default(0);
                $t->unsignedInteger('watched')->default(0); // seconds actually played (not skipped)
                $t->timestamp('updated_at')->useCurrent();
                $t->primary(['user_id', 'lesson_id']);
                $t->index(['user_id', 'course_id', 'updated_at']);
            });
        }
        if (! Schema::hasTable('lesson_notes')) {
            Schema::create('lesson_notes', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('user_id', 36);
                $t->char('course_id', 36);
                $t->char('lesson_id', 36);
                $t->unsignedInteger('position')->nullable();
                $t->text('body');
                $t->timestamps();
                $t->index(['user_id', 'lesson_id']);
                $t->index(['user_id', 'course_id']);
            });
        }
        Schema::table('course_posts', function (Blueprint $t) {
            if (! Schema::hasColumn('course_posts', 'lesson_id')) {
                $t->char('lesson_id', 36)->nullable()->index();
            }
        });
    }

    public function down(): void
    {
        Schema::table('course_posts', fn (Blueprint $t) => $t->dropColumn('lesson_id'));
        Schema::dropIfExists('lesson_notes');
        Schema::dropIfExists('lesson_watch');
    }
};

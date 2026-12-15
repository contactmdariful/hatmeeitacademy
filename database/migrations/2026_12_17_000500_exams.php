<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Question bank and timed exams (server-enforced timer, random picks, limited attempts). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('bank_questions')) {
            Schema::create('bank_questions', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('course_id', 36);
                $t->text('question');
                $t->json('options');
                $t->unsignedTinyInteger('correct_index')->default(0);
                $t->text('explanation')->nullable();
                $t->string('topic', 100)->default('');
                $t->timestamp('created_at')->useCurrent();
                $t->foreign('course_id')->references('id')->on('courses')->cascadeOnDelete();
                $t->index(['course_id', 'topic']);
            });
        }
        if (! Schema::hasTable('exams')) {
            Schema::create('exams', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('course_id', 36);
                $t->string('title', 200);
                $t->text('instructions')->nullable();
                $t->unsignedSmallInteger('duration_minutes')->default(30);
                $t->unsignedTinyInteger('pass_percent')->default(60);
                $t->unsignedTinyInteger('max_attempts')->default(1);
                $t->unsignedSmallInteger('question_count')->default(10); // random draw from the bank
                $t->boolean('show_answers')->default(true);
                $t->boolean('is_published')->default(false);
                $t->boolean('required_for_certificate')->default(false);
                $t->timestamp('created_at')->useCurrent();
                $t->timestamp('updated_at')->useCurrent()->useCurrentOnUpdate();
                $t->foreign('course_id')->references('id')->on('courses')->cascadeOnDelete();
            });
        }
        if (! Schema::hasTable('exam_attempts')) {
            Schema::create('exam_attempts', function (Blueprint $t) {
                $t->char('id', 36)->primary();
                $t->char('exam_id', 36);
                $t->char('user_id', 36);
                $t->json('question_ids');
                $t->json('answers')->nullable();
                $t->timestamp('started_at')->useCurrent();
                $t->timestamp('submitted_at')->nullable();
                $t->unsignedSmallInteger('score')->nullable();
                $t->unsignedSmallInteger('total')->default(0);
                $t->boolean('passed')->default(false);
                $t->index(['exam_id', 'user_id']);
                $t->foreign('exam_id')->references('id')->on('exams')->cascadeOnDelete();
                $t->foreign('user_id')->references('id')->on('profiles')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('exam_attempts');
        Schema::dropIfExists('exams');
        Schema::dropIfExists('bank_questions');
    }
};

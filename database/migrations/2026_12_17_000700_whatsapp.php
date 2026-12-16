<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_messages', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('event_key', 191)->unique();
            $t->string('kind', 60);
            $t->char('user_id', 36)->nullable()->index();
            $t->string('phone', 20);
            $t->text('body');
            $t->string('status', 20)->default('queued');
            $t->unsignedTinyInteger('attempts')->default(0);
            $t->string('last_error', 255)->nullable();
            $t->dateTime('next_attempt_at')->useCurrent();
            $t->dateTime('sent_at')->nullable();
            $t->dateTime('created_at')->useCurrent();
            $t->index(['status', 'next_attempt_at']);
        });
        Schema::create('whatsapp_otps', function (Blueprint $t) {
            $t->id();
            $t->string('phone', 20);
            $t->string('purpose', 20);
            $t->char('code_hash', 64);
            $t->unsignedTinyInteger('attempts')->default(0);
            $t->dateTime('expires_at');
            $t->unique(['phone', 'purpose']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_otps');
        Schema::dropIfExists('whatsapp_messages');
    }
};

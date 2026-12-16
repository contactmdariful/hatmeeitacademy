<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_campaigns', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('body');
            $t->unsignedSmallInteger('gap_seconds');
            $t->string('status', 20); // scheduled | running | paused | done | cancelled
            $t->string('note', 255)->nullable();
            $t->dateTime('start_at');
            $t->dateTime('next_send_at');
            $t->char('created_by', 36)->nullable();
            $t->dateTime('created_at')->useCurrent();
            $t->index('status');
        });
        Schema::create('whatsapp_campaign_recipients', function (Blueprint $t) {
            $t->id();
            $t->char('campaign_id', 36);
            $t->char('user_id', 36);
            $t->string('phone', 20);
            $t->string('status', 20)->default('queued'); // queued | sending | sent | failed | no_whatsapp
            $t->dateTime('sent_at')->nullable()->index();
            $t->unique(['campaign_id', 'phone']);
            $t->index(['campaign_id', 'status']);
            $t->foreign('campaign_id')->references('id')->on('whatsapp_campaigns')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_campaign_recipients');
        Schema::dropIfExists('whatsapp_campaigns');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('message_campaigns')) {
            return;
        }
        Schema::create('message_campaigns', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('name', 200);
            $t->string('audience', 60);
            $t->boolean('send_email')->default(false);
            $t->boolean('send_sms')->default(false);
            $t->text('email_subject')->nullable();
            $t->text('email_body')->nullable();
            $t->text('sms_body')->nullable();
            $t->integer('recipients_email')->default(0);
            $t->integer('recipients_sms')->default(0);
            $t->uuid('created_by')->nullable();
            $t->dateTime('created_at', 6)->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('message_campaigns');
    }
};

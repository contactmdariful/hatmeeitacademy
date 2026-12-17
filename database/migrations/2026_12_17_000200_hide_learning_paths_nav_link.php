<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('nav_items')
            ->whereIn('url', ['/categories', '/categories/', 'https://hatmeeitacademy.com/categories', 'https://hatmeeitacademy.com/categories/'])
            ->update(['is_active' => 0]);
    }

    public function down(): void {}
};

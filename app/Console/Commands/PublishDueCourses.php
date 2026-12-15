<?php

namespace App\Console\Commands;

use App\Support\Cms;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Port of publish_due_courses: scheduled courses go live when scheduled_at has passed. */
class PublishDueCourses extends Command
{
    protected $signature = 'hatmee:publish-due';
    protected $description = 'Publish scheduled courses that are due';

    public function handle(): int
    {
        $ids = DB::table('courses')->where('status', 'scheduled')->whereNotNull('scheduled_at')->where('scheduled_at', '<=', now())->pluck('id');
        foreach ($ids as $id) {
            DB::table('courses')->where('id', $id)->where('status', 'scheduled')->update(['status' => 'published', 'published_at' => now()]);
            Cms::auditRow(null, 'update', 'courses', $id, 'published');
        }
        if ($ids->count()) {
            Cms::bumpRevision();
        }
        $this->info('published: '.$ids->count());
        return 0;
    }
}

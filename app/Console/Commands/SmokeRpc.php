<?php

namespace App\Console\Commands;

use App\Rpc\Ctx;
use App\Rpc\Registry;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Calls read-only RPC handlers directly against the real database and reports failures. */
class SmokeRpc extends Command
{
    protected $signature = 'hatmee:smoke {--as= : user id to call as}';
    protected $description = 'Smoke-test ported RPC handlers against the live database';

    public function handle(): int
    {
        $slug = DB::table('courses')->where('status', 'published')->value('slug');
        $mentor = DB::table('mentors')->where('is_published', 1)->value('slug');
        $post = DB::table('blog_posts')->where('status', 'published')->value('slug');
        $page = DB::table('pages')->where('status', 'published')->value('slug');
        $cat = DB::table('course_categories')->value('slug');
        $cases = [
            ['lib/public.functions:getHomePayload', null], ['lib/public.functions:getHome', null], ['lib/public.functions:getFooter', null],
            ['lib/public.functions:listCourses', []], ['lib/public.functions:listCourses', ['category' => $cat]], ['lib/public.functions:listCategories', null],
            ['lib/public.functions:getCourse', ['slug' => $slug]], ['lib/public.functions:listMentors', null], ['lib/public.functions:getMentor', ['slug' => $mentor]],
            ['lib/public.functions:listPosts', []], ['lib/public.functions:getPost', ['slug' => $post]], ['lib/public.functions:getPage', ['slug' => $page]],
            ['lib/public.functions:listFaqs', null], ['lib/public.functions:getNav', null], ['lib/public.functions:searchSite', ['q' => 'course']],
            ['lib/public.functions:resolveRedirect', ['path' => '/x']], ['public:courseRevision', null], ['lib/site.functions:getSiteSettings', null],
        ];
        $uid = $this->option('as');
        $bad = 0;
        foreach ($cases as [$id, $data]) {
            try {
                $r = Registry::handlers()[$id](new Ctx($uid), $data);
                $json = json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
                $this->line(sprintf('OK   %-48s %6d bytes  %s', $id, strlen($json), mb_substr($json, 0, 90)));
            } catch (\Throwable $e) {
                $bad++;
                $this->error("FAIL $id: ".$e->getMessage());
            }
        }
        $this->line('unported: '.count(Registry::unported()).' of '.count(Registry::inventory()['all']));
        return $bad ? 1 : 0;
    }
}

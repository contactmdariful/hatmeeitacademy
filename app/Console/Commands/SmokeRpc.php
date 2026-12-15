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
        // Read-only admin handlers, called as the first super admin found in the live data.
        $admin = $this->option('as') ?: DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')->where('r.key', 'super_admin')->value('ur.user_id');
        $today = now('UTC')->addHours(6)->format('Y-m-d');
        $from = now('UTC')->addHours(6)->subDays(30)->format('Y-m-d');
        $adminCases = [
            ['lib/admin-dashboard.functions:getDashboardDetails', ['from' => $from, 'to' => $today]],
            ['lib/course-builder.functions:listBuilderCourses', ['search' => '', 'status' => 'all', 'delivery' => 'all', 'category' => 'all', 'page' => 1]],
            ['lib/app-settings.functions:getPublicAppSettings', null], ['lib/staff-email.functions:getStaffEmailSettings', null],
            ['lib/integrations.functions:getIntegrationStatus', null], ['lib/integrations.functions:getProviderDetails', null], ['lib/integrations.functions:auditIntegrationCredentials', null],
            ['lib/comms.functions:adminCommsOverview', null], ['lib/comms.functions:adminTrackingOverview', null], ['lib/comms.functions:getTrackingConfig', null],
            ['lib/live-support-admin.functions:supportConfig', null], ['lib/live-support-admin.functions:savedSupportReplies', null],
            ['lib/students.functions:listStudents', ['search' => '', 'segment' => 'all', 'page' => 1, 'pageSize' => 10]],
            ['lib/finance.functions:getOpsOverview', null], ['lib/cms.functions:adminList', ['resource' => 'courses', 'page' => 1]],
        ];
        foreach ($adminCases as $c) {
            $cases[] = $c;
        }
        $uid = $admin;
        $bad = 0;
        foreach ($cases as [$id, $data]) {
            try {
                $r = Registry::handlers()[$id](new Ctx(str_starts_with($id, 'lib/public') || str_starts_with($id, 'public:') || str_starts_with($id, 'lib/site') ? null : $uid), $data);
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

<?php

namespace App\Console\Commands;

use App\Rpc\Handlers\AuthHandlers;
use App\Support\Cms;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use PDO;

/**
 * One-off, idempotent import of ONE Tutor LMS course (+ its enrolled students) from the old WordPress DB.
 * The WordPress database is only ever read. Prints counts only (no personal data, no passwords).
 */
class ImportWpCourse extends Command
{
    protected $signature = 'hatmee:import-wp-course {--wp-config=} {--course-id=3332} {--slug=landing-page-development-mastery-course} {--dry-run}';
    protected $description = 'Import a Tutor LMS course, its lessons and enrolled students from the old WordPress database (read-only).';

    private PDO $wp;
    private string $p;

    public function handle(): int
    {
        $cfg = (string) file_get_contents((string) $this->option('wp-config'));
        $get = fn ($k) => preg_match("/define\(\s*['\"]".$k."['\"]\s*,\s*['\"]([^'\"]*)['\"]/", $cfg, $m) ? $m[1] : null;
        preg_match('/\$table_prefix\s*=\s*[\'"]([^\'"]+)[\'"]/', $cfg, $pm);
        $this->p = $pm[1] ?? 'wp_';
        $this->wp = new PDO('mysql:host='.($get('DB_HOST') ?: 'localhost').';dbname='.$get('DB_NAME').';charset=utf8mb4', $get('DB_USER'), $get('DB_PASSWORD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $dry = (bool) $this->option('dry-run');
        $wpId = (int) $this->option('course-id');
        $p = $this->p;

        $c = $this->q("select * from {$p}posts where ID=? and post_type='courses'", [$wpId])[0] ?? null;
        if (! $c) {
            $this->error('WP course not found');
            return 1;
        }
        $meta = fn (int $id) => collect($this->q("select meta_key k, meta_value v from {$p}postmeta where post_id=?", [$id]))->pluck('v', 'k')->all();
        $cm = $meta($wpId);
        $dur = @unserialize($cm['_course_duration'] ?? '') ?: [];
        $durText = trim(($dur['hours'] ?? 0 ? ($dur['hours'].' ঘণ্টা ') : '').($dur['minutes'] ?? 0 ? ($dur['minutes'].' মিনিট') : ''));
        $lvl = ['beginner' => 'beginner', 'intermediate' => 'intermediate', 'expert' => 'advanced', 'all_levels' => 'all'][$cm['_tutor_course_level'] ?? 'all_levels'] ?? 'all';
        $cover = null;
        if (! empty($cm['_thumbnail_id'])) {
            $f = $this->q("select meta_value v from {$p}postmeta where post_id=? and meta_key='_wp_attached_file'", [(int) $cm['_thumbnail_id']])[0]['v'] ?? null;
            $cover = $f ? 'https://hatmeeitacademy.com/wp-content/uploads/'.$f : null;
        }
        $slug = (string) $this->option('slug');

        $stats = ['course_new' => 0, 'sections' => 0, 'lessons' => 0, 'lessons_video' => 0, 'users_new' => 0, 'users_existing' => 0, 'users_no_phone' => 0, 'phone_conflict' => 0, 'enroll_new' => 0, 'enroll_existing' => 0];

        DB::beginTransaction();
        try {
            $courseId = DB::table('courses')->where('slug', $slug)->value('id');
            if (! $courseId) {
                $courseId = (string) Str::uuid();
                $stats['course_new'] = 1;
                DB::table('courses')->insert([
                    'id' => $courseId, 'title' => $c['post_title'], 'slug' => $slug, 'subtitle' => '', 'description' => trim(html_entity_decode(strip_tags((string) $c['post_content']))),
                    'cover_url' => $cover, 'level' => $lvl, 'delivery' => 'recorded', 'price' => (float) ($cm['tutor_course_price'] ?? 0),
                    'sale_price' => ($cm['tutor_course_sale_price'] ?? '') !== '' ? (float) $cm['tutor_course_sale_price'] : null,
                    'duration_text' => $durText, 'status' => 'published', 'published_at' => now(), 'seo_title' => $c['post_title'],
                ]);
            }

            // sections + lessons
            $topics = $this->q("select ID, post_title, menu_order from {$p}posts where post_type='topics' and post_parent=? and post_status='publish' order by menu_order, ID", [$wpId]);
            $secOrder = 0;
            foreach ($topics as $t) {
                $secOrder++;
                $sid = DB::table('course_sections')->where('course_id', $courseId)->where('title', $t['post_title'])->value('id');
                if (! $sid) {
                    $sid = (string) Str::uuid();
                    DB::table('course_sections')->insert(['id' => $sid, 'course_id' => $courseId, 'title' => $t['post_title'], 'sort_order' => $secOrder]);
                    $stats['sections']++;
                }
                $lessons = $this->q("select ID, post_title, post_content, menu_order from {$p}posts where post_type='lesson' and post_status='publish' and post_parent=? order by menu_order, ID", [$t['ID']]);
                $lo = 0;
                foreach ($lessons as $l) {
                    $lo++;
                    if (DB::table('lessons')->where('section_id', $sid)->where('title', $l['post_title'])->exists()) {
                        continue;
                    }
                    $lm = $meta((int) $l['ID']);
                    $v = @unserialize($lm['_video'] ?? '') ?: [];
                    $url = trim((string) ($v['source_youtube'] ?? '')) ?: trim((string) ($v['source_external_url'] ?? ''));
                    if ($url === '' && ! empty($v['source_embedded']) && preg_match('~src=["\']([^"\']+)["\']~', (string) $v['source_embedded'], $m)) {
                        $url = $m[1];
                    }
                    $rt = $v['runtime'] ?? [];
                    $mins = (int) ($rt['hours'] ?? 0) * 60 + (int) ($rt['minutes'] ?? 0) + ((int) ($rt['seconds'] ?? 0) >= 30 ? 1 : 0);
                    if ($mins === 0 && ! empty($v['duration_sec'])) {
                        $mins = (int) round(((float) $v['duration_sec']) / 60);
                    }
                    $body = trim((string) $l['post_content']);
                    DB::table('lessons')->insert([
                        'id' => (string) Str::uuid(), 'course_id' => $courseId, 'section_id' => $sid, 'title' => $l['post_title'],
                        'lesson_type' => $url !== '' ? 'video' : 'text', 'video_url' => $url !== '' ? $url : null, 'body' => $body,
                        'duration_minutes' => $mins > 0 ? $mins : null, 'is_preview' => ! empty($lm['_is_preview']) && $lm['_is_preview'] !== '0', 'is_published' => true, 'sort_order' => $lo,
                    ]);
                    $stats['lessons']++;
                    $url !== '' && $stats['lessons_video']++;
                }
            }

            // students
            $role = DB::table('roles')->where('key', 'student')->value('id');
            $enr = $this->q("select post_author uid, min(post_date_gmt) d from {$p}posts where post_type='tutor_enrolled' and post_status='completed' and post_parent=? group by post_author", [$wpId]);
            foreach ($enr as $e) {
                $u = $this->q("select ID, user_email, display_name, user_registered from {$p}users where ID=?", [$e['uid']])[0] ?? null;
                $email = strtolower(trim((string) ($u['user_email'] ?? '')));
                if (! $u || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    $stats['skipped_no_email'] = ($stats['skipped_no_email'] ?? 0) + 1;
                    continue;
                }
                $um = collect($this->q("select meta_key k, meta_value v from {$p}usermeta where user_id=? and meta_key in ('billing_phone','phone_number','phone','mobile','shipping_phone','first_name','last_name','billing_first_name','billing_last_name')", [$u['ID']]))->pluck('v', 'k')->all();
                $phone = null;
                foreach (['billing_phone', 'phone_number', 'phone', 'mobile', 'shipping_phone'] as $k) {
                    if (! empty($um[$k]) && ($n = AuthHandlers::normalizePhone((string) $um[$k]))) {
                        $phone = $n;
                        break;
                    }
                }
                $name = trim(($um['billing_first_name'] ?? $um['first_name'] ?? '').' '.($um['billing_last_name'] ?? $um['last_name'] ?? '')) ?: trim((string) $u['display_name']);
                if (mb_strlen($name) < 2) {
                    $name = Str::before($email, '@');
                }
                $name = mb_substr($name, 0, 100);

                $uid = DB::table('users')->where('email', $email)->value('id');
                if ($uid) {
                    $stats['users_existing']++;
                } else {
                    if ($phone && DB::table('profiles')->where('phone', $phone)->exists()) {
                        $phone = null;
                        $stats['phone_conflict']++;
                    }
                    $phone || $stats['users_no_phone']++;
                    $uid = (string) Str::uuid();
                    $main = $phone ?: $email;                       // phone login password = the number
                    $alt = $phone ? Hash::make($email) : null;       // email login password = the email
                    DB::table('users')->insert(['id' => $uid, 'email' => $email, 'phone' => null, 'password' => Hash::make($main), 'alt_password' => $alt, 'email_verified_at' => now(),
                        'raw_user_meta_data' => json_encode(['full_name' => $name, 'phone' => $phone ?? '']), 'raw_app_meta_data' => json_encode(['provider' => 'email', 'providers' => ['email']]),
                        'created_at' => $u['user_registered'] ?: now(), 'updated_at' => now()]);
                    DB::table('profiles')->insert(['id' => $uid, 'full_name' => $name, 'email' => $email, 'phone' => $phone]);
                    DB::table('user_roles')->insert(['user_id' => $uid, 'role_id' => $role]);
                    $stats['users_new']++;
                }
                if (DB::table('enrollments')->where('user_id', $uid)->where('course_id', $courseId)->exists()) {
                    $stats['enroll_existing']++;
                } else {
                    DB::table('enrollments')->insert(['id' => (string) Str::uuid(), 'user_id' => $uid, 'course_id' => $courseId, 'status' => 'active', 'source' => 'import', 'note' => 'Imported from old WordPress site', 'created_at' => $e['d'] ?: now()]);
                    $stats['enroll_new']++;
                }
            }
            Cms::bumpRevision();
            $dry ? DB::rollBack() : DB::commit();
        } catch (\Throwable $ex) {
            DB::rollBack();
            $this->error('FAILED: '.get_class($ex).': '.mb_substr(preg_replace('/\s+/', ' ', $ex->getMessage()), 0, 300));
            return 1;
        }
        $this->info(($dry ? 'DRY-RUN ' : 'DONE ').json_encode($stats));
        return 0;
    }

    private function q(string $sql, array $a = []): array
    {
        $s = $this->wp->prepare($sql);
        $s->execute($a);
        return $s->fetchAll(PDO::FETCH_ASSOC);
    }
}

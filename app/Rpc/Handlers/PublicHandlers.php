<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Public (no-login) catalogue, content and contact endpoints — port of lib/public.functions.ts. */
class PublicHandlers
{
    private const CARD = ['id', 'title', 'slug', 'subtitle', 'cover_url', 'price', 'sale_price', 'level', 'delivery', 'duration_text', 'access_days', 'is_featured', 'offer_label', 'offer_ends_at'];
    private const POST_CARD = ['id', 'title', 'slug', 'excerpt', 'cover_url', 'author_name', 'published_at'];
    private const HOME_COLS = ['key', 'label', 'sort_order', 'is_enabled', 'eyebrow', 'heading', 'subheading', 'body', 'footnote', 'image_url', 'cta_label', 'cta_url', 'cta2_label', 'cta2_url', 'items'];
    private const HOME_LIMITS = ['courses' => 6, 'categories' => 12, 'posts' => 3, 'faqs' => 6, 'testimonials' => 24];

    public static function routes(): array
    {
        $p = 'lib/public.functions:';
        return [
            $p.'listCourses' => [self::class, 'listCourses'],
            $p.'listCategories' => [self::class, 'listCategories'],
            $p.'getCourse' => [self::class, 'getCourse'],
            $p.'listMentors' => [self::class, 'listMentors'],
            $p.'getPublicLessonPreview' => [self::class, 'getPublicLessonPreview'],
            $p.'getMentor' => [self::class, 'getMentor'],
            $p.'listPosts' => [self::class, 'listPosts'],
            $p.'getPost' => [self::class, 'getPost'],
            $p.'getPage' => [self::class, 'getPage'],
            $p.'listFaqs' => [self::class, 'listFaqs'],
            $p.'getNav' => [self::class, 'getNav'],
            $p.'resolveRedirect' => [self::class, 'resolveRedirect'],
            $p.'searchSite' => [self::class, 'searchSite'],
            $p.'submitContact' => [self::class, 'submitContact'],
            $p.'getHome' => [self::class, 'getHome'],
            $p.'getFooter' => [self::class, 'getFooter'],
            $p.'getHomePayload' => [self::class, 'getHomePayload'],
            'public:courseRevision' => fn () => Shape::row('course_public_revision', DB::table('course_public_revision')->where('id', 1)->first(['version'])),
        ];
    }

    // ---- shared builders -------------------------------------------------

    /** Adds the nested `category` and `course_mentors` the old PostgREST card select returned. */
    private static function cards($rows, bool $withMentors = true): array
    {
        $rows = collect($rows);
        if ($rows->isEmpty()) {
            return [];
        }
        $cats = DB::table('course_categories')->whereIn('id', $rows->pluck('category_id')->filter()->unique())->get(['id', 'name', 'slug'])->keyBy('id');
        $mentors = [];
        if ($withMentors) {
            foreach (DB::table('course_mentors as cm')->join('mentors as m', 'm.id', '=', 'cm.mentor_id')->whereIn('cm.course_id', $rows->pluck('id'))->get(['cm.course_id', 'm.name']) as $m) {
                $mentors[$m->course_id][] = ['mentor' => ['name' => $m->name]];
            }
        }
        return $rows->map(function ($r) use ($cats, $mentors, $withMentors) {
            $o = Shape::row('courses', $r);
            unset($o['category_id']);
            $c = $cats[$r->category_id] ?? null;
            $o['category'] = $c ? ['name' => $c->name, 'slug' => $c->slug] : null;
            if ($withMentors) {
                $o['course_mentors'] = $mentors[$r->id] ?? [];
            }
            return $o;
        })->all();
    }

    private static function courseCols(): array
    {
        return array_merge(self::CARD, ['category_id']);
    }

    private static function postCards($rows): array
    {
        $rows = collect($rows);
        $cats = DB::table('blog_categories')->whereIn('id', $rows->pluck('category_id')->filter()->unique())->get(['id', 'name', 'slug'])->keyBy('id');
        return $rows->map(function ($r) use ($cats) {
            $o = Shape::row('blog_posts', $r);
            unset($o['category_id']);
            $c = $cats[$r->category_id] ?? null;
            $o['category'] = $c ? ['name' => $c->name, 'slug' => $c->slug] : null;
            return $o;
        })->all();
    }

    private static function postCols(array $extra = []): array
    {
        return array_merge(self::POST_CARD, ['category_id'], $extra);
    }

    // ---- handlers ---------------------------------------------------------

    public static function listCourses(Ctx $c, $d): array
    {
        $d = is_array($d) ? $d : [];
        $q = DB::table('courses')->where('status', 'published');
        $category = null;
        if (! empty($d['category'])) {
            $cat = DB::table('course_categories')->where('slug', (string) $d['category'])->first(['id', 'name', 'slug', 'description']);
            if (! $cat) {
                return ['category' => null, 'courses' => [], 'notFound' => true];
            }
            $q->where('category_id', $cat->id);
            $category = ['name' => $cat->name, 'slug' => $cat->slug, 'description' => $cat->description];
        }
        if (! empty($d['featured'])) {
            $q->where('is_featured', 1);
        }
        $rows = $q->orderByDesc('published_at')->limit(100)->get(self::courseCols());
        return ['category' => $category, 'courses' => self::cards($rows), 'notFound' => false];
    }

    public static function listCategories(): array
    {
        return DB::table('course_categories')->orderBy('sort_order')->get(['id', 'name', 'slug', 'description'])->all();
    }

    public static function getCourse(Ctx $c, $d)
    {
        $course = DB::table('courses')->where('slug', (string) ($d['slug'] ?? ''))->where('status', 'published')
            ->first(array_merge(self::courseCols(), ['tags', 'description', 'seo_title', 'seo_description', 'preview_video_url', 'outcomes', 'requirements', 'audience', 'page_sections']));
        if (! $course) {
            return null;
        }
        $o = self::cards([$course], false)[0];
        $design = is_string($course->page_sections) ? json_decode($course->page_sections, true) : null;
        $o['page_sections'] = ! empty($design['enabled']) ? $design : null;
        $rows = DB::table('lessons as l')->join('courses as c', function ($j) {
            $j->on('c.id', '=', 'l.course_id')->where('c.status', '=', 'published');
        })->leftJoin('course_sections as s', 's.id', '=', 'l.section_id')
            ->where('l.course_id', $course->id)->where('l.is_published', 1)
            ->orderByRaw('coalesce(s.sort_order, -1)')->orderBy('l.sort_order')->orderBy('l.created_at')
            ->get(['s.id as section_id', 's.title as section_title', 'l.id as lesson_id', 'l.title as lesson_title', 'l.lesson_type', 'l.duration_minutes', 'l.is_preview']);
        $out = [];
        foreach ($rows as $r) {
            $key = $r->section_id;
            $idx = null;
            foreach ($out as $i => $s) {
                if ($s['id'] === $key) {
                    $idx = $i;
                    break;
                }
            }
            if ($idx === null) {
                $out[] = ['id' => $key, 'title' => $r->section_title ?? 'Lessons', 'lessons' => []];
                $idx = array_key_last($out);
            }
            $out[$idx]['lessons'][] = ['id' => $r->lesson_id, 'title' => $r->lesson_title, 'lesson_type' => $r->lesson_type, 'duration_minutes' => $r->duration_minutes === null ? null : (int) $r->duration_minutes, 'is_preview' => (bool) $r->is_preview];
        }
        $o['outline'] = $out;
        $o['mentors'] = DB::table('course_mentors as cm')->join('mentors as m', 'm.id', '=', 'cm.mentor_id')->where('cm.course_id', $course->id)
            ->get(['m.name', 'm.slug', 'm.headline', 'm.photo_url'])->all();
        // Live and hybrid courses sell on "when does it start": show the next batch that is open.
        $o['batch'] = null;
        if (in_array($course->delivery, ['live', 'hybrid'], true)) {
            $b = DB::table('batches')->where('course_id', $course->id)->whereIn('status', ['upcoming', 'running'])
                ->orderByRaw('starts_on is null, starts_on')
                ->first(['name', 'starts_on', 'schedule_text', 'status']);
            if ($b) {
                $o['batch'] = [
                    'name' => (string) $b->name,
                    'starts_on' => $b->starts_on === null ? null : (string) $b->starts_on,
                    'schedule_text' => (string) $b->schedule_text,
                    'status' => (string) $b->status,
                ];
            }
        }
        return $o;
    }

    public static function listMentors(): array
    {
        return Shape::rows('mentors', DB::table('mentors')->where('is_published', 1)->orderBy('sort_order')->get(['id', 'name', 'slug', 'headline', 'photo_url', 'expertise']));
    }

    public static function getPublicLessonPreview(Ctx $c, $d)
    {
        $row = DB::table('lessons as l')->join('courses as c', 'c.id', '=', 'l.course_id')
            ->where('c.slug', (string) ($d['slug'] ?? ''))->where('c.status', 'published')->where('l.id', (string) ($d['lessonId'] ?? ''))
            ->where('l.is_published', 1)->where('l.is_preview', 1)->first(['l.id', 'l.title', 'l.lesson_type', 'l.video_url', 'l.body']);
        return $row ?: null;
    }

    public static function getMentor(Ctx $c, $d)
    {
        $m = DB::table('mentors')->where('slug', (string) ($d['slug'] ?? ''))->where('is_published', 1)->first(['id', 'name', 'slug', 'headline', 'photo_url', 'expertise', 'bio']);
        if (! $m) {
            return null;
        }
        $o = Shape::row('mentors', $m);
        $courses = DB::table('course_mentors as cm')->join('courses as c', 'c.id', '=', 'cm.course_id')->where('cm.mentor_id', $m->id)->where('c.status', 'published')
            ->get(['c.title', 'c.slug', 'c.subtitle', 'c.cover_url', 'c.price', 'c.sale_price']);
        $o['courses'] = $courses->map(fn ($r) => Shape::row('courses', $r))->all();
        return $o;
    }

    public static function listPosts(Ctx $c, $d): array
    {
        $d = is_array($d) ? $d : [];
        $q = DB::table('blog_posts')->where('status', 'published');
        $category = null;
        if (! empty($d['category'])) {
            $cat = DB::table('blog_categories')->where('slug', (string) $d['category'])->first(['id', 'name', 'slug']);
            if (! $cat) {
                return ['category' => null, 'posts' => [], 'notFound' => true];
            }
            $category = ['name' => $cat->name, 'slug' => $cat->slug];
            $q->where('category_id', $cat->id);
        }
        return ['category' => $category, 'posts' => self::postCards($q->orderByDesc('published_at')->limit(100)->get(self::postCols())), 'notFound' => false];
    }

    public static function getPost(Ctx $c, $d)
    {
        $p = DB::table('blog_posts')->where('slug', (string) ($d['slug'] ?? ''))->where('status', 'published')->first(self::postCols(['body', 'seo_title', 'seo_description', 'updated_at']));
        return $p ? self::postCards([$p])[0] : null;
    }

    public static function getPage(Ctx $c, $d)
    {
        $p = DB::table('pages')->where('slug', (string) ($d['slug'] ?? ''))->where('status', 'published')
            ->first(['title', 'slug', 'body', 'seo_title', 'seo_description', 'og_image_url', 'updated_at', 'effective_date', 'about_content']);
        return Shape::row('pages', $p);
    }

    public static function listFaqs(): array
    {
        return DB::table('faqs')->where('is_published', 1)->orderBy('sort_order')->get(['id', 'question', 'answer'])->all();
    }

    public static function getNav(): array
    {
        $rows = Shape::rows('nav_items', DB::table('nav_items')->where('is_active', 1)->orderBy('sort_order')->get(['id', 'location', 'label', 'url']));
        $in = fn (array $locs) => array_values(array_filter($rows, fn ($r) => in_array($r['location'], $locs, true)));
        return [
            'header' => $in(['header']),
            'footer' => array_values(array_filter($rows, fn ($r) => str_starts_with($r['location'], 'footer'))),
            'columns' => ['explore' => $in(['footer_explore']), 'support' => $in(['footer_support']), 'policies' => $in(['footer_policies', 'footer'])],
        ];
    }

    public static function safeRedirectPath($p): bool
    {
        return is_string($p) && $p !== '' && strlen($p) <= 300 && str_starts_with($p, '/') && ! str_starts_with($p, '//')
            && ! preg_match('/[\s\\\\\x00-\x1f\x7f]/', $p) && ! preg_match('/%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)/i', $p);
    }

    public static function resolveRedirect(Ctx $c, $d)
    {
        $path = (string) ($d['path'] ?? '');
        if (! self::safeRedirectPath($path)) {
            return null;
        }
        $to = DB::table('redirects')->where('from_path', $path)->whereColumn('from_path', '<>', 'to_path')->value('to_path');
        return self::safeRedirectPath($to) ? $to : null;
    }

    public static function searchSite(Ctx $c, $d): array
    {
        $term = trim(preg_replace('/[%_,()\\\\]/', ' ', mb_substr(trim((string) ($d['q'] ?? '')), 0, 100)));
        if (mb_strlen($term) < 2) {
            return ['courses' => [], 'posts' => []];
        }
        $like = '%'.$term.'%';
        $courses = DB::table('courses')->where('status', 'published')->where(fn ($q) => $q->where('title', 'like', $like)->orWhere('subtitle', 'like', $like))->limit(20)->get(self::courseCols());
        $posts = DB::table('blog_posts')->where('status', 'published')->where(fn ($q) => $q->where('title', 'like', $like)->orWhere('excerpt', 'like', $like))->limit(20)->get(self::postCols());
        return ['courses' => self::cards($courses), 'posts' => self::postCards($posts)];
    }

    public static function submitContact(Ctx $c, $d)
    {
        $name = trim((string) ($d['name'] ?? ''));
        $email = strtolower(trim((string) ($d['email'] ?? '')));
        $phone = trim((string) ($d['phone'] ?? ''));
        $cat = (string) ($d['category'] ?? 'general');
        $msg = trim((string) ($d['message'] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
            throw new RpcException('Enter your name', 422);
        }
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) {
            throw new RpcException('Enter a valid email', 422);
        }
        if (mb_strlen($msg) < 5 || mb_strlen($msg) > 3000 || strlen($phone) > 30 || ! in_array($cat, ['general', 'courses', 'enrollment', 'payments', 'membership', 'technical'], true)) {
            throw new RpcException('Could not send your message. Please try again.', 422);
        }
        $row = DB::transaction(function () use ($name, $email, $phone, $cat, $msg) {
            DB::select('select get_lock(?, 5)', ['contact:'.$email]);
            try {
                $recent = DB::table('contact_messages')->whereRaw('lower(email) = ?', [$email])->where('created_at', '>', now()->subHour())->count();
                if ($recent >= 5) {
                    throw new RpcException('Too many enquiries. Please try again later.', 429);
                }
                $id = (string) Str::uuid();
                DB::table('contact_messages')->insert(['id' => $id, 'name' => $name, 'email' => $email, 'phone' => $phone, 'category' => $cat, 'message' => $msg]);
                return DB::table('contact_messages')->where('id', $id)->first();
            } finally {
                DB::select('select release_lock(?)', ['contact:'.$email]);
            }
        });
        return Shape::row('contact_messages', $row);
    }

    private static function homeSections()
    {
        return Shape::rows('home_sections', DB::table('home_sections')->where('is_enabled', 1)->orderBy('sort_order')->get(self::HOME_COLS));
    }

    private static function testimonials(int $limit): array
    {
        return Shape::rows('testimonials', DB::table('testimonials')->where('is_published', 1)->orderByDesc('is_featured')->orderBy('sort_order')->limit($limit)
            ->get(['id', 'kind', 'name', 'course_name', 'quote', 'photo_url', 'video_url', 'thumbnail_url', 'is_featured']));
    }

    public static function getHome(): array
    {
        return ['sections' => self::homeSections(), 'testimonials' => self::testimonials(24)];
    }

    public static function getFooter()
    {
        return Shape::row('home_sections', DB::table('home_sections')->where('key', 'footer')->first(self::HOME_COLS));
    }

    public static function getHomePayload(): array
    {
        $L = self::HOME_LIMITS;
        $featured = DB::table('courses')->where('status', 'published')->where('is_featured', 1)->orderBy('home_order')->orderByDesc('published_at')->orderBy('id')->limit($L['courses'])->get(self::courseCols());
        $latest = DB::table('courses')->where('status', 'published')->orderByDesc('published_at')->orderBy('id')->limit($L['courses'])->get(self::courseCols());
        $seen = [];
        $merged = [];
        foreach ([...self::cards($featured), ...self::cards($latest)] as $course) {
            if (isset($seen[$course['id']])) {
                continue;
            }
            $seen[$course['id']] = true;
            $merged[] = $course;
        }
        return [
            'sections' => self::homeSections(),
            'testimonials' => self::testimonials($L['testimonials']),
            'courses' => array_slice($merged, 0, $L['courses']),
            'categories' => DB::table('course_categories')->orderBy('sort_order')->limit($L['categories'])->get(['id', 'name', 'slug', 'description'])->all(),
            'posts' => self::postCards(DB::table('blog_posts')->where('status', 'published')->orderByDesc('published_at')->limit($L['posts'])->get(self::postCols())),
            'faqs' => DB::table('faqs')->where('is_published', 1)->orderBy('sort_order')->limit($L['faqs'])->get(['id', 'question', 'answer'])->all(),
        ];
    }
}

<?php

namespace App\Rpc\Handlers;

use App\Rpc\Comms;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Coupons;
use App\Support\Rules;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Coupons, course bundles, abandoned-order reminders and course reviews. */
class CommerceHandlers
{
    public static function routes(): array
    {
        $m = [];
        foreach (['checkCoupon', 'listBundles', 'getBundle', 'courseReviews', 'myReview', 'submitReview',
            'adminCoupons', 'saveCoupon', 'deleteCoupon', 'adminBundles', 'saveBundle', 'deleteBundle',
            'adminReviews', 'moderateReview', 'abandonedOverview', 'saveAbandonedSettings'] as $fn) {
            $m['lib/commerce.functions:'.$fn] = [self::class, $fn];
        }
        return $m;
    }

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->userId || ! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    private static function money($v): float
    {
        return round((float) $v, 2);
    }

    // ---------------------------------------------------------------- coupons (student side)

    /** Preview a coupon at checkout. */
    public static function checkCoupon(Ctx $c, $d): array
    {
        // Guests can preview a code; the per-student limit is checked again when the order is placed.
        // Throttle guessing: 15 tries per 10 minutes per visitor.
        $key = 'coupon-try:'.sha1((string) ($c->userId ?: request()->ip()));
        if ((int) \Illuminate\Support\Facades\Cache::get($key, 0) >= 15) {
            throw new RpcException('Too many tries. Please wait a few minutes.', 429);
        }
        \Illuminate\Support\Facades\Cache::add($key, 0, now()->addMinutes(10));
        \Illuminate\Support\Facades\Cache::increment($key);
        $kind = ($d['bundleId'] ?? null) ? 'bundle' : 'course';
        $id = (string) ($d['bundleId'] ?? $d['courseId'] ?? '');
        if (! Str::isUuid($id)) {
            throw new RpcException('Invalid request', 422);
        }
        if ($kind === 'bundle') {
            $row = DB::table('bundles')->where('id', $id)->where('status', 'published')->first(['price', 'sale_price']);
        } else {
            $row = DB::table('courses')->where('id', $id)->where('status', 'published')->first(['price', 'sale_price']);
        }
        if (! $row) {
            throw new RpcException('Not available', 404);
        }
        $amount = Rules::effectivePrice($row->price, $row->sale_price);
        $ev = Coupons::evaluate((string) ($d['code'] ?? ''), $kind, $id, $amount, (string) $c->userId);
        return ['code' => $ev['coupon']->code, 'original' => $amount, 'discount' => $ev['discount'], 'final' => $ev['final'],
            'label' => $ev['coupon']->type === 'percent' ? rtrim(rtrim(number_format((float) $ev['coupon']->value, 2), '0'), '.').'% off' : '৳'.number_format($ev['discount']).' off'];
    }

    // ---------------------------------------------------------------- coupons (admin)

    public static function adminCoupons(Ctx $c): array
    {
        self::need($c, 'courses.publish');
        $rows = DB::table('coupons')->orderByDesc('created_at')->get();
        $sums = DB::table('coupon_redemptions')->selectRaw('coupon_id, count(*) n, sum(discount) d')->groupBy('coupon_id')->get()->keyBy('coupon_id');
        return [
            'coupons' => $rows->map(fn ($r) => [
                'id' => $r->id, 'code' => $r->code, 'description' => $r->description, 'type' => $r->type, 'value' => (float) $r->value, 'applies_to' => $r->applies_to,
                'course_ids' => json_decode($r->course_ids ?? '[]', true) ?: [], 'bundle_ids' => json_decode($r->bundle_ids ?? '[]', true) ?: [],
                'min_amount' => $r->min_amount !== null ? (float) $r->min_amount : null, 'max_discount' => $r->max_discount !== null ? (float) $r->max_discount : null,
                'max_uses' => $r->max_uses, 'per_user_limit' => (int) $r->per_user_limit, 'used_count' => (int) $r->used_count,
                'starts_at' => $r->starts_at, 'ends_at' => $r->ends_at, 'is_active' => (bool) $r->is_active,
                'redemptions' => (int) ($sums[$r->id]->n ?? 0), 'total_discount' => (float) ($sums[$r->id]->d ?? 0),
            ])->all(),
            'courses' => DB::table('courses')->whereIn('status', ['published', 'scheduled', 'draft'])->orderBy('title')->get(['id', 'title'])->all(),
            'bundles' => DB::table('bundles')->orderBy('title')->get(['id', 'title'])->all(),
        ];
    }

    public static function saveCoupon(Ctx $c, $d): array
    {
        self::need($c, 'courses.publish');
        $code = Coupons::normalize($d['code'] ?? '');
        if (strlen($code) < 3 || strlen($code) > 40) {
            throw new RpcException('Code must be 3–40 letters or numbers.', 422);
        }
        $type = in_array($d['type'] ?? '', ['percent', 'fixed'], true) ? $d['type'] : throw new RpcException('Choose a discount type.', 422);
        $value = (float) ($d['value'] ?? 0);
        if ($value <= 0 || ($type === 'percent' && $value > 100) || $value > 10_000_000) {
            throw new RpcException($type === 'percent' ? 'Percent must be 1–100.' : 'Enter a discount amount.', 422);
        }
        $applies = in_array($d['applies_to'] ?? 'all', ['all', 'courses', 'bundles'], true) ? ($d['applies_to'] ?? 'all') : 'all';
        $uuidList = fn ($v) => array_values(array_filter(array_slice((array) ($v ?? []), 0, 200), fn ($x) => is_string($x) && Str::isUuid($x)));
        $courseIds = $applies === 'courses' ? $uuidList($d['course_ids'] ?? []) : [];
        if ($applies === 'courses' && ! $courseIds) {
            throw new RpcException('Pick at least one course.', 422);
        }
        $optNum = fn ($k) => isset($d[$k]) && $d[$k] !== '' && $d[$k] !== null ? max(0, (float) $d[$k]) : null;
        $optInt = fn ($k) => isset($d[$k]) && $d[$k] !== '' && $d[$k] !== null ? max(0, (int) $d[$k]) : null;
        $date = function ($k) use ($d) {
            $v = trim((string) ($d[$k] ?? ''));
            if ($v === '') {
                return null;
            }
            try {
                return \Carbon\CarbonImmutable::parse($v)->utc()->format('Y-m-d H:i:s');
            } catch (\Throwable) {
                throw new RpcException('Invalid date', 422);
            }
        };
        $row = [
            'code' => $code, 'description' => mb_substr(trim((string) ($d['description'] ?? '')), 0, 300) ?: null, 'type' => $type, 'value' => $value, 'applies_to' => $applies,
            'course_ids' => json_encode($courseIds), 'bundle_ids' => json_encode($applies === 'bundles' ? $uuidList($d['bundle_ids'] ?? []) : []),
            'min_amount' => $optNum('min_amount'), 'max_discount' => $type === 'percent' ? $optNum('max_discount') : null,
            'max_uses' => $optInt('max_uses'), 'per_user_limit' => max(0, (int) ($d['per_user_limit'] ?? 1)),
            'starts_at' => $date('starts_at'), 'ends_at' => $date('ends_at'), 'is_active' => (bool) ($d['is_active'] ?? true), 'updated_at' => now(),
        ];
        $id = ($d['id'] ?? null) && Str::isUuid($d['id']) ? $d['id'] : null;
        if (DB::table('coupons')->where('code', $code)->when($id, fn ($q) => $q->where('id', '<>', $id))->exists()) {
            throw new RpcException('Another coupon already uses this code.', 422);
        }
        if ($id) {
            DB::table('coupons')->where('id', $id)->update($row);
        } else {
            $id = (string) Str::uuid();
            DB::table('coupons')->insert($row + ['id' => $id, 'created_at' => now()]);
        }
        LmsHandlers::audit($c->uid(), 'coupon.save', 'coupon', $id, ['code' => $code]);
        return ['id' => $id];
    }

    public static function deleteCoupon(Ctx $c, $d): array
    {
        self::need($c, 'courses.publish');
        $id = (string) ($d['id'] ?? '');
        if (DB::table('coupon_redemptions')->where('coupon_id', $id)->exists()) {
            DB::table('coupons')->where('id', $id)->update(['is_active' => false, 'updated_at' => now()]);
            return ['ok' => true, 'deactivated' => true];
        }
        DB::table('coupons')->where('id', $id)->delete();
        LmsHandlers::audit($c->uid(), 'coupon.delete', 'coupon', $id, []);
        return ['ok' => true];
    }

    // ---------------------------------------------------------------- bundles

    private static function bundleOut(object $b, bool $withCourses = true): array
    {
        $courses = $withCourses ? DB::table('bundle_courses as bc')->join('courses as c', 'c.id', '=', 'bc.course_id')->where('bc.bundle_id', $b->id)->orderBy('bc.sort_order')
            ->get(['c.id', 'c.title', 'c.slug', 'c.cover_url', 'c.price', 'c.sale_price', 'c.status']) : collect();
        $worth = $courses->sum(fn ($c) => Rules::effectivePrice($c->price, $c->sale_price));
        return [
            'id' => $b->id, 'title' => $b->title, 'slug' => $b->slug, 'subtitle' => $b->subtitle, 'description' => $b->description, 'cover_url' => $b->cover_url,
            'price' => (float) $b->price, 'sale_price' => $b->sale_price !== null ? (float) $b->sale_price : null, 'access_days' => $b->access_days, 'status' => $b->status, 'sort_order' => (int) $b->sort_order,
            'courses' => $courses->map(fn ($c) => ['id' => $c->id, 'title' => $c->title, 'slug' => $c->slug, 'cover_url' => $c->cover_url, 'price' => Rules::effectivePrice($c->price, $c->sale_price), 'status' => $c->status])->values()->all(),
            'worth' => $worth,
        ];
    }

    public static function listBundles(): array
    {
        return DB::table('bundles')->where('status', 'published')->orderBy('sort_order')->orderBy('title')->get()->map(fn ($b) => self::bundleOut($b))->all();
    }

    public static function getBundle(Ctx $c, $d): ?array
    {
        $b = DB::table('bundles')->where('slug', (string) ($d['slug'] ?? ''))->where('status', 'published')->first();
        if (! $b) {
            return null;
        }
        $out = self::bundleOut($b);
        $out['owned_course_ids'] = $c->userId ? DB::table('enrollments')->where('user_id', $c->userId)->where('status', 'active')
            ->whereIn('course_id', array_column($out['courses'], 'id'))->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->pluck('course_id')->all() : [];
        return $out;
    }

    public static function adminBundles(Ctx $c): array
    {
        self::need($c, 'courses.update');
        return [
            'bundles' => DB::table('bundles')->orderBy('sort_order')->orderBy('title')->get()->map(fn ($b) => self::bundleOut($b) + [
                'sales' => DB::table('orders')->where('bundle_id', $b->id)->where('status', 'paid')->count(),
            ])->all(),
            'courses' => DB::table('courses')->whereIn('status', ['published', 'scheduled', 'draft'])->orderBy('title')->get(['id', 'title', 'price', 'sale_price'])
                ->map(fn ($c) => ['id' => $c->id, 'title' => $c->title, 'price' => Rules::effectivePrice($c->price, $c->sale_price)])->all(),
        ];
    }

    public static function saveBundle(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        $title = trim((string) ($d['title'] ?? ''));
        $slug = strtolower(trim((string) ($d['slug'] ?? ''))) ?: Str::slug($title);
        if (mb_strlen($title) < 2 || mb_strlen($title) > 200) {
            throw new RpcException('Enter a title.', 422);
        }
        if (! preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) || strlen($slug) > 120) {
            throw new RpcException('Web address: lowercase letters, numbers and dashes only.', 422);
        }
        $ids = array_values(array_unique(array_filter((array) ($d['course_ids'] ?? []), fn ($x) => is_string($x) && Str::isUuid($x))));
        if (count($ids) < 2) {
            throw new RpcException('A bundle needs at least 2 courses.', 422);
        }
        $status = in_array($d['status'] ?? 'draft', ['draft', 'published', 'archived'], true) ? $d['status'] : 'draft';
        $price = (float) ($d['price'] ?? 0);
        $sale = isset($d['sale_price']) && $d['sale_price'] !== '' && $d['sale_price'] !== null ? (float) $d['sale_price'] : null;
        if ($price <= 0 || ($sale !== null && ($sale <= 0 || $sale >= $price))) {
            throw new RpcException('Enter a price (sale price must be lower than the price).', 422);
        }
        $cover = trim((string) ($d['cover_url'] ?? ''));
        if ($cover !== '' && ! preg_match('#^(https://\S+|/media/uploads/[\w.-]+)$#', $cover)) {
            throw new RpcException('Use an uploaded image or an https:// link', 422);
        }
        $id = ($d['id'] ?? null) && Str::isUuid($d['id']) ? $d['id'] : null;
        if (DB::table('bundles')->where('slug', $slug)->when($id, fn ($q) => $q->where('id', '<>', $id))->exists()) {
            throw new RpcException('Another bundle already uses this web address.', 422);
        }
        $row = ['title' => $title, 'slug' => $slug, 'subtitle' => mb_substr(trim((string) ($d['subtitle'] ?? '')), 0, 300) ?: null, 'description' => mb_substr((string) ($d['description'] ?? ''), 0, 20000) ?: null,
            'cover_url' => $cover ?: null, 'price' => $price, 'sale_price' => $sale, 'access_days' => ($d['access_days'] ?? '') === '' || ($d['access_days'] ?? null) === null ? null : max(1, (int) $d['access_days']),
            'status' => $status, 'sort_order' => (int) ($d['sort_order'] ?? 0), 'updated_at' => now()];
        DB::transaction(function () use (&$id, $row, $ids) {
            if ($id) {
                DB::table('bundles')->where('id', $id)->update($row);
            } else {
                $id = (string) Str::uuid();
                DB::table('bundles')->insert($row + ['id' => $id, 'created_at' => now()]);
            }
            DB::table('bundle_courses')->where('bundle_id', $id)->delete();
            foreach ($ids as $i => $cid) {
                DB::table('bundle_courses')->insert(['bundle_id' => $id, 'course_id' => $cid, 'sort_order' => $i]);
            }
        });
        LmsHandlers::audit($c->uid(), 'bundle.save', 'bundle', $id, ['title' => $title]);
        return ['id' => $id];
    }

    public static function deleteBundle(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        $id = (string) ($d['id'] ?? '');
        if (DB::table('orders')->where('bundle_id', $id)->exists()) {
            DB::table('bundles')->where('id', $id)->update(['status' => 'archived', 'updated_at' => now()]);
            return ['ok' => true, 'archived' => true];
        }
        DB::table('bundle_courses')->where('bundle_id', $id)->delete();
        DB::table('bundles')->where('id', $id)->delete();
        return ['ok' => true];
    }

    // ---------------------------------------------------------------- reviews

    public static function courseReviews(Ctx $c, $d): array
    {
        $cid = (string) ($d['courseId'] ?? '');
        $base = DB::table('course_reviews')->where('course_reviews.course_id', $cid)->where('course_reviews.status', 'published');
        $stats = (clone $base)->selectRaw('count(*) n, avg(rating) avg')->first();
        $dist = (clone $base)->selectRaw('rating, count(*) n')->groupBy('rating')->pluck('n', 'rating');
        $rows = (clone $base)->join('profiles as p', 'p.id', '=', 'course_reviews.user_id')->orderByDesc('course_reviews.created_at')->limit(min(50, max(1, (int) ($d['limit'] ?? 20))))
            ->get(['course_reviews.id', 'course_reviews.rating', 'course_reviews.body', 'course_reviews.reply', 'course_reviews.created_at', 'p.full_name', 'p.avatar_url']);
        return [
            'count' => (int) $stats->n, 'average' => $stats->n ? round((float) $stats->avg, 1) : null,
            'distribution' => collect([5, 4, 3, 2, 1])->mapWithKeys(fn ($r) => [$r => (int) ($dist[$r] ?? 0)])->all(),
            'reviews' => $rows->map(fn ($r) => ['id' => $r->id, 'rating' => (int) $r->rating, 'body' => $r->body, 'reply' => $r->reply, 'created_at' => $r->created_at,
                'name' => self::shortName($r->full_name), 'avatar_url' => $r->avatar_url])->all(),
        ];
    }

    private static function shortName(?string $n): string
    {
        $parts = preg_split('/\s+/', trim((string) $n)) ?: [];
        return $parts ? $parts[0].(count($parts) > 1 ? ' '.mb_substr(end($parts), 0, 1).'.' : '') : 'Student';
    }

    public static function myReview(Ctx $c, $d): ?array
    {
        if (! $c->userId) {
            return null;
        }
        $r = DB::table('course_reviews')->where('course_id', (string) ($d['courseId'] ?? ''))->where('user_id', $c->userId)->first(['id', 'rating', 'body', 'status', 'reply']);
        return $r ? (array) $r : null;
    }

    public static function submitReview(Ctx $c, $d): array
    {
        if (! $c->userId) {
            throw new RpcException('Unauthorized', 401);
        }
        $cid = (string) ($d['courseId'] ?? '');
        if (! $c->isEnrolled($cid)) {
            throw new RpcException('Only enrolled students can review this course.', 403);
        }
        $rating = (int) ($d['rating'] ?? 0);
        if ($rating < 1 || $rating > 5) {
            throw new RpcException('Choose 1 to 5 stars.', 422);
        }
        $body = trim(strip_tags((string) ($d['body'] ?? '')));
        if (mb_strlen($body) > 2000) {
            throw new RpcException('Keep the review under 2000 characters.', 422);
        }
        $auto = (bool) (DB::table('app_settings')->where('section', 'reviews')->value('config') ? (json_decode(DB::table('app_settings')->where('section', 'reviews')->value('config'), true)['auto_publish'] ?? false) : false);
        $status = $auto && $rating >= 4 ? 'published' : 'pending';
        $existing = DB::table('course_reviews')->where('course_id', $cid)->where('user_id', $c->userId)->first(['id']);
        if ($existing) {
            DB::table('course_reviews')->where('id', $existing->id)->update(['rating' => $rating, 'body' => $body ?: null, 'status' => $status, 'updated_at' => now()]);
        } else {
            DB::table('course_reviews')->insert(['id' => (string) Str::uuid(), 'course_id' => $cid, 'user_id' => $c->userId, 'rating' => $rating, 'body' => $body ?: null, 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);
        }
        return ['ok' => true, 'status' => $status];
    }

    public static function adminReviews(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        $status = in_array($d['status'] ?? 'pending', ['pending', 'published', 'hidden', 'all'], true) ? ($d['status'] ?? 'pending') : 'pending';
        $rows = DB::table('course_reviews as r')->join('profiles as p', 'p.id', '=', 'r.user_id')->join('courses as c', 'c.id', '=', 'r.course_id')
            ->when($status !== 'all', fn ($q) => $q->where('r.status', $status))->when(! empty($d['courseId']) && is_string($d['courseId']), fn ($q) => $q->where('r.course_id', $d['courseId']))->orderByDesc('r.created_at')->limit(200)
            ->get(['r.id', 'r.course_id', 'r.rating', 'r.body', 'r.status', 'r.reply', 'r.created_at', 'p.full_name', 'p.email', 'c.title as course_title', 'c.slug as course_slug']);
        $counts = DB::table('course_reviews')->selectRaw('status, count(*) n')->groupBy('status')->pluck('n', 'status');
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'reviews')->value('config'), true) ?: [];
        return ['reviews' => $rows->all(), 'counts' => ['pending' => (int) ($counts['pending'] ?? 0), 'published' => (int) ($counts['published'] ?? 0), 'hidden' => (int) ($counts['hidden'] ?? 0)],
            'auto_publish' => (bool) ($cfg['auto_publish'] ?? false)];
    }

    public static function moderateReview(Ctx $c, $d): array
    {
        self::need($c, 'courses.update');
        if (($d['setting'] ?? null) === 'auto_publish') {
            DB::table('app_settings')->updateOrInsert(['section' => 'reviews'], ['config' => json_encode(['auto_publish' => (bool) ($d['value'] ?? false)]), 'updated_by' => $c->uid()]);
            return ['ok' => true];
        }
        $id = (string) ($d['id'] ?? '');
        $upd = ['updated_at' => now()];
        if (isset($d['status'])) {
            $upd['status'] = in_array($d['status'], ['pending', 'published', 'hidden'], true) ? $d['status'] : throw new RpcException('Invalid status', 422);
        }
        if (array_key_exists('reply', $d)) {
            $reply = trim((string) $d['reply']);
            $upd['reply'] = $reply === '' ? null : mb_substr($reply, 0, 2000);
            $upd['replied_at'] = $reply === '' ? null : now();
        }
        if (($d['delete'] ?? false) === true) {
            DB::table('course_reviews')->where('id', $id)->delete();
        } else {
            DB::table('course_reviews')->where('id', $id)->update($upd);
        }
        LmsHandlers::audit($c->uid(), 'review.moderate', 'course_review', $id, array_intersect_key($upd, ['status' => 1]));
        return ['ok' => true];
    }

    // ---------------------------------------------------------------- abandoned orders

    public static function abandonedSettings(): array
    {
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'abandoned_orders')->value('config'), true) ?: [];
        return [
            'enabled' => (bool) ($cfg['enabled'] ?? false),
            'delay_minutes' => max(15, min(10080, (int) ($cfg['delay_minutes'] ?? 60))),
            'channel' => in_array($cfg['channel'] ?? 'sms', ['sms', 'email', 'both'], true) ? ($cfg['channel'] ?? 'sms') : 'sms',
            'sms_text' => (string) ($cfg['sms_text'] ?? 'প্রিয় {{first_name}}, আপনার "{{item}}" অর্ডারটি এখনো সম্পন্ন হয়নি। এখনই পেমেন্ট করুন: {{url}} — Hatmee IT Academy'),
            'email_subject' => (string) ($cfg['email_subject'] ?? 'আপনার অর্ডারটি অসম্পূর্ণ রয়ে গেছে'),
            'email_body' => (string) ($cfg['email_body'] ?? "প্রিয় {{first_name}},\n\nআপনি \"{{item}}\" কেনার কাজ শুরু করেছিলেন, কিন্তু পেমেন্ট সম্পন্ন হয়নি। কোনো সমস্যা হলে আমাদের জানান।\n\n[[পেমেন্ট সম্পন্ন করুন|{{url}}]]"),
        ];
    }

    public static function abandonedOverview(Ctx $c): array
    {
        self::need($c, 'payments.view');
        $since = now()->subDays(30);
        $q = DB::table('orders as o')->where('o.status', 'pending')->where('o.created_at', '>=', $since)
            ->whereNotExists(fn ($s) => $s->from('orders as p')->whereColumn('p.user_id', 'o.user_id')->where('p.status', 'paid')
                ->where(fn ($w) => $w->whereColumn('p.course_id', 'o.course_id')->orWhereColumn('p.bundle_id', 'o.bundle_id')->orWhereColumn('p.plan_id', 'o.plan_id')));
        $rows = (clone $q)->join('profiles as pr', 'pr.id', '=', 'o.user_id')->orderByDesc('o.created_at')->limit(100)
            ->get(['o.order_number', 'o.item_title', 'o.amount', 'o.created_at', 'o.reminder_sent_at', 'pr.full_name', 'pr.phone', 'pr.email']);
        $recovered = DB::table('orders')->where('status', 'paid')->whereNotNull('reminder_sent_at')->where('created_at', '>=', $since)->count();
        return ['settings' => self::abandonedSettings(), 'orders' => $rows->all(), 'open' => (clone $q)->count(), 'reminded' => (clone $q)->whereNotNull('o.reminder_sent_at')->count(), 'recovered' => $recovered];
    }

    public static function saveAbandonedSettings(Ctx $c, $d): array
    {
        self::need($c, 'settings.manage');
        $cfg = [
            'enabled' => (bool) ($d['enabled'] ?? false),
            'delay_minutes' => max(15, min(10080, (int) ($d['delay_minutes'] ?? 60))),
            'channel' => in_array($d['channel'] ?? 'sms', ['sms', 'email', 'both'], true) ? $d['channel'] : 'sms',
            'sms_text' => mb_substr(trim((string) ($d['sms_text'] ?? '')), 0, 640),
            'email_subject' => mb_substr(trim((string) ($d['email_subject'] ?? '')), 0, 200),
            'email_body' => mb_substr((string) ($d['email_body'] ?? ''), 0, 10000),
        ];
        DB::table('app_settings')->updateOrInsert(['section' => 'abandoned_orders'], ['config' => json_encode($cfg, JSON_UNESCAPED_UNICODE), 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'settings.abandoned_orders', 'app_settings', 'abandoned_orders', ['enabled' => $cfg['enabled']]);
        return ['ok' => true];
    }

    /** Scheduler: one reminder per unpaid order, after the configured delay (never for orders older than 3 days). */
    public static function remindAbandoned(): int
    {
        $s = self::abandonedSettings();
        if (! $s['enabled']) {
            return 0;
        }
        $rows = DB::table('orders as o')->where('o.status', 'pending')->whereNull('o.reminder_sent_at')
            ->where('o.created_at', '<=', now()->subMinutes($s['delay_minutes']))->where('o.created_at', '>=', now()->subDays(3))
            ->whereNotExists(fn ($q) => $q->from('orders as p')->whereColumn('p.user_id', 'o.user_id')->where('p.status', 'paid')
                ->where(fn ($w) => $w->whereColumn('p.course_id', 'o.course_id')->orWhereColumn('p.bundle_id', 'o.bundle_id')->orWhereColumn('p.plan_id', 'o.plan_id')))
            ->limit(30)->get(['o.id', 'o.user_id', 'o.item_title', 'o.course_id', 'o.bundle_id', 'o.plan_id']);
        $n = 0;
        foreach ($rows as $o) {
            // Mark first so a crash can never send twice.
            if (! DB::table('orders')->where('id', $o->id)->whereNull('reminder_sent_at')->update(['reminder_sent_at' => now()])) {
                continue;
            }
            $p = DB::table('profiles')->where('id', $o->user_id)->first(['full_name', 'email', 'phone']);
            if (! $p) {
                continue;
            }
            $slug = $o->course_id ? DB::table('courses')->where('id', $o->course_id)->value('slug') : null;
            $url = Comms::siteOrigin().($slug ? '/checkout/'.$slug : ($o->bundle_id ? '/bundles/'.DB::table('bundles')->where('id', $o->bundle_id)->value('slug') : '/membership'));
            $vars = ['{{name}}' => (string) $p->full_name, '{{first_name}}' => explode(' ', trim((string) $p->full_name))[0] ?: 'শিক্ষার্থী', '{{item}}' => preg_replace('/^(Bundle|Membership): /', '', (string) $o->item_title), '{{url}}' => $url];
            \App\Support\WhatsApp::event('abandoned_order', $o->user_id, 'abandoned:'.$o->id.':whatsapp', ['item' => $vars['{{item}}'], 'url' => $url]);
            $rows2 = [];
            if (in_array($s['channel'], ['sms', 'both'], true) && $p->phone) {
                $rows2[] = ['channel' => 'sms', 'recipient' => $p->phone, 'subject' => '', 'body' => strtr($s['sms_text'], $vars)];
            }
            if (in_array($s['channel'], ['email', 'both'], true) && $p->email) {
                $rows2[] = ['channel' => 'email', 'recipient' => $p->email, 'subject' => strtr($s['email_subject'], $vars), 'body' => strtr($s['email_body'], $vars)];
            }
            foreach ($rows2 as $r) {
                DB::table('message_outbox')->insertOrIgnore($r + ['id' => (string) Str::uuid(), 'user_id' => $o->user_id, 'event_key' => 'abandoned:'.$o->id.':'.$r['channel'],
                    'template_key' => 'abandoned_order', 'status' => 'queued', 'attempts' => 0, 'next_attempt_at' => now()->subSecond()]);
                $n++;
            }
        }
        return $n;
    }
}

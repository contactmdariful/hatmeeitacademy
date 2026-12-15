<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Rpc\Shape;
use App\Support\Cms;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Port of lib/cms.functions.ts and lib/media.functions.ts. */
class CmsHandlers
{
    public const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

    public static function routes(): array
    {
        $m = [];
        foreach (['adminList', 'adminSave', 'adminDelete', 'adminPageHistory', 'listMedia', 'deleteMedia', 'adminHomeSections', 'saveHomeSection'] as $fn) {
            $m['lib/cms.functions:'.$fn] = [self::class, $fn];
        }
        $m['lib/media.functions:uploadImage'] = [self::class, 'uploadImage'];
        return $m;
    }

    private static function uuid($v): string
    {
        if (! is_string($v) || ! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v)) {
            throw new RpcException('Invalid request', 422);
        }
        return strtolower($v);
    }

    private static function decodeRow(string $table, object $r, ?array $mentors = null): array
    {
        $o = Shape::row($table, $r);
        if ($table === 'courses') {
            $o['mentor_ids'] = $mentors ?? [];
        }
        return $o;
    }

    public static function adminList(Ctx $c, $d): array
    {
        $def = Cms::resource((string) ($d['resource'] ?? ''));
        if (! $c->can($def['perm'])) {
            throw new RpcException('You do not have permission to view this section.', 403);
        }
        $rows = DB::table($def['table'])->orderBy($def['order'][0], $def['order'][1] ? 'asc' : 'desc')->orderBy('id')->get();
        $mentors = [];
        if ($def['table'] === 'courses') {
            foreach (DB::table('course_mentors')->get(['course_id', 'mentor_id']) as $cm) {
                $mentors[$cm->course_id][] = $cm->mentor_id;
            }
        }
        return $rows->map(fn ($r) => self::decodeRow($def['table'], $r, $mentors[$r->id ?? ''] ?? []))->all();
    }

    private static function encode(string $table, array $values): array
    {
        $kinds = Shape::kinds($table);
        $row = [];
        foreach ($values as $k => $v) {
            if ($v instanceof \DateTimeInterface) {
                $v = CarbonImmutable::instance($v)->setTimezone("UTC");
                $v = $v->format('Y-m-d H:i:s.u');
            } elseif (is_array($v) || ($kinds[$k] ?? null) === 'json') {
                $v = $v === null ? null : json_encode($v, JSON_UNESCAPED_UNICODE);
            } elseif (is_bool($v)) {
                $v = $v ? 1 : 0;
            }
            $row[$k] = $v;
        }
        return $row;
    }

    public static function adminSave(Ctx $c, $d)
    {
        $def = Cms::resource((string) ($d['resource'] ?? ''));
        $table = $def['table'];
        if (! $c->can($def['perm'])) {
            throw new RpcException('You do not have permission to edit this section.', 403);
        }
        $id = ! empty($d['id']) ? self::uuid($d['id']) : null;
        if (! $id && $def['readOnlyCreate']) {
            throw new RpcException('Items here cannot be created manually.');
        }
        if (! is_array($d['values'] ?? null) || strlen(json_encode($d['values'])) > 400000) {
            throw new RpcException('Invalid input', 422);
        }
        $values = Cms::validate($def, $d['values']);
        if ($table === 'pages' && Cms::isPolicy($values['slug']) && $values['status'] === 'published' && empty($values['effective_date'])) {
            throw new RpcException('Set an effective date before publishing this policy.');
        }
        $mentorIds = $values['mentor_ids'] ?? null;
        unset($values['mentor_ids']);
        if (array_key_exists('offer_ends_at', $values)) {
            $raw = trim((string) $values['offer_ends_at']);
            if ($raw === '') {
                $values['offer_ends_at'] = null;
            } else {
                try {
                    $values['offer_ends_at'] = CarbonImmutable::parse($raw, 'UTC')->setTimezone('UTC');
                } catch (\Throwable) {
                    throw new RpcException('Offer end date must look like 2026-11-30.', 422);
                }
            }
        }
        $before = null;
        if ($id) {
            $b = DB::table($table)->where('id', $id)->first();
            if (! $b) {
                throw new RpcException('Item not found.', 404);
            }
            $before = (array) $b;
        }
        $plain = array_map(fn ($v) => $v instanceof CarbonImmutable ? $v->toIso8601String() : $v, $values);
        if (Cms::changesPublication($def, $before, $plain) && ! empty($def['publishPerm']) && ! $c->can($def['publishPerm'])) {
            throw new RpcException('You can save drafts, but you do not have permission to publish or unpublish.', 403);
        }
        if ($table === 'courses') {
            if ($values['status'] !== 'scheduled') {
                $values['scheduled_at'] = null;
            }
            if (count($values['tags'] ?? []) > 30) {
                throw new RpcException('Maximum 30 tags');
            }
        }
        if (in_array($table, ['courses', 'pages', 'blog_posts'], true) && ($values['status'] ?? null) === 'published' && empty($before['published_at'])) {
            $values['published_at'] = now('UTC');
        }
        $row = self::encode($table, $values);

        try {
            $newId = DB::transaction(function () use ($c, $table, $id, $before, $row, $mentorIds, $values) {
                if ($id) {
                    DB::table($table)->where('id', $id)->update($row);
                    $nid = $id;
                } else {
                    $nid = (string) Str::uuid();
                    DB::table($table)->insert($row + ['id' => $nid]);
                }
                $after = (array) DB::table($table)->where('id', $nid)->first();
                if ($table === 'courses' && $mentorIds !== null) {
                    DB::table('course_mentors')->where('course_id', $nid)->delete();
                    foreach ($mentorIds as $m) {
                        DB::table('course_mentors')->insert(['course_id' => $nid, 'mentor_id' => $m]);
                    }
                }
                if (isset($values['slug']) && $before && ($prefix = Cms::slugPrefix($table))) {
                    Cms::slugRedirect($prefix, $before['slug'], $after['slug']);
                }
                if ($table === 'pages') {
                    $strip = fn ($a) => array_diff_key($a, ['updated_at' => 1]);
                    if (! $before || $strip($before) != $strip($after)) {
                        $n = (int) DB::table('page_versions')->where('page_id', $nid)->max('version') + 1;
                        DB::table('page_versions')->insert(['id' => (string) Str::uuid(), 'page_id' => $nid, 'version' => $n,
                            'snapshot' => json_encode(Shape::row('pages', $after), JSON_UNESCAPED_UNICODE), 'changed_by' => $c->uid()]);
                    }
                }
                if (in_array($table, ['courses', 'blog_posts', 'mentors', 'pages', 'nav_items', 'testimonials', 'redirects'], true)) {
                    Cms::auditRow($c->uid(), $id ? 'update' : 'insert', $table, $nid, $after['status'] ?? null);
                }
                if (in_array($table, ['courses', 'mentors'], true)) {
                    Cms::bumpRevision();
                }
                return $nid;
            });
        } catch (QueryException $e) {
            if (in_array($e->getCode(), ['23000', 23000], true) && str_contains($e->getMessage(), 'Duplicate')) {
                throw new RpcException($table === 'courses' ? 'That course address is already used.' : 'That web address (or value) is already used. Choose another.');
            }
            report($e);
            throw new RpcException($table === 'courses' ? 'Could not save course and mentors.' : 'Could not save. Please try again.');
        }
        $saved = DB::table($table)->where('id', $newId)->first();
        return self::decodeRow($table, $saved, $table === 'courses' ? DB::table('course_mentors')->where('course_id', $newId)->pluck('mentor_id')->all() : null);
    }

    public static function adminDelete(Ctx $c, $d): array
    {
        $def = Cms::resource((string) ($d['resource'] ?? ''));
        $table = $def['table'];
        $id = self::uuid($d['id'] ?? null);
        if (! $c->can($def['perm'])) {
            throw new RpcException('You do not have permission.', 403);
        }
        if (! empty($def['publishPerm']) && ! $c->can($def['publishPerm'])) {
            throw new RpcException('Only staff who can publish may delete.', 403);
        }
        $row = DB::table($table)->where('id', $id)->first();
        if (! $row) {
            throw new RpcException('Item not found or deletion is not permitted.', 404);
        }
        try {
            DB::transaction(function () use ($c, $table, $id, $row) {
                if ($table === 'courses') {
                    $paid = fn ($o) => $o->whereNotNull('o.paid_at')->orWhereNotNull('o.refunded_at')->orWhereIn('o.status', ['paid', 'refunded', 'refund_pending'])
                        ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('mentor_earnings as e')->whereColumn('e.order_id', 'o.id'))
                        ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('finance_adjustments as f')->whereColumn('f.order_id', 'o.id'))
                        ->orWhereExists(fn ($q) => $q->select(DB::raw(1))->from('payment_attempts as a')->whereColumn('a.order_id', 'o.id')->whereNotNull('a.verified_at'));
                    $history = DB::table('enrollments')->where('course_id', $id)->exists()
                        || DB::table('orders as o')->where('o.course_id', $id)->where($paid)->exists()
                        || DB::table('lesson_progress')->where('course_id', $id)->exists() || DB::table('quiz_attempts')->where('course_id', $id)->exists()
                        || DB::table('assignment_submissions')->where('course_id', $id)->exists() || DB::table('certificates')->where('course_id', $id)->exists()
                        || DB::table('course_posts')->where('course_id', $id)->exists() || DB::table('mentor_earnings')->where('course_id', $id)->exists()
                        || DB::table('mentor_payouts')->where('course_id', $id)->exists();
                    if ($history) {
                        throw new RpcException('This course has student or financial history. Archive it instead to preserve those records.');
                    }
                    DB::table('orders')->where('course_id', $id)->delete();
                    DB::table('mentor_compensation_terms')->where('course_id', $id)->delete();
                }
                DB::table($table)->where('id', $id)->delete();
                if (in_array($table, ['courses', 'blog_posts', 'mentors', 'pages', 'nav_items', 'testimonials', 'redirects'], true)) {
                    Cms::auditRow($c->uid(), 'delete', $table, $id);
                }
                if (in_array($table, ['courses', 'mentors'], true)) {
                    Cms::bumpRevision();
                }
            });
        } catch (RpcException $e) {
            throw $e;
        } catch (\Throwable $e) {
            throw new RpcException('Could not delete. It may be in use elsewhere.');
        }
        return ['ok' => true];
    }

    public static function adminPageHistory(Ctx $c, $d): array
    {
        if (! $c->can('cms.edit')) {
            throw new RpcException('You do not have permission to view history.', 403);
        }
        return Shape::rows('page_versions', DB::table('page_versions')->where('page_id', self::uuid($d['id'] ?? null))->orderByDesc('version')->limit(100)->get(['id', 'version', 'snapshot', 'created_at']));
    }

    // ---------------- Media ----------------

    private static function mediaDir(): string
    {
        $dir = Storage::disk('local')->path('media/uploads');
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        return $dir;
    }

    public static function safeName(string $name): bool
    {
        return (bool) preg_match('/^[\w.-]+$/', $name) && ! in_array($name, ['.', '..'], true);
    }

    public static function listMedia(Ctx $c): array
    {
        if (! $c->can('cms.edit') && ! $c->can('courses.update')) {
            throw new RpcException('No permission.', 403);
        }
        $out = [];
        foreach (scandir(self::mediaDir()) ?: [] as $f) {
            $p = self::mediaDir().'/'.$f;
            if (is_file($p) && self::safeName($f)) {
                $out[] = ['name' => $f, 'url' => '/media/uploads/'.$f, 'size' => filesize($p), 'created_at' => CarbonImmutable::createFromTimestampUTC(filemtime($p))->format('Y-m-d\TH:i:s.v\Z')];
            }
        }
        usort($out, fn ($a, $b) => strcmp($b['created_at'], $a['created_at']));
        return $out;
    }

    public static function deleteMedia(Ctx $c, $d): array
    {
        if (! $c->can('cms.edit')) {
            throw new RpcException('No permission.', 403);
        }
        $name = (string) ($d['name'] ?? '');
        if (! self::safeName($name)) {
            throw new RpcException('Invalid file name', 422);
        }
        $p = self::mediaDir().'/'.$name;
        if (is_file($p) && ! @unlink($p)) {
            throw new RpcException('Could not delete file.');
        }
        return ['ok' => true];
    }

    public static function rasterMime(string $b): ?string
    {
        $n = strlen($b);
        if ($n >= 24 && str_starts_with($b, "\x89PNG\r\n\x1a\n") && substr($b, 12, 4) === 'IHDR') {
            return 'image/png';
        }
        if ($n >= 4 && str_starts_with($b, "\xff\xd8\xff") && strpos($b, "\xff\xd9", 3) !== false) {
            return 'image/jpeg';
        }
        if ($n >= 14 && (str_starts_with($b, 'GIF87a') || str_starts_with($b, 'GIF89a')) && strpos($b, ';', 13) !== false) {
            return 'image/gif';
        }
        if ($n >= 16 && str_starts_with($b, 'RIFF') && substr($b, 8, 4) === 'WEBP' && in_array(substr($b, 12, 4), ['VP8 ', 'VP8L', 'VP8X'], true)) {
            return 'image/webp';
        }
        return null;
    }

    /**
     * Shrinks big uploads: anything wider than 1920px is scaled down, and photos (JPEG) are re-encoded
     * as WebP. PNGs keep their format (logos need transparency, and email clients don't show WebP).
     * Falls back to the original bytes whenever GD can't help or the result isn't smaller.
     */
    public static function optimizeImage(string $bytes, string $mime): array
    {
        if (! function_exists('imagecreatefromstring') || ! in_array($mime, ['image/jpeg', 'image/png'], true)) {
            return [$bytes, $mime];
        }
        try {
            $img = @imagecreatefromstring($bytes);
            if (! $img) {
                return [$bytes, $mime];
            }
            $w = imagesx($img);
            $h = imagesy($img);
            $max = 1920;
            if ($w > $max) {
                $nh = (int) round($h * $max / $w);
                $dst = imagecreatetruecolor($max, $nh);
                if ($mime === 'image/png') {
                    imagealphablending($dst, false);
                    imagesavealpha($dst, true);
                }
                imagecopyresampled($dst, $img, 0, 0, 0, 0, $max, $nh, $w, $h);
                imagedestroy($img);
                $img = $dst;
            }
            ob_start();
            if ($mime === 'image/jpeg' && function_exists('imagewebp')) {
                imagewebp($img, null, 82);
                $outMime = 'image/webp';
            } elseif ($mime === 'image/jpeg') {
                imagejpeg($img, null, 82);
                $outMime = 'image/jpeg';
            } else {
                imagesavealpha($img, true);
                imagepng($img, null, 9);
                $outMime = 'image/png';
            }
            $out = (string) ob_get_clean();
            imagedestroy($img);
            return ($out !== '' && strlen($out) < strlen($bytes) && self::rasterMime($out) === $outMime) ? [$out, $outMime] : [$bytes, $mime];
        } catch (\Throwable) {
            return [$bytes, $mime];
        }
    }

    public static function uploadImage(Ctx $c, $req): string
    {
        if (! $c->can('cms.edit') && ! $c->can('courses.update')) {
            throw new RpcException('No upload permission', 403);
        }
        if (! $req instanceof Request || ! $req->hasFile('file') || ! $req->file('file')->isValid()) {
            throw new RpcException('Invalid upload', 422);
        }
        $file = $req->file('file');
        $size = $file->getSize();
        if (! $size || $size > self::MAX_IMAGE_BYTES) {
            throw new RpcException('Invalid image size', 422);
        }
        $bytes = file_get_contents($file->getRealPath());
        $mime = self::rasterMime($bytes);
        $declared = strtolower(trim(explode(';', (string) $file->getClientMimeType())[0]));
        $declared = match ($declared) { 'image/jpg', 'image/pjpeg' => 'image/jpeg', 'image/x-png' => 'image/png', 'application/octet-stream' => '', default => $declared };
        if (! $mime || ($declared && $declared !== $mime)) {
            throw new RpcException('Unsupported or mismatched image', 422);
        }
        [$bytes, $mime] = self::optimizeImage($bytes, $mime);
        $ext = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/gif' => 'gif', 'image/webp' => 'webp'][$mime];
        $hash = hash('sha256', $bytes);
        $dir = self::mediaDir();
        foreach (scandir($dir) ?: [] as $f) {
            $p = $dir.'/'.$f;
            if (is_file($p) && self::safeName($f) && filesize($p) === strlen($bytes) && hash_file('sha256', $p) === $hash) {
                return '/media/uploads/'.$f;
            }
        }
        $name = "sha256-{$hash}.{$ext}";
        if (file_put_contents($dir.'/'.$name, $bytes, LOCK_EX) === false) {
            throw new RpcException('Upload failed. Please try again.');
        }
        return '/media/uploads/'.$name;
    }

    // ---------------- Homepage sections ----------------

    public static function adminHomeSections(Ctx $c): array
    {
        if (! $c->can('cms.edit')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        return Shape::rows('home_sections', DB::table('home_sections')->orderBy('sort_order')->get());
    }

    private static function link($v, int $max = 300): string
    {
        $v = trim((string) $v);
        if (mb_strlen($v) > $max || ($v !== '' && ! str_starts_with($v, '/') && ! preg_match('#^https://#', $v))) {
            throw new RpcException('Links must start with / or https://', 422);
        }
        return $v;
    }

    private static function text($v, int $max): string
    {
        if (! is_string($v)) {
            throw new RpcException('Invalid input', 422);
        }
        $v = trim($v);
        if (mb_strlen($v) > $max) {
            throw new RpcException('Text is too long.', 422);
        }
        return $v;
    }

    public static function saveHomeSection(Ctx $c, $d)
    {
        if (! $c->can('cms.edit')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $key = self::text($d['key'] ?? null, 40);
        $sort = $d['sort_order'] ?? null;
        if (! is_bool($d['is_enabled'] ?? null) || ! is_int($sort) || $sort < 0 || $sort > 999 || ! is_array($d['items'] ?? null) || count($d['items']) > 12) {
            throw new RpcException('Invalid section', 422);
        }
        $items = [];
        foreach ($d['items'] as $it) {
            $title = self::text($it['title'] ?? null, 160);
            if ($title === '') {
                throw new RpcException('Every card needs a title', 422);
            }
            $o = ['title' => $title, 'text' => self::text($it['text'] ?? '', 600)];
            $icon = $it['icon'] ?? '';
            if ($icon !== '' && $icon !== null) {
                if (! in_array($icon, Cms::HOME_ICONS, true)) {
                    throw new RpcException('Invalid icon', 422);
                }
                $o['icon'] = $icon;
            }
            $o['url'] = self::link($it['url'] ?? '');
            $items[] = $o;
        }
        $img = $d['image_url'] ?? null;
        $img = $img === null ? null : self::text($img, 500);
        $vals = ['is_enabled' => $d['is_enabled'] ? 1 : 0, 'sort_order' => $sort, 'eyebrow' => self::text($d['eyebrow'] ?? null, 120), 'heading' => self::text($d['heading'] ?? null, 300),
            'subheading' => self::text($d['subheading'] ?? null, 600), 'body' => self::text($d['body'] ?? null, 3000), 'footnote' => self::text($d['footnote'] ?? null, 300),
            'image_url' => $img ?: null, 'cta_label' => self::text($d['cta_label'] ?? null, 60), 'cta_url' => self::link($d['cta_url'] ?? null), 'cta2_label' => self::text($d['cta2_label'] ?? null, 60),
            'cta2_url' => self::link($d['cta2_url'] ?? null), 'items' => json_encode($items, JSON_UNESCAPED_UNICODE), 'updated_by' => $c->uid()];
        if (! DB::table('home_sections')->where('key', $key)->exists()) {
            throw new RpcException('Could not save section');
        }
        DB::table('home_sections')->where('key', $key)->update($vals);
        Cms::auditRow($c->uid(), 'update', 'home_sections', null, null);
        return Shape::row('home_sections', DB::table('home_sections')->where('key', $key)->first());
    }
}

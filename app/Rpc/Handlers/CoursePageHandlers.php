<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Cms;
use Illuminate\Support\Facades\DB;

/** The admin-editable sections of a course details page. */
class CoursePageHandlers
{
    public const TYPES = ['cards', 'pains', 'outcomes', 'method', 'guarantee', 'steps', 'checklist', 'modules', 'curriculum', 'mentor', 'text', 'faq', 'offer'];

    public static function routes(): array
    {
        return ['lib/course-page.functions:save' => [self::class, 'save']];
    }

    public static function save(Ctx $c, $d): array
    {
        if (! $c->userId || ! $c->can('courses.update')) {
            throw new RpcException('You do not have permission to edit this course.', 403);
        }
        $id = (string) ($d['id'] ?? '');
        $course = DB::table('courses')->where('id', $id)->first(['id', 'status']);
        if (! $course) {
            throw new RpcException('Course not found.', 404);
        }
        if ($course->status === 'published' && ! $c->can('courses.publish')) {
            throw new RpcException('This course is live. Only staff who can publish may change its page.', 403);
        }
        $design = self::clean($d['design'] ?? null);
        DB::transaction(function () use ($c, $id, $course, $design) {
            DB::table('courses')->where('id', $id)->update(['page_sections' => json_encode($design, JSON_UNESCAPED_UNICODE)]);
            Cms::auditRow($c->uid(), 'update', 'courses', $id, $course->status);
            Cms::bumpRevision();
        });

        return $design;
    }

    public static function clean($in): array
    {
        if (! is_array($in) || ! is_array($in['sections'] ?? null) || count($in['sections']) > 40) {
            throw new RpcException('Invalid page design.', 422);
        }
        $str = fn ($v, int $max) => is_string($v) ? mb_substr(trim($v), 0, $max) : '';
        $img = function ($v) use ($str) {
            $u = $str($v, 500);

            return preg_match('#^(/(?!/)|https://)#', $u) ? $u : '';
        };
        $items = function ($list) use ($str) {
            $out = [];
            foreach (array_slice(is_array($list) ? array_values($list) : [], 0, 60) as $x) {
                if (is_array($x)) {
                    $out[] = ['icon' => $str($x['icon'] ?? '', 30), 'title' => $str($x['title'] ?? '', 300), 'text' => $str($x['text'] ?? '', 2000)];
                }
            }

            return $out;
        };
        $h = is_array($in['hero'] ?? null) ? $in['hero'] : [];
        $sections = [];
        foreach (array_values($in['sections']) as $i => $s) {
            if (! is_array($s) || ! in_array($s['type'] ?? null, self::TYPES, true)) {
                throw new RpcException('Invalid section in page design.', 422);
            }
            $sections[] = [
                'id' => preg_replace('/[^a-z0-9-]/', '', $str($s['id'] ?? '', 40)) ?: "s{$i}",
                'type' => $s['type'],
                'enabled' => (bool) ($s['enabled'] ?? true),
                'title' => $str($s['title'] ?? '', 300),
                'subtitle' => $str($s['subtitle'] ?? '', 1000),
                'text' => $str($s['text'] ?? '', 8000),
                'image' => $img($s['image'] ?? ''),
                'items' => $items($s['items'] ?? []),
            ];
        }

        return [
            'enabled' => (bool) ($in['enabled'] ?? false),
            'hero' => [
                'headline' => $str($h['headline'] ?? '', 300),
                'subheadline' => $str($h['subheadline'] ?? '', 1000),
                'cta' => $str($h['cta'] ?? '', 80),
                'stats' => $items($h['stats'] ?? []),
                'includes' => $items($h['includes'] ?? []),
            ],
            'sections' => $sections,
        ];
    }
}

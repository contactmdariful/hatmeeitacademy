<?php

namespace App\Rpc\Handlers;

use App\Models\User;
use App\Rpc\Ctx;
use App\Rpc\RpcException;
use App\Support\Grants;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** CSV export of core tables and bulk enrollment from a pasted/uploaded CSV. */
class DataHandlers
{
    public static function routes(): array
    {
        return ['lib/data.functions:exportCsv' => [self::class, 'exportCsv'], 'lib/data.functions:bulkEnroll' => [self::class, 'bulkEnroll']];
    }

    private static function need(Ctx $c, string $perm): void
    {
        if (! $c->userId || ! $c->can($perm)) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
    }

    /** Spreadsheet apps run text starting with = + - @ as formulas; neutralise that. */
    private static function cell($v): string
    {
        $s = (string) $v;
        return preg_match('/^[=+\-@\t\r]/', $s) && ! is_numeric($s) ? "'".$s : $s;
    }

    private static function csv(array $header, iterable $rows): string
    {
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, "\xEF\xBB\xBF");
        fputcsv($fh, $header);
        foreach ($rows as $r) {
            fputcsv($fh, array_map([self::class, 'cell'], $r));
        }
        rewind($fh);
        return stream_get_contents($fh);
    }

    public static function exportCsv(Ctx $c, $d): array
    {
        $kind = $d['kind'] ?? '';
        $cid = ! empty($d['courseId']) && Str::isUuid($d['courseId']) ? $d['courseId'] : null;
        switch ($kind) {
            case 'students':
                self::need($c, 'students.view');
                $rows = DB::table('profiles as p')->join('user_roles as ur', 'ur.user_id', '=', 'p.id')->join('roles as r', function ($j) {
                    $j->on('r.id', '=', 'ur.role_id')->where('r.key', 'student');
                })->orderBy('p.created_at')->get(['p.full_name', 'p.email', 'p.phone', 'p.status', 'p.created_at'])->map(fn ($r) => [$r->full_name, $r->email, $r->phone, $r->status, $r->created_at]);
                $out = self::csv(['Name', 'Email', 'Phone', 'Status', 'Joined (UTC)'], $rows);
                break;
            case 'enrollments':
                self::need($c, 'enrollments.view');
                $rows = DB::table('enrollments as e')->join('profiles as p', 'p.id', '=', 'e.user_id')->join('courses as co', 'co.id', '=', 'e.course_id')->when($cid, fn ($q) => $q->where('e.course_id', $cid))
                    ->orderBy('e.created_at')->get(['p.full_name', 'p.email', 'p.phone', 'co.title', 'e.status', 'e.source', 'e.expires_at', 'e.completed_at', 'e.created_at'])
                    ->map(fn ($r) => [$r->full_name, $r->email, $r->phone, $r->title, $r->status, $r->source, $r->expires_at, $r->completed_at, $r->created_at]);
                $out = self::csv(['Name', 'Email', 'Phone', 'Course', 'Status', 'Source', 'Expires', 'Completed', 'Enrolled'], $rows);
                break;
            case 'orders':
                self::need($c, 'payments.view');
                $rows = DB::table('orders as o')->join('profiles as p', 'p.id', '=', 'o.user_id')->orderBy('o.created_at')
                    ->get(['o.order_number', 'p.full_name', 'p.email', 'p.phone', 'o.status', 'o.amount', 'o.discount_amount', 'o.coupon_code', 'o.created_at'])
                    ->map(fn ($r) => [$r->order_number, $r->full_name, $r->email, $r->phone, $r->status, $r->amount, $r->discount_amount, $r->coupon_code, $r->created_at]);
                $out = self::csv(['Order', 'Name', 'Email', 'Phone', 'Status', 'Amount', 'Discount', 'Coupon', 'Date (UTC)'], $rows);
                break;
            default:
                throw new RpcException('Unknown export', 422);
        }
        LmsHandlers::audit($c->uid(), 'export.'.$kind, 'export', null, ['course_id' => $cid]);
        return ['filename' => $kind.'-'.now('Asia/Dhaka')->format('Y-m-d').'.csv', 'csv' => $out];
    }

    /** CSV columns: name, email, phone. Existing accounts (matched by email or phone) are enrolled; unknown ones are created when asked. */
    public static function bulkEnroll(Ctx $c, $d): array
    {
        self::need($c, 'enrollments.manage');
        $cid = $d['courseId'] ?? null;
        if (! is_string($cid) || ! Str::isUuid($cid) || ! DB::table('courses')->where('id', $cid)->exists()) {
            throw new RpcException('Choose a course', 422);
        }
        $bid = ! empty($d['batchId']) ? $d['batchId'] : null;
        if ($bid && DB::table('batches')->where('id', $bid)->value('course_id') !== $cid) {
            throw new RpcException('That batch belongs to another course', 422);
        }
        $create = (bool) ($d['createMissing'] ?? false);
        if ($create) {
            self::need($c, 'students.manage');
        }
        $text = preg_replace('/^\xEF\xBB\xBF/', '', (string) ($d['csv'] ?? ''));
        if (trim($text) === '' || strlen($text) > 500000) {
            throw new RpcException('Paste or upload a CSV (name, email, phone).', 422);
        }
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, $text);
        rewind($fh);
        $res = ['enrolled' => 0, 'created' => 0, 'already' => 0, 'in_batch' => 0, 'failed' => []];
        $n = 0;
        while (($r = fgetcsv($fh)) !== false) {
            $n++;
            if ($n > 2000) {
                $res['failed'][] = ['line' => $n, 'why' => 'Limit of 2000 rows per import'];
                break;
            }
            [$name, $email, $phone] = [trim((string) ($r[0] ?? '')), strtolower(trim((string) ($r[1] ?? ''))), trim((string) ($r[2] ?? ''))];
            if ($n === 1 && stripos($name, 'name') !== false && stripos($email, 'mail') !== false) {
                continue;
            }
            if ($name === '' && $email === '' && $phone === '') {
                continue;
            }
            $p = $phone !== '' ? AuthHandlers::normalizePhone($phone) : null;
            if ($phone !== '' && ! $p) {
                $res['failed'][] = ['line' => $n, 'why' => 'Invalid phone'];
                continue;
            }
            if ($email !== '' && ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $res['failed'][] = ['line' => $n, 'why' => 'Invalid email'];
                continue;
            }
            $uid = ($email !== '' ? DB::table('profiles')->where('email', $email)->value('id') : null) ?? ($p ? DB::table('profiles')->where('phone', $p)->value('id') : null);
            try {
                if (! $uid) {
                    if (! $create || mb_strlen($name) < 2 || $email === '') {
                        $res['failed'][] = ['line' => $n, 'why' => $create ? 'New accounts need a name and an email' : 'No account found'];
                        continue;
                    }
                    $uid = (string) Str::uuid();
                    $alt = Hash::make($p ?: $email);
                    DB::transaction(function () use ($uid, $name, $email, $p, $alt, $c) {
                        DB::table('users')->insert(['id' => $uid, 'email' => $email, 'phone' => null, 'password' => Hash::make(Str::random(24)), 'alt_password' => $alt, 'email_verified_at' => now(),
                            'raw_user_meta_data' => json_encode(['full_name' => $name, 'phone' => $p ?? '']), 'raw_app_meta_data' => json_encode(['provider' => 'email', 'providers' => ['email']]),
                            'created_at' => now(), 'updated_at' => now()]);
                        DB::table('profiles')->insert(['id' => $uid, 'full_name' => $name, 'email' => $email, 'phone' => $p]);
                        DB::table('user_roles')->insert(['user_id' => $uid, 'role_id' => DB::table('roles')->where('key', 'student')->value('id')]);
                    });
                    $res['created']++;
                } elseif (! (new Ctx($uid))->isStudentOnly()) {
                    $res['failed'][] = ['line' => $n, 'why' => 'Not a student account'];
                    continue;
                }
                $had = DB::table('enrollments')->where('user_id', $uid)->where('course_id', $cid)->where('status', 'active')->exists();
                if ($had) {
                    $res['already']++;
                } else {
                    DB::transaction(fn () => Grants::course($uid, $cid, null, 'manual', 'Bulk enrollment', ! $bid));
                    $res['enrolled']++;
                }
                if ($bid && ! DB::table('batch_students as bs')->join('batches as b', 'b.id', '=', 'bs.batch_id')->where('b.course_id', $cid)->where('bs.user_id', $uid)->exists()) {
                    $cap = DB::table('batches')->where('id', $bid)->value('capacity');
                    if ($cap === null || DB::table('batch_students')->where('batch_id', $bid)->count() < $cap) {
                        DB::table('batch_students')->insert(['batch_id' => $bid, 'user_id' => $uid]);
                        $res['in_batch']++;
                    } else {
                        $res['failed'][] = ['line' => $n, 'why' => 'Enrolled, but the batch is full'];
                    }
                }
            } catch (\Throwable $e) {
                $res['failed'][] = ['line' => $n, 'why' => 'Could not process this row'];
            }
        }
        fclose($fh);
        LmsHandlers::audit($c->uid(), 'enrollment.bulk', 'course', $cid, ['enrolled' => $res['enrolled'], 'created' => $res['created'], 'failed' => count($res['failed'])]);
        $res['failed'] = array_slice($res['failed'], 0, 50);
        return $res;
    }
}

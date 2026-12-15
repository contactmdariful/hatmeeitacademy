<?php

namespace App\Support;

/** Port of finance-rules.ts (pure reporting rules). Orders are arrays shaped like the old API rows. */
class FinanceRules
{
    public static function r2(float $v): float
    {
        return floor($v * 100 + 0.5) / 100;
    }

    private static function n($v): float
    {
        return self::r2((float) $v);
    }

    public static function verified(array $o): bool
    {
        foreach ($o['attempts'] ?? [] as $a) {
            if ($a['status'] === 'success' && ! empty($a['verified_at']) && ! empty($a['trx_id']) && self::n($a['amount']) === self::n($o['amount'])) {
                return true;
            }
        }
        return false;
    }

    public static function adjustmentEffect(array $a): float
    {
        $v = self::n($a['amount']);
        return match ($a['kind']) { 'expense' => -abs($v), 'income' => abs($v), default => $v };
    }

    public static function summarize(array $orders, array $adjustments, array $payouts): array
    {
        $gross = $refunded = 0.0;
        $paidCount = $refundCount = 0;
        foreach ($orders as $o) {
            if (! self::verified($o)) {
                continue;
            }
            if ($o['status'] === 'paid') {
                $gross += self::n($o['amount']);
                $paidCount++;
            }
            if ($o['status'] === 'refunded') {
                $gross += self::n($o['amount']);
                $refunded += self::n($o['amount']);
                $refundCount++;
            }
        }
        $adj = 0.0;
        foreach ($adjustments as $a) {
            $adj += self::adjustmentEffect($a);
        }
        $paid = $pending = 0.0;
        foreach ($payouts as $p) {
            if ($p['status'] === 'paid') {
                $paid += self::n($p['amount']);
            } elseif (in_array($p['status'], ['pending', 'approved'], true)) {
                $pending += self::n($p['amount']);
            }
        }
        $net = $gross - $refunded;
        return ['gross' => self::r2($gross), 'refunded' => self::r2($refunded), 'netSales' => self::r2($net), 'paidCount' => $paidCount, 'refundCount' => $refundCount,
            'adjustmentsNet' => self::r2($adj), 'payoutsPaid' => self::r2($paid), 'payoutsPending' => self::r2($pending), 'bottomLine' => self::r2($net + $adj - $paid)];
    }

    public static function reconcile(array $orders): array
    {
        $out = [];
        foreach ($orders as $o) {
            $ok = array_values(array_filter($o['attempts'] ?? [], fn ($a) => $a['status'] === 'success'));
            $settled = in_array($o['status'], ['paid', 'refunded'], true);
            if ($settled && ! $ok) {
                $out[] = ['order_number' => $o['order_number'], 'problem' => 'Marked paid but no verified gateway payment'];
            }
            if (! $settled && $ok) {
                $out[] = ['order_number' => $o['order_number'], 'problem' => "Gateway confirmed payment but order is {$o['status']}"];
            }
            if (count($ok) > 1) {
                $out[] = ['order_number' => $o['order_number'], 'problem' => 'More than one successful payment'];
            }
            foreach ($ok as $a) {
                if (self::n($a['amount']) !== self::n($o['amount'])) {
                    $out[] = ['order_number' => $o['order_number'], 'problem' => 'Paid amount '.self::fmt(self::n($a['amount'])).' differs from order '.self::fmt(self::n($o['amount']))];
                }
            }
            if ($settled && $ok && array_filter($ok, fn ($a) => empty($a['trx_id']))) {
                $out[] = ['order_number' => $o['order_number'], 'problem' => 'Payment missing transaction ID'];
            }
        }
        return $out;
    }

    private static function fmt(float $v): string
    {
        return rtrim(rtrim(number_format($v, 2, '.', ''), '0'), '.');
    }

    public static function dailyRevenue(array $orders): array
    {
        $m = [];
        foreach ($orders as $o) {
            if (! self::verified($o) || ! in_array($o['status'], ['paid', 'refunded'], true) || empty($o['paid_at'])) {
                continue;
            }
            $day = \Carbon\CarbonImmutable::parse($o['paid_at'])->addHours(6)->format('Y-m-d');
            $m[$day] = ($m[$day] ?? 0) + self::n($o['amount']);
        }
        ksort($m);
        $out = [];
        foreach ($m as $day => $amt) {
            $out[] = ['day' => $day, 'amount' => self::r2($amt)];
        }
        return $out;
    }

    public static function revenueByItem(array $orders): array
    {
        $m = [];
        foreach ($orders as $o) {
            if ($o['status'] !== 'paid' || ! self::verified($o)) {
                continue;
            }
            $e = $m[$o['item_title']] ?? ['title' => $o['item_title'], 'count' => 0, 'amount' => 0.0];
            $e['count']++;
            $e['amount'] = self::r2($e['amount'] + self::n($o['amount']));
            $m[$o['item_title']] = $e;
        }
        $list = array_values($m);
        usort($list, fn ($a, $b) => $b['amount'] <=> $a['amount']);
        return $list;
    }

    public static function toCsv(array $rows): string
    {
        if (! $rows) {
            return '';
        }
        $cols = array_keys($rows[0]);
        $cell = function ($v) {
            $s = $v === null ? '' : (is_bool($v) ? ($v ? 'true' : 'false') : (string) $v);
            if (preg_match('/^[=+\-@\t\r]/', $s) && ! preg_match('/^-?\d+(\.\d+)?$/', $s)) {
                $s = "'".$s;
            }
            return preg_match('/[",\n\r]/', $s) ? '"'.str_replace('"', '""', $s).'"' : $s;
        };
        $lines = [implode(',', $cols)];
        foreach ($rows as $r) {
            $lines[] = implode(',', array_map(fn ($c) => $cell($r[$c] ?? null), $cols));
        }
        return implode("\r\n", $lines);
    }
}

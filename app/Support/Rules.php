<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/** Ports of the pure helpers in lms-rules.ts / learning-rules.ts. */
class Rules
{
    public static function effectivePrice($price, $sale): float
    {
        $p = (float) $price;
        if ($sale === null || $sale === '') {
            return $p;
        }
        $s = (float) $sale;
        return ($s >= 0 && $s < $p) ? $s : $p;
    }

    public static function isFree($price, $sale): bool
    {
        return self::effectivePrice($price, $sale) == 0.0;
    }

    public static function accessExpiry($days): ?CarbonImmutable
    {
        return (! $days || $days <= 0) ? null : CarbonImmutable::now('UTC')->addDays((int) $days);
    }

    public static function dripUnlocksAt($enrolledAt, $dripDays): CarbonImmutable
    {
        return CarbonImmutable::parse($enrolledAt, 'UTC')->addDays(max(0, (int) $dripDays));
    }

    public static function gradeQuiz(array $correct, array $answers, int $pass): array
    {
        $total = count($correct);
        $score = 0;
        foreach ($correct as $i => $c) {
            if (array_key_exists($i, $answers) && $answers[$i] === $c) {
                $score++;
            }
        }
        $percent = $total ? (int) round($score / $total * 100) : 0;
        return ['score' => $score, 'total' => $total, 'percent' => $percent, 'passed' => $total > 0 && $percent >= $pass];
    }

    public static function certificateCode(): string
    {
        $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        $s = '';
        foreach (str_split(random_bytes(10)) as $b) {
            $s .= $alphabet[ord($b) % strlen($alphabet)];
        }
        return 'HIA-'.substr($s, 0, 5).'-'.substr($s, 5);
    }

    public static function iso($v): ?string
    {
        return $v === null ? null : CarbonImmutable::parse($v, 'UTC')->format('Y-m-d\TH:i:s.uP');
    }
}

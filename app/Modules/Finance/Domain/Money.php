<?php

namespace App\Modules\Finance\Domain;

final class Money
{
    public static function parseVnd(mixed $raw): int
    {
        if (is_int($raw)) {
            return $raw;
        }
        if (is_float($raw) && is_finite($raw)) {
            return (int) round($raw);
        }
        $clean = preg_replace('/[^0-9\-]/', '', trim((string) $raw));
        if ($clean === '' || $clean === '-') {
            return 0;
        }
        return (int) $clean;
    }
}

<?php

namespace App\Services\Rules;

use Illuminate\Support\Number;
use RuntimeException;

/**
 * Numbers in rule texts, written the Montenegrin way: 1.280; 3,9; 21,5 %.
 */
final class RuleFormat
{
    private const string LOCALE = 'sr_Latn_ME';

    /**
     * The value with at most the given number of decimals.
     *
     * The value is rounded with round() first, so a text shows the same
     * power the rules store (16.05 → 16,1); ICU alone would round half to
     * even (16.05 → 16).
     */
    public static function number(float $value, int $decimals = 0): string
    {
        $formatted = Number::format(round($value, $decimals), maxPrecision: $decimals, locale: self::LOCALE);

        if ($formatted === false) {
            throw new RuntimeException("Could not format [{$value}] as a number.");
        }

        return $formatted;
    }

    /**
     * A fraction (0.215) as a percentage with at most one decimal (21,5 %).
     */
    public static function percent(float $fraction): string
    {
        return self::number($fraction * 100, 1).' %';
    }
}

<?php

namespace App\Support;

/**
 * A number (or any value) with the key of its source, `Sourced<T>` in the
 * TypeScript contracts.
 */
class Sourced
{
    /**
     * @return array{value: mixed, unit?: string, src: string}
     */
    public static function of(mixed $value, string $src, ?string $unit = null): array
    {
        if ($unit === null) {
            return ['value' => $value, 'src' => $src];
        }

        return ['value' => $value, 'unit' => $unit, 'src' => $src];
    }
}

<?php

namespace App\Services\Monitoring;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use InvalidArgumentException;

/**
 * Local calendar days of config('voltis.timezone'). A day is a CarbonImmutable at
 * its local midnight; an hour (`ts` is its end in UTC) belongs to the local day of
 * its middle, `ts − 30 min`.
 */
final class LocalDay
{
    /**
     * Today in the local timezone.
     */
    public static function today(): CarbonImmutable
    {
        return CarbonImmutable::now(self::timezone())->startOfDay();
    }

    /**
     * A strict `Y-m-d` local day; anything else (also 2026-02-30) throws.
     */
    public static function parse(string $day): CarbonImmutable
    {
        $parsed = CarbonImmutable::createFromFormat('!Y-m-d', $day, self::timezone());

        if ($parsed === null || $parsed->format('Y-m-d') !== $day) {
            throw new InvalidArgumentException("Not a Y-m-d day: {$day}");
        }

        return $parsed;
    }

    /**
     * The UTC bounds of `ts` for the hours of the days $fromDay … $toDay: from < ts ≤ to.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    public static function tsRange(CarbonImmutable $fromDay, CarbonImmutable $toDay): array
    {
        return [
            $fromDay->setTimezone(self::timezone())->startOfDay()->utc(),
            $toDay->setTimezone(self::timezone())->startOfDay()->addDay()->utc(),
        ];
    }

    /**
     * The number of hours of a local day: 23, 24 or 25.
     */
    public static function hoursIn(CarbonImmutable $day): int
    {
        [$from, $to] = self::tsRange($day, $day);

        return (int) $from->diffInHours($to);
    }

    /**
     * The local `Y-m-d` day of the hour that ends at $ts.
     */
    public static function of(CarbonInterface $ts): string
    {
        return CarbonImmutable::instance($ts)->subMinutes(30)->setTimezone(self::timezone())->format('Y-m-d');
    }

    /**
     * The local timezone.
     */
    public static function timezone(): string
    {
        return (string) config('voltis.timezone');
    }
}

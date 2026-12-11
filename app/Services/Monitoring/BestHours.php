<?php

namespace App\Services\Monitoring;

use Carbon\CarbonImmutable;

/**
 * The window of LENGTH consecutive hours with the most expected energy in a day.
 * The length is a display choice, not a tariff or a factor.
 */
final class BestHours
{
    public const int LENGTH = 3;

    /**
     * The best window of the hours (in order by start): every hour of it has kWh and
     * each starts one hour after the previous; equal sums keep the earlier window;
     * no window or a best sum of 0 → null. `kwh` is the raw sum.
     *
     * @param  list<array{start: CarbonImmutable, kwh: ?float}>  $hours
     * @return array{start: CarbonImmutable, end: CarbonImmutable, kwh: float}|null
     */
    public static function find(array $hours): ?array
    {
        $best = null;
        $count = count($hours);

        for ($first = 0; $first + self::LENGTH <= $count; $first++) {
            $sum = 0.0;

            for ($offset = 0; $offset < self::LENGTH; $offset++) {
                $hour = $hours[$first + $offset];

                if ($hour['kwh'] === null || ! $hour['start']->equalTo($hours[$first]['start']->addHours($offset))) {
                    continue 2;
                }

                $sum += $hour['kwh'];
            }

            if ($sum > 0.0 && ($best === null || $sum > $best['kwh'])) {
                $best = [
                    'start' => $hours[$first]['start'],
                    'end' => $hours[$first]['start']->addHours(self::LENGTH),
                    'kwh' => $sum,
                ];
            }
        }

        return $best;
    }
}

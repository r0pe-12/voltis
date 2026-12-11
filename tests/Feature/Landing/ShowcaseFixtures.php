<?php

namespace Tests\Feature\Landing;

use App\Models\Assessment;
use App\Models\Roof;
use App\Support\Sourced;
use Carbon\CarbonImmutable;
use Database\Factories\AssessmentFactory;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * State of the showcase roof for the tests of GET /api/public/showcase.
 */
final class ShowcaseFixtures
{
    /**
     * Local day, expected kWh and measured kWh of roof 2090/144: `monitoring.daily` of
     * docs/design/data/real-data.json from 27.11. to 5.12.2026 (4.12. is the day in
     * progress, 5.12. has no measurement yet).
     *
     * @var list<array{0: string, 1: float, 2: ?float}>
     */
    public const array REAL_DAILY = [
        ['2026-11-27', 1.37, 3.66],
        ['2026-11-28', 2.95, 1.83],
        ['2026-11-29', 10.16, 6.66],
        ['2026-11-30', 10.86, 11.72],
        ['2026-12-01', 11.58, 12.06],
        ['2026-12-02', 11.39, 12.01],
        ['2026-12-03', 10.84, 11.8],
        ['2026-12-04', 9.95, 1.69],
        ['2026-12-05', 10.72, null],
    ];

    /**
     * Writes one hourly_series row per local hour of the day (`ts` = end of the hour in
     * UTC). The whole value of a layer sits in the hour that ends at 10:00 local time and
     * every other hour is 0.0; a null value leaves the column null in every hour. Only
     * the first `$measuredHours` hours of the day get `kwh_measured` (default: all).
     */
    public static function seedDay(Roof $roof, string $localDay, ?float $expected, ?float $measured, ?int $measuredHours = null): void
    {
        if ($measuredHours !== null && $measuredHours < 0) {
            throw new InvalidArgumentException('measuredHours must not be negative.');
        }

        $timezone = (string) config('voltis.timezone');
        $dayStart = CarbonImmutable::parse($localDay, $timezone)->startOfDay();
        $lastHourEnd = $dayStart->addDay()->utc();
        $rows = [];

        for ($hour = 0, $hourEnd = $dayStart->utc()->addHour(); $hourEnd->lessThanOrEqualTo($lastHourEnd); $hour++, $hourEnd = $hourEnd->addHour()) {
            $holdsTheDay = $hourEnd->setTimezone($timezone)->format('H:i') === '10:00';
            $isMeasured = $measuredHours === null || $hour < $measuredHours;

            $rows[] = [
                'roof_id' => $roof->id,
                // with the offset, so the session time zone of the database never shifts it
                'ts' => $hourEnd->format('Y-m-d H:i:sP'),
                'kwh_expected' => self::share($expected, $holdsTheDay),
                'kwh_measured' => $isMeasured ? self::share($measured, $holdsTheDay) : null,
                'updated_at' => CarbonImmutable::now()->utc()->format('Y-m-d H:i:sP'),
            ];
        }

        DB::table('hourly_series')->insert($rows);
    }

    /**
     * Stores an assessment of the given roof in the showcase state, with its own yearly
     * production, CO₂ (null: the assessment has none) and time. `roof_id` goes to
     * `create()`, not `for()`, so the state never makes a second showcase roof.
     */
    public static function assessment(Roof $roof, float $kwhYear, ?float $co2Kg, string $fetchedAt): Assessment
    {
        return Assessment::factory()->showcase()->create([
            'roof_id' => $roof->id,
            'kwh_year' => $kwhYear,
            'fetched_at' => $fetchedAt,
            'economics' => [
                ...AssessmentFactory::showcaseAttributes()['economics'],
                'co2_kg_year' => Sourced::of($co2Kg, 'param:emission_factor_ifi', 'kg'),
            ],
        ]);
    }

    /**
     * The energy of a layer in one hour: the whole day in the chosen hour, 0.0 in the
     * others, and no value in any hour when the day has none.
     */
    private static function share(?float $dayKwh, bool $holdsTheDay): ?float
    {
        if ($dayKwh === null) {
            return null;
        }

        return $holdsTheDay ? $dayKwh : 0.0;
    }
}

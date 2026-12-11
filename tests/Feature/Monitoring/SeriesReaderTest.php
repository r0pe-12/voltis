<?php

use App\Models\Roof;
use App\Services\Monitoring\LocalDay;
use App\Services\Monitoring\SeriesReader;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Monitoring\MonitoringFixtures;

beforeEach(function (): void {
    $this->roof = Roof::factory()->showcase()->create();
    $this->reader = app(SeriesReader::class);
});

/**
 * Four hours around the local midnights of 2026-12-04 and 2026-12-05.
 */
function seedMidnightHours(int $roofId): void
{
    MonitoringFixtures::hour($roofId, '2026-12-03T23:00:00Z', ['kwh_expected' => 1.0]);
    MonitoringFixtures::hour($roofId, '2026-12-04T00:00:00Z', ['kwh_expected' => 2.0]);
    MonitoringFixtures::hour($roofId, '2026-12-04T23:00:00Z', ['kwh_expected' => 4.0]);
    MonitoringFixtures::hour($roofId, '2026-12-05T00:00:00Z', ['kwh_expected' => 8.0]);
}

/**
 * @param  array<string, array<string, mixed>>  $totals
 */
function expectMidnightTotals(array $totals): void
{
    expect($totals['2026-12-03']['expected'])->toEqualWithDelta(1.0, 0.001)
        ->and($totals['2026-12-04']['expected'])->toEqualWithDelta(6.0, 0.001)
        ->and($totals['2026-12-04']['expected_hours'])->toBe(2)
        ->and($totals['2026-12-05']['expected'])->toEqualWithDelta(8.0, 0.001);
}

it('assigns an hour to the local day of its middle', function (): void {
    seedMidnightHours($this->roof->id);

    expectMidnightTotals($this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-12-03'), LocalDay::parse('2026-12-05')));
    expect(LocalDay::of(CarbonImmutable::parse('2026-12-04T23:00:00Z')))->toBe('2026-12-04')
        ->and(LocalDay::of(CarbonImmutable::parse('2026-12-03T23:00:00Z')))->toBe('2026-12-03');
});

it('groups by local day when the database session is not in utc', function (): void {
    seedMidnightHours($this->roof->id);
    DB::statement("SET TIME ZONE 'Asia/Tokyo'");

    expectMidnightTotals($this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-12-03'), LocalDay::parse('2026-12-05')));
});

it('knows daylight saving days', function (): void {
    expect(LocalDay::hoursIn(LocalDay::parse('2026-03-29')))->toBe(23)
        ->and(LocalDay::hoursIn(LocalDay::parse('2026-10-25')))->toBe(25)
        ->and(LocalDay::hoursIn(LocalDay::parse('2026-12-04')))->toBe(24);

    [$from, $to] = LocalDay::tsRange(LocalDay::parse('2026-10-25'), LocalDay::parse('2026-10-25'));
    expect($from->toIso8601ZuluString())->toBe('2026-10-24T22:00:00Z')
        ->and($to->toIso8601ZuluString())->toBe('2026-10-25T23:00:00Z');

    MonitoringFixtures::seedDay($this->roof->id, '2026-10-25', 5.0, 4.0);
    $day = $this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-10-25'), LocalDay::parse('2026-10-25'))['2026-10-25'];

    expect($day['expected_hours'])->toBe(25)
        ->and($day['measured_hours'])->toBe(25)
        ->and($day['expected'])->toEqualWithDelta(5.0, 0.001)
        ->and($day['measured'])->toEqualWithDelta(4.0, 0.001);
});

it('uses the local date for today', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T23:30:00Z'));

    expect(LocalDay::today()->format('Y-m-d'))->toBe('2026-12-05')
        ->and(fn () => LocalDay::parse('2026-02-30'))->toThrow(InvalidArgumentException::class);
});

it('sums the real forecast into two local days', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);

    $totals = $this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-12-03'), LocalDay::parse('2026-12-05'));

    expect($totals['2026-12-04']['expected'])->toEqualWithDelta(9.947, 0.001)
        ->and($totals['2026-12-04']['expected_hours'])->toBe(24)
        ->and($totals['2026-12-05']['expected'])->toEqualWithDelta(10.721, 0.001)
        ->and($totals['2026-12-05']['expected_hours'])->toBe(24)
        ->and($totals['2026-12-03']['expected_hours'])->toBe(1);
});

it('lists the hours of a local day by their start', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);

    $hours = $this->reader->hours($this->roof->id, LocalDay::parse('2026-12-04'), LocalDay::parse('2026-12-04'))['2026-12-04'];

    expect($hours)->toHaveCount(24)
        ->and($hours[0]['start']->toIso8601ZuluString())->toBe('2026-12-03T23:00:00Z')
        ->and($hours[10]['kwh'])->toEqualWithDelta(1.432, 0.001)
        ->and($hours[11]['kwh'])->toEqualWithDelta(1.75, 0.001);
});

it('reports how far the measured layer reaches', function (): void {
    MonitoringFixtures::seedRealDaily($this->roof->id);

    $totals = $this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-12-04'), LocalDay::parse('2026-12-05'));

    expect($totals['2026-12-04']['measured'])->toEqualWithDelta(1.69, 0.001)
        ->and($totals['2026-12-04']['measured_hours'])->toBe(10)
        ->and($totals['2026-12-04']['measured_until']?->toIso8601ZuluString())->toBe('2026-12-04T09:00:00Z')
        ->and($totals['2026-12-05']['measured'])->toBeNull()
        ->and($totals['2026-12-05']['measured_hours'])->toBe(0);
});

it('reads one roof only', function (): void {
    MonitoringFixtures::seedDay($this->roof->id, '2026-12-01', 5.0, 4.0);
    $other = Roof::factory()->create();
    MonitoringFixtures::seedDay($other->id, '2026-12-01', 50.0, 40.0);

    $day = $this->reader->dailyTotals($this->roof->id, LocalDay::parse('2026-12-01'), LocalDay::parse('2026-12-01'))['2026-12-01'];

    expect($day['expected'])->toEqualWithDelta(5.0, 0.001)
        ->and($day['measured'])->toEqualWithDelta(4.0, 0.001);
});

<?php

use App\Services\Monitoring\BestHours;
use App\Services\Monitoring\LocalDay;
use Carbon\CarbonImmutable;
use Tests\Feature\Monitoring\MonitoringFixtures;

/**
 * Hours from the local midnight of 2026-12-04, one per kWh value.
 *
 * @param  list<float|int|null>  $kwh
 * @return list<array{start: CarbonImmutable, kwh: ?float}>
 */
function hoursFromMidnight(array $kwh): array
{
    $midnight = CarbonImmutable::parse('2026-12-04', LocalDay::timezone())->utc();

    return array_map(
        fn (int $index, float|int|null $value): array => ['start' => $midnight->addHours($index), 'kwh' => $value === null ? null : (float) $value],
        array_keys($kwh),
        $kwh,
    );
}

/**
 * The expected kWh of the 24 hours of 2026-12-04 from real-data.json.
 *
 * @return list<float>
 */
function realDayKwh(): array
{
    $hours = MonitoringFixtures::realData()['monitoring']['hourly_today_tomorrow'];

    return array_map(fn (array $hour): float => (float) $hour['kwh'], array_slice($hours, 1, 24));
}

/**
 * A moment in local time of the timezone.
 */
function localMoment(string $time): string
{
    return CarbonImmutable::parse("2026-12-04 {$time}", LocalDay::timezone())->toIso8601ZuluString();
}

it('finds the best three hours of the real day', function (): void {
    $best = BestHours::find(hoursFromMidnight(realDayKwh()));

    expect($best['start']->toIso8601ZuluString())->toBe('2026-12-04T10:00:00Z')
        ->and($best['end']->toIso8601ZuluString())->toBe('2026-12-04T13:00:00Z')
        ->and($best['kwh'])->toEqualWithDelta(5.321, 0.001);
});

it('prefers the earlier window on a tie', function (): void {
    $best = BestHours::find(hoursFromMidnight([0, 1, 1, 1, 0, 1, 1, 1]));

    expect($best['start']->toIso8601ZuluString())->toBe(localMoment('01:00'));
});

it('does not bridge a gap', function (string $gap): void {
    $hours = hoursFromMidnight(realDayKwh());

    if ($gap === 'missing hour') {
        array_splice($hours, 12, 1);
    } else {
        $hours[12]['kwh'] = null;
    }

    $best = BestHours::find($hours);

    expect($best['start']->toIso8601ZuluString())->toBe(localMoment('09:00'))
        ->and($best['end']->toIso8601ZuluString())->toBe(localMoment('12:00'))
        ->and($best['kwh'])->toEqualWithDelta(4.155, 0.001);
})->with(['missing hour', 'hour without kwh']);

it('has no best hours without production', function (): void {
    expect(BestHours::find(hoursFromMidnight(array_fill(0, 24, 0))))->toBeNull()
        ->and(BestHours::find(hoursFromMidnight([1, 2])))->toBeNull();
});

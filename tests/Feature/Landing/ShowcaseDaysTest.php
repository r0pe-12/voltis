<?php

use App\Models\Assessment;
use App\Models\Roof;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Landing\ShowcaseFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
    // the whole response needs the parameters of the roof sides and facts: a missing one is an error
    $this->seed(ParametersSeeder::class);
});

it('returns the last seven local days and tomorrow', function (): void {
    $roof = Roof::factory()->showcase()->create();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }

    $days = $this->getJson('/api/public/showcase')->assertOk()->json('days');

    expect(array_column($days, 'day'))->toBe(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
        ->and($days[5]['expected_kwh'])->toEqualWithDelta(10.84, 0.001)
        ->and($days[5]['measured_kwh'])->toEqualWithDelta(11.8, 0.001)
        ->and($days[5]['measured_partial'])->toBeFalse()
        ->and($days[6]['measured_kwh'])->toEqualWithDelta(1.69, 0.001)
        ->and($days[6]['measured_partial'])->toBeTrue()
        ->and($days[7]['expected_kwh'])->toEqualWithDelta(10.72, 0.001)
        ->and($days[7]['measured_kwh'])->toBeNull()
        ->and($days[7]['measured_partial'])->toBeFalse();
});

it('assigns an hour to the local day of its midpoint whatever the session time zone', function (): void {
    DB::statement("set time zone 'Europe/Podgorica'");
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-02', 0.0, null);
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 0.0, null);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-02T23:00:00Z')->update(['kwh_expected' => 1.0]); // 23–24 h, 2. 12.
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-03T00:00:00Z')->update(['kwh_expected' => 2.0]); // 00–01 h, 3. 12.

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-02']['expected_kwh'])->toEqualWithDelta(1.0, 0.001)
        ->and($days['2026-12-03']['expected_kwh'])->toEqualWithDelta(2.0, 0.001);
});

it('returns null for a layer missing an hour on a past day or tomorrow', function (): void {
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-02', 11.39, 12.01, 20);
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 10.84, 11.8);
    ShowcaseFixtures::seedDay($roof, '2026-12-05', 10.72, null);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-05T22:00:00Z')->delete(); // sat 22–23 h, 5. 12.

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-02'])->toMatchArray(['measured_kwh' => null, 'measured_partial' => false])
        ->and($days['2026-12-02']['expected_kwh'])->toEqualWithDelta(11.39, 0.001)
        ->and($days['2026-12-03']['measured_kwh'])->toEqualWithDelta(11.8, 0.001)
        ->and($days['2026-12-03']['measured_partial'])->toBeFalse()
        ->and($days['2026-12-05']['expected_kwh'])->toBeNull();
});

it('returns null, not zero, for days without hours and reads actual production', function (): void {
    $roof = Roof::factory()->showcase()->create();
    DB::table('actual_production')->insert(['roof_id' => $roof->id, 'day' => '2026-12-02', 'kwh' => 11.1, 'source' => 'manual', 'created_at' => now()]);

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-01'])->toMatchArray(['expected_kwh' => null, 'measured_kwh' => null, 'measured_partial' => false, 'actual_kwh' => null])
        ->and($days['2026-12-02']['actual_kwh'])->toEqualWithDelta(11.1, 0.001);
});

it('exposes refresh times and a label without personal data', function (): void {
    $roof = Roof::factory()->showcase()->create([
        'forecast_fetched_at' => '2026-12-04T09:25:12Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z',
    ]);

    $response = $this->getJson('/api/public/showcase')->assertOk();

    expect($response->json('refreshed'))->toEqual(['forecast' => '2026-12-04T09:25:12Z', 'satellite' => '2026-12-04T09:45:49Z'])
        ->and($response->json('roof.label'))->toBe('Podgorica, kod ugla Dositeja Obradovića i Aerodromske')
        ->and($response->json('roof.system_kw'))->toEqual(['value' => 3.9, 'unit' => 'kW', 'src' => 'voltis'])   // without an assessment
        ->and($response->json('roof'))->toHaveCount(2)->toHaveKeys(['label', 'system_kw'])
        ->and($response->getContent())->not->toContain($roof->user->email)->not->toContain('user_id')->not->toContain('coordinates');
});

it('takes the system size source like Moj krov', function (): void {   // decision N7, the same rule as kwp in roof.json (auth-roofs)
    $roof = Roof::factory()->showcase()->create();
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('voltis');   // without an assessment

    Cache::flush();
    $assessment = Assessment::factory()->showcase()->create(['roof_id' => $roof->id]);   // inputs.overrides.kwp null
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('rules');

    Cache::flush();
    $assessment->update(['inputs' => array_replace_recursive($assessment->inputs, ['overrides' => ['kwp' => 3.9]])]);
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('user');
});

it('has a null label when the roof has none', function (): void {
    Roof::factory()->showcase()->create(['label' => null]);

    expect($this->getJson('/api/public/showcase')->assertOk()->json('roof.label'))->toBeNull();
});

it('answers 404 in Montenegrin without a showcase roof', function (): void {
    $this->getJson('/api/public/showcase')->assertNotFound()->assertExactJson(['message' => 'Primjer krova trenutno nije dostupan.']);
});

// Stricter checks beyond the plan of the landing stream.

it('keeps the edges of the eight days whatever the session time zone', function (): void {
    DB::statement("set time zone 'Pacific/Auckland'");
    $roof = Roof::factory()->showcase()->create();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }
    ShowcaseFixtures::seedDay($roof, '2026-12-06', 7.0, null);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-11-27T23:00:00Z')->update(['kwh_expected' => 5.0]); // 23–24 h, 27. 11.
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-05T23:00:00Z')->update(['kwh_expected' => 0.5]); // 23–24 h, 5. 12.
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-06T00:00:00Z')->update(['kwh_expected' => 3.0]); // 00–01 h, 6. 12.

    $days = $this->getJson('/api/public/showcase')->assertOk()->json('days');

    expect($days)->toHaveCount(8)
        ->and($days[0]['day'])->toBe('2026-11-28')
        ->and($days[0]['expected_kwh'])->toEqualWithDelta(2.95, 0.001)
        ->and($days[0]['measured_kwh'])->toEqualWithDelta(1.83, 0.001)
        ->and($days[7]['day'])->toBe('2026-12-05')
        ->and($days[7]['expected_kwh'])->toEqualWithDelta(11.22, 0.001);
});

it('counts a day as complete by the hours of its local day when the clocks change', function (string $now, string $day, int $hoursOfDay, string $anHourOfTheDay): void {
    $this->travelTo(CarbonImmutable::parse($now));
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, $day, 5.5, 4.4);

    expect(DB::table('hourly_series')->where('roof_id', $roof->id)->count())->toBe($hoursOfDay);

    $complete = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($complete[$day]['expected_kwh'])->toEqualWithDelta(5.5, 0.001)
        ->and($complete[$day]['measured_kwh'])->toEqualWithDelta(4.4, 0.001)
        ->and($complete[$day]['measured_partial'])->toBeFalse();

    Cache::flush();
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', $anHourOfTheDay)->delete();

    $missingAnHour = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($missingAnHour[$day])->toMatchArray(['expected_kwh' => null, 'measured_kwh' => null, 'measured_partial' => false]);
})->with([
    'the day of 25 hours' => ['2026-10-26T10:00:00Z', '2026-10-25', 25, '2026-10-25T01:00:00Z'],
    'the day of 23 hours' => ['2026-03-30T10:00:00Z', '2026-03-29', 23, '2026-03-29T20:00:00Z'],
]);

it('sums what is measured today so far but never an incomplete forecast of today', function (): void {
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-04', 9.95, 1.69, 11);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-04T05:00:00Z')->update(['kwh_measured' => 0.127]);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-04T22:00:00Z')->update(['kwh_expected' => null]);

    $today = $this->getJson('/api/public/showcase')->json('days.6');

    expect($today)->toBe(['day' => '2026-12-04', 'expected_kwh' => null, 'measured_kwh' => 1.82, 'measured_partial' => true, 'actual_kwh' => null]);
});

it('does not flag today as partial before anything is measured', function (): void {
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-04', 9.95, null);

    $today = $this->getJson('/api/public/showcase')->json('days.6');

    expect($today)->toBe(['day' => '2026-12-04', 'expected_kwh' => 9.95, 'measured_kwh' => null, 'measured_partial' => false, 'actual_kwh' => null]);
});

it('reads only the hours and production of the showcase roof', function (): void {
    $roof = Roof::factory()->showcase()->create();
    $otherRoof = Roof::factory()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 10.84, 11.8);
    ShowcaseFixtures::seedDay($otherRoof, '2026-12-03', 3.0, 4.0);
    ShowcaseFixtures::seedDay($otherRoof, '2026-12-02', 3.0, 4.0);
    DB::table('actual_production')->insert(['roof_id' => $otherRoof->id, 'day' => '2026-12-03', 'kwh' => 9.9, 'source' => 'manual', 'created_at' => now()]);

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-03'])->toBe(['day' => '2026-12-03', 'expected_kwh' => 10.84, 'measured_kwh' => 11.8, 'measured_partial' => false, 'actual_kwh' => null])
        ->and($days['2026-12-02'])->toBe(['day' => '2026-12-02', 'expected_kwh' => null, 'measured_kwh' => null, 'measured_partial' => false, 'actual_kwh' => null]);
});

it('leaves actual production outside the eight days out', function (): void {
    $roof = Roof::factory()->showcase()->create();
    DB::table('actual_production')->insert([
        ['roof_id' => $roof->id, 'day' => '2026-11-27', 'kwh' => 1.0, 'source' => 'manual', 'created_at' => now()],
        ['roof_id' => $roof->id, 'day' => '2026-11-28', 'kwh' => 2.345, 'source' => 'csv', 'created_at' => now()],
        ['roof_id' => $roof->id, 'day' => '2026-12-06', 'kwh' => 3.0, 'source' => 'inverter', 'created_at' => now()],
    ]);

    $days = $this->getJson('/api/public/showcase')->json('days');

    expect(array_column($days, 'actual_kwh'))->toEqual([2.35, null, null, null, null, null, null, null]);
});

it('does not keep the missing showcase roof in the cache', function (): void {
    $this->getJson('/api/public/showcase')->assertNotFound();

    Roof::factory()->showcase()->create();

    $this->getJson('/api/public/showcase')->assertOk()->assertJsonCount(8, 'days');
});

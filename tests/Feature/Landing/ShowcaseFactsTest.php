<?php

use App\Contracts\Co2Calculator;
use App\Exceptions\MissingParameter;
use App\Models\Assessment;
use App\Models\Roof;
use App\Support\Parameters;
use App\Support\Sources;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\Feature\Landing\ShowcaseFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
    $this->seed(ParametersSeeder::class);
    Roof::factory()->showcase()->create();
});

it('serves the four roof sides from parameters', function (): void {
    $orientation = $this->getJson('/api/public/showcase')->json('orientation');

    expect(array_column($orientation, 'side'))->toBe(['south', 'southeast', 'east', 'north'])
        ->and(array_map(fn ($row) => $row['yield']['value'], $orientation))->toEqual([1402, 1325, 1123, 767])
        ->and($orientation[2]['yield']['src'])->toBe('param:orientation_yield_east_30');
});

it('serves facts with their sources and flags unconfirmed ones', function (): void {
    $response = $this->getJson('/api/public/showcase');

    expect($response->json('facts.system_loss'))->toEqual(['value' => 0.14, 'unit' => 'fraction', 'src' => 'param:system_loss'])
        ->and($response->json('facts.panel_wp_per_m2'))->toEqual(['value' => 225, 'unit' => 'Wp/m²', 'src' => 'param:panel_wp_per_m2'])
        ->and($response->json('sources')['param:panel_wp_per_m2']['needs_source'])->toBeFalse()
        ->and($response->json('facts.emission_factor'))->toEqual(['value' => app(Parameters::class)->value('emission_factor_ifi'), 'unit' => 'kg/kWh', 'src' => 'param:emission_factor_ifi'])
        ->and($response->json('facts.neighbor_radius.value'))->toEqual(150)
        ->and($response->json('facts.simplified_max_kw.value'))->toEqual(16)
        ->and($response->json('facts.cedis_decision_days.value'))->toEqual(30);
});

it('flags a fact whose parameter waits for a source', function (): void {
    // the seed (decision P1) has 225 without needs_source; the test sets the unconfirmed state itself (decision P5)
    DB::table('parameters')->where('key', 'panel_wp_per_m2')->update(['value' => null, 'needs_source' => true]);

    $response = $this->getJson('/api/public/showcase');

    expect($response->json('facts.panel_wp_per_m2.value'))->toBeNull()
        ->and($response->json('sources')['param:panel_wp_per_m2']['needs_source'])->toBeTrue();
});

it('lists a source for every src in the response', function (): void {
    $json = $this->getJson('/api/public/showcase')->json();
    $srcs = collect(Arr::dot($json))->filter(fn ($v, $k) => str_ends_with($k, '.src'))->unique()->values();

    expect($srcs)->not->toBeEmpty()
        // one spread list: PHP has no positional argument after an unpacked one
        ->and(array_keys($json['sources']))->toContain(...[...$srcs->all(), 'law:oie', 'law:153-dev', 'open-meteo-forecast', 'open-meteo-satellite', 'overture']);
});

it('reads yearly production and CO2 from the latest assessment without the CO2 calculator', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    ShowcaseFixtures::assessment($roof, 3000, 2217.0, '2026-11-01T08:00:00Z');
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');
    $this->mock(Co2Calculator::class)->shouldNotReceive('calculate');

    $yearly = $this->getJson('/api/public/showcase')->json('yearly');

    expect($yearly['kwh_year'])->toEqual(['value' => 4994, 'unit' => 'kWh', 'src' => 'pvgis'])
        ->and($yearly['co2_kg_year'])->toEqual(['value' => 3691, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'])
        ->and($yearly['fetched_at'])->toBe('2026-12-04T09:45:49Z');
});

it('leaves CO2 null when the assessment has none', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    ShowcaseFixtures::assessment($roof, 4994, null, '2026-12-04T09:45:49Z');

    $yearly = $this->getJson('/api/public/showcase')->json('yearly');

    expect($yearly['kwh_year']['value'])->toEqual(4994)
        ->and($yearly['co2_kg_year'])->toEqual(['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi']);
});

it('leaves yearly values null without an assessment', function (): void {
    expect($this->getJson('/api/public/showcase')->json('yearly'))->toEqual([
        'kwh_year' => ['value' => null, 'unit' => 'kWh', 'src' => 'pvgis'],
        'co2_kg_year' => ['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'],
        'fetched_at' => null,
    ]);
});

it('caches the response for fifteen minutes', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    $this->getJson('/api/public/showcase');
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 10.84, 11.8);

    expect($this->getJson('/api/public/showcase')->json('days.5.expected_kwh'))->toBeNull();
    $this->travel(16)->minutes();
    expect($this->getJson('/api/public/showcase')->json('days.5.expected_kwh'))->toEqualWithDelta(10.84, 0.001);
});

it('throttles at sixty requests per minute', function (): void {
    foreach (range(1, 60) as $i) {
        $this->getJson('/api/public/showcase')->assertOk();
    }
    $this->getJson('/api/public/showcase')->assertTooManyRequests();
});

it('matches the showcase contract', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }
    $roof->update(['forecast_fetched_at' => '2026-12-04T09:45:49Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z']);
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');

    expectMatchesContract($this->getJson('/api/public/showcase'), 'showcase.json');
});

// Stricter checks beyond the plan of the landing stream.

it('equals the showcase fixture value for value in the state of the contract', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }
    $roof->update(['forecast_fetched_at' => '2026-12-04T09:45:49Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z']);
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');
    $fixture = File::json(resource_path('js/fixtures/showcase.json'), JSON_THROW_ON_ERROR);

    $json = $this->getJson('/api/public/showcase')->assertOk()->json();

    expect($json)->toEqual($fixture)
        ->and(array_keys($json))->toBe(array_keys($fixture))
        ->and(array_keys($json['facts']))->toBe(array_keys($fixture['facts']))
        ->and(array_keys($json['sources']))->toBe(array_keys($fixture['sources']))
        ->and($json['sources'])->toHaveCount(18);
});

it('gives every side and fact the unit and the source of its parameter row', function (): void {
    $parameters = app(Parameters::class);

    $json = $this->getJson('/api/public/showcase')->assertOk()->json();

    $sourced = [...array_column($json['orientation'], 'yield'), ...array_values($json['facts'])];

    expect($sourced)->toHaveCount(10);

    foreach ($sourced as $value) {
        $parameter = $parameters->get(substr($value['src'], strlen('param:')));

        // toEqual: JSON carries a whole float (1402.0) as an integer
        expect($value)->toEqual(['value' => $parameter->value, 'unit' => $parameter->unit, 'src' => 'param:'.$parameter->key])
            ->and($value['unit'])->toBeString()->not->toBeEmpty()
            ->and($json['sources'][$value['src']])->toBe(Sources::info($value['src']));
    }
});

it('lists the sources sorted by key, with the source of the system size as it changes', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();

    $withoutAssessment = array_keys($this->getJson('/api/public/showcase')->json('sources'));
    $sorted = $withoutAssessment;
    sort($sorted, SORT_STRING);

    expect($withoutAssessment)->toBe($sorted)
        ->toHaveCount(18)
        ->toContain('voltis', 'user', 'pvgis')
        ->not->toContain('rules');

    Cache::flush();
    $assessment = ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');   // inputs.overrides.kwp null

    expect(array_keys($this->getJson('/api/public/showcase')->json('sources')))->toHaveCount(18)
        ->toContain('rules', 'user')
        ->not->toContain('voltis');

    Cache::flush();
    $assessment->update(['inputs' => array_replace_recursive($assessment->inputs, ['overrides' => ['kwp' => 3.9]])]);

    expect(array_keys($this->getJson('/api/public/showcase')->json('sources')))->toHaveCount(17)
        ->toContain('user')
        ->not->toContain('rules', 'voltis');
});

it('leaves CO2 null for an assessment without economics or with a value that is not a number', function (mixed $economics): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    Assessment::factory()->showcase()->create(['roof_id' => $roof->id, 'economics' => $economics]);

    $yearly = $this->getJson('/api/public/showcase')->assertOk()->json('yearly');

    expect($yearly)->toBe([
        'kwh_year' => ['value' => 4994, 'unit' => 'kWh', 'src' => 'pvgis'],
        'co2_kg_year' => ['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'],
        'fetched_at' => '2026-12-04T09:45:49Z',
    ]);
})->with([
    'no economics (outside Montenegro)' => [null],
    'economics without the CO2 key' => [['investment' => ['value' => 5070.0, 'unit' => 'EUR', 'src' => 'param:price_per_kwp']]],
    'a CO2 value that is not a number' => [['co2_kg_year' => ['value' => 'n/a', 'unit' => 'kg', 'src' => 'param:emission_factor_ifi']]],
    'a CO2 entry that is not a sourced value' => [['co2_kg_year' => 3691.0]],
]);

it('reads the yearly values of the showcase roof only', function (): void {
    ShowcaseFixtures::assessment(Roof::factory()->create(), 9999, 7389.0, '2026-12-04T09:59:00Z');
    Assessment::factory()->create(['kwh_year' => 8888, 'fetched_at' => '2026-12-04T09:59:30Z']);   // anonymous, without a roof

    $response = $this->getJson('/api/public/showcase')->assertOk();

    expect($response->json('yearly'))->toBe([
        'kwh_year' => ['value' => null, 'unit' => 'kWh', 'src' => 'pvgis'],
        'co2_kg_year' => ['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'],
        'fetched_at' => null,
    ])->and($response->json('roof.system_kw.src'))->toBe('voltis');
});

it('fails loudly when a parameter of the landing page is missing', function (): void {
    $this->withoutExceptionHandling();
    DB::table('parameters')->where('key', 'orientation_yield_north_30')->delete();

    expect(fn () => $this->getJson('/api/public/showcase'))->toThrow(MissingParameter::class);
});

it('does not serve a cached roof once the fifteen minutes are over, and serves it until then', function (): void {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    $this->getJson('/api/public/showcase')->assertOk();
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');

    $this->travel(14)->minutes();
    expect($this->getJson('/api/public/showcase')->json('yearly.kwh_year.value'))->toBeNull();

    $this->travel(1)->minutes();
    expect($this->getJson('/api/public/showcase')->json('yearly.kwh_year.value'))->toEqual(4994);
});

it('keeps the throttle per visitor and still throttles a cached response', function (): void {
    foreach (range(1, 60) as $i) {
        $this->getJson('/api/public/showcase')->assertOk();
    }

    $this->getJson('/api/public/showcase')->assertTooManyRequests();
    $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.7'])->getJson('/api/public/showcase')->assertOk();

    // withServerVariables() sticks to the test case: go back to the throttled address.
    $this->withServerVariables([]);
    $this->getJson('/api/public/showcase')->assertTooManyRequests();

    $this->travel(61)->seconds();
    $this->getJson('/api/public/showcase')->assertOk();
});

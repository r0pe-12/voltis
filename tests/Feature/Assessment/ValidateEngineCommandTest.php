<?php

use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use App\Contracts\Data\WeatherHour;
use App\Contracts\PvEngineClient;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function (): void {
    $this->headers = ['roof', 'engine kWh/kWp', 'PVGIS kWh/kWp', 'diff %'];
    $this->seed(ParametersSeeder::class);
    $this->roof = Roof::factory()->showcase()->create(['horizon_json' => AssessFixtures::terrain36(), 'aspect_deg' => 54.0]);
    PvgisFake::up();
});

it('compares the engine with PVGIS for a roof', function (): void {
    $sent = null;
    $this->mock(PvEngineClient::class)
        ->shouldReceive('validate')
        ->once()
        ->withArgs(function (ValidateRequest $r) use (&$sent): bool {
            $sent = $r;

            return $r->roof['kwp'] === 1.0
                && $r->roof['aspect'] === 54.0
                && $r->roof['tilt'] === 30.0
                && $r->roof['loss'] === 0.14
                && $r->roof['gamma_pdc'] === -0.0029
                && $r->roof['cell'] === '42.4375_19.2875'
                && $r->roof['horizon'] === AssessFixtures::terrain36()
                && count($r->tmy) === 48
                && $r->pvgisKwhYear === 1280.4
                && $r->model === ['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84];
        })
        ->andReturn(new ValidateResult(1275.3, 1280.4, -0.4));

    $this->artisan('voltis:validate', ['--roof' => [$this->roof->id]])
        ->expectsTable($this->headers, [[(string) $this->roof->id, '1275.3', '1280.4', '-0.4']])
        ->assertExitCode(0)
        ->run();

    expect($sent->roof)->toBe([
        'id' => (string) $this->roof->id,
        'cell' => '42.4375_19.2875',
        'lat' => 42.432266,
        'lon' => 19.27725,
        'tilt' => 30.0,
        'aspect' => 54.0,
        'kwp' => 1.0,
        'gamma_pdc' => -0.0029,
        'loss' => 0.14,
        'horizon' => AssessFixtures::terrain36(),
    ])
        ->and($sent->tmy)->each->toBeInstanceOf(WeatherHour::class)
        ->and($sent->tmy[0]->ts->toIso8601String())->toBe('2013-01-01T00:40:21+00:00');

    $tmyRequest = Http::recorded(fn (Request $request): bool => PvgisFake::endpoint($request) === 'tmy')->sole()[0];
    $pvcalcRequest = Http::recorded(fn (Request $request): bool => PvgisFake::endpoint($request) === 'PVcalc')->sole()[0];

    expect(PvgisFake::query($tmyRequest))->toMatchArray(['lat' => '42.432266', 'lon' => '19.277250', 'usehorizon' => '1']);
    expect(PvgisFake::query($pvcalcRequest))->toMatchArray([
        'lat' => '42.432266',
        'lon' => '19.277250',
        'peakpower' => '1',
        'loss' => '14',
        'angle' => '30',
        'aspect' => '54',
        'usehorizon' => '1',
        'userhorizon' => implode(',', array_map(fn (float $v): string => number_format($v, 1, '.', ''), AssessFixtures::terrain36())),
    ]);
});

it('reports a roof PVGIS could not serve', function (): void {
    PvgisFake::down();
    Sleep::fake();
    $this->mock(PvEngineClient::class)->shouldNotReceive('validate');

    $this->artisan('voltis:validate', ['--roof' => [$this->roof->id]])
        ->expectsTable($this->headers, [[(string) $this->roof->id, '—', '—', 'Source [pvgis] is unavailable: 503:']])
        ->assertExitCode(1)
        ->run();

    expect(PvgisFake::calls('tmy'))->toBe(3)
        ->and(PvgisFake::calls('PVcalc'))->toBe(0);
});

it('reports a roof the engine could not serve', function (): void {
    $this->mock(PvEngineClient::class)
        ->shouldReceive('validate')
        ->once()
        ->andThrow(new SourceUnavailable('pv-engine', '502: bad gateway'));

    $this->artisan('voltis:validate', ['--roof' => [$this->roof->id]])
        ->expectsTable($this->headers, [[(string) $this->roof->id, '—', '—', 'Source [pv-engine] is unavailable: 502: bad gateway']])
        ->assertExitCode(1);
});

it('reports a roof without a usable horizon and goes on with the next one', function (?array $horizon, string $reason): void {
    $withoutHorizon = Roof::factory()->create(['horizon_json' => $horizon]);
    $this->mock(PvEngineClient::class)
        ->shouldReceive('validate')
        ->once()
        ->withArgs(fn (ValidateRequest $r): bool => $r->roof['id'] === (string) $this->roof->id)
        ->andReturn(new ValidateResult(1275.3, 1280.4, -0.4));

    $this->artisan('voltis:validate', ['--roof' => [$withoutHorizon->id, $this->roof->id]])
        ->expectsTable($this->headers, [
            [(string) $withoutHorizon->id, '—', '—', $reason],
            [(string) $this->roof->id, '1275.3', '1280.4', '-0.4'],
        ])
        ->assertExitCode(1)
        ->run();

    expect(PvgisFake::calls('tmy'))->toBe(1)
        ->and(PvgisFake::calls('PVcalc'))->toBe(1);
})->with([
    'no horizon' => [null, 'no stored horizon'],
    '35 elevations' => [array_fill(0, 35, 1.5), 'stored horizon is not 36 elevations'],
]);

it('reports a roof with an unusable stored value instead of asking about a made-up one', function (string $column, string $storedValue, string $reason): void {
    $broken = Roof::factory()->create(['horizon_json' => AssessFixtures::terrain36()]);
    DB::table('roofs')->where('id', $broken->id)->update([$column => DB::raw($storedValue)]);
    $this->mock(PvEngineClient::class)
        ->shouldReceive('validate')
        ->once()
        ->withArgs(fn (ValidateRequest $r): bool => $r->roof['id'] === (string) $this->roof->id)
        ->andReturn(new ValidateResult(1275.3, 1280.4, -0.4));

    $this->artisan('voltis:validate', ['--roof' => [$broken->id, $this->roof->id]])
        ->expectsTable($this->headers, [
            [(string) $broken->id, '—', '—', $reason],
            [(string) $this->roof->id, '1275.3', '1280.4', '-0.4'],
        ])
        ->assertExitCode(1)
        ->run();

    expect(PvgisFake::calls('tmy'))->toBe(1)
        ->and(PvgisFake::calls('PVcalc'))->toBe(1);
})->with([
    'empty outline' => ['geom', "ST_GeomFromText('POLYGON EMPTY', 4326)", 'no centroid'],
    'NaN tilt' => ['tilt_deg', "'NaN'::real", 'stored tilt or aspect is not finite'],
    'infinite aspect' => ['aspect_deg', "'Infinity'::real", 'stored tilt or aspect is not finite'],
    'negative infinite tilt' => ['tilt_deg', "'-Infinity'::real", 'stored tilt or aspect is not finite'],
]);

it('reports roof ids without a roof', function (): void {
    $this->mock(PvEngineClient::class)->shouldNotReceive('validate');

    $this->artisan('voltis:validate', ['--roof' => ['999999', 'abc', '99999999999999999999']])
        ->expectsTable($this->headers, [
            ['999999', '—', '—', 'no such roof'],
            ['abc', '—', '—', 'no such roof'],
            ['99999999999999999999', '—', '—', 'no such roof'],
        ])
        ->assertExitCode(1)
        ->run();

    Http::assertNothingSent();
});

it('validates every roof of the demo user by default', function (): void {
    $demoUser = User::factory()->create(['email' => config('voltis.demo_email')]);
    $demoRoofs = Roof::factory()->for($demoUser)->count(2)->create(['horizon_json' => AssessFixtures::terrain36()]);
    $this->mock(PvEngineClient::class)
        ->shouldReceive('validate')
        ->twice()
        ->andReturn(new ValidateResult(1275.3, 1280.4, -0.4), new ValidateResult(1390.06, 1402.0, -0.84));

    $this->artisan('voltis:validate')
        ->expectsTable($this->headers, [
            [(string) $demoRoofs[0]->id, '1275.3', '1280.4', '-0.4'],
            [(string) $demoRoofs[1]->id, '1390.1', '1402.0', '-0.8'],
        ])
        ->assertExitCode(0);
});

it('has nothing to validate without demo roofs', function (): void {
    $this->mock(PvEngineClient::class)->shouldNotReceive('validate');

    $this->artisan('voltis:validate')
        ->expectsOutputToContain('No roofs to validate.')
        ->assertExitCode(0)
        ->run();

    Http::assertNothingSent();
});

it('stops before asking PVGIS when a parameter has no value', function (string $key): void {
    AssessFixtures::setParameter($key, null);
    $this->mock(PvEngineClient::class)->shouldNotReceive('validate');

    expect(fn () => $this->artisan('voltis:validate', ['--roof' => [$this->roof->id]])->run())
        ->toThrow(function (MissingParameter $e) use ($key): void {
            expect($e->key)->toBe($key);
        });
    Http::assertNothingSent();
})->with(['system_loss', 'gamma_pdc', 'albedo', 'faiman_u0', 'faiman_u1']);

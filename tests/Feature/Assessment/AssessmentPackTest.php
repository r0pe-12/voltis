<?php

use App\Contracts\AssessmentService;
use App\Models\Parcel;
use App\Services\Sources\Emapa\HttpEmapaClient;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Illuminate\Support\Str;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

/**
 * Fakes the eMapa parcel answer with the given body and status.
 */
function fakeEmapaParcel(string $body, int $status = 200): void
{
    Http::fake(['emapa.me/*' => Http::response($body, $status, ['Content-Type' => 'application/json'])]);
}

/**
 * An eMapa answer with no parcel at the point.
 */
function emptyEmapaAnswer(): string
{
    return '{"type":"FeatureCollection","features":[]}';
}

/**
 * How many requests went to eMapa.
 */
function emapaRequests(): int
{
    return Http::recorded(fn (Request $request): bool => str_contains($request->url(), 'emapa.me'))->count();
}

/**
 * Every key of the JSON value, at any depth.
 *
 * @return list<string>
 */
function packKeys(mixed $value): array
{
    if (! is_array($value)) {
        return [];
    }

    $keys = [];

    foreach ($value as $key => $item) {
        $keys = [...$keys, (string) $key, ...packKeys($item)];
    }

    return $keys;
}

it('returns the technical fields of the showcase roof', function () {
    AssessFixtures::insertShowcaseParcel();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();
    expectMatchesContract($response, 'pack.json');

    expect($response->json('eligible'))->toBeTrue()
        ->and($response->json('regime'))->toBe('net_metering')
        ->and($response->json('parcel_no'))->toBe(['value' => '2090/144', 'src' => 'emapa'])
        ->and($response->json('cadastral_municipality.value'))->toBe('Podgorica III')
        ->and($response->json('location.value'))->toBe('Podgorica')
        ->and($response->json('installed_kw'))->toBe(['value' => 3.9, 'unit' => 'kW', 'src' => 'rules'])
        ->and($response->json('connection_kw.value'))->toBe(11.0)
        ->and($response->json('kwh_month.value'))->toBe(AssessFixtures::SHOWCASE_KWH_MONTH)
        ->and($response->json('cedis_decision_days.value'))->toBe(30.0)
        ->and($response->json('sources'))->toHaveKeys(['emapa', 'param:cedis_decision_days'])
        ->and(packKeys($response->json()))->not->toContain('name', 'jmb', 'phone', 'email');
});

it('falls back to the eMapa building for the parcel', function () {
    AssessFixtures::insertShowcaseEmapa();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['emapa_building_id' => 173393]));

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('parcel_no.value'))->toBe('2090/144');
});

it('leaves parcel fields to the user when nothing is known', function () {
    fakeEmapaParcel(emptyEmapaAnswer());
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('parcel_no'))->toBe(['value' => null, 'src' => 'user'])
        ->and($response->json('location.value'))->toBeNull();
});

it('asks eMapa for the parcel under the roof when none is cached and keeps it', function () {
    fakeEmapaParcel(File::get(base_path('tests/Fixtures/sources/emapa_parcele_at.json')));
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();
    expectMatchesContract($response, 'pack.json');

    expect($response->json('parcel_no'))->toBe(['value' => '2090/144', 'src' => 'emapa'])
        ->and($response->json('cadastral_municipality.src'))->toBe('emapa')
        ->and($response->json('location.value'))->toBe('Podgorica')
        ->and($response->json('sources'))->toHaveKey('emapa')
        ->and(Parcel::query()->find(570345)?->parcel_no)->toBe('2090/144');

    Http::assertSent(fn (Request $request): bool => str_contains($request->url(), 'emapa.me/api/parcele/at?layer=parcele'));

    $this->getJson(route('api.assessments.pack', $assessment->id))->assertOk();

    expect(emapaRequests())->toBe(1);
});

it('leaves parcel fields to the user when eMapa refuses or times out, and pauses it', function (Closure $fake) {
    $fake();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('parcel_no'))->toBe(['value' => null, 'src' => 'user'])
        ->and($response->json('cadastral_municipality'))->toBe(['value' => null, 'src' => 'user']);

    $this->getJson(route('api.assessments.pack', $assessment->id))->assertOk();

    expect(emapaRequests())->toBe(1);

    $this->travel(HttpEmapaClient::PAUSE_MINUTES)->minutes();
    $this->travel(1)->second();

    $this->getJson(route('api.assessments.pack', $assessment->id))->assertOk();

    expect(emapaRequests())->toBe(2);
})->with([
    '403 Cloudflare' => [fn () => fakeEmapaParcel('<!DOCTYPE html><title>Just a moment...</title>', 403)],
    'timeout' => [fn () => Http::fake(['emapa.me/*' => Http::failedConnection()])],
]);

it('does not ask eMapa when the parcel is cached', function () {
    AssessFixtures::insertShowcaseParcel();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $this->getJson(route('api.assessments.pack', $assessment->id))->assertOk();

    Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), 'emapa.me'));
});

it('marks an apartment building as not eligible', function () {
    fakeEmapaParcel(emptyEmapaAnswer());
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['building_type' => 'apartment_building']));

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('eligible'))->toBeFalse();
});

it('returns 404 for unknown and malformed ids', function () {
    $this->getJson(route('api.assessments.pack', (string) Str::uuid()))->assertNotFound();
    $this->getJson(route('api.assessments.pack', 'not-a-uuid'))->assertNotFound();
});

it('lets the person pin the place by hand and uses it over eMapa', function () {
    fakeEmapaParcel(emptyEmapaAnswer());
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $this->postJson(route('api.assessments.place.save', $assessment->id), [
        'parcel_no' => ' 1846 ',
        'cadastral_municipality' => 'Zaton',
        'municipality' => 'Bijelo Polje',
    ])->assertOk()->assertJson(['ok' => true]);

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();
    expect($response->json('parcel_no'))->toBe(['value' => '1846', 'src' => 'user'])
        ->and($response->json('cadastral_municipality'))->toBe(['value' => 'Zaton', 'src' => 'user'])
        ->and($response->json('location'))->toBe(['value' => 'Bijelo Polje', 'src' => 'user']);

    // Posting all-blank clears the pin, so the pack falls back to eMapa.
    $this->postJson(route('api.assessments.place.save', $assessment->id), [
        'parcel_no' => '',
        'cadastral_municipality' => '   ',
        'municipality' => null,
    ])->assertOk();

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    expect($response->json('parcel_no'))->toBe(['value' => null, 'src' => 'user']);
});

it('refuses place save for unknown or oversized fields', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $this->postJson(route('api.assessments.place.save', (string) Str::uuid()), [])
        ->assertNotFound();

    $this->postJson(route('api.assessments.place.save', $assessment->id), [
        'parcel_no' => str_repeat('a', 201),
    ])->assertStatus(422);
});

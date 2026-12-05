<?php

use App\Contracts\AssessmentService;
use App\Contracts\BuildingRepository;
use App\Contracts\Calibrator;
use App\Contracts\Co2Calculator;
use App\Contracts\ConsumptionConverter;
use App\Contracts\EmapaClient;
use App\Contracts\ExpertSystem;
use App\Contracts\Geocoder;
use App\Contracts\HorizonBuilder;
use App\Contracts\NominatimClient;
use App\Contracts\OpenMeteoClient;
use App\Contracts\PvEngineClient;
use App\Contracts\PvgisClient;
use App\Contracts\RoofGeometry;
use App\Contracts\SavingsCalculator;
use App\Contracts\SeriesFetcher;
use App\Exceptions\NotImplemented;
use App\Services\Assessment\PvgisAssessmentService;
use App\Services\Buildings\PostgisBuildingRepository;
use App\Services\Economics\EmissionFactorCo2Calculator;
use App\Services\Economics\NetMeteringSavingsCalculator;
use App\Services\Economics\TariffConsumptionConverter;
use App\Services\Geocoding\LocalFirstGeocoder;
use App\Services\Monitoring\RatioCalibrator;
use App\Services\Roof\CombinedHorizonBuilder;
use App\Services\Roof\PostgisRoofGeometry;
use App\Services\Rules\ForwardChainingExpertSystem;
use App\Services\Series\CellSeriesFetcher;
use App\Services\Sources\Emapa\HttpEmapaClient;
use App\Services\Sources\Nominatim\HttpNominatimClient;
use App\Services\Sources\OpenMeteo\HttpOpenMeteoClient;
use App\Services\Sources\PvEngine\HttpPvEngineClient;
use App\Services\Sources\Pvgis\HttpPvgisClient;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The simplest value a parameter of a contract method accepts: its default,
 * null when it is nullable, otherwise an empty value of its type. Models are
 * new unsaved instances and DTOs are built the same way, field by field.
 */
function placeholderArgument(ReflectionParameter $parameter): mixed
{
    if ($parameter->isDefaultValueAvailable()) {
        return $parameter->getDefaultValue();
    }

    $type = $parameter->getType();

    if (! $type instanceof ReflectionNamedType) {
        throw new LogicException("Parameter \${$parameter->getName()} needs a single named type.");
    }

    if ($type->allowsNull()) {
        return null;
    }

    $class = $type->getName();

    return match (true) {
        $class === 'int' => 0,
        $class === 'float' => 0.0,
        $class === 'string' => '',
        $class === 'bool' => false,
        $class === 'array' => [],
        $class === CarbonImmutable::class => CarbonImmutable::now(),
        is_subclass_of($class, Model::class) => new $class,
        default => new $class(...array_map(
            placeholderArgument(...),
            (new ReflectionMethod($class, '__construct'))->getParameters(),
        )),
    };
}

it('binds every contract to its implementation', function (string $contract, string $implementation): void {
    expect(app($contract))->toBeInstanceOf($implementation);
})->with([
    'PvgisClient' => [PvgisClient::class, HttpPvgisClient::class],
    'OpenMeteoClient' => [OpenMeteoClient::class, HttpOpenMeteoClient::class],
    'NominatimClient' => [NominatimClient::class, HttpNominatimClient::class],
    'EmapaClient' => [EmapaClient::class, HttpEmapaClient::class],
    'PvEngineClient' => [PvEngineClient::class, HttpPvEngineClient::class],
    'RoofGeometry' => [RoofGeometry::class, PostgisRoofGeometry::class],
    'HorizonBuilder' => [HorizonBuilder::class, CombinedHorizonBuilder::class],
    'ExpertSystem' => [ExpertSystem::class, ForwardChainingExpertSystem::class],
    'SavingsCalculator' => [SavingsCalculator::class, NetMeteringSavingsCalculator::class],
    'Co2Calculator' => [Co2Calculator::class, EmissionFactorCo2Calculator::class],
    'ConsumptionConverter' => [ConsumptionConverter::class, TariffConsumptionConverter::class],
    'BuildingRepository' => [BuildingRepository::class, PostgisBuildingRepository::class],
    'Geocoder' => [Geocoder::class, LocalFirstGeocoder::class],
    'AssessmentService' => [AssessmentService::class, PvgisAssessmentService::class],
    'SeriesFetcher' => [SeriesFetcher::class, CellSeriesFetcher::class],
    'Calibrator' => [Calibrator::class, RatioCalibrator::class],
]);

it('shares one Parameters instance', function (): void {
    expect(app(Parameters::class))->toBe(app(Parameters::class));
});

/*
 * One row per contract whose implementation is still the phase A placeholder.
 * The stream named in the row deletes it once it implements the contract
 * (README rule 6). Rows are grouped by stream under a header line that no
 * stream deletes, so deletions from two streams never touch adjacent lines
 * and their branches merge without conflicts. PHPUnit rejects an empty
 * dataset, so when every row is gone a single null row checks that no bound
 * implementation is a placeholder any more.
 */
it('throws NotImplemented from every method of a placeholder', function (?string $contract): void {
    if ($contract === null) {
        $placeholders = collect(File::files(app_path('Contracts')))
            ->map(fn (SplFileInfo $file): string => 'App\\Contracts\\'.$file->getBasename('.php'))
            ->filter(fn (string $contract): bool => str_contains(
                (string) file_get_contents((string) (new ReflectionClass(app($contract)))->getFileName()),
                'new NotImplemented(',
            ))
            ->values()
            ->all();

        expect($placeholders)->toBe([]);

        return;
    }

    $service = app($contract);
    $methods = (new ReflectionClass($contract))->getMethods();

    expect($methods)->not->toBeEmpty();

    foreach ($methods as $method) {
        $arguments = array_map(placeholderArgument(...), $method->getParameters());

        expect(fn () => $service->{$method->getName()}(...$arguments))
            ->toThrow(NotImplemented::class, null, "{$contract}::{$method->getName()}");
    }
})->with(function (): array {
    $placeholders = [
        // Stream pvgis-assess
        'PvgisClient' => [PvgisClient::class], // tok: pvgis-assess
        'AssessmentService' => [AssessmentService::class], // tok: pvgis-assess
        // Stream series
        'OpenMeteoClient' => [OpenMeteoClient::class], // tok: series
        'PvEngineClient' => [PvEngineClient::class], // tok: series
        'SeriesFetcher' => [SeriesFetcher::class], // tok: series
        // Stream geocode-sources
        'NominatimClient' => [NominatimClient::class], // tok: geocode-sources
        'Geocoder' => [Geocoder::class], // tok: geocode-sources
        // Stream emapa
        'EmapaClient' => [EmapaClient::class], // tok: emapa
        // Stream roof-geometry
        'RoofGeometry' => [RoofGeometry::class], // tok: roof-geometry
        'HorizonBuilder' => [HorizonBuilder::class], // tok: roof-geometry
        // Stream rules
        'ExpertSystem' => [ExpertSystem::class], // tok: rules
        // Stream economics
        'SavingsCalculator' => [SavingsCalculator::class], // tok: economics
        'Co2Calculator' => [Co2Calculator::class], // tok: economics
        'ConsumptionConverter' => [ConsumptionConverter::class], // tok: economics
        // Stream buildings-import
        'BuildingRepository' => [BuildingRepository::class], // tok: buildings-import
        // Stream monitoring-api
        'Calibrator' => [Calibrator::class], // tok: monitoring-api
    ];

    return $placeholders === [] ? ['no placeholder left' => [null]] : $placeholders;
});

it('limits requests per minute by IP, and magic links by email and IP', function (string $name, int $perMinute, string $key): void {
    $request = Request::create('/', 'POST', ['email' => 'Ime@Primjer.me'], server: ['REMOTE_ADDR' => '203.0.113.7']);

    $limit = RateLimiter::limiter($name)($request);

    expect($limit)->toBeInstanceOf(Limit::class)
        ->and($limit->maxAttempts)->toBe($perMinute)
        ->and($limit->decaySeconds)->toBe(60)
        ->and($limit->key)->toBe($key);
})->with([
    'assess' => ['assess', 10, '203.0.113.7'],
    'geocode' => ['geocode', 30, '203.0.113.7'],
    'buildings' => ['buildings', 60, '203.0.113.7'],
    'magic-link' => ['magic-link', 5, 'ime@primjer.me|203.0.113.7'],
    'showcase' => ['showcase', 60, '203.0.113.7'],
]);

it('limits magic links by IP alone when the email is not a string', function (): void {
    $request = Request::create('/', 'POST', ['email' => ['Ime@Primjer.me']], server: ['REMOTE_ADDR' => '203.0.113.7']);

    $limit = RateLimiter::limiter('magic-link')($request);

    expect($limit)->toBeInstanceOf(Limit::class)
        ->and($limit->maxAttempts)->toBe(5)
        ->and($limit->key)->toBe('|203.0.113.7');
});

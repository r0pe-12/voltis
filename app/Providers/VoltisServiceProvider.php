<?php

namespace App\Providers;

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
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

/**
 * Binds the service contracts to their implementations and defines the rate
 * limiters of the API.
 */
class VoltisServiceProvider extends ServiceProvider
{
    /**
     * Register services.
     */
    public function register(): void
    {
        $this->app->bind(PvgisClient::class, HttpPvgisClient::class);
        $this->app->bind(OpenMeteoClient::class, HttpOpenMeteoClient::class);
        $this->app->bind(NominatimClient::class, HttpNominatimClient::class);
        $this->app->bind(EmapaClient::class, HttpEmapaClient::class);
        $this->app->bind(PvEngineClient::class, HttpPvEngineClient::class);
        $this->app->bind(RoofGeometry::class, PostgisRoofGeometry::class);
        $this->app->bind(HorizonBuilder::class, CombinedHorizonBuilder::class);
        $this->app->bind(ExpertSystem::class, ForwardChainingExpertSystem::class);
        $this->app->bind(SavingsCalculator::class, NetMeteringSavingsCalculator::class);
        $this->app->bind(Co2Calculator::class, EmissionFactorCo2Calculator::class);
        $this->app->bind(ConsumptionConverter::class, TariffConsumptionConverter::class);
        $this->app->bind(BuildingRepository::class, PostgisBuildingRepository::class);
        $this->app->bind(Geocoder::class, LocalFirstGeocoder::class);
        $this->app->bind(AssessmentService::class, PvgisAssessmentService::class);
        $this->app->bind(SeriesFetcher::class, CellSeriesFetcher::class);
        $this->app->bind(Calibrator::class, RatioCalibrator::class);

        $this->app->singleton(Parameters::class);
    }

    /**
     * Bootstrap services.
     */
    public function boot(): void
    {
        RateLimiter::for('assess', fn (Request $request): Limit => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('geocode', fn (Request $request): Limit => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('buildings', fn (Request $request): Limit => Limit::perMinute(60)->by($request->ip()));
        RateLimiter::for('magic-link', fn (Request $request): Limit => Limit::perMinute(5)->by(
            Str::transliterate(Str::lower($request->string('email', '', strict: true)->toString())).'|'.$request->ip(),
        ));
        RateLimiter::for('showcase', fn (Request $request): Limit => Limit::perMinute(60)->by($request->ip()));
    }
}

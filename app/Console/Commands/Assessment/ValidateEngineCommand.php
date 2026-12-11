<?php

namespace App\Console\Commands\Assessment;

use App\Contracts\Data\PvcalcRequest;
use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use App\Contracts\PvEngineClient;
use App\Contracts\PvgisClient;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Models\Roof;
use App\Models\User;
use App\Support\Parameters;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Config;

/**
 * voltis:validate (design spec §6.4): for every roof, the yearly yield of
 * pv-engine over the PVGIS typical meteorological year next to the PVGIS
 * yearly yield of the same roof. Both are asked for 1 kWp at the centroid of
 * the roof, with its tilt, aspect and stored horizon, so both columns are
 * kWh per kWp.
 *
 * An id without a roof, a roof without a stored horizon of 36 elevations,
 * without a centroid or with a tilt or aspect that is not finite, and a roof
 * PVGIS or pv-engine could not serve get a row with "—" and the reason; the
 * other roofs are still compared, and the command then fails. A
 * parameter without a value stops it before any request (MissingParameter).
 *
 * @phpstan-type Model array{albedo: float, faiman_u0: float, faiman_u1: float}
 * @phpstan-type Row array{0: string, 1: string, 2: string, 3: string}
 */
#[Signature('voltis:validate {--roof=* : roof ids; default: every roof of the demo user}')]
#[Description('Compare the pv-engine yield of roofs with PVGIS over the typical meteorological year')]
class ValidateEngineCommand extends Command
{
    /**
     * @var list<string>
     */
    private const array HEADERS = ['roof', 'engine kWh/kWp', 'PVGIS kWh/kWp', 'diff %'];

    /**
     * The value of a column of a roof that could not be compared.
     */
    private const string NO_VALUE = '—';

    /**
     * Both yields are asked for 1 kWp, so they are yields per kWp.
     */
    private const float PEAK_POWER_KWP = 1.0;

    private const int PERCENT = 100;

    private const int HORIZON_DIRECTIONS = 36;

    private const int COORDINATE_DECIMALS = 6;

    private const int ANGLE_DECIMALS = 1;

    private const int RESULT_DECIMALS = 1;

    /**
     * Execute the console command.
     *
     * @throws MissingParameter when system_loss, gamma_pdc, albedo, faiman_u0 or faiman_u1 has no value
     */
    public function handle(PvgisClient $pvgis, PvEngineClient $engine, Parameters $parameters): int
    {
        $systemLoss = self::valueOf($parameters, 'system_loss');
        $gammaPdc = self::valueOf($parameters, 'gamma_pdc');
        $model = [
            'albedo' => self::valueOf($parameters, 'albedo'),
            'faiman_u0' => self::valueOf($parameters, 'faiman_u0'),
            'faiman_u1' => self::valueOf($parameters, 'faiman_u1'),
        ];

        $roofs = $this->roofs();

        if ($roofs === []) {
            $this->components->warn('No roofs to validate.');

            return self::SUCCESS;
        }

        /** @var list<Row> $rows */
        $rows = [];
        $hasFailedRoof = false;

        foreach ($roofs as [$label, $roof]) {
            $outcome = $roof === null
                ? 'no such roof'
                : $this->compare($roof, $pvgis, $engine, $systemLoss, $gammaPdc, $model);

            if ($outcome instanceof ValidateResult) {
                $rows[] = [
                    $label,
                    self::oneDecimal($outcome->engineKwhYear),
                    self::oneDecimal($outcome->pvgisKwhYear),
                    self::oneDecimal($outcome->diffPct),
                ];

                continue;
            }

            $hasFailedRoof = true;
            $rows[] = [$label, self::NO_VALUE, self::NO_VALUE, $outcome];
        }

        $this->table(self::HEADERS, $rows);

        return $hasFailedRoof ? self::FAILURE : self::SUCCESS;
    }

    /**
     * The roofs to compare, each with the label of its row: the asked ids in
     * the order given (null for an id without a roof), or else every roof of
     * the demo user, by id.
     *
     * @return list<array{0: string, 1: Roof|null}>
     */
    private function roofs(): array
    {
        $askedIds = array_values(array_unique(array_map(strval(...), (array) $this->option('roof'))));

        if ($askedIds === []) {
            $demoUser = User::query()->where('email', Config::string('voltis.demo_email'))->first();

            if ($demoUser === null) {
                return [];
            }

            return array_values(self::withCentroid(Roof::query()->where('user_id', $demoUser->id))
                ->orderBy('id')
                ->get()
                ->map(fn (Roof $roof): array => [(string) $roof->id, $roof])
                ->all());
        }

        $ids = array_map(
            fn (string $askedId): int|false => filter_var($askedId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]),
            $askedIds,
        );
        $found = self::withCentroid(Roof::query()->whereKey(array_values(array_filter($ids))))->get()->keyBy('id');

        return array_map(
            fn (string $askedId, int|false $id): array => [$askedId, $id === false ? null : $found->get($id)],
            $askedIds,
            $ids,
        );
    }

    /**
     * The columns the comparison reads, and the centroid of the outline.
     *
     * @param  Builder<Roof>  $query
     * @return Builder<Roof>
     */
    private static function withCentroid(Builder $query): Builder
    {
        return $query
            ->select(['id', 'grid_cell', 'tilt_deg', 'aspect_deg', 'horizon_json'])
            ->selectRaw('ST_Y(ST_Centroid(geom)) as centroid_lat, ST_X(ST_Centroid(geom)) as centroid_lng');
    }

    /**
     * The engine yield of the roof next to the PVGIS one, or why the roof
     * could not be compared.
     *
     * @param  Model  $model
     */
    private function compare(Roof $roof, PvgisClient $pvgis, PvEngineClient $engine, float $systemLoss, float $gammaPdc, array $model): ValidateResult|string
    {
        $storedHorizon = $roof->getAttribute('horizon_json');

        if ($storedHorizon === null) {
            return 'no stored horizon';
        }

        if (! self::isHorizon($storedHorizon)) {
            return 'stored horizon is not '.self::HORIZON_DIRECTIONS.' elevations';
        }

        $centroidLat = $roof->getAttribute('centroid_lat');
        $centroidLng = $roof->getAttribute('centroid_lng');

        if (! self::isFiniteNumber($centroidLat) || ! self::isFiniteNumber($centroidLng)) {
            return 'no centroid';
        }

        if (! self::isFiniteNumber($roof->tilt_deg) || ! self::isFiniteNumber($roof->aspect_deg)) {
            return 'stored tilt or aspect is not finite';
        }

        $horizon = array_map(fn (int|float $elevation): float => (float) $elevation, $storedHorizon);
        $lat = round((float) $centroidLat, self::COORDINATE_DECIMALS);
        $lng = round((float) $centroidLng, self::COORDINATE_DECIMALS);
        $tiltDeg = round((float) $roof->tilt_deg, self::ANGLE_DECIMALS);
        $aspectDeg = round((float) $roof->aspect_deg, self::ANGLE_DECIMALS);

        try {
            $tmy = $pvgis->tmy($lat, $lng);
            $pvgisYield = $pvgis->pvcalc(new PvcalcRequest(
                $lat,
                $lng,
                $tiltDeg,
                $aspectDeg,
                self::PEAK_POWER_KWP,
                $systemLoss * self::PERCENT,
                $horizon,
            ));

            return $engine->validate(new ValidateRequest(
                roof: [
                    'id' => (string) $roof->id,
                    'cell' => $roof->grid_cell,
                    'lat' => $lat,
                    'lon' => $lng,
                    'tilt' => $tiltDeg,
                    'aspect' => $aspectDeg,
                    'kwp' => self::PEAK_POWER_KWP,
                    'gamma_pdc' => $gammaPdc,
                    'loss' => $systemLoss,
                    'horizon' => $horizon,
                ],
                tmy: $tmy,
                pvgisKwhYear: $pvgisYield->kwhYear,
                model: $model,
            ));
        } catch (SourceUnavailable $e) {
            return trim($e->getMessage());
        }
    }

    /**
     * Whether a stored horizon is 36 finite elevations.
     *
     * @phpstan-assert-if-true list<int|float> $horizon
     */
    private static function isHorizon(mixed $horizon): bool
    {
        if (! is_array($horizon) || ! array_is_list($horizon) || count($horizon) !== self::HORIZON_DIRECTIONS) {
            return false;
        }

        foreach ($horizon as $elevation) {
            if (! (is_int($elevation) || is_float($elevation)) || ! is_finite((float) $elevation)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Whether a value read from the database is a finite number: ST_Centroid
     * of an empty outline is NULL, and a `real` column takes NaN and Infinity.
     */
    private static function isFiniteNumber(mixed $value): bool
    {
        return is_numeric($value) && is_finite((float) $value);
    }

    /**
     * @throws MissingParameter when the parameter has no row or no value
     */
    private static function valueOf(Parameters $parameters, string $key): float
    {
        return $parameters->value($key) ?? throw new MissingParameter($key);
    }

    private static function oneDecimal(float $value): string
    {
        return number_format($value, self::RESULT_DECIMALS, '.', '');
    }
}

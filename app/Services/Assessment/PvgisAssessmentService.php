<?php

namespace App\Services\Assessment;

use App\Contracts\AssessmentService;
use App\Contracts\Co2Calculator;
use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\AssessInput;
use App\Contracts\Data\EconomicsInput;
use App\Contracts\Data\PvcalcRequest;
use App\Contracts\Data\PvcalcResult;
use App\Contracts\Data\Recommendation;
use App\Contracts\Data\RuleInput;
use App\Contracts\Data\RuleResult;
use App\Contracts\ExpertSystem;
use App\Contracts\PvgisClient;
use App\Contracts\SavingsCalculator;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Models\Assessment;
use App\Support\Parameters;
use App\Support\Sourced;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use LogicException;

/**
 * The PVGIS-based assessment of a roof, stored as one Assessment:
 *
 * 1. the yearly consumption in kWh (T1 while a bill cannot be converted, T2
 *    when it is not above 0), before any source is called;
 * 2. the assessed roof (RoofAssessor);
 * 3. PVGIS PVcalc for 1 kWp at the centroid, tilt, aspect and combined horizon;
 * 4. the rules with the unrounded roof maximum and the power the user chose;
 * 5. production scaled by the recommended power (T5 when there is none), the
 *    east and west variants while R6 fires, and, in Montenegro only,
 *    investment, savings, payback and CO₂;
 * 6. the row, with the column shapes of the plan contract.
 *
 * When PVGIS does not answer, AssessmentUnavailable carries the newest stored
 * assessment of exactly the same input. A number Voltis cannot compute with
 * (NaN, infinite) is refused on the request field it comes from, so no
 * calculator gets it and no row stores it.
 *
 * @phpstan-import-type SourcedValue from AssessedRoof
 * @phpstan-import-type AssessBody from AssessInputData
 */
class PvgisAssessmentService implements AssessmentService
{
    private const string SYSTEM_LOSS = 'system_loss';

    private const string DEFAULT_TILT_SLOPED = 'default_tilt_sloped';

    private const float PERCENT = 100.0;

    /**
     * PVGIS is asked for 1 kWp; production scales with the recommended power.
     */
    private const float PVCALC_KWP = 1.0;

    private const string MONTHLY_CONSUMPTION = 'kwh_monthly';

    private const string SOURCE_VOLTIS = 'voltis';

    private const string SOURCE_EMISSION_FACTOR = 'param:emission_factor_ifi';

    private const string UNIT_EUR = 'EUR';

    private const string UNIT_YEARS = 'years';

    private const string UNIT_CO2 = 'kg';

    private const int JSON_FLAGS = JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION;

    /**
     * A PVGIS result older than this is refreshed (SPEC §11).
     */
    private const int STALE_AFTER_DAYS = 30;

    public function __construct(
        private readonly RoofAssessor $roofs,
        private readonly PvgisClient $pvgis,
        private readonly ConsumptionConverter $consumption,
        private readonly ExpertSystem $experts,
        private readonly SavingsCalculator $savings,
        private readonly Co2Calculator $co2,
        private readonly OrientationVariants $variants,
        private readonly Parameters $parameters,
    ) {}

    /**
     * @throws ValidationException on `consumption.value` (T1, T2, T5), on
     *                             `polygon` (T3) or on the field of a number
     *                             that is not finite
     * @throws AssessmentUnavailable when PVGIS does not answer
     * @throws ModelNotFoundException when `building_id` or `emapa_building_id` is not stored
     * @throws MissingParameter when a parameter the assessment needs has no row or no value
     */
    public function assess(AssessInput $in): Assessment
    {
        self::assertFiniteInput($in);

        $annualKwh = $this->annualConsumption($in);

        try {
            $roof = $this->roofs->assess($in);
            $pv = $this->pvgis->pvcalc($this->pvcalcRequest($roof));
        } catch (SourceUnavailable $e) {
            throw new AssessmentUnavailable($this->lastKnown($in), $e);
        }

        $aspectDeg = self::degrees($roof->aspectDeg, 'aspect');

        $recommendation = $this->experts->evaluate(new RuleInput(
            annualConsumptionKwh: $annualKwh,
            specificYield: $pv->specificYield,
            maxRoofKwp: $roof->roofMaxKwp,
            connectionKw: $in->connectionKw,
            phases: $in->phases,
            aspectDeg: $aspectDeg,
            buildingType: $in->buildingType,
            inMontenegro: $roof->analysis->inMontenegro,
            hasDiscount: $in->hasDiscount,
            kwpOverride: $in->overrides['kwp'],
        ));

        $kwp = $recommendation->kwp;

        if ($kwp === null || $kwp <= 0.0) {
            throw ValidationException::withMessages(['consumption.value' => [AssessmentMessages::NO_RECOMMENDED_POWER]]);
        }

        $kwhYear = round($kwp * $pv->kwhYear);
        $kwhMonth = array_map(fn (float $kwh): float => round($kwp * $kwh), $pv->kwhMonth);

        if (! self::allFinite([$kwhYear, ...$kwhMonth])) {
            throw self::notANumber(self::powerField($in));
        }

        $variants = $this->variants->for($recommendation, $kwhYear, $aspectDeg);

        $economics = $roof->analysis->inMontenegro
            ? $this->economics($in, $kwp, $kwhYear, $kwhMonth, $annualKwh)
            : null;

        return $this->store($in, $roof, $pv, $recommendation, $kwp, $kwhYear, $kwhMonth, $variants, $economics);
    }

    /**
     * Assesses again the newest assessment of every saved roof whose PVGIS
     * result is older than 30 days (SPEC §11); the new assessment belongs
     * to the same roof. A roof that cannot be assessed now is logged and
     * skipped.
     *
     * @return int how many were refreshed
     */
    public function refreshStale(): int
    {
        $newestOfEachRoof = Assessment::query()
            ->selectRaw('DISTINCT ON (roof_id) id')
            ->whereNotNull('roof_id')
            ->orderBy('roof_id')
            ->orderByDesc('created_at');

        $stale = Assessment::query()
            ->whereIn('id', $newestOfEachRoof)
            ->where('fetched_at', '<', now()->subDays(self::STALE_AFTER_DAYS))
            ->get();

        $refreshed = 0;

        foreach ($stale as $old) {
            try {
                $fresh = $this->assess(AssessInputData::fromArray($old->inputs));
            } catch (AssessmentUnavailable|ValidationException|ModelNotFoundException $e) {
                Log::warning('assessment_refresh_failed', ['assessment' => $old->id, 'reason' => $e->getMessage()]);

                continue;
            }

            $fresh->forceFill(['roof_id' => $old->roof_id])->save();
            $refreshed++;
        }

        return $refreshed;
    }

    /**
     * Every number of the request is finite, so no converter, source or
     * calculator gets NaN or an infinity.
     *
     * @throws ValidationException on the field of the first number that is not finite
     */
    private static function assertFiniteInput(AssessInput $in): void
    {
        $numbers = [
            'tilt_deg' => $in->tiltDeg,
            'aspect_deg' => $in->aspectDeg,
            'consumption.value' => $in->consumption->value,
            'connection_kw' => $in->connectionKw,
            'overrides.kwp' => $in->overrides['kwp'],
            'overrides.price_per_kwp' => $in->overrides['price_per_kwp'],
            'overrides.usable_factor' => $in->overrides['usable_factor'],
            'overrides.panel_wp_per_m2' => $in->overrides['panel_wp_per_m2'],
        ];

        foreach ($numbers as $field => $number) {
            if ($number !== null && ! is_finite($number)) {
                throw self::notANumber($field);
            }
        }

        if ($in->consumption->values !== null && ! self::allFinite($in->consumption->values)) {
            throw self::notANumber('consumption.values');
        }
    }

    /**
     * The yearly consumption in kWh, finite and above 0.
     *
     * @throws ValidationException on `consumption.value` with T1 or T2, or on
     *                             the consumption field when the sum is not finite
     * @throws InvalidArgumentException when the consumption kind or its values are impossible
     * @throws MissingParameter
     */
    private function annualConsumption(AssessInput $in): float
    {
        $annualKwh = $this->consumption->toAnnualKwh($in->consumption, $in->connectionKw);

        if ($annualKwh === null) {
            throw ValidationException::withMessages(['consumption.value' => [AssessmentMessages::CONSUMPTION_NOT_CONVERTIBLE]]);
        }

        if (! is_finite($annualKwh)) {
            throw self::notANumber(self::consumptionField($in));
        }

        if ($annualKwh <= 0.0) {
            throw ValidationException::withMessages(['consumption.value' => [AssessmentMessages::CONSUMPTION_NOT_POSITIVE]]);
        }

        return $annualKwh;
    }

    /**
     * PVcalc for 1 kWp at the centroid, with the tilt, the aspect and the
     * combined horizon of the roof and system_loss in percent.
     *
     * @throws MissingParameter when system_loss or default_tilt_sloped has no value
     */
    private function pvcalcRequest(AssessedRoof $roof): PvcalcRequest
    {
        $systemLoss = $this->parameters->value(self::SYSTEM_LOSS)
            ?? throw new MissingParameter(self::SYSTEM_LOSS);

        return new PvcalcRequest(
            lat: $roof->analysis->centroidLat,
            lng: $roof->analysis->centroidLng,
            tiltDeg: self::tilt($roof),
            aspectDeg: self::degrees($roof->aspectDeg, 'aspect'),
            kwp: self::PVCALC_KWP,
            lossPct: $systemLoss * self::PERCENT,
            horizon36: $roof->horizon->combined36,
        );
    }

    /**
     * The tilt of the roof. Only the default tilt of a sloped roof can be
     * without a value (the sent tilt and the PVGIS optimum always have one),
     * and there is no tilt to assess with then.
     *
     * @throws MissingParameter when default_tilt_sloped has no value
     */
    private static function tilt(AssessedRoof $roof): float
    {
        if ($roof->tiltDeg['value'] === null) {
            throw new MissingParameter(self::DEFAULT_TILT_SLOPED);
        }

        return self::degrees($roof->tiltDeg, 'tilt');
    }

    /**
     * @param  SourcedValue  $sourced
     */
    private static function degrees(array $sourced, string $what): float
    {
        $value = $sourced['value'];

        if (! is_int($value) && ! is_float($value)) {
            throw new LogicException("The assessed roof has no {$what} in degrees.");
        }

        return (float) $value;
    }

    /**
     * The newest stored assessment of exactly this input, or null.
     */
    private function lastKnown(AssessInput $in): ?Assessment
    {
        return Assessment::query()
            ->whereRaw('inputs = ?::jsonb', [json_encode(AssessInputData::toArray($in), self::JSON_FLAGS)])
            ->latest()
            ->first();
    }

    /**
     * The `economics` column of a roof in Montenegro: investment, savings,
     * payback, CO₂, the breakdown and the source keys of the calculator.
     *
     * @param  list<float>  $kwhMonth
     * @return array{investment: SourcedValue, savings_year: SourcedValue, payback_years: SourcedValue, co2_kg_year: SourcedValue, breakdown: array<string, mixed>, source_keys: list<string>}
     *
     * @throws ValidationException on the field of a number that is not finite
     * @throws MissingParameter
     */
    private function economics(AssessInput $in, float $kwp, float $kwhYear, array $kwhMonth, float $annualKwh): array
    {
        $economics = $this->savings->calculate(new EconomicsInput(
            kwp: $kwp,
            kwhYear: $kwhYear,
            kwhMonth: $kwhMonth,
            annualConsumptionKwh: $annualKwh,
            hasDiscount: $in->hasDiscount,
            pricePerKwpOverride: $in->overrides['price_per_kwp'],
            consumptionKwhMonth: $in->consumption->kind === self::MONTHLY_CONSUMPTION ? $in->consumption->values : null,
        ));

        if ($economics->investment !== null && ! is_finite($economics->investment)) {
            throw self::notANumber($in->overrides['price_per_kwp'] !== null ? 'overrides.price_per_kwp' : self::powerField($in));
        }

        $co2 = $this->co2->calculate($kwhYear);

        $block = [
            'investment' => Sourced::of(
                $economics->investment,
                $economics->sourceKeys[0] ?? throw new LogicException('The savings calculator gave no source keys.'),
                self::UNIT_EUR,
            ),
            'savings_year' => Sourced::of($economics->savingsYear, self::SOURCE_VOLTIS, self::UNIT_EUR),
            'payback_years' => Sourced::of($economics->paybackYears, self::SOURCE_VOLTIS, self::UNIT_YEARS),
            'co2_kg_year' => Sourced::of($co2->ifi, self::SOURCE_EMISSION_FACTOR, self::UNIT_CO2),
            'breakdown' => $economics->breakdown,
            'source_keys' => $economics->sourceKeys,
        ];

        if (! self::allFinite($block)) {
            throw self::notANumber(self::powerField($in));
        }

        return $block;
    }

    /**
     * Writes the row. The JSON columns keep whole floats as floats
     * (4994.0, not 4994), so they read back exactly as computed.
     *
     * @param  list<float>  $kwhMonth
     * @param  list<array<string, mixed>>  $variants
     * @param  array<string, mixed>|null  $economics
     */
    private function store(
        AssessInput $in,
        AssessedRoof $roof,
        PvcalcResult $pv,
        Recommendation $recommendation,
        float $kwp,
        float $kwhYear,
        array $kwhMonth,
        array $variants,
        ?array $economics,
    ): Assessment {
        $assessment = new Assessment;

        $assessment->forceFill([
            'roof_id' => null,
            'lat' => $roof->analysis->centroidLat,
            'lng' => $roof->analysis->centroidLng,
            'tilt_deg' => self::tilt($roof),
            'aspect_deg' => self::degrees($roof->aspectDeg, 'aspect'),
            'kwp' => $kwp,
            'kwh_year' => $kwhYear,
            'specific_yield' => $pv->specificYield,
            'horizon_hash' => $roof->horizon->hash,
            'in_montenegro' => $roof->analysis->inMontenegro,
            'source_version' => $pv->sourceVersion,
            'fetched_at' => $pv->fetchedAt,
        ]);

        $assessment->setRawAttributes([
            ...$assessment->getAttributes(),
            ...self::jsonColumns([
                'kwh_month' => $kwhMonth,
                'inputs' => AssessInputData::toArray($in),
                'roof_geometry' => [...$roof->roofBlock(), 'horizon_source_keys' => $roof->horizon->sourceKeys],
                'horizon' => [
                    'terrain' => $roof->horizon->terrain36,
                    'buildings' => $roof->horizon->buildings36,
                    'combined' => $roof->horizon->combined36,
                ],
                'rules_fired' => [
                    'kwp' => $kwp,
                    'regime' => $recommendation->regime,
                    'pack_eligible' => $recommendation->packEligible,
                    'rules' => array_map(fn (RuleResult $rule): array => [
                        'id' => $rule->id,
                        'fired' => $rule->fired,
                        'title' => $rule->title,
                        'explanation' => $rule->explanation,
                        'basis' => $rule->basis,
                    ], $recommendation->rules),
                    'warnings' => $recommendation->warnings,
                    'variants' => $variants,
                ],
                'economics' => $economics,
            ]),
        ]);

        $assessment->save();

        return $assessment;
    }

    /**
     * Each value as JSON with whole floats kept as floats; null stays null
     * (SQL NULL, not the JSON null).
     *
     * @param  array<string, array<array-key, mixed>|null>  $columns
     * @return array<string, string|null>
     */
    private static function jsonColumns(array $columns): array
    {
        return array_map(
            fn (?array $value): ?string => $value === null ? null : json_encode($value, self::JSON_FLAGS),
            $columns,
        );
    }

    /**
     * Whether every float in the value, at any depth, is finite.
     */
    private static function allFinite(mixed $value): bool
    {
        if (is_float($value)) {
            return is_finite($value);
        }

        if (is_array($value)) {
            foreach ($value as $item) {
                if (! self::allFinite($item)) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * The request field the recommended power comes from: the power the user
     * chose, else the consumption it was sized by.
     */
    private static function powerField(AssessInput $in): string
    {
        return $in->overrides['kwp'] !== null ? 'overrides.kwp' : self::consumptionField($in);
    }

    private static function consumptionField(AssessInput $in): string
    {
        return $in->consumption->kind === self::MONTHLY_CONSUMPTION ? 'consumption.values' : 'consumption.value';
    }

    private static function notANumber(string $field): ValidationException
    {
        return ValidationException::withMessages([$field => [AssessmentMessages::notANumber($field)]]);
    }
}

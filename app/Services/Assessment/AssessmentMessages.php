<?php

namespace App\Services\Assessment;

use LogicException;

/**
 * User-facing texts of the assessment (T1–T5 of the pvgis-assess plan), in
 * Montenegrin, exactly as the UI shows them.
 */
final class AssessmentMessages
{
    /**
     * T1: a monthly bill cannot be turned into kWh yet (design spec §6.3).
     */
    public const string CONSUMPTION_NOT_CONVERTIBLE = 'Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.';

    /**
     * T2: the yearly consumption is not above 0 kWh.
     */
    public const string CONSUMPTION_NOT_POSITIVE = 'Potrošnja mora biti veća od 0 kWh godišnje.';

    /**
     * T3: the roof outline cannot be used.
     */
    public const string INVALID_OUTLINE = 'Obris krova nije ispravan. Nacrtaj krov ponovo.';

    /**
     * T4: PVGIS does not answer and there is no stored result for the input.
     */
    public const string PVGIS_UNAVAILABLE = 'PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Pokušaj ponovo za nekoliko minuta.';

    /**
     * T5: the rules recommend no power (the R3 warning of the rules stream, verbatim).
     */
    public const string NO_RECOMMENDED_POWER = 'Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.';

    /**
     * Reader friendly names of the AssessRequest fields, for the `:attribute`
     * placeholder of lang/cnr/validation.php (the `attributes()` of the request).
     *
     * @var array<string, string>
     */
    public const array ATTRIBUTES = [
        'building_id' => 'zgrada',
        'emapa_building_id' => 'zgrada (eMapa)',
        'polygon' => 'obris krova',
        'roof_type' => 'tip krova',
        'tilt_deg' => 'nagib',
        'aspect_deg' => 'strana krova',
        'consumption.kind' => 'vrsta potrošnje',
        'consumption.value' => 'potrošnja',
        'consumption.values' => 'mjesečna potrošnja',
        'connection_kw' => 'priključna snaga',
        'phases' => 'broj faza',
        'has_discount' => 'popust',
        'building_type' => 'tip objekta',
        'overrides.kwp' => 'snaga sistema',
        'overrides.price_per_kwp' => 'cijena po kWp',
        'overrides.usable_factor' => 'iskoristivi dio krova',
        'overrides.panel_wp_per_m2' => 'snaga panela po m²',
    ];

    /**
     * "Polje … mora biti broj." for a request field whose number Voltis
     * cannot compute with (NaN, infinite, or a result that is not finite).
     */
    public static function notANumber(string $field): string
    {
        $message = __('validation.numeric', ['attribute' => self::ATTRIBUTES[$field] ?? $field]);

        if (! is_string($message)) {
            throw new LogicException('The validation.numeric message is not a string.');
        }

        return $message;
    }
}

<?php

namespace App\Services\Assessment;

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
}

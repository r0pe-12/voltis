<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Support\Sourced;
use App\Support\Sources;

/**
 * An Assessment as the JSON of the contract `assess.json` (POST /api/assess
 * and GET /api/assessments/{assessment}). Values read from float4 columns are
 * rounded to the decimals of the plan, so no float4 remainder shows.
 */
class AssessmentPresenter
{
    /**
     * json_encode options of every assessment response: whole floats stay
     * floats (4994.0, not 4994).
     */
    public const int JSON_OPTIONS = JSON_PRESERVE_ZERO_FRACTION;

    /**
     * The keys of `roof_geometry` that the response shows as `roof`.
     *
     * @var list<string>
     */
    private const array ROOF_KEYS = ['area_m2', 'usable_area_m2', 'max_kwp', 'aspect_deg', 'tilt_deg', 'centroid', 'in_montenegro'];

    /**
     * The source of the current side's factor when variants are offered: a
     * roof R6 warns about faces between east or west and north.
     */
    private const string NORTH_FACTOR_SOURCE = 'param:orientation_yield_north_30';

    /**
     * @return array<string, mixed>
     */
    public function present(Assessment $assessment, bool $stale = false): array
    {
        $roofGeometry = $assessment->roof_geometry;
        $recommendation = $assessment->rules_fired;
        $economics = $assessment->economics;

        $production = [
            'kwp' => Sourced::of($recommendation['kwp'], self::powerSource($assessment)),
            'kwh_year' => Sourced::of(round((float) $assessment->kwh_year), 'pvgis', 'kWh'),
            'kwh_month' => Sourced::of(self::kwhMonth($assessment), 'pvgis', 'kWh'),
            'specific_yield' => Sourced::of(round((float) $assessment->specific_yield, 1), 'pvgis', 'kWh/kWp'),
        ];

        /** @var list<array{kwh_year: array{src: string}}> $variants */
        $variants = $recommendation['variants'] ?? [];

        /** @var list<string> $horizonSourceKeys */
        $horizonSourceKeys = $roofGeometry['horizon_source_keys'] ?? [];

        $srcKeys = [
            ...self::srcs($roofGeometry),
            ...self::srcs($production),
            ...array_map(fn (array $variant): string => $variant['kwh_year']['src'], $variants),
            ...$horizonSourceKeys,
            'rules',
        ];

        if ($economics !== null) {
            /** @var list<string> $economicsSourceKeys */
            $economicsSourceKeys = $economics['source_keys'] ?? [];
            unset($economics['source_keys']);

            array_push($srcKeys, ...self::srcs($economics), ...$economicsSourceKeys);
        }

        if ($variants !== []) {
            $srcKeys[] = self::NORTH_FACTOR_SOURCE;
        }

        $srcKeys = array_values(array_unique($srcKeys));
        sort($srcKeys);

        return [
            'id' => $assessment->id,
            'inputs' => $assessment->inputs,
            'roof' => array_intersect_key($roofGeometry, array_flip(self::ROOF_KEYS)),
            'horizon' => [
                'terrain' => $assessment->horizon['terrain'],
                'buildings' => $assessment->horizon['buildings'],
                'combined' => $assessment->horizon['combined'],
            ],
            'production' => $production,
            'recommendation' => $recommendation,
            'economics' => $economics,
            'sources' => self::sources($srcKeys, $assessment),
            'stale' => $stale,
            'fetched_at' => $assessment->fetched_at->toIso8601ZuluString(),
        ];
    }

    /**
     * The sources of the keys; `pvgis` is dated with the day the assessment
     * was fetched.
     *
     * @param  list<string>  $srcKeys
     * @return array<string, array{label: string, url: ?string, date: ?string, needs_source: bool}>
     */
    public static function sources(array $srcKeys, Assessment $assessment): array
    {
        $sources = Sources::collect($srcKeys);

        if (isset($sources['pvgis'])) {
            $sources['pvgis']['date'] = $assessment->fetched_at->toDateString();
        }

        return $sources;
    }

    /**
     * `user` when the user chose the power, else `rules`.
     */
    public static function powerSource(Assessment $assessment): string
    {
        return ($assessment->inputs['overrides']['kwp'] ?? null) !== null ? 'user' : 'rules';
    }

    /**
     * @return list<float>
     */
    public static function kwhMonth(Assessment $assessment): array
    {
        return array_map(fn (int|float $kwh): float => (float) $kwh, $assessment->kwh_month);
    }

    /**
     * The `src` of every Sourced value of the block.
     *
     * @param  array<array-key, mixed>  $block
     * @return list<string>
     */
    private static function srcs(array $block): array
    {
        $srcs = [];

        foreach ($block as $value) {
            if (is_array($value) && isset($value['src']) && is_string($value['src'])) {
                $srcs[] = $value['src'];
            }
        }

        return $srcs;
    }
}

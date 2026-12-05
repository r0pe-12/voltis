<?php

namespace App\Contracts\Data;

/**
 * An assessment request (`AssessRequest`).
 */
final readonly class AssessInput
{
    /**
     * @param  array<string, mixed>|null  $polygon  GeoJSON in 4326
     * @param  array{kwp: float|null, price_per_kwp: float|null, usable_factor: float|null, panel_wp_per_m2: float|null}  $overrides
     */
    public function __construct(
        public ?string $buildingId,
        public ?int $emapaBuildingId,
        public ?array $polygon,
        public string $roofType,
        public ?float $tiltDeg,
        public ?float $aspectDeg,
        public Consumption $consumption,
        public float $connectionKw,
        public int $phases,
        public bool $hasDiscount,
        public string $buildingType,
        public array $overrides,
    ) {}
}

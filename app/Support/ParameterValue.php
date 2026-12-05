<?php

namespace App\Support;

/**
 * One row of the parameters table: a tariff, price, factor or loss with its
 * source and validity. Dates are "Y-m-d" strings.
 */
readonly class ParameterValue
{
    public function __construct(
        public string $key,
        public ?float $value,
        public ?string $unit,
        public string $sourceLabel,
        public ?string $sourceUrl,
        public ?string $sourceDate,
        public bool $needsSource,
        public string $validFrom,
        public ?string $validTo,
    ) {}

    /**
     * The source of this value in the shape of a `SourceInfo`.
     *
     * @return array{label: string, url: ?string, date: ?string, needs_source: bool}
     */
    public function toSourceInfo(): array
    {
        return [
            'label' => $this->sourceLabel,
            'url' => $this->sourceUrl,
            'date' => $this->sourceDate,
            'needs_source' => $this->needsSource,
        ];
    }
}

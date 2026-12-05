<?php

namespace App\Support;

use App\Exceptions\MissingParameter;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Reads tariffs, prices, factors and losses from the parameters table. All
 * rows are cached for 10 minutes under "voltis.parameters"; the valid row is
 * picked in PHP on every call, so forgetting that cache key is enough to see
 * a change.
 *
 * A row is valid on a date when valid_from ≤ date and valid_to is null or
 * ≥ date; of several valid rows the one with the latest valid_from wins.
 * Dates are calendar days in config('voltis.timezone').
 *
 * @phpstan-type ParameterRow array{key: string, value: ?float, unit: ?string, source_label: string, source_url: ?string, source_date: ?string, needs_source: bool, valid_from: string, valid_to: ?string}
 */
class Parameters
{
    private const CACHE_KEY = 'voltis.parameters';

    private const CACHE_MINUTES = 10;

    /**
     * The row of the key valid on the date (today when no date is given).
     *
     * @throws MissingParameter when the key has no row valid on that date
     */
    public function get(string $key, ?CarbonInterface $at = null): ParameterValue
    {
        $row = $this->validRow($this->rows()->where('key', $key), $this->dateOf($at));

        if ($row === null) {
            throw new MissingParameter($key);
        }

        return $this->toParameterValue($row);
    }

    /**
     * The value valid today; null while the parameter has no confirmed value.
     *
     * @throws MissingParameter when the key has no row valid today
     */
    public function value(string $key): ?float
    {
        return $this->get($key)->value;
    }

    /**
     * One value per key, the one get() returns today, sorted by key. Keys
     * without a row valid today are left out.
     *
     * @return Collection<int, ParameterValue>
     */
    public function all(): Collection
    {
        $today = $this->dateOf(null);

        return $this->rows()
            ->groupBy('key')
            ->sortKeys()
            ->map(fn (Collection $rowsOfKey): ?array => $this->validRow($rowsOfKey, $today))
            ->filter()
            ->map(fn (array $row): ParameterValue => $this->toParameterValue($row))
            ->values();
    }

    /**
     * @param  Collection<array-key, ParameterRow>  $rowsOfKey
     * @return ParameterRow|null
     */
    private function validRow(Collection $rowsOfKey, string $date): ?array
    {
        return $rowsOfKey
            ->filter(fn (array $row): bool => $row['valid_from'] <= $date && ($row['valid_to'] === null || $row['valid_to'] >= $date))
            ->sortByDesc('valid_from')
            ->first();
    }

    private function dateOf(?CarbonInterface $at): string
    {
        return CarbonImmutable::instance($at ?? now())
            ->setTimezone((string) config('voltis.timezone'))
            ->toDateString();
    }

    /**
     * @return Collection<int, ParameterRow>
     */
    private function rows(): Collection
    {
        $rows = Cache::remember(self::CACHE_KEY, now()->addMinutes(self::CACHE_MINUTES), fn (): array => DB::table('parameters')
            ->orderBy('key')
            ->orderBy('valid_from')
            ->get()
            ->map(fn (object $row): array => [
                'key' => (string) $row->key,
                'value' => $row->value === null ? null : (float) $row->value,
                'unit' => $row->unit === null ? null : (string) $row->unit,
                'source_label' => (string) $row->source_label,
                'source_url' => $row->source_url === null ? null : (string) $row->source_url,
                'source_date' => $row->source_date === null ? null : (string) $row->source_date,
                'needs_source' => (bool) $row->needs_source,
                'valid_from' => (string) $row->valid_from,
                'valid_to' => $row->valid_to === null ? null : (string) $row->valid_to,
            ])
            ->all());

        return collect($rows);
    }

    /**
     * @param  ParameterRow  $row
     */
    private function toParameterValue(array $row): ParameterValue
    {
        return new ParameterValue(
            key: $row['key'],
            value: $row['value'],
            unit: $row['unit'],
            sourceLabel: $row['source_label'],
            sourceUrl: $row['source_url'],
            sourceDate: $row['source_date'],
            needsSource: $row['needs_source'],
            validFrom: $row['valid_from'],
            validTo: $row['valid_to'],
        );
    }
}

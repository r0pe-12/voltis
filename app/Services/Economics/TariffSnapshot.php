<?php

namespace App\Services\Economics;

use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use App\Support\ParameterValue;
use Carbon\CarbonInterface;
use InvalidArgumentException;

/**
 * A group of parameters read on one date: their values and which of them have
 * no value or still wait for a source (needs_source).
 */
final readonly class TariffSnapshot
{
    /**
     * The per-kWh prices of a bill: energy, network capacity and losses by
     * tariff, and the OIE fee.
     *
     * @var list<string>
     */
    public const array PRICE_KEYS = [
        'energy_price_vt',
        'energy_price_nt',
        'network_fee_vt',
        'network_fee_nt',
        'network_losses_fee_vt',
        'network_losses_fee_nt',
        'oie_fee',
    ];

    /**
     * @param  array<string, ParameterValue>  $parameters  by key, in the order they were read
     */
    private function __construct(private array $parameters) {}

    /**
     * Reads every key on the date (today when no date is given).
     *
     * @param  list<string>  $keys
     *
     * @throws MissingParameter when a key has no row valid on that date
     */
    public static function read(Parameters $parameters, array $keys, ?CarbonInterface $at = null): self
    {
        $read = [];

        foreach ($keys as $key) {
            $read[$key] = $parameters->get($key, $at);
        }

        return new self($read);
    }

    /**
     * The value of a key that was read; null while it has no value.
     *
     * @throws InvalidArgumentException when the key was not read
     */
    public function value(string $key): ?float
    {
        if (! array_key_exists($key, $this->parameters)) {
            throw new InvalidArgumentException("Parameter [{$key}] was not read into this snapshot.");
        }

        return $this->parameters[$key]->value;
    }

    /**
     * Keys without a value or still waiting for a source, in the order read.
     *
     * @return list<string>
     */
    public function unconfirmed(): array
    {
        return $this->keysWhere(fn (ParameterValue $parameter): bool => $parameter->value === null || $parameter->needsSource);
    }

    /**
     * Keys without a value, in the order read.
     *
     * @return list<string>
     */
    public function withoutValue(): array
    {
        return $this->keysWhere(fn (ParameterValue $parameter): bool => $parameter->value === null);
    }

    /**
     * @param  callable(ParameterValue): bool  $matches
     * @return list<string>
     */
    private function keysWhere(callable $matches): array
    {
        return array_keys(array_filter($this->parameters, $matches));
    }
}

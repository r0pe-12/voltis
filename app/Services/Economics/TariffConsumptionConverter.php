<?php

namespace App\Services\Economics;

use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use InvalidArgumentException;

/**
 * Turns the consumption the user entered into kWh a year. A monthly bill is
 * converted with the values valid today (it was issued at today's prices) and
 * without a discount: VAT and the fixed monthly fee of the connection tier come
 * off, the rest is split between VT and NT by consumption_nt_share, and the OIE
 * fee is charged only above oie_free_kwh_month.
 */
class TariffConsumptionConverter implements ConsumptionConverter
{
    /**
     * Keys of the fixed monthly fee by connection tier; the tier's upper limit
     * in kW is in the name, "34_5" meaning 34.5.
     */
    private const string FIXED_FEE_KEY_PATTERN = '/^fixed_fee_monthly_le_(\d+)(?:_(\d+))?kw$/';

    private const int MONTHS = 12;

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * kWh a year rounded to 0.1. Null for a bill while a tariff it needs has no
     * value, when no fixed fee tier covers the connection or that tier's fee has
     * no value; needs_source does not block the conversion.
     *
     * @throws InvalidArgumentException when the kind is unknown or its value is missing or negative
     * @throws MissingParameter when a key the bill conversion reads has no row valid today
     */
    public function toAnnualKwh(Consumption $c, float $connectionKw): ?float
    {
        return match ($c->kind) {
            'kwh_year' => round($this->nonNegative($c->value, 'The yearly consumption'), 1),
            'kwh_monthly' => round($this->sumOfMonthlyReadings($c->values), 1),
            'bill_monthly_eur' => $this->fromMonthlyBill($this->nonNegative($c->value, 'The monthly bill'), $connectionKw),
            default => throw new InvalidArgumentException("Unknown consumption kind [{$c->kind}]."),
        };
    }

    /**
     * @param  array<mixed>|null  $values
     *
     * @throws InvalidArgumentException unless there are exactly 12 non-negative readings
     */
    private function sumOfMonthlyReadings(?array $values): float
    {
        if ($values === null || count($values) !== self::MONTHS) {
            throw new InvalidArgumentException('Monthly consumption needs exactly '.self::MONTHS.' readings.');
        }

        $sum = 0.0;

        foreach ($values as $reading) {
            $sum += $this->nonNegative($reading, 'A monthly reading');
        }

        return $sum;
    }

    /**
     * @throws MissingParameter
     */
    private function fromMonthlyBill(float $bill, float $connectionKw): ?float
    {
        $tariffs = TariffSnapshot::read(
            $this->parameters,
            [...TariffSnapshot::PRICE_KEYS, 'oie_free_kwh_month', 'vat_rate', 'consumption_nt_share'],
        );

        if ($tariffs->withoutValue() !== []) {
            return null;
        }

        $fixedFee = $this->fixedFeeOfTier($connectionKw);

        if ($fixedFee === null) {
            return null;
        }

        // Every key read has a value (checked above).
        $value = fn (string $key): float => (float) $tariffs->value($key);

        $ntShare = $value('consumption_nt_share');
        $oieFree = $value('oie_free_kwh_month');
        $oieFee = $value('oie_fee');

        $netBill = $bill / (1 + $value('vat_rate')) - $fixedFee;
        $pricePerKwh = (1 - $ntShare) * ($value('energy_price_vt') + $value('network_fee_vt') + $value('network_losses_fee_vt'))
            + $ntShare * ($value('energy_price_nt') + $value('network_fee_nt') + $value('network_losses_fee_nt'));

        if ($pricePerKwh <= 0) {
            return null;
        }

        $kwhMonth = match (true) {
            $netBill <= 0 => 0.0,
            $netBill <= $oieFree * $pricePerKwh => $netBill / $pricePerKwh,
            default => ($netBill + $oieFree * $oieFee) / ($pricePerKwh + $oieFee),
        };

        return round($kwhMonth * self::MONTHS, 1);
    }

    /**
     * The fee of the smallest tier whose limit is at least the connection;
     * null when there is no such tier or its fee has no value.
     */
    private function fixedFeeOfTier(float $connectionKw): ?float
    {
        $smallestLimit = null;
        $fee = null;

        foreach ($this->parameters->all() as $parameter) {
            $limit = $this->tierLimit($parameter->key);

            if ($limit !== null && $limit >= $connectionKw && ($smallestLimit === null || $limit < $smallestLimit)) {
                $smallestLimit = $limit;
                $fee = $parameter->value;
            }
        }

        return $fee;
    }

    /**
     * The upper limit in kW of a fixed fee key; null for any other key.
     */
    private function tierLimit(string $key): ?float
    {
        if (preg_match(self::FIXED_FEE_KEY_PATTERN, $key, $matches) !== 1) {
            return null;
        }

        return (float) (isset($matches[2]) ? "{$matches[1]}.{$matches[2]}" : $matches[1]);
    }

    /**
     * @throws InvalidArgumentException unless the value is a number ≥ 0
     */
    private function nonNegative(mixed $value, string $what): float
    {
        if ((! is_int($value) && ! is_float($value)) || ! ($value >= 0)) {
            throw new InvalidArgumentException("{$what} must be a number of at least 0.");
        }

        return (float) $value;
    }
}

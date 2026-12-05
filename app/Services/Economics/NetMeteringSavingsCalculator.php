<?php

namespace App\Services\Economics;

use App\Contracts\Data\Economics;
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * Investment, regime and the kWh split of the first year of a system under the
 * renewables law (Zakon OIE 82/24). The system starts working on valid_on,
 * today plus the CEDIS decision days; every parameter except those days is read
 * on that date and holds for the whole first year.
 *
 * The year is modelled month by month through the billing period April–March
 * (čl. 63 st. 4): Sunday production is low tariff (nt_share_sunday), the
 * consumption is split by consumption_nt_share; net metering carries a kWh
 * deposit per tariff from month to month (čl. 66 st. 2, 68), net billing has
 * no deposit and a surplus every month (čl. 69).
 *
 * @phpstan-type Regime 'net_metering'|'net_billing'|'out_of_scope'|null
 * @phpstan-type TariffKwh array{vt: float, nt: float}
 * @phpstan-type MonthKwh array{before: TariffKwh, after: TariffKwh, surplus: TariffKwh}
 * @phpstan-type KwhModel array{months: array<int, MonthKwh>, deposit: TariffKwh}
 * @phpstan-type Breakdown array{
 *   regime: Regime,
 *   status: 'complete'|'awaiting_tariffs'|'out_of_scope',
 *   valid_on: string,
 *   unconfirmed: list<string>,
 *   nt_share: ?float,
 *   kwh: array{production: float, consumption: float, self_covered: float, surplus: float},
 *   items: array{energy: ?float, network_fee: ?float, network_losses_fee: ?float, oie_fee: ?float, surplus_energy: ?float, discount: ?float, vat: ?float},
 *   discount: array{applied: bool, key: ?string, rate: ?float},
 *   months: list<array{month: int, kwh: float, savings: ?float}>
 * }
 */
class NetMeteringSavingsCalculator implements SavingsCalculator
{
    /**
     * The billing period starts in April (Zakon OIE čl. 63 st. 4).
     */
    private const int BILLING_PERIOD_FIRST_MONTH = 4;

    private const array TARIFFS = ['vt', 'nt'];

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * The breakdown has the shape Breakdown; savings in euros are not
     * calculated yet, so savingsYear, paybackYears, items and the monthly
     * savings are null.
     *
     * @throws InvalidArgumentException when the input is impossible
     * @throws MissingParameter when a parameter has no row valid on its date
     */
    public function calculate(EconomicsInput $in): Economics
    {
        $this->assertPossible($in);

        $validOn = $this->validOn();
        $investment = $this->investment($in, $validOn);
        [$regime, $unconfirmed] = $this->regime($in->kwp, $validOn);
        $savingsKeys = $this->savingsKeys($regime, $in->hasDiscount);
        $tariffs = TariffSnapshot::read($this->parameters, $savingsKeys, $validOn);
        $unconfirmed = [...$unconfirmed, ...$tariffs->unconfirmed()];
        $model = $this->kwhModel($in, $regime, $tariffs);

        return new Economics(
            investment: $investment,
            savingsYear: null,
            paybackYears: null,
            breakdown: [
                'regime' => $regime,
                'status' => $this->status($regime, $unconfirmed),
                'valid_on' => $validOn->toDateString(),
                'unconfirmed' => $unconfirmed,
                'nt_share' => $tariffs->value('nt_share_sunday'),
                'kwh' => $this->kwhBalance($in, $model),
                'items' => [
                    'energy' => null,
                    'network_fee' => null,
                    'network_losses_fee' => null,
                    'oie_fee' => null,
                    'surplus_energy' => null,
                    'discount' => null,
                    'vat' => null,
                ],
                'discount' => $this->discount($in->hasDiscount, $tariffs),
                'months' => $this->months($in->kwhMonth),
            ],
            sourceKeys: [
                $in->pricePerKwpOverride === null ? 'param:price_per_kwp' : 'user',
                'param:simplified_max_kw',
                'param:prosumer_max_kw',
                'param:cedis_decision_days',
                ...array_map(fn (string $key): string => "param:{$key}", $savingsKeys),
                'voltis',
            ],
        );
    }

    /**
     * @throws InvalidArgumentException
     */
    private function assertPossible(EconomicsInput $in): void
    {
        if (count($in->kwhMonth) !== 12) {
            throw new InvalidArgumentException('Monthly yields must have 12 values, got '.count($in->kwhMonth).'.');
        }

        if ($in->kwp < 0) {
            throw new InvalidArgumentException("Installed power must not be negative, got {$in->kwp} kWp.");
        }

        if ($in->kwhYear < 0) {
            throw new InvalidArgumentException("Yearly production must not be negative, got {$in->kwhYear} kWh.");
        }

        if ($in->annualConsumptionKwh < 0) {
            throw new InvalidArgumentException("Yearly consumption must not be negative, got {$in->annualConsumptionKwh} kWh.");
        }

        if ($in->pricePerKwpOverride !== null && $in->pricePerKwpOverride <= 0) {
            throw new InvalidArgumentException("The price per kWp must be positive, got {$in->pricePerKwpOverride} EUR.");
        }

        if ($in->consumptionKwhMonth === null) {
            return;
        }

        if (count($in->consumptionKwhMonth) !== 12) {
            throw new InvalidArgumentException('Monthly consumption must have 12 values, got '.count($in->consumptionKwhMonth).'.');
        }

        if (! $this->areKwh($in->consumptionKwhMonth)) {
            throw new InvalidArgumentException('Every monthly consumption must be a number of kWh not below 0.');
        }
    }

    /**
     * Whether every value is a number not below 0. The monthly consumption is
     * typed by the user, so a null or a string is rejected, not taken as 0.
     *
     * @param  array<mixed>  $values
     */
    private function areKwh(array $values): bool
    {
        foreach ($values as $kwh) {
            if ((! is_int($kwh) && ! is_float($kwh)) || $kwh < 0) {
                return false;
            }
        }

        return true;
    }

    /**
     * The earliest start of work: today in Montenegro plus the days CEDIS has
     * to decide (no days while the parameter has no value).
     */
    private function validOn(): CarbonImmutable
    {
        $decisionDays = $this->parameters->get('cedis_decision_days')->value;

        return CarbonImmutable::now((string) config('voltis.timezone'))
            ->startOfDay()
            ->addDays((int) ($decisionDays ?? 0));
    }

    /**
     * kWp × the price per kWp the user entered or price_per_kwp (gross, with
     * VAT); null while that parameter has no value.
     */
    private function investment(EconomicsInput $in, CarbonImmutable $validOn): ?float
    {
        $pricePerKwp = $in->pricePerKwpOverride ?? $this->parameters->get('price_per_kwp', $validOn)->value;

        return $pricePerKwp === null ? null : round($in->kwp * $pricePerKwp, 2);
    }

    /**
     * Net metering up to simplified_max_kw, net billing up to prosumer_max_kw,
     * out of scope above. While a threshold has no value the regime is null
     * and every threshold without a value is unconfirmed.
     *
     * @return array{0: Regime, 1: list<string>}
     */
    private function regime(float $kwp, CarbonImmutable $validOn): array
    {
        $thresholds = TariffSnapshot::read($this->parameters, ['simplified_max_kw', 'prosumer_max_kw'], $validOn);
        $simplifiedMax = $thresholds->value('simplified_max_kw');
        $prosumerMax = $thresholds->value('prosumer_max_kw');

        if ($simplifiedMax === null || $prosumerMax === null) {
            return [null, $thresholds->withoutValue()];
        }

        $regime = match (true) {
            $kwp <= $simplifiedMax => 'net_metering',
            $kwp <= $prosumerMax => 'net_billing',
            default => 'out_of_scope',
        };

        return [$regime, []];
    }

    /**
     * Every parameter the savings use, in this order.
     *
     * @param  Regime  $regime
     * @return list<string>
     */
    private function savingsKeys(?string $regime, bool $hasDiscount): array
    {
        return [
            'nt_share_sunday',
            'consumption_nt_share',
            ...TariffSnapshot::PRICE_KEYS,
            'oie_free_kwh_month',
            'vat_rate',
            ...($regime === 'net_billing' ? ['net_billing_discount'] : []),
            ...($hasDiscount ? ['discount_rate_a', 'discount_rate_b', 'discount_max_kwh_period'] : []),
        ];
    }

    /**
     * @param  Regime  $regime
     * @param  list<string>  $unconfirmed
     * @return 'complete'|'awaiting_tariffs'|'out_of_scope'
     */
    private function status(?string $regime, array $unconfirmed): string
    {
        return match (true) {
            $regime === 'out_of_scope' => 'out_of_scope',
            $regime === null || $unconfirmed !== [] => 'awaiting_tariffs',
            default => 'complete',
        };
    }

    /**
     * kWh by month and tariff before and after the solar system, months keyed
     * by calendar index (0 = January) in billing order, and the deposit left
     * after March (always zero in net billing). Null when the model does not
     * apply: out of scope, no regime, or a tariff share without a value.
     *
     * @param  Regime  $regime
     * @return KwhModel|null
     */
    private function kwhModel(EconomicsInput $in, ?string $regime, TariffSnapshot $tariffs): ?array
    {
        $sundayShare = $tariffs->value('nt_share_sunday');
        $consumptionNtShare = $tariffs->value('consumption_nt_share');

        if (($regime !== 'net_metering' && $regime !== 'net_billing') || $sundayShare === null || $consumptionNtShare === null) {
            return null;
        }

        $production = $in->kwhMonth;
        $consumption = $in->consumptionKwhMonth ?? array_fill(0, 12, $in->annualConsumptionKwh / 12);
        $deposit = ['vt' => 0.0, 'nt' => 0.0];
        $months = [];

        foreach ($this->billingOrder() as $month) {
            $produced = ['vt' => (1 - $sundayShare) * $production[$month], 'nt' => $sundayShare * $production[$month]];
            $before = ['vt' => (1 - $consumptionNtShare) * $consumption[$month], 'nt' => $consumptionNtShare * $consumption[$month]];
            $after = ['vt' => 0.0, 'nt' => 0.0];
            $surplus = ['vt' => 0.0, 'nt' => 0.0];

            foreach (self::TARIFFS as $tariff) {
                if ($regime === 'net_metering') {
                    $balance = $before[$tariff] - $produced[$tariff] - $deposit[$tariff];
                    $after[$tariff] = max(0.0, $balance);
                    $deposit[$tariff] = max(0.0, -$balance);
                } else {
                    $after[$tariff] = max(0.0, $before[$tariff] - $produced[$tariff]);
                    $surplus[$tariff] = max(0.0, $produced[$tariff] - $before[$tariff]);
                }
            }

            $months[$month] = ['before' => $before, 'after' => $after, 'surplus' => $surplus];
        }

        return ['months' => $months, 'deposit' => $deposit];
    }

    /**
     * Calendar month indexes (0 = January) in billing order, April first.
     *
     * @return list<int>
     */
    private function billingOrder(): array
    {
        return array_map(
            fn (int $offset): int => (self::BILLING_PERIOD_FIRST_MONTH - 1 + $offset) % 12,
            range(0, 11),
        );
    }

    /**
     * The yearly kWh balance, from the monthly model when it applies,
     * otherwise without tariffs from the yearly totals.
     *
     * @param  KwhModel|null  $model
     * @return array{production: float, consumption: float, self_covered: float, surplus: float}
     */
    private function kwhBalance(EconomicsInput $in, ?array $model): array
    {
        if ($model === null) {
            $selfCovered = min($in->kwhYear, $in->annualConsumptionKwh);
            $surplus = max($in->kwhYear - $in->annualConsumptionKwh, 0.0);
        } else {
            $selfCovered = 0.0;
            $monthlySurplus = 0.0;

            foreach ($model['months'] as $month) {
                foreach (self::TARIFFS as $tariff) {
                    $selfCovered += $month['before'][$tariff] - $month['after'][$tariff];
                    $monthlySurplus += $month['surplus'][$tariff];
                }
            }

            $surplus = $model['deposit']['vt'] + $model['deposit']['nt'] + $monthlySurplus;
        }

        return [
            'production' => round($in->kwhYear, 1),
            'consumption' => round($in->annualConsumptionKwh, 1),
            'self_covered' => round($selfCovered, 1),
            'surplus' => round($surplus, 1),
        ];
    }

    /**
     * The larger of the two discounts (discount_rate_a when equal) while both
     * have a value.
     *
     * @return array{applied: bool, key: ?string, rate: ?float}
     */
    private function discount(bool $hasDiscount, TariffSnapshot $tariffs): array
    {
        if (! $hasDiscount) {
            return ['applied' => false, 'key' => null, 'rate' => null];
        }

        $rateA = $tariffs->value('discount_rate_a');
        $rateB = $tariffs->value('discount_rate_b');

        if ($rateA === null || $rateB === null) {
            return ['applied' => true, 'key' => null, 'rate' => null];
        }

        return $rateA >= $rateB
            ? ['applied' => true, 'key' => 'discount_rate_a', 'rate' => $rateA]
            : ['applied' => true, 'key' => 'discount_rate_b', 'rate' => $rateB];
    }

    /**
     * Calendar months, January first.
     *
     * @param  list<float>  $kwhMonth
     * @return list<array{month: int, kwh: float, savings: ?float}>
     */
    private function months(array $kwhMonth): array
    {
        $months = [];

        foreach ($kwhMonth as $index => $kwh) {
            $months[] = ['month' => $index + 1, 'kwh' => round($kwh, 1), 'savings' => null];
        }

        return $months;
    }
}

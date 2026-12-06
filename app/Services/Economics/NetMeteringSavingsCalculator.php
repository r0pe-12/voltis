<?php

namespace App\Services\Economics;

use App\Contracts\Data\Economics;
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use InvalidArgumentException;
use LogicException;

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
 * Savings are the monthly bill before minus after the solar system, per
 * tariff and without the fixed part (the same before and after), plus VAT;
 * surplus is paid without VAT: the deposit left after March at the energy
 * price only (čl. 68 st. 5–6), the net billing surplus every month at the
 * energy price less net_billing_discount.
 *
 * @phpstan-type Regime 'net_metering'|'net_billing'|'out_of_scope'|null
 * @phpstan-type TariffKwh array{vt: float, nt: float}
 * @phpstan-type MonthKwh array{before: TariffKwh, after: TariffKwh, surplus: TariffKwh}
 * @phpstan-type KwhModel array{months: array<int, MonthKwh>, deposit: TariffKwh}
 * @phpstan-type BillItems array{energy: float, network_fee: float, network_losses_fee: float, oie_fee: float, discount: float}
 * @phpstan-type Items array{energy: float, network_fee: float, network_losses_fee: float, oie_fee: float, surplus_energy: float, discount: float, vat: float}
 * @phpstan-type Savings array{items: Items, months: array<int, float>}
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

    /**
     * The items while savings in euros are not calculated.
     */
    private const array NO_ITEMS = [
        'energy' => null,
        'network_fee' => null,
        'network_losses_fee' => null,
        'oie_fee' => null,
        'surplus_energy' => null,
        'discount' => null,
        'vat' => null,
    ];

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * The breakdown has the shape Breakdown. Savings in euros (savingsYear,
     * items, the monthly savings) are calculated only when the status is
     * complete, otherwise they are null; paybackYears also needs an
     * investment and savings above zero.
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
        $status = $this->status($regime, $unconfirmed);
        $discount = $this->discount($in->hasDiscount, $tariffs);
        $savings = $status === 'complete' && $model !== null
            ? $this->savings($model, $regime, $this->values($tariffs, $savingsKeys), $discount['rate'])
            : null;
        $savingsYear = $savings === null ? null : $this->euros(array_sum($savings['months']));

        return new Economics(
            investment: $investment,
            savingsYear: $savingsYear,
            paybackYears: $this->payback($investment, $savingsYear),
            breakdown: [
                'regime' => $regime,
                'status' => $status,
                'valid_on' => $validOn->toDateString(),
                'unconfirmed' => $unconfirmed,
                'nt_share' => $tariffs->value('nt_share_sunday'),
                'kwh' => $this->kwhBalance($in, $model),
                'items' => $savings['items'] ?? self::NO_ITEMS,
                'discount' => $discount,
                'months' => $this->months($in->kwhMonth, $savings['months'] ?? null),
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
     * The value of every key. Only asked when the status is complete, so
     * every key has a value.
     *
     * @param  list<string>  $keys
     * @return array<string, float>
     *
     * @throws LogicException when a key has no value
     */
    private function values(TariffSnapshot $tariffs, array $keys): array
    {
        $values = [];

        foreach ($keys as $key) {
            $values[$key] = $tariffs->value($key) ?? throw new LogicException("Parameter [{$key}] has no value.");
        }

        return $values;
    }

    /**
     * Savings in euros of every month of the first year, by calendar index
     * (0 = January), and the yearly items without VAT. A month saves its bill
     * before minus after with VAT, plus its net billing surplus credit; March
     * also carries the payout of the deposit left at the end of the billing
     * period (zero in net billing, which has no deposit).
     *
     * @param  KwhModel  $model
     * @param  Regime  $regime
     * @param  array<string, float>  $values  by parameter key
     * @return Savings
     */
    private function savings(array $model, ?string $regime, array $values, ?float $discountRate): array
    {
        $vat = $values['vat_rate'];
        $netBillingDiscount = $regime === 'net_billing' ? $values['net_billing_discount'] : 0.0;
        $discountMax = $discountRate === null ? 0.0 : $values['discount_max_kwh_period'];
        $billItems = ['energy' => 0.0, 'network_fee' => 0.0, 'network_losses_fee' => 0.0, 'oie_fee' => 0.0, 'discount' => 0.0];
        $surplusEnergy = 0.0;
        $vatItem = 0.0;
        $months = array_fill(0, 12, 0.0);

        foreach ($model['months'] as $month => $kwh) {
            $before = $this->bill($kwh['before'], $values, $discountRate, $discountMax);
            $after = $this->bill($kwh['after'], $values, $discountRate, $discountMax);

            foreach (array_keys($billItems) as $item) {
                $billItems[$item] += $before[$item] - $after[$item];
            }

            $difference = array_sum($before) - array_sum($after);
            $credit = $this->atEnergyPrice($kwh['surplus'], $values) * (1 - $netBillingDiscount);
            $vatItem += $difference * $vat;
            $surplusEnergy += $credit;
            $months[$month] = $difference * (1 + $vat) + $credit;
        }

        $payout = $this->atEnergyPrice($model['deposit'], $values);
        $months[$this->billingOrder()[11]] += $payout;

        return [
            'items' => [
                'energy' => $this->euros($billItems['energy']),
                'network_fee' => $this->euros($billItems['network_fee']),
                'network_losses_fee' => $this->euros($billItems['network_losses_fee']),
                'oie_fee' => $this->euros($billItems['oie_fee']),
                'surplus_energy' => $this->euros($surplusEnergy + $payout),
                'discount' => $this->euros($billItems['discount']),
                'vat' => $this->euros($vatItem),
            ],
            'months' => $months,
        ];
    }

    /**
     * The items of a monthly bill for kWh by tariff, without the fixed part
     * and without VAT. The OIE fee is paid on the kWh above the free monthly
     * amount; the discount takes the rate off the energy only in a month of
     * at most discountMax kWh (all or nothing).
     *
     * @param  TariffKwh  $kwh
     * @param  array<string, float>  $values  by parameter key
     * @return BillItems
     */
    private function bill(array $kwh, array $values, ?float $discountRate, float $discountMax): array
    {
        $total = $kwh['vt'] + $kwh['nt'];
        $energy = $this->atEnergyPrice($kwh, $values);

        return [
            'energy' => $energy,
            'network_fee' => $kwh['vt'] * $values['network_fee_vt'] + $kwh['nt'] * $values['network_fee_nt'],
            'network_losses_fee' => $kwh['vt'] * $values['network_losses_fee_vt'] + $kwh['nt'] * $values['network_losses_fee_nt'],
            'oie_fee' => max(0.0, $total - $values['oie_free_kwh_month']) * $values['oie_fee'],
            'discount' => $discountRate !== null && $total <= $discountMax ? -$discountRate * $energy : 0.0,
        ];
    }

    /**
     * kWh by tariff at the energy price of their tariff.
     *
     * @param  TariffKwh  $kwh
     * @param  array<string, float>  $values  by parameter key
     */
    private function atEnergyPrice(array $kwh, array $values): float
    {
        return $kwh['vt'] * $values['energy_price_vt'] + $kwh['nt'] * $values['energy_price_nt'];
    }

    /**
     * Euros rounded to cents, never a negative zero.
     */
    private function euros(float $amount): float
    {
        return round($amount, 2) + 0.0;
    }

    /**
     * Years until the savings pay the investment back; null without an
     * investment or without savings above zero.
     */
    private function payback(?float $investment, ?float $savingsYear): ?float
    {
        if ($investment === null || $savingsYear === null || $savingsYear <= 0) {
            return null;
        }

        return round($investment / $savingsYear, 1);
    }

    /**
     * Calendar months, January first, with the savings of each month rounded
     * to cents (null while savings are not calculated).
     *
     * @param  list<float>  $kwhMonth
     * @param  array<int, float>|null  $savings  by calendar index
     * @return list<array{month: int, kwh: float, savings: ?float}>
     */
    private function months(array $kwhMonth, ?array $savings): array
    {
        $months = [];

        foreach ($kwhMonth as $index => $kwh) {
            $months[] = [
                'month' => $index + 1,
                'kwh' => round($kwh, 1),
                'savings' => $savings === null ? null : $this->euros($savings[$index]),
            ];
        }

        return $months;
    }
}

#!/usr/bin/env python3
"""Referentna implementacija uštede (odluka P4) i konverzije računa za tok `economics`.

Izvor istine za očekivane brojeve u testovima planova `economics` i `pvgis-assess`
i za primjer `economics` u `assess.json`. Ulaz: `docs/design/data/real-data.json`
(`pvgis.kwh_month`, `pvgis.kwh_year`) i tabela P1 (ispod, prepisana iz
`2026-12-04-odluke.md`, sekcija „Treći krug").

Pokretanje (iz korijena repozitorijuma):

    python3 docs/superpowers/plans/review/economics_reference.py

Ispisuje JSON sa svim slučajevima koje testovi koriste. Zaokruživanje je kao PHP
`round()` (pola od nule); `near_ties` navodi vrijednosti tačno na pola koraka
(tamo bi redosljed sabiranja u PHP-u mogao promijeniti posljednju cifru) i mora biti
prazan.
"""

from __future__ import annotations

import json
import sys
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
REAL_DATA = ROOT / 'docs/design/data/real-data.json'

# Tabela P1 (+ postojeći ključevi Faze A koje ušteda čita). Redovi: (valid_from, value).
SEED: dict[str, list[tuple[str, float | None]]] = {
    'energy_price_vt': [('2026-01-01', 0.052424)],
    'energy_price_nt': [('2026-01-01', 0.026212)],
    'network_fee_vt': [('2026-01-01', 0.039178), ('2027-01-01', 0.034534), ('2028-01-01', 0.034084)],
    'network_fee_nt': [('2026-01-01', 0.019589), ('2027-01-01', 0.017267), ('2028-01-01', 0.017042)],
    'network_losses_fee_vt': [('2026-01-01', 0.019130), ('2027-01-01', 0.016123), ('2028-01-01', 0.015856)],
    'network_losses_fee_nt': [('2026-01-01', 0.009565), ('2027-01-01', 0.008062), ('2028-01-01', 0.007928)],
    'fixed_fee_monthly_le_8kw': [('2026-01-01', 0.6916), ('2027-01-01', 0.5817), ('2028-01-01', 0.5482)],
    'fixed_fee_monthly_le_16kw': [('2026-01-01', 1.3832), ('2027-01-01', 1.1633), ('2028-01-01', 1.0963)],
    'fixed_fee_monthly_le_34_5kw': [('2026-01-01', 2.9824), ('2027-01-01', 2.5085), ('2028-01-01', 2.3639)],
    'oie_fee': [('2026-01-01', 0.00473)],
    'oie_free_kwh_month': [('2026-01-01', 300.0)],
    'discount_rate_a': [('2026-01-01', 0.38)],
    'discount_rate_b': [('2026-01-01', 0.215)],
    'discount_max_kwh_period': [('2026-01-01', 500.0)],
    'vat_rate': [('2026-01-01', 0.21)],
    'consumption_nt_share': [('2026-01-01', 0.36)],
    'price_per_kwp': [('2026-01-01', 1300.0)],
    'emission_factor_ifi': [('2026-01-01', 0.739)],
    'nt_share_sunday': [('2026-01-01', 0.142857)],
    'simplified_max_kw': [('2026-01-01', 16.0)],
    'prosumer_max_kw': [('2026-01-01', 50.0)],
    'net_billing_discount': [('2026-01-01', 0.05)],
    'cedis_decision_days': [('2026-01-01', 30.0)],
}

# Test vrijednosti iz `EconomicsFixture` (izmišljene, samo za testove).
TARIFFS = {
    'energy_price_vt': 0.10, 'energy_price_nt': 0.05,
    'network_fee_vt': 0.04, 'network_fee_nt': 0.02,
    'network_losses_fee_vt': 0.02, 'network_losses_fee_nt': 0.01,
    'oie_fee': 0.01, 'oie_free_kwh_month': 300.0, 'vat_rate': 0.21,
    'consumption_nt_share': 0.3,
}
DISCOUNT = {'discount_rate_a': 0.38, 'discount_rate_b': 0.215, 'discount_max_kwh_period': 500.0}

PRICE_KEYS = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt',
              'network_losses_fee_vt', 'network_losses_fee_nt', 'oie_fee']
BILLING_ORDER = [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2]  # april … mart (indeksi mjeseci 0 = januar)
TARIFF_SPLIT = ('vt', 'nt')


NEAR_TIES: list[str] = []


def php_round(value: float, decimals: int = 0) -> float:
    scaled = abs(value) * 10 ** decimals
    if abs(scaled - int(scaled) - 0.5) < 1e-6:
        NEAR_TIES.append(f'{value!r} na {decimals} dec.')
    quantum = Decimal(1).scaleb(-decimals)
    return float(Decimal(repr(value)).quantize(quantum, rounding=ROUND_HALF_UP))


class Params:
    """Kao `App\\Support\\Parameters::get`: pobjeđuje najkasniji `valid_from` ≤ datum."""

    def __init__(self, rows: dict[str, list[tuple[str, float | None]]]):
        self.rows = {key: sorted(values) for key, values in rows.items()}

    def with_values(self, values: dict[str, float | None], valid_from: str = '2026-01-01', replace: bool = True) -> 'Params':
        rows = {key: list(v) for key, v in self.rows.items()}
        for key, value in values.items():
            kept = [] if replace else [r for r in rows.get(key, []) if r[0] != valid_from]
            rows[key] = kept + [(valid_from, value)]
        return Params(rows)

    def get(self, key: str, on: date) -> float | None:
        valid = [value for start, value in self.rows[key] if date.fromisoformat(start) <= on]
        if not valid:
            raise KeyError(f'MissingParameter: {key}')
        return valid[-1]


def monthly_kwh_model(regime, kwh_month, consumption_month, s, q):
    """kWh po mjesecu i tarifi prije i poslije solara (P4)."""
    deposit = {'vt': 0.0, 'nt': 0.0}
    months = {}
    for i in BILLING_ORDER:
        production = {'vt': (1 - s) * kwh_month[i], 'nt': s * kwh_month[i]}
        consumption = {'vt': (1 - q) * consumption_month[i], 'nt': q * consumption_month[i]}
        after, surplus = {}, {}
        for t in TARIFF_SPLIT:
            if regime == 'net_metering':
                x = consumption[t] - production[t] - deposit[t]
                after[t] = max(0.0, x)
                deposit[t] = max(0.0, -x)
                surplus[t] = 0.0
            else:
                after[t] = max(0.0, consumption[t] - production[t])
                surplus[t] = max(0.0, production[t] - consumption[t])
        months[i] = {'before': consumption, 'after': after, 'surplus': surplus}
    final_deposit = deposit if regime == 'net_metering' else {'vt': 0.0, 'nt': 0.0}
    return months, final_deposit


def bill(kwh, p, rate, discount_max):
    """Stavke mjesečnog računa bez fiksnog dijela i bez PDV-a."""
    total = kwh['vt'] + kwh['nt']
    energy = kwh['vt'] * p['energy_price_vt'] + kwh['nt'] * p['energy_price_nt']
    items = {
        'energy': energy,
        'network_fee': kwh['vt'] * p['network_fee_vt'] + kwh['nt'] * p['network_fee_nt'],
        'network_losses_fee': kwh['vt'] * p['network_losses_fee_vt'] + kwh['nt'] * p['network_losses_fee_nt'],
        'oie_fee': max(0.0, total - p['oie_free_kwh_month']) * p['oie_fee'],
        'discount': -rate * energy if rate and total <= discount_max else 0.0,
    }
    items['total'] = sum(items.values())
    return items


def calculate(params: Params, today: date, kwp: float, kwh_year: float, kwh_month: list[float],
              consumption: float, has_discount: bool = False, price_override: float | None = None,
              consumption_month: list[float] | None = None) -> dict:
    valid_on = today + timedelta(days=int(params.get('cedis_decision_days', today) or 0))
    g = lambda key: params.get(key, valid_on)  # noqa: E731
    price = price_override if price_override is not None else g('price_per_kwp')
    investment = None if price is None else php_round(kwp * price, 2)
    if kwp <= g('simplified_max_kw'):
        regime = 'net_metering'
    elif kwp <= g('prosumer_max_kw'):
        regime = 'net_billing'
    else:
        regime = 'out_of_scope'

    c_month = consumption_month if consumption_month is not None else [consumption / 12] * 12
    s, q = g('nt_share_sunday'), g('consumption_nt_share')
    keys = ['nt_share_sunday', 'consumption_nt_share', *PRICE_KEYS, 'oie_free_kwh_month', 'vat_rate']
    if regime == 'net_billing':
        keys.append('net_billing_discount')
    if has_discount:
        keys += ['discount_rate_a', 'discount_rate_b', 'discount_max_kwh_period']
    p = {key: g(key) for key in keys}

    if regime == 'out_of_scope' or s is None or q is None:
        self_covered, surplus_kwh = min(kwh_year, consumption), max(kwh_year - consumption, 0.0)
        months_model = None
    else:
        months_model, deposit = monthly_kwh_model(regime, kwh_month, c_month, s, q)
        self_covered = sum(m['before'][t] - m['after'][t] for m in months_model.values() for t in TARIFF_SPLIT)
        surplus_kwh = sum(deposit.values()) + sum(m['surplus'][t] for m in months_model.values() for t in TARIFF_SPLIT)

    rate = None
    if has_discount and p['discount_rate_a'] is not None and p['discount_rate_b'] is not None:
        rate = max(p['discount_rate_a'], p['discount_rate_b'])
        key = 'discount_rate_a' if p['discount_rate_a'] >= p['discount_rate_b'] else 'discount_rate_b'
    breakdown = {
        'regime': regime,
        'valid_on': valid_on.isoformat(),
        'nt_share': s,
        'kwh': {'production': php_round(kwh_year, 1), 'consumption': php_round(consumption, 1),
                'self_covered': php_round(self_covered, 1), 'surplus': php_round(surplus_kwh, 1)},
        'discount': {'applied': has_discount, 'key': key if rate is not None else None, 'rate': rate},
    }
    if regime == 'out_of_scope' or any(v is None for v in p.values()):
        return {'investment': investment, 'savings_year': None, 'payback_years': None, 'breakdown': breakdown}

    vat = p['vat_rate']
    nb = p.get('net_billing_discount', 0.0) if regime == 'net_billing' else 0.0
    d_max = p.get('discount_max_kwh_period', 0.0) if has_discount else 0.0
    item_names = ['energy', 'network_fee', 'network_losses_fee', 'oie_fee', 'discount']
    sums = dict.fromkeys(item_names + ['surplus_energy', 'vat'], 0.0)
    month_savings = [0.0] * 12
    for i in BILLING_ORDER:
        m = months_model[i]
        before = bill(m['before'], p, rate, d_max)
        after = bill(m['after'], p, rate, d_max)
        for name in item_names:
            sums[name] += before[name] - after[name]
        diff = before['total'] - after['total']
        sums['vat'] += diff * vat
        credit = sum(m['surplus'][t] * p[f'energy_price_{t}'] for t in TARIFF_SPLIT) * (1 - nb)
        sums['surplus_energy'] += credit
        month_savings[i] = diff * (1 + vat) + credit
    payout = sum(deposit[t] * p[f'energy_price_{t}'] for t in TARIFF_SPLIT) if regime == 'net_metering' else 0.0
    sums['surplus_energy'] += payout
    month_savings[BILLING_ORDER[-1]] += payout
    total = sum(month_savings)
    savings_year = php_round(total, 2)
    payback = php_round(investment / savings_year, 1) if investment is not None and savings_year > 0 else None
    items = {name: php_round(sums[name], 2) + 0.0 for name in
             ['energy', 'network_fee', 'network_losses_fee', 'oie_fee', 'surplus_energy', 'discount', 'vat']}
    breakdown['items'] = items
    breakdown['months'] = [{'month': i + 1, 'kwh': php_round(kwh_month[i], 1), 'savings': php_round(month_savings[i], 2) + 0.0}
                           for i in range(12)]
    breakdown['raw_total'] = total
    return {'investment': investment, 'savings_year': savings_year, 'payback_years': payback, 'breakdown': breakdown}


def to_annual_kwh(params: Params, today: date, bill_eur: float, connection_kw: float) -> float | None:
    """`TariffConsumptionConverter` za `bill_monthly_eur` (bez popusta, vrijednosti važeće danas)."""
    g = lambda key: params.get(key, today)  # noqa: E731
    p = {key: g(key) for key in [*PRICE_KEYS, 'oie_free_kwh_month', 'vat_rate', 'consumption_nt_share']}
    if any(v is None for v in p.values()):
        return None
    tiers = sorted((float(k.removeprefix('fixed_fee_monthly_le_').removesuffix('kw').replace('_', '.')), k)
                   for k in params.rows if k.startswith('fixed_fee_monthly_le_'))
    tier = next((k for limit, k in tiers if limit >= connection_kw), None)
    if tier is None or g(tier) is None:
        return None
    q, free = p['consumption_nt_share'], p['oie_free_kwh_month']
    net_bill = bill_eur / (1 + p['vat_rate']) - g(tier)
    base = ((1 - q) * (p['energy_price_vt'] + p['network_fee_vt'] + p['network_losses_fee_vt'])
            + q * (p['energy_price_nt'] + p['network_fee_nt'] + p['network_losses_fee_nt']))
    if base <= 0:
        return None
    if net_bill <= 0:
        kwh = 0.0
    elif net_bill <= free * base:
        kwh = net_bill / base
    else:
        kwh = (net_bill + free * p['oie_fee']) / (base + p['oie_fee'])
    return php_round(kwh * 12, 1)


def main() -> None:
    real = json.loads(REAL_DATA.read_text())
    kwh_month = [float(v) for v in real['pvgis']['kwh_month']]
    kwh_year = float(real['pvgis']['kwh_year'])
    seed = Params(SEED)
    fixture = seed.with_values(TARIFFS)
    dec4, nov1 = date(2026, 12, 4), date(2026, 11, 1)
    scale = lambda factor: [v * factor for v in kwh_month]  # noqa: E731

    cases = {
        # P5: showcase (assess.request.json, 5000 kWh/god, bez popusta), seed P1, procjena 4.12.2026.
        'showcase_seed': calculate(seed, dec4, 3.9, kwh_year, kwh_month, 5000.0),
        'showcase_seed_assessed_nov': calculate(seed, nov1, 3.9, kwh_year, kwh_month, 5000.0),
        'showcase_awaiting': calculate(seed.with_values({k: None for k in [*PRICE_KEYS, 'vat_rate']}), dec4,
                                       3.9, kwh_year, kwh_month, 5000.0),
        'seed_consumption_3000_kwh': calculate(seed, dec4, 3.9, kwh_year, kwh_month, 3000.0),
        'out_of_scope_kwh': calculate(fixture, dec4, 50.01, kwh_year, kwh_month, 5000.0),
        # EconomicsFixture::TARIFFS
        'tariffs_default': calculate(fixture, dec4, 3.9, kwh_year, kwh_month, 5000.0),
        'tariffs_consumption_3000': calculate(fixture, dec4, 3.9, kwh_year, kwh_month, 3000.0),
        'tariffs_consumption_0': calculate(fixture, dec4, 3.9, kwh_year, kwh_month, 0.0),
        'tariffs_small_system': calculate(fixture, dec4, 0.8, 998.6, scale(0.2), 5000.0),
        'tariffs_consumption_monthly': calculate(fixture, dec4, 3.9, kwh_year, kwh_month, 4800.0,
                                                 consumption_month=[600.0] * 6 + [200.0] * 6),
        'tariffs_discount_5000': calculate(fixture.with_values(DISCOUNT), dec4, 3.9, kwh_year, kwh_month, 5000.0, True),
        'tariffs_discount_9000': calculate(fixture.with_values(DISCOUNT), dec4, 3.9, kwh_year, kwh_month, 9000.0, True),
        'tariffs_net_billing_20kwp': calculate(fixture, dec4, 20.0, 24965.0, scale(5), 10000.0),
        'tariffs_zero_production': calculate(fixture, dec4, 3.9, 0.0, [0.0] * 12, 5000.0),
        'sunday_only_vt': calculate(
            fixture.with_values({**dict.fromkeys(PRICE_KEYS, 0.0), 'vat_rate': 0.0, 'energy_price_vt': 0.10,
                                 'consumption_nt_share': 0.142857}), dec4, 5.0, 8400.0, [700.0] * 12, 8400.0),
        'sunday_only_nt': calculate(
            fixture.with_values({**dict.fromkeys(PRICE_KEYS, 0.0), 'vat_rate': 0.0, 'energy_price_nt': 0.07,
                                 'consumption_nt_share': 0.142857}), dec4, 5.0, 8400.0, [700.0] * 12, 8400.0),
        'validity_dec': calculate(fixture.with_values({'energy_price_vt': 0.20}, '2027-01-01', replace=False),
                                  dec4, 3.9, kwh_year, kwh_month, 5000.0),
        'validity_nov': calculate(fixture.with_values({'energy_price_vt': 0.20}, '2027-01-01', replace=False),
                                  nov1, 3.9, kwh_year, kwh_month, 5000.0),
        'tariffs_price_override_1200': calculate(fixture, dec4, 3.9, kwh_year, kwh_month, 5000.0, price_override=1200.0),
    }
    converter = {
        f'tariffs_{bill_eur:g}eur_{kw:g}kw': to_annual_kwh(fixture, dec4, bill_eur, kw)
        for bill_eur, kw in [(50.0, 11.0), (50.0, 8.0), (20.0, 11.0), (1.0, 11.0), (50.0, 40.0)]
    }
    converter['seed_50eur_11kw'] = to_annual_kwh(seed, dec4, 50.0, 11.0)
    out = {
        'co2_kg_year_showcase': php_round(kwh_year * SEED['emission_factor_ifi'][0][1]),
        'investment_showcase': php_round(3.9 * 1300.0, 2),
        'kwh_month_sum': sum(kwh_month),
        'cases': cases,
        'converter_kwh_year': converter,
        'near_ties': NEAR_TIES,
    }
    json.dump(out, sys.stdout, indent=1, ensure_ascii=False)
    print()


if __name__ == '__main__':
    main()

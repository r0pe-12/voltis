import { describe, expect, it } from 'vite-plus/test';
import type { AssessResponse } from '@/types/contracts';
import {
    SHOWCASE_RULES,
    showcaseAssessment,
    showcaseTarget,
} from '../test-support/showcase';
import {
    buildStatTiles,
    describeRoof,
    heroSummary,
    monthlyBars,
    packAction,
    regimeChips,
    ruleStatus,
    rulesForDisplay,
} from './result-view';

const a = showcaseAssessment();

describe('result view', () => {
    it('builds the five tiles of the showcase roof', () => {
        expect(buildStatTiles(a)).toEqual([
            {
                key: 'production',
                label: 'Godišnja proizvodnja',
                value: 4994,
                decimals: 0,
                unit: 'kWh',
                caption: '1.280 kWh po kWp panela',
                src: a.production.kwh_year.src,
                pending: false,
            },
            {
                key: 'investment',
                label: 'Investicija',
                value: 5070,
                decimals: 0,
                unit: '€',
                caption: 'oko 1.300 €/kWp',
                src: a.economics!.investment.src,
                pending: false,
            },
            {
                key: 'savings',
                label: 'Godišnja ušteda',
                value: 508.23,
                decimals: 0,
                unit: '€',
                caption: 'sa PDV-om',
                src: a.economics!.savings_year.src,
                pending: false,
            },
            {
                key: 'payback',
                label: 'Rok povrata',
                value: 10,
                decimals: 1,
                unit: 'god.',
                caption: 'investicija ÷ ušteda',
                src: a.economics!.payback_years.src,
                pending: false,
            },
            {
                key: 'co2',
                label: 'Ušteda CO₂',
                value: 3691,
                decimals: 0,
                unit: 'kg/god.',
                caption: 'faktor 0,739 kg po kWh',
                src: a.economics!.co2_kg_year.src,
                pending: false,
            },
        ]);
        expect(a.economics!.co2_kg_year.src).toBe('param:emission_factor_ifi');
        // The state "tariffs await confirmation" is set by the test (P5).
        const waiting = showcaseAssessment({
            economics: {
                savings_year: { value: null },
                payback_years: { value: null },
            },
        });
        expect(buildStatTiles(waiting).slice(2, 4)).toEqual([
            {
                key: 'savings',
                label: 'Godišnja ušteda',
                value: null,
                decimals: 0,
                unit: '€',
                caption: 'čeka potvrdu tarife',
                src: a.economics!.savings_year.src,
                pending: true,
            },
            {
                key: 'payback',
                label: 'Rok povrata',
                value: null,
                decimals: 1,
                unit: 'god.',
                caption: 'zavisi od uštede',
                src: a.economics!.payback_years.src,
                pending: true,
            },
        ]);
    });

    it('says the economics do not apply outside Montenegro', () => {
        const abroad: AssessResponse = {
            ...showcaseAssessment({
                roof: { in_montenegro: false },
                recommendation: {
                    regime: 'out_of_scope',
                    pack_eligible: false,
                },
            }),
            economics: null,
        };
        const tiles = buildStatTiles(abroad);
        expect(tiles.filter((t) => t.key !== 'production')).toEqual(
            (['investment', 'savings', 'payback', 'co2'] as const).map((key) =>
                expect.objectContaining({
                    key,
                    value: null,
                    src: null,
                    pending: false,
                    caption: 'ne važi van Crne Gore',
                }),
            ),
        );
        expect(tiles[0]).toMatchObject({ key: 'production', value: 4994 });
    });

    it('shows the design rules collapsed and all twelve expanded', () => {
        expect(rulesForDisplay(SHOWCASE_RULES, false).map((r) => r.id)).toEqual(
            ['R1', 'R2', 'R3', 'R4', 'R10'],
        );
        expect(rulesForDisplay(SHOWCASE_RULES, true)).toHaveLength(12);
        const refused = SHOWCASE_RULES.map((r) =>
            r.id === 'R9'
                ? { ...r, fired: false }
                : r.id === 'R10'
                  ? { ...r, fired: false }
                  : r,
        );
        expect(rulesForDisplay(refused, false).map((r) => r.id)).toContain(
            'R9',
        );
        expect(
            [true, false, null].map((fired) =>
                ruleStatus({ ...SHOWCASE_RULES[0], fired }),
            ),
        ).toEqual(['fired', 'not_fired', 'pending']);
    });

    it('writes the hero text like the design', () => {
        expect(heroSummary(a)).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW). Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.',
        );
        const bill = showcaseAssessment({
            inputs: {
                consumption: {
                    kind: 'bill_monthly_eur',
                    value: 50,
                    values: null,
                },
            },
        });
        expect(heroSummary(bill)).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš i manji je od tvoje priključne snage (11 kW). Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.',
        );
        const limited = showcaseAssessment({
            recommendation: {
                rules: SHOWCASE_RULES.map((r) =>
                    r.id === 'R3' ? { ...r, fired: true } : r,
                ),
            },
        });
        expect(heroSummary(limited)).toMatch(
            /^Snaga je ograničena tvojom priključnom snagom \(11 kW\)\. /,
        );
        const billing = showcaseAssessment({
            recommendation: {
                regime: 'net_billing',
                rules: SHOWCASE_RULES.map((r) =>
                    r.id === 'R5'
                        ? {
                              ...r,
                              fired: true,
                              explanation:
                                  'Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a.',
                          }
                        : r,
                ),
            },
        });
        expect(heroSummary(billing)).toMatch(
            /Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a\.$/,
        );
    });

    it('maps regime chips, months and the pack action', () => {
        expect(regimeChips('net_metering')).toEqual([
            'neto mjerenje',
            'pojednostavljeni postupak',
        ]);
        expect(regimeChips('out_of_scope')).toEqual(['van obima Voltisa']);
        expect(monthlyBars(a.production.kwh_month.value)[6]).toEqual({
            month: 'jul',
            short: 'j',
            kwh: 620,
        });
        expect(packAction(a)).toBe('offer');
        expect(
            packAction(
                showcaseAssessment({
                    roof: { in_montenegro: false },
                    recommendation: { pack_eligible: false },
                }),
            ),
        ).toBe('none');
        const shared = showcaseAssessment({
            recommendation: {
                pack_eligible: false,
                rules: SHOWCASE_RULES.map((r) =>
                    r.id === 'R12' ? { ...r, fired: true } : r,
                ),
            },
        });
        expect(packAction(shared)).toBe('shared');
    });

    it('describes the roof with parcel when the target matches', () => {
        expect(describeRoof(a, showcaseTarget())).toBe(
            'Parcela 2090/144, K.O. Podgorica III · dvovodni krov, nagib 30°, gleda na jugozapad',
        );
        expect(describeRoof(a, null)).toBe(
            'Dvovodni krov, nagib 30°, gleda na jugozapad',
        );
    });
});

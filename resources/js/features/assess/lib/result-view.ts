/**
 * What the Procjena screen shows of an assessment, prepared from the
 * response alone: the hero text, the five tiles, the months of the chart,
 * the rules in view and what to offer next. No number is computed here
 * that the API did not give, apart from the two captions the design asks
 * for (price per kWp and the CO₂ factor), which divide two API values.
 */

import { formatNumber } from '@/lib/format';
import type { AssessResponse } from '@/types/contracts';
import { copy } from '../copy';
import { formatCompact } from './numbers';
import { aspectLabel } from './orientation';
import type { RoofTarget } from './roof-target';

export type RuleRow = AssessResponse['recommendation']['rules'][number];

export type RuleStatus = 'fired' | 'not_fired' | 'pending';

export type Regime = AssessResponse['recommendation']['regime'];

export type StatTile = {
    key: 'production' | 'investment' | 'savings' | 'payback' | 'co2';
    label: string;
    value: number | null;
    decimals: number;
    unit: string;
    caption: string;
    src: string | null;
    pending: boolean;
};

export type MonthlyBar = { month: string; short: string; kwh: number };

export type PackAction = 'offer' | 'shared' | 'none';

/** R1–R3 explain the size, so the short list always has them. */
const ALWAYS_SHOWN: readonly string[] = ['R1', 'R2', 'R3'];

/** R9 blocks the pack when false; when true, R10 says the same. */
const PACK_BLOCKER = 'R9';

const NET_BILLING_RULE = 'R5';

const ROOF_RULE = 'R2';

const CONNECTION_RULE = 'R3';

const SHARED_BUILDING_RULE = 'R12';

/** kWp and kW are shown with one decimal at most (3,9; 11). */
const POWER_DECIMALS = 1;

/** The emission factor is shown with three decimals at most (0,739). */
const FACTOR_DECIMALS = 3;

const PAYBACK_DECIMALS = 1;

export function ruleStatus(rule: RuleRow): RuleStatus {
    if (rule.fired === null) {
        return 'pending';
    }

    return rule.fired ? 'fired' : 'not_fired';
}

/**
 * Expanded: every rule. Collapsed: R1–R3, and the other rules that fired
 * or wait for a parameter, except R9, which is shown only when it is false
 * (it then blocks the pack). The order is the order of the response.
 */
export function rulesForDisplay(
    rules: RuleRow[],
    expanded: boolean,
): RuleRow[] {
    if (expanded) {
        return rules;
    }

    return rules.filter((rule) => {
        if (ALWAYS_SHOWN.includes(rule.id)) {
            return true;
        }

        if (rule.id === PACK_BLOCKER) {
            return rule.fired === false;
        }

        return rule.fired !== false;
    });
}

export function regimeChips(regime: Regime): string[] {
    return [...copy.result.hero.chips[regime]];
}

function ruleById(result: AssessResponse, id: string): RuleRow | undefined {
    return result.recommendation.rules.find((rule) => rule.id === id);
}

/** Why the system has this size. */
function sizeSentence(result: AssessResponse): string {
    const { heroText } = copy.result;
    const { inputs } = result;
    const connectionKw = formatCompact(inputs.connection_kw, POWER_DECIMALS);
    const connectionRule = ruleById(result, CONNECTION_RULE);

    if (inputs.overrides.kwp !== null) {
        return heroText.chosen;
    }

    if (ruleById(result, ROOF_RULE)?.fired === true) {
        return heroText.roofLimited;
    }

    if (connectionRule?.fired === true) {
        return heroText.connectionLimited(connectionKw);
    }

    const consumptionKwh =
        inputs.consumption.kind === 'kwh_year' &&
        inputs.consumption.value !== null
            ? formatNumber(inputs.consumption.value, 0)
            : null;

    return heroText.unlimited(
        consumptionKwh,
        connectionRule?.fired === false ? connectionKw : null,
    );
}

/** What the regime means for the user. */
function regimeSentence(result: AssessResponse): string | null {
    const { heroText } = copy.result;
    const { regime, warnings } = result.recommendation;

    if (regime === 'net_metering') {
        return heroText.netMetering;
    }

    if (regime === 'net_billing') {
        return ruleById(result, NET_BILLING_RULE)?.explanation ?? null;
    }

    return warnings.at(0) ?? heroText.outOfScope;
}

/**
 * The text next to the recommended power: why it has this size, then what
 * the regime means, with the user's own numbers from `result.inputs`.
 */
export function heroSummary(result: AssessResponse): string {
    const regime = regimeSentence(result);
    const size = sizeSentence(result);

    return regime === null ? size : `${size} ${regime}`;
}

/** `a ÷ b` when both are known and the quotient is a number. */
function ratio(a: number | null, b: number | null): number | null {
    if (a === null || b === null || b === 0) {
        return null;
    }

    const quotient = a / b;

    return Number.isFinite(quotient) ? quotient : null;
}

/**
 * The five tiles of the result in the order of the design. A missing value
 * is `pending` (marked „nepotvrđeno"). Outside Montenegro the four economic
 * tiles do not apply: no value, no source and not pending.
 */
export function buildStatTiles(result: AssessResponse): StatTile[] {
    const { tiles } = copy.result;
    const { production, economics } = result;
    const productionTile: StatTile = {
        key: 'production',
        label: tiles.production.label,
        value: production.kwh_year.value,
        decimals: 0,
        unit: tiles.production.unit,
        caption: tiles.production.caption(
            formatNumber(production.specific_yield.value, 0),
        ),
        src: production.kwh_year.src,
        pending: false,
    };

    const economicTiles = [
        {
            key: 'investment',
            label: tiles.investment.label,
            decimals: 0,
            unit: tiles.investment.unit,
        },
        {
            key: 'savings',
            label: tiles.savings.label,
            decimals: 0,
            unit: tiles.savings.unit,
        },
        {
            key: 'payback',
            label: tiles.payback.label,
            decimals: PAYBACK_DECIMALS,
            unit: tiles.payback.unit,
        },
        {
            key: 'co2',
            label: tiles.co2.label,
            decimals: 0,
            unit: tiles.co2.unit,
        },
    ] as const;

    if (economics === null) {
        return [
            productionTile,
            ...economicTiles.map((tile) => ({
                ...tile,
                value: null,
                caption: tiles.outsideMontenegro,
                src: null,
                pending: false,
            })),
        ];
    }

    const pricePerKwp = ratio(economics.investment.value, production.kwp.value);
    const emissionFactor = ratio(
        economics.co2_kg_year.value,
        production.kwh_year.value,
    );
    const captions: Record<(typeof economicTiles)[number]['key'], string> = {
        investment:
            pricePerKwp === null
                ? tiles.investment.missing
                : tiles.investment.caption(formatNumber(pricePerKwp, 0)),
        savings:
            economics.savings_year.value === null
                ? tiles.savings.missing
                : tiles.savings.caption,
        payback:
            economics.payback_years.value === null
                ? tiles.payback.missing
                : tiles.payback.caption,
        co2:
            emissionFactor === null
                ? copy.result.rules.status.pending
                : tiles.co2.caption(
                      formatCompact(emissionFactor, FACTOR_DECIMALS),
                  ),
    };
    const values = {
        investment: economics.investment,
        savings: economics.savings_year,
        payback: economics.payback_years,
        co2: economics.co2_kg_year,
    };

    return [
        productionTile,
        ...economicTiles.map((tile) => ({
            ...tile,
            value: values[tile.key].value,
            caption: captions[tile.key],
            src: values[tile.key].src,
            pending: values[tile.key].value === null,
        })),
    ];
}

/** The 12 bars of the chart, January first. */
export function monthlyBars(kwhMonth: number[]): MonthlyBar[] {
    return kwhMonth.map((kwh, index) => ({
        month: copy.months[index]?.label ?? '',
        short: copy.months[index]?.short ?? '',
        kwh,
    }));
}

/**
 * `offer` the documents for a pack-eligible roof in Montenegro; explain a
 * building with many flats (R12) as `shared`; otherwise offer nothing.
 */
export function packAction(result: AssessResponse): PackAction {
    if (result.recommendation.pack_eligible && result.roof.in_montenegro) {
        return 'offer';
    }

    return ruleById(result, SHARED_BUILDING_RULE)?.fired === true
        ? 'shared'
        : 'none';
}

/**
 * `Parcela 2090/144, K.O. Podgorica III · dvovodni krov, nagib 30°, gleda
 * na jugozapad`; without a parcel the line starts with a capital letter.
 */
export function describeRoof(
    result: AssessResponse,
    target: RoofTarget | null,
): string {
    const { header } = copy.result;
    const roof = header.roof(
        header.roofTypes[result.inputs.roof_type],
        formatNumber(result.roof.tilt_deg.value, 0),
        aspectLabel(result.roof.aspect_deg.value),
    );
    const parcel = target?.parcel ?? null;

    if (parcel === null) {
        return roof.charAt(0).toLocaleUpperCase('sr-Latn-ME') + roof.slice(1);
    }

    return header.parcel(parcel.parcelNo, parcel.cadastralMunicipality) + roof;
}

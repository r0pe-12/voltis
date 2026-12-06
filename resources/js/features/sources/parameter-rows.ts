import { formatNumber } from '@/lib/format';
import type { ParametersResponse } from '@/types/contracts';

export type ParameterItem = ParametersResponse['parameters'][number];

/**
 * One line of the parameters table on /izvori. `value` is the formatted
 * text, or null when any of its parameters has no value („—"); `date` is the
 * ISO date of the source, formatted by the component.
 */
export type ParameterRow = {
    id: string;
    label: string;
    keys: string[];
    value: string | null;
    sourceLabel: string;
    sourceUrl: string | null;
    date: string | null;
    needsSource: boolean;
};

/**
 * How one row of the table is built from its parameters: each value is
 * multiplied by `scale`, formatted and followed by `itemSuffix`; the values
 * are joined with `join` between `prefix` and `suffix`.
 */
type RowSpec = {
    id: string;
    label: string;
    keys: string[];
    scale?: number;
    join?: string;
    prefix?: string;
    itemSuffix?: string;
    suffix?: string;
};

const PERCENT = { scale: 100, itemSuffix: ' %' } as const;

const TEAM_RULE_LABEL = 'naše pravilo';

const SOURCE_LABEL_SEPARATOR = ' · ';

/**
 * Every parameter of the seed under a Montenegrin name, in the order of the
 * design; pairs and groups share one row. A key that is not here (added
 * after this table) still gets a fallback row, so no parameter is hidden.
 */
const ROW_SPECS: RowSpec[] = [
    {
        id: 'system_loss',
        label: 'Gubici sistema',
        keys: ['system_loss'],
        ...PERCENT,
    },
    { id: 'albedo', label: 'Albedo tla', keys: ['albedo'] },
    {
        id: 'calibration_k',
        label: 'Granice faktora k',
        keys: ['calibration_k_min', 'calibration_k_max'],
        join: '–',
    },
    {
        id: 'calibration_window',
        label: 'Prozor kalibracije',
        keys: ['calibration_min_days', 'calibration_max_days'],
        join: '–',
        suffix: ' dana',
    },
    {
        id: 'price_per_kwp',
        label: 'Cijena sistema po kWp',
        keys: ['price_per_kwp'],
        prefix: 'oko ',
        suffix: ' €',
    },
    {
        id: 'emission_factor',
        label: 'Emisioni faktor',
        keys: ['emission_factor_ifi'],
        suffix: ' kg/kWh',
    },
    {
        id: 'usable_factor',
        label: 'Iskoristiv dio krova',
        keys: ['usable_factor'],
        ...PERCENT,
    },
    {
        id: 'panel_wp_per_m2',
        label: 'Snaga panela po m²',
        keys: ['panel_wp_per_m2'],
        suffix: ' Wp/m²',
    },
    {
        id: 'energy_price',
        label: 'Tarife VT/NT za 2026.',
        keys: ['energy_price_vt', 'energy_price_nt'],
        join: ' / ',
        suffix: ' €/kWh',
    },
    {
        id: 'consumption_nt_share',
        label: 'Udio potrošnje po nižoj tarifi',
        keys: ['consumption_nt_share'],
        ...PERCENT,
    },
    {
        id: 'discount',
        label: 'Popusti na struju',
        keys: ['discount_rate_a', 'discount_rate_b'],
        ...PERCENT,
        join: ' i ',
    },
    {
        id: 'discount_max_kwh_period',
        label: 'Popusti važe do potrošnje',
        keys: ['discount_max_kwh_period'],
        suffix: ' kWh mjesečno',
    },
    {
        id: 'network_fee',
        label: 'Mrežarina VT/NT',
        keys: ['network_fee_vt', 'network_fee_nt'],
        join: ' / ',
        suffix: ' €/kWh',
    },
    {
        id: 'network_losses_fee',
        label: 'Naknada za gubitke u mreži VT/NT',
        keys: ['network_losses_fee_vt', 'network_losses_fee_nt'],
        join: ' / ',
        suffix: ' €/kWh',
    },
    {
        id: 'oie_fee',
        label: 'Naknada za obnovljive izvore',
        keys: ['oie_fee'],
        suffix: ' €/kWh',
    },
    {
        id: 'oie_free_kwh_month',
        label: 'Potrošnja bez naknade za obnovljive izvore',
        keys: ['oie_free_kwh_month'],
        suffix: ' kWh mjesečno',
    },
    {
        id: 'fixed_fee_monthly',
        label: 'Fiksna naknada (do 8 / 16 / 34,5 kW)',
        keys: [
            'fixed_fee_monthly_le_8kw',
            'fixed_fee_monthly_le_16kw',
            'fixed_fee_monthly_le_34_5kw',
        ],
        join: ' / ',
        suffix: ' € mjesečno',
    },
    {
        id: 'vat_rate',
        label: 'PDV na struju',
        keys: ['vat_rate'],
        ...PERCENT,
    },
    {
        id: 'nt_share_sunday',
        label: 'Nedjelja po nižoj tarifi (udio proizvodnje)',
        keys: ['nt_share_sunday'],
        ...PERCENT,
    },
    {
        id: 'net_billing_discount',
        label: 'Umanjenje viška kod neto obračuna',
        keys: ['net_billing_discount'],
        ...PERCENT,
    },
    {
        id: 'simplified_max_kw',
        label: 'Granica pojednostavljenog priključenja i neto mjerenja',
        keys: ['simplified_max_kw'],
        suffix: ' kW',
    },
    {
        id: 'prosumer_max_kw',
        label: 'Gornja granica neto obračuna',
        keys: ['prosumer_max_kw'],
        suffix: ' kW',
    },
    {
        id: 'cedis_decision_days',
        label: 'Rok za odluku CEDIS-a',
        keys: ['cedis_decision_days'],
        suffix: ' dana',
    },
    {
        id: 'gamma_pdc',
        label: 'Pad snage panela po stepenu',
        keys: ['gamma_pdc'],
        scale: 100,
        itemSuffix: ' %/°C',
    },
    {
        id: 'faiman_u0',
        label: 'Hlađenje panela, U₀ (Faiman)',
        keys: ['faiman_u0'],
        suffix: ' W/m²K',
    },
    {
        id: 'faiman_u1',
        label: 'Hlađenje panela vjetrom, U₁ (Faiman)',
        keys: ['faiman_u1'],
        suffix: ' W·s/m³K',
    },
    {
        id: 'floor_height',
        label: 'Visina sprata',
        keys: ['floor_height'],
        suffix: ' m',
    },
    {
        id: 'assumed_building_height',
        label: 'Pretpostavljena visina zgrade',
        keys: ['assumed_building_height'],
        suffix: ' m',
    },
    {
        id: 'default_tilt_sloped',
        label: 'Podrazumijevani nagib kosog krova',
        keys: ['default_tilt_sloped'],
        suffix: '°',
    },
    {
        id: 'neighbor_radius',
        label: 'Poluprečnik za susjedne zgrade',
        keys: ['neighbor_radius'],
        suffix: ' m',
    },
    {
        id: 'orientation_yield_optimum',
        label: 'Prinos po kWp, optimalan nagib i strana',
        keys: ['orientation_yield_optimum'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_south_30',
        label: 'Prinos po kWp, jug, nagib 30°',
        keys: ['orientation_yield_south_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_southeast_30',
        label: 'Prinos po kWp, jugoistok, nagib 30°',
        keys: ['orientation_yield_southeast_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_southwest_30',
        label: 'Prinos po kWp, jugozapad, nagib 30°',
        keys: ['orientation_yield_southwest_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_east_30',
        label: 'Prinos po kWp, istok, nagib 30°',
        keys: ['orientation_yield_east_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_west_30',
        label: 'Prinos po kWp, zapad, nagib 30°',
        keys: ['orientation_yield_west_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_north_30',
        label: 'Prinos po kWp, sjever, nagib 30°',
        keys: ['orientation_yield_north_30'],
        suffix: ' kWh/kWp',
    },
    {
        id: 'orientation_yield_flat_0',
        label: 'Prinos po kWp, ravan krov',
        keys: ['orientation_yield_flat_0'],
        suffix: ' kWh/kWp',
    },
];

/** Units that need no text after the number in a fallback row. */
const UNITS_WITHOUT_TEXT = new Set(['fraction']);

/**
 * `value` rounded half away from zero to `decimals` places. The scaled
 * value is cut to 15 significant digits first, so binary noise such as
 * `95.64999999999999` (0.009565 × 10 000) rounds as the decimal it stands for.
 */
function roundTo(value: number, decimals: number): number {
    const factor = 10 ** decimals;
    const scaled = Number((Math.abs(value) * factor).toPrecision(15));

    return (Math.sign(value) * Math.round(scaled)) / factor;
}

/**
 * A parameter value with as few decimals as it needs, up to `maxDecimals`:
 * `14.000000000000002` → `14`, `0.739` → `0,739`, `(14.2857, 2)` → `14,29`.
 */
export function formatParameterNumber(value: number, maxDecimals = 4): string {
    const rounded = roundTo(value, maxDecimals);
    let decimals = 0;

    while (decimals < maxDecimals && roundTo(value, decimals) !== rounded) {
        decimals++;
    }

    return formatNumber(roundTo(value, decimals), decimals);
}

function isWebUrl(url: string | null): url is string {
    return url !== null && /^https?:\/\//.test(url);
}

/** The source names of the items, each once; a team rule („SPEC §…") reads „naše pravilo". */
function sourceLabelOf(items: ParameterItem[]): string {
    const labels = items.map((item) =>
        item.source.label.startsWith('SPEC')
            ? TEAM_RULE_LABEL
            : item.source.label,
    );

    return [...new Set(labels)].join(SOURCE_LABEL_SEPARATOR);
}

function rowOf(
    id: string,
    label: string,
    items: ParameterItem[],
    value: string | null,
): ParameterRow {
    const first = items[0];

    return {
        id,
        label,
        keys: items.map((item) => item.key),
        value,
        sourceLabel: sourceLabelOf(items),
        sourceUrl: isWebUrl(first.source.url) ? first.source.url : null,
        date: first.source.date,
        needsSource: items.some((item) => item.source.needs_source),
    };
}

function specValue(spec: RowSpec, items: ParameterItem[]): string | null {
    const scale = spec.scale ?? 1;
    const maxDecimals = scale === 100 ? 2 : 4;
    const parts: string[] = [];

    for (const item of items) {
        if (item.value === null) {
            return null;
        }

        parts.push(
            formatParameterNumber(item.value * scale, maxDecimals) +
                (spec.itemSuffix ?? ''),
        );
    }

    return (
        (spec.prefix ?? '') +
        parts.join(spec.join ?? ' / ') +
        (spec.suffix ?? '')
    );
}

function fallbackValue(item: ParameterItem): string | null {
    if (item.value === null) {
        return null;
    }

    const number = formatParameterNumber(item.value);

    return item.unit === null || UNITS_WITHOUT_TEXT.has(item.unit)
        ? number
        : `${number} ${item.unit}`;
}

/**
 * The parameters as table rows: the rows of `ROW_SPECS` in design order,
 * each only when all of its keys are present, then a fallback row (the key
 * as its name) for every other key, sorted by key.
 */
export function buildParameterRows(items: ParameterItem[]): ParameterRow[] {
    const itemsByKey = new Map<string, ParameterItem>();

    for (const item of items) {
        if (!itemsByKey.has(item.key)) {
            itemsByKey.set(item.key, item);
        }
    }

    const rows: ParameterRow[] = [];
    const usedKeys = new Set<string>();

    for (const spec of ROW_SPECS) {
        const specItems = spec.keys
            .map((key) => itemsByKey.get(key))
            .filter((item): item is ParameterItem => item !== undefined);

        if (specItems.length !== spec.keys.length) {
            continue;
        }

        rows.push(
            rowOf(spec.id, spec.label, specItems, specValue(spec, specItems)),
        );
        spec.keys.forEach((key) => usedKeys.add(key));
    }

    const fallbackItems = [...itemsByKey.values()]
        .filter((item) => !usedKeys.has(item.key))
        .sort((left, right) =>
            left.key < right.key ? -1 : left.key > right.key ? 1 : 0,
        );

    for (const item of fallbackItems) {
        rows.push(rowOf(item.key, item.key, [item], fallbackValue(item)));
    }

    return rows;
}

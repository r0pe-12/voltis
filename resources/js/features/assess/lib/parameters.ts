/**
 * The parameters of `GET /api/parameters`: their values and their sources
 * (`param:<key>`), and whether the bill converter of the server can turn a
 * monthly bill into kWh yet.
 */

import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { parameters as parametersRoute } from '@/routes/api';
import type { ParametersResponse, SourceInfo } from '@/types/contracts';

export type ParameterIndex = {
    sources: Record<string, SourceInfo>;
    values: Record<string, number | null>;
};

export type ParametersStatus = 'loading' | 'ready' | 'failed';

export type ParametersState = {
    index: ParameterIndex;
    status: ParametersStatus;
};

/**
 * The keys the server's `ConsumptionConverter` reads for a monthly bill in €:
 * the prices of the tariff snapshot, `oie_free_kwh_month`, `vat_rate` and
 * `consumption_nt_share`.
 */
export const TARIFF_KEYS = [
    'energy_price_vt',
    'energy_price_nt',
    'network_fee_vt',
    'network_fee_nt',
    'network_losses_fee_vt',
    'network_losses_fee_nt',
    'oie_fee',
    'oie_free_kwh_month',
    'vat_rate',
    'consumption_nt_share',
] as const;

/**
 * The fixed monthly fee of a connection tier; the upper limit in kW is in
 * the name, `34_5` meaning 34,5 (the pattern of the server's converter).
 */
const FIXED_FEE_TIER = /^fixed_fee_monthly_le_(\d+)(?:_(\d+))?kw$/;

type FixedFeeTier = { limitKw: number; hasValue: boolean };

let request: Promise<ParametersState> | null = null;

let settled: ParametersState | null = null;

function emptyIndex(): ParameterIndex {
    return { sources: {}, values: {} };
}

export function indexParameters(response: ParametersResponse): ParameterIndex {
    const index = emptyIndex();

    for (const item of response.parameters) {
        index.sources[`param:${item.key}`] = item.source;
        index.values[item.key] = item.value;
    }

    return index;
}

function isParametersResponse(value: unknown): value is ParametersResponse {
    return (
        typeof value === 'object' &&
        value !== null &&
        Array.isArray((value as { parameters?: unknown }).parameters)
    );
}

/** One request per page load; a failure is kept too, as an empty index. */
function loadParameters(): Promise<ParametersState> {
    if (request !== null) {
        return request;
    }

    const pending = apiGet<unknown>(parametersRoute.url())
        .then(
            (response): ParametersState =>
                isParametersResponse(response)
                    ? { index: indexParameters(response), status: 'ready' }
                    : { index: emptyIndex(), status: 'failed' },
            (): ParametersState => ({ index: emptyIndex(), status: 'failed' }),
        )
        .then((state) => {
            if (request === pending) {
                settled = state;
            }

            return state;
        });

    request = pending;

    return pending;
}

/** Forgets the loaded parameters, so the next hook fetches them again. */
export function resetParametersCache(): void {
    request = null;
    settled = null;
}

/**
 * The parameters of this page load: loading with an empty index, then ready,
 * or failed with an empty index.
 */
export function useParameters(): ParametersState {
    const [state, setState] = useState<ParametersState>(
        () => settled ?? { index: emptyIndex(), status: 'loading' },
    );

    useEffect(() => {
        let cancelled = false;

        void loadParameters().then((next) => {
            if (!cancelled) {
                setState(next);
            }
        });

        return () => {
            cancelled = true;
        };
    }, []);

    return state;
}

function hasValue(index: ParameterIndex, key: string): boolean {
    const value = index.values[key];

    return typeof value === 'number' && Number.isFinite(value);
}

function fixedFeeTiers(index: ParameterIndex): FixedFeeTier[] {
    const tiers: FixedFeeTier[] = [];

    for (const key of Object.keys(index.values)) {
        const match = FIXED_FEE_TIER.exec(key);

        if (match !== null) {
            const [, whole, fraction] = match;

            tiers.push({
                limitKw: Number(
                    fraction === undefined ? whole : `${whole}.${fraction}`,
                ),
                hasValue: hasValue(index, key),
            });
        }
    }

    return tiers;
}

/**
 * Why a monthly bill cannot be turned into kWh: `tariffs` while a value the
 * converter reads is missing, `connection` when the connection power is above
 * the largest fixed fee tier (above it the regulator prices the connection by
 * measured power, which a bill amount does not tell).
 */
export type BillBlock =
    | { kind: 'tariffs' }
    | { kind: 'connection'; maxKw: number };

/**
 * What stops a monthly bill from being turned into kWh, by the rule of the
 * server's converter, or null when nothing does. A tariff of `TARIFF_KEYS`
 * without a value blocks on the tariffs; so does the fixed fee of the
 * smallest tier at or above the connection power when it has no value.
 * Before the connection power is entered every tier must have a value, and
 * there must be at least one.
 */
export function billBlock(
    index: ParameterIndex,
    connectionKw: number | null,
): BillBlock | null {
    const pending: BillBlock = { kind: 'tariffs' };

    if (!TARIFF_KEYS.every((key) => hasValue(index, key))) {
        return pending;
    }

    const tiers = fixedFeeTiers(index);

    if (tiers.length === 0) {
        return pending;
    }

    if (connectionKw === null) {
        return tiers.some((tier) => !tier.hasValue) ? pending : null;
    }

    const covering = tiers
        .filter((tier) => tier.limitKw >= connectionKw)
        .sort((a, b) => a.limitKw - b.limitKw);

    if (covering.length === 0) {
        return {
            kind: 'connection',
            maxKw: Math.max(...tiers.map((tier) => tier.limitKw)),
        };
    }

    return covering[0].hasValue ? null : pending;
}

/** Whether a monthly bill cannot be turned into kWh, for any reason. */
export function tariffsPending(
    index: ParameterIndex,
    connectionKw: number | null,
): boolean {
    return billBlock(index, connectionKw) !== null;
}

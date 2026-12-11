import type { PackResponse } from '@/types/contracts';
import { copy } from '../copy';
import { formatKw } from './format';

export type PackCheck = { label: string; ok: boolean };

function maxKwText(simplifiedMaxKw: number | null): string | null {
    return simplifiedMaxKw === null ? null : formatKw(simplifiedMaxKw);
}

function installedText(pack: PackResponse): string {
    return pack.installed_kw.value === null
        ? ''
        : formatKw(pack.installed_kw.value);
}

/** The four conditions of the simplified procedure, in the order of the design. */
export function packChecks(
    pack: PackResponse,
    simplifiedMaxKw: number | null,
): PackCheck[] {
    const installedKw = pack.installed_kw.value;

    return [
        { label: copy.conditions.inMontenegro, ok: pack.in_montenegro },
        {
            label: copy.conditions.simplified(
                installedText(pack),
                maxKwText(simplifiedMaxKw),
            ),
            ok: pack.regime === 'net_metering',
        },
        {
            label: copy.conditions.withinConnection(
                formatKw(pack.connection_kw.value),
            ),
            ok: installedKw !== null && installedKw <= pack.connection_kw.value,
        },
        {
            label: copy.conditions.notApartment,
            ok: pack.building_type !== 'apartment_building',
        },
    ];
}

/** Why there is no pack; `null` exactly when the pack is eligible. */
export function packBlockReason(
    pack: PackResponse,
    simplifiedMaxKw: number | null,
): string | null {
    if (pack.eligible) {
        return null;
    }

    const installedKw = pack.installed_kw.value;

    if (installedKw === null) {
        return copy.blocked.noPower;
    }

    if (!pack.in_montenegro) {
        return copy.blocked.outside;
    }

    if (pack.building_type === 'apartment_building') {
        return copy.blocked.apartment;
    }

    if (installedKw > pack.connection_kw.value) {
        return copy.blocked.overConnection(
            formatKw(installedKw),
            formatKw(pack.connection_kw.value),
        );
    }

    if (pack.regime !== 'net_metering') {
        return copy.blocked.overSimplified(
            formatKw(installedKw),
            maxKwText(simplifiedMaxKw),
        );
    }

    return copy.blocked.generic;
}

export function monophaseWarning(pack: PackResponse): string | null {
    return pack.phases === 1 ? copy.conditions.monophase : null;
}

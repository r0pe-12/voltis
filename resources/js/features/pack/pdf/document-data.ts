import { formatNumber } from '@/lib/format';
import type { PackResponse } from '@/types/contracts';
import type { Address, PackFormState } from '../lib/form';
import { formatKw, formatPlaceName } from '../lib/format';
import type { PackProgress } from '../lib/steps';

/**
 * Everything the five PDFs print, numbers already formatted. An unknown value
 * is `''` and becomes a blank line, never `null` or `0`.
 */
export type PackDocumentData = {
    /** `YYYY-MM-DD` */
    today: string;
    installedKw: string;
    kwhYear: string;
    /** 12 values, January first. */
    kwhMonth: string[];
    location: string;
    decisionDays: number | null;
    progress: PackProgress;
    form: PackFormState;
};

const MONTH_COUNT = 12;

export function toDocumentData(
    pack: PackResponse,
    form: PackFormState,
    progress: PackProgress,
    today: string,
): PackDocumentData {
    const installedKw = pack.installed_kw.value;
    const kwhYear = pack.kwh_year.value;
    const months = pack.kwh_month.value;
    const monthsKnown =
        kwhYear !== null &&
        Array.isArray(months) &&
        months.length === MONTH_COUNT &&
        months.every((value) => Number.isFinite(value));

    return {
        today,
        installedKw: installedKw === null ? '' : formatKw(installedKw),
        kwhYear: kwhYear === null ? '' : formatNumber(kwhYear),
        kwhMonth: monthsKnown
            ? months.map((value) => formatNumber(value))
            : Array.from({ length: MONTH_COUNT }, () => ''),
        location: formatPlaceName(pack.location.value ?? ''),
        decisionDays: pack.cedis_decision_days.value,
        progress,
        form,
    };
}

function joinWords(parts: string[]): string {
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** `last_first`: Đurović Šćepan Čedo; `first_last`: Čedo Šćepan Đurović. */
export function fullName(
    personal: PackFormState['personal'],
    order: 'last_first' | 'first_last',
): string {
    const { lastName, fatherName, firstName } = personal;

    return joinWords(
        order === 'last_first'
            ? [lastName, fatherName, firstName]
            : [firstName, fatherName, lastName],
    );
}

/** `Ulica Slobode 12, 81000 Podgorica`; empty parts and their commas drop out. */
export function addressLine(address: Address): string {
    return [
        joinWords([address.street, address.houseNo]),
        joinWords([address.postalCode, address.place]),
    ]
        .filter((part) => part !== '')
        .join(', ');
}

/** The object address with `(parcela …, K.O. …)` when they are known. */
export function objectAddressLine(data: PackDocumentData): string {
    const parcelNo = data.form.technical.parcelNo.trim();
    const cadastral = data.form.technical.cadastralMunicipality.trim();
    const parcel = [
        parcelNo === '' ? '' : `parcela ${parcelNo}`,
        cadastral === '' ? '' : `K.O. ${cadastral}`,
    ]
        .filter((part) => part !== '')
        .join(', ');

    return [
        addressLine(data.form.personal.objectAddress),
        parcel === '' ? '' : `(${parcel})`,
    ]
        .filter((part) => part !== '')
        .join(' ');
}

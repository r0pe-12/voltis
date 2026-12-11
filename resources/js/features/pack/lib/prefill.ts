import type { PackResponse } from '@/types/contracts';
import { emptyAddress } from './form';
import type { PackFormState } from './form';
import {
    formatDotDate,
    formatKw,
    formatPlaceName,
    monthYearAfter,
} from './format';

/**
 * The meter number from the chat (`context.meterNumber`): a non-empty string,
 * trimmed; `''` (skipped), a missing key or any other type is `null`.
 */
export function chatMeterNumber(
    context: Record<string, unknown>,
): string | null {
    const value = context.meterNumber;

    if (typeof value !== 'string' || value.trim() === '') {
        return null;
    }

    return value.trim();
}

/** The form as Voltis can fill it from the assessment; the rest stays empty. */
export function prefillForm(
    pack: PackResponse,
    today: string,
    meterNumber: string | null,
): PackFormState {
    const place = formatPlaceName(pack.location.value ?? '');
    const installedKw = pack.installed_kw.value;

    return {
        technical: {
            objectType:
                pack.building_type === 'house' ? 'porodična stambena kuća' : '',
            parcelNo: pack.parcel_no.value ?? '',
            cadastralMunicipality: formatPlaceName(
                pack.cadastral_municipality.value ?? '',
            ),
            plantName:
                installedKw === null
                    ? 'Fotonaponska elektrana'
                    : `Fotonaponska elektrana ${formatKw(installedKw)} kW`,
            plantPurpose:
                'proizvodnja električne energije za sopstvenu potrošnju (kupac-proizvođač)',
            generatorCount: '',
            sngKva: '',
            pngKw: '',
            ungKv: '',
            ingA: '',
            cosPhi: '',
            frequencyHz: '',
            certificate: '',
            contractorName: '',
            conditionsNo: '',
            conditionsDate: '',
            converterControl: '',
        },
        personal: {
            lastName: '',
            fatherName: '',
            firstName: '',
            jmb: '',
            phone: '',
            email: '',
            residence: emptyAddress(),
            objectAddress: { ...emptyAddress(), place },
        },
        connection: {
            meterNo: meterNumber ?? '',
            billingPointNo: '',
            plannedConnection: monthYearAfter(today, 2),
            place,
            date: formatDotDate(today),
        },
        saveDraft: true,
    };
}

/**
 * The line under the title of Detalji krova and of the calculating view:
 * what is known about the roof, nothing the user or the API did not give.
 */

import { formatNumber } from '@/lib/format';
import { copy } from '../copy';
import { aspectLabel } from './orientation';
import type { RoofTarget, RoofType } from './roof-target';

/** The area of a roof is shown with two decimals (159,93 m²). */
const AREA_DECIMALS = 2;

/**
 * `K.O. Podgorica III · krov 159,93 m² · gleda na jugozapad`; a roof
 * without parcel and area is `Nacrtani krov` or `Zgrada sa mape`, and a
 * flat roof's panels face south.
 */
export function detailsSubtitle(
    target: RoofTarget,
    roofType: RoofType | null,
): string {
    const { subtitle } = copy.details;
    const parts: string[] = [];

    if (target.parcel !== null) {
        parts.push(
            subtitle.cadastralMunicipality(target.parcel.cadastralMunicipality),
        );
    }

    if (target.areaM2 !== null) {
        parts.push(subtitle.area(formatNumber(target.areaM2, AREA_DECIMALS)));
    }

    if (parts.length === 0) {
        parts.push(
            target.source === 'drawn' ? subtitle.drawn : subtitle.building,
        );
    }

    if (roofType === 'flat') {
        parts.push(subtitle.flat);
    } else if (target.aspectDeg !== null) {
        parts.push(subtitle.facing(aspectLabel(target.aspectDeg)));
    }

    return parts.join(subtitle.separator);
}

/** `Parcela 2090/144, Podgorica`, or the subtitle of Detalji krova. */
export function calculatingSubtitle(
    target: RoofTarget,
    roofType: RoofType | null,
): string {
    return target.parcel === null
        ? detailsSubtitle(target, roofType)
        : copy.calculating.parcel(
              target.parcel.parcelNo,
              target.parcel.municipality,
          );
}

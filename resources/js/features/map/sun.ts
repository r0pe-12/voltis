import type { LightSpecification } from 'maplibre-gl';

/**
 * Sun position from NOAA's "General Solar Position Calculations" (the
 * fractional-year series): a few tenths of a degree, plenty for the light on
 * the buildings and no package needed.
 */

const RAD = Math.PI / 180;

const HOUR_MS = 3_600_000;

const DAY_MS = 24 * HOUR_MS;

/** Below this the real sun would leave the buildings dark and flat. */
const MIN_LIGHT_ELEVATION_DEG = 5;

function isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Azimuth by compass (0 = north, clockwise) and elevation above the horizon
 * without refraction, both in degrees.
 */
export function sunPosition(
    date: Date,
    lat: number,
    lng: number,
): { azimuthDeg: number; elevationDeg: number } {
    const year = date.getUTCFullYear();
    const dayStart = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
    const daysIntoYear = Math.round((dayStart - Date.UTC(year, 0, 1)) / DAY_MS);
    const hours = (date.getTime() - dayStart) / HOUR_MS;

    const fractionalYear =
        ((2 * Math.PI) / (isLeapYear(year) ? 366 : 365)) *
        (daysIntoYear + (hours - 12) / 24);

    const equationOfTimeMin =
        229.18 *
        (0.000075 +
            0.001868 * Math.cos(fractionalYear) -
            0.032077 * Math.sin(fractionalYear) -
            0.014615 * Math.cos(2 * fractionalYear) -
            0.040849 * Math.sin(2 * fractionalYear));

    const declination =
        0.006918 -
        0.399912 * Math.cos(fractionalYear) +
        0.070257 * Math.sin(fractionalYear) -
        0.006758 * Math.cos(2 * fractionalYear) +
        0.000907 * Math.sin(2 * fractionalYear) -
        0.002697 * Math.cos(3 * fractionalYear) +
        0.00148 * Math.sin(3 * fractionalYear);

    const trueSolarTimeMin = hours * 60 + equationOfTimeMin + 4 * lng;
    const hourAngle = (trueSolarTimeMin / 4 - 180) * RAD;
    const latitude = lat * RAD;

    const sinElevation =
        Math.sin(latitude) * Math.sin(declination) +
        Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);

    // Measured from south, positive to the west; +180° turns it into a compass bearing.
    const fromSouth = Math.atan2(
        Math.sin(hourAngle),
        Math.cos(hourAngle) * Math.sin(latitude) -
            Math.tan(declination) * Math.cos(latitude),
    );

    return {
        azimuthDeg: (((fromSouth / RAD + 180) % 360) + 360) % 360,
        elevationDeg: Math.asin(Math.max(-1, Math.min(1, sinElevation))) / RAD,
    };
}

/**
 * MapLibre light from the sun at `date`. At night and at dawn the sun of the
 * local solar noon of the same UTC day is used, so the map stays readable.
 */
export function mapLight(
    date: Date,
    lat: number,
    lng: number,
): LightSpecification {
    let sun = sunPosition(date, lat, lng);

    if (sun.elevationDeg < MIN_LIGHT_ELEVATION_DEG) {
        const solarNoon =
            Date.UTC(
                date.getUTCFullYear(),
                date.getUTCMonth(),
                date.getUTCDate(),
                12,
            ) -
            (lng / 15) * HOUR_MS;

        sun = sunPosition(new Date(solarNoon), lat, lng);
    }

    return {
        anchor: 'map',
        position: [1.3, sun.azimuthDeg, 90 - sun.elevationDeg],
        intensity: 0.35,
        color: '#FFFFFF',
    };
}

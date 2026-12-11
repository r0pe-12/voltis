import { describe, expect, it } from 'vite-plus/test';
import { mapLight, sunPosition } from './sun';

// Reference values: NOAA Solar Calculator and the Astronomical Almanac agree
// on these to 0.01°.
const TOLERANCE_DEG = 0.3;

function expectNear(actual: number, expected: number): void {
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(TOLERANCE_DEG);
}

describe('sunPosition', () => {
    it('finds the December midday sun over the roof', () => {
        const sun = sunPosition(
            new Date('2026-12-04T10:45:49Z'),
            42.43227,
            19.27725,
        );

        expectNear(sun.azimuthDeg, 183.26);
        expectNear(sun.elevationDeg, 25.23);
    });

    it('finds the high sun of the summer solstice', () => {
        const sun = sunPosition(
            new Date('2026-06-21T10:00:00Z'),
            42.43227,
            19.27725,
        );

        expectNear(sun.azimuthDeg, 150.46);
        expectNear(sun.elevationDeg, 68.86);
    });

    it('puts the evening sun below the horizon', () => {
        const sun = sunPosition(
            new Date('2026-12-04T18:00:00Z'),
            42.43227,
            19.27725,
        );

        expectNear(sun.elevationDeg, -30.57);
    });

    it('gives a compass azimuth: east in the morning, west in the evening', () => {
        const morning = sunPosition(
            new Date('2026-06-21T05:00:00Z'),
            42.43227,
            19.27725,
        );
        const evening = sunPosition(
            new Date('2026-06-21T16:00:00Z'),
            42.43227,
            19.27725,
        );

        expect(morning.azimuthDeg).toBeGreaterThan(45);
        expect(morning.azimuthDeg).toBeLessThan(135);
        expect(evening.azimuthDeg).toBeGreaterThan(225);
        expect(evening.azimuthDeg).toBeLessThan(315);
    });

    it('keeps the azimuth in [0, 360) through the night', () => {
        for (let hour = 0; hour < 24; hour++) {
            const { azimuthDeg, elevationDeg } = sunPosition(
                new Date(Date.UTC(2026, 11, 4, hour)),
                42.43227,
                19.27725,
            );

            expect(azimuthDeg).toBeGreaterThanOrEqual(0);
            expect(azimuthDeg).toBeLessThan(360);
            expect(Number.isFinite(elevationDeg)).toBe(true);
        }
    });
});

describe('mapLight', () => {
    it('lights the map from the current sun', () => {
        const light = mapLight(
            new Date('2026-12-04T10:45:49Z'),
            42.43226,
            19.27724,
        );
        const position = light.position as [number, number, number];

        expect(light.anchor).toBe('map');
        expect(light.intensity).toBe(0.35);
        expect(light.color).toBe('#FFFFFF');
        expect(position).toHaveLength(3);
        expect(position[0]).toBe(1.3);
        expectNear(position[1], 183.26);
        expectNear(position[2], 64.77);
    });

    it('lights a night map with the noon sun', () => {
        const light = mapLight(
            new Date('2026-12-04T18:00:00Z'),
            42.43226,
            19.27724,
        );
        const position = light.position as [number, number, number];

        expect(light.anchor).toBe('map');
        expect(position[0]).toBe(1.3);
        expectNear(position[1], 182.51);
        expectNear(position[2], 64.74);
    });

    it('uses the noon sun at dawn, while the sun is under 5°', () => {
        // 06:20 UTC, half an hour after sunrise: the sun is about 3° up.
        const dawn = new Date('2026-12-04T06:20:00Z');
        const sun = sunPosition(dawn, 42.43226, 19.27724);
        const position = mapLight(dawn, 42.43226, 19.27724).position as [
            number,
            number,
            number,
        ];

        expect(sun.elevationDeg).toBeGreaterThan(0);
        expect(sun.elevationDeg).toBeLessThan(5);
        expectNear(position[1], 182.51);
        expectNear(position[2], 64.74);
    });

    it('keeps the real sun once it is 5° up', () => {
        // 08:00 UTC: about 16° up in the south-east.
        const morning = new Date('2026-12-04T08:00:00Z');
        const sun = sunPosition(morning, 42.43226, 19.27724);
        const position = mapLight(morning, 42.43226, 19.27724).position as [
            number,
            number,
            number,
        ];

        expect(sun.elevationDeg).toBeGreaterThan(5);
        expect(position[1]).toBe(sun.azimuthDeg);
        expect(position[2]).toBe(90 - sun.elevationDeg);
    });
});

import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import {
    dragRotation,
    houseTurnAt,
    isHorizontalDrag,
    nearestSide,
    scrollTurnAt,
    sidePercentages,
} from './roof-side';

const rows = (fixture as unknown as ShowcaseResponse).orientation;

describe('roof side', () => {
    it('gives every side as a share of the south', () => {
        expect(sidePercentages(rows)).toEqual({
            south: 100,
            southeast: 95,
            east: 80,
            north: 55,
        });
        expect(
            sidePercentages(
                rows.map((r) =>
                    r.side === 'south'
                        ? { ...r, yield: { ...r.yield, value: null } }
                        : r,
                ),
            ),
        ).toEqual({ south: null, southeast: null, east: null, north: null });
    });

    it('snaps a turn to the nearest side', () => {
        expect(nearestSide(-30)).toBe('southeast');
        expect(nearestSide(-70)).toBe('east');
        expect(nearestSide(120)).toBe('north');
        expect(nearestSide(-140)).toBe('north');
        expect(nearestSide(40)).toBe('south');
    });

    it('turns only on a horizontal drag', () => {
        expect(dragRotation(0, -100)).toBe(-40);
        expect(isHorizontalDrag(10, 3)).toBe(true);
        expect(isHorizontalDrag(5, 1)).toBe(false);
        expect(isHorizontalDrag(10, 30)).toBe(false);
    });

    it('turns the house through the sides as the scroll goes on', () => {
        expect(scrollTurnAt(0)).toBe(0);
        expect(scrollTurnAt(0.15)).toBe(0);
        expect(scrollTurnAt(0.24)).toBeCloseTo(-22.5);
        expect(scrollTurnAt(0.36)).toBe(-45);
        expect(scrollTurnAt(0.6)).toBe(-90);
        expect(scrollTurnAt(0.75)).toBeCloseTo(-135);
        expect(scrollTurnAt(1)).toBe(-180);

        for (let t = 0; t < 1; t += 0.01) {
            expect(scrollTurnAt(t + 0.01)).toBeLessThanOrEqual(scrollTurnAt(t));
        }
    });

    it('adds the visitor turn to the scroll turn in chapter 3', () => {
        const at = (t: number) => 0.28 + 0.16 * t;

        expect(houseTurnAt(at(0.1), 0)).toBe(0);
        expect(houseTurnAt(at(0.36), 0)).toBe(-45);
        expect(houseTurnAt(at(0.36), -45)).toBe(-90);
        expect(houseTurnAt(at(0.9), 90)).toBe(-90);
    });

    it('eases the turn back to the south outside chapter 3', () => {
        expect(houseTurnAt(0.44, 90)).toBeCloseTo(-90);
        expect(houseTurnAt(0.44 + 0.16 * 0.15, 90)).toBeCloseTo(-45);
        expect(houseTurnAt(0.44 + 0.16 * 0.3, 90)).toBeCloseTo(0);
        expect(houseTurnAt(0.28 - 0.16 * 0.075, -90)).toBeCloseTo(-45);
        expect(houseTurnAt(0.28 - 0.000001, -90)).toBeCloseTo(-90);
        expect(houseTurnAt(0.2, -90)).toBe(0);
        expect(houseTurnAt(0.6, -90)).toBe(0);
    });
});

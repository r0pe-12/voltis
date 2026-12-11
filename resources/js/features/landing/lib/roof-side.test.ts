import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import {
    dragRotation,
    isHorizontalDrag,
    nearestSide,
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
});

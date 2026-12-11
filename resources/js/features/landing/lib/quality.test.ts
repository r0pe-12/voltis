import { describe, expect, it } from 'vite-plus/test';
import { qualityLevels } from './quality';

describe('qualityLevels', () => {
    it('starts a 3× phone at 2× and steps the resolution down before the shadows', () => {
        expect(qualityLevels(3, true)).toEqual([
            { dpr: 2, shadows: true },
            { dpr: 1.75, shadows: true },
            { dpr: 1.5, shadows: true },
            { dpr: 1.25, shadows: true },
            { dpr: 1, shadows: true },
            { dpr: 1, shadows: false },
        ]);
    });

    it('starts a desktop at its own pixel ratio', () => {
        expect(qualityLevels(1, false)).toEqual([
            { dpr: 1, shadows: true },
            { dpr: 1, shadows: false },
        ]);
        expect(qualityLevels(2, false).map((level) => level.dpr)).toEqual([
            2, 1.5, 1, 1,
        ]);
    });

    it('treats an unknown pixel ratio as 1', () => {
        expect(qualityLevels(0, true)[0]).toEqual({ dpr: 1, shadows: true });
    });
});

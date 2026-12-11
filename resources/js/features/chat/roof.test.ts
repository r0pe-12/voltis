import { describe, expect, it } from 'vite-plus/test';
import { highlightIdOf, roofCardData, sameSelection } from './roof';
import {
    DRAWN,
    EMAPA_BUILDING,
    OVERTURE_BUILDING,
} from './test-support/fixtures';

describe('roof', () => {
    it('describes the showcase roof for the card', () => {
        const card = roofCardData({
            kind: 'building',
            building: EMAPA_BUILDING,
        });

        expect(card.area).toEqual({ value: 159.93, unit: 'm²', src: 'emapa' });
        expect(card.aspect.src).toBe('voltis');
        expect(card.aspect.value).toBeGreaterThanOrEqual(53);
        expect(card.aspect.value).toBeLessThanOrEqual(55);
        expect(card.parcelNo).toBe('2090/144');
        expect(Object.keys(card.sources)).toEqual(
            expect.arrayContaining(['emapa', 'voltis']),
        );
    });

    it('compares selections', () => {
        const a = { kind: 'building', building: EMAPA_BUILDING } as const;

        expect(
            sameSelection(a, {
                kind: 'building',
                building: structuredClone(EMAPA_BUILDING),
            }),
        ).toBe(true);
        expect(
            sameSelection(a, { kind: 'building', building: OVERTURE_BUILDING }),
        ).toBe(false);
        expect(sameSelection(DRAWN, structuredClone(DRAWN))).toBe(true);
        expect(sameSelection(a, null)).toBe(false);
        expect(highlightIdOf(EMAPA_BUILDING)).toBe('173393');
    });
});

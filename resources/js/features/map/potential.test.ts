import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { buildingColorExpression, mixHex } from './potential';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';

beforeEach(() => {
    setMapTokens();
});

describe('mixHex', () => {
    it('mixes two colours halfway, rounding up', () => {
        expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    });

    it('pales a potential colour towards the land colour', () => {
        expect(mixHex('#F5A300', '#EEF1F5', 0.6)).toBe('#f1d293');
    });

    it('returns the ends of the mix in lowercase', () => {
        expect(mixHex('#F5A300', '#EEF1F5', 0)).toBe('#f5a300');
        expect(mixHex('#F5A300', '#EEF1F5', 1)).toBe('#eef1f5');
    });

    it('keeps the leading zero of a dark channel', () => {
        expect(mixHex('#0A1220', '#000000', 0.5)).toBe('#050910');
    });

    // The production CSS build shortens `#ffffff` to `#fff` in the variables.
    it('reads the short hex of a minified stylesheet', () => {
        expect(mixHex('#fff', '#000', 0.5)).toBe('#808080');
        expect(mixHex('#FA0', '#EEF1F5', 0.6)).toBe(
            mixHex('#ffaa00', '#eef1f5', 0.6),
        );
        expect(mixHex('#f5a300', '#fff', 0.6)).toBe(
            mixHex('#f5a300', '#ffffff', 0.6),
        );
        expect(mixHex('#fa0', '#eef1f5', 0)).toBe('#ffaa00');
    });
});

describe('buildingColorExpression', () => {
    it('colours by potential, paler when the height is assumed', () => {
        const tokens = readMapTokens();
        const [p1, p2, p3, p4, p5] = tokens.potential;
        const pale = (color: string) => mixHex(color, tokens.land, 0.6);

        expect(buildingColorExpression(tokens)).toEqual([
            'case',
            ['==', ['get', 'potential'], null],
            tokens.ink200,
            ['==', ['get', 'height_known'], false],
            [
                'interpolate',
                ['linear'],
                ['get', 'potential'],
                1116,
                pale(p1),
                1190,
                pale(p2),
                1260,
                pale(p3),
                1330,
                pale(p4),
                1402,
                pale(p5),
            ],
            [
                'interpolate',
                ['linear'],
                ['get', 'potential'],
                1116,
                p1,
                1190,
                p2,
                1260,
                p3,
                1330,
                p4,
                1402,
                p5,
            ],
        ]);
    });

    it('is exactly the ramp of the design tokens', () => {
        expect(buildingColorExpression(readMapTokens())).toEqual([
            'case',
            ['==', ['get', 'potential'], null],
            '#d8dee7',
            ['==', ['get', 'height_known'], false],
            [
                'interpolate',
                ['linear'],
                ['get', 'potential'],
                1116,
                '#dee3eb',
                1190,
                '#ece9db',
                1260,
                '#f2e3be',
                1330,
                '#f1d293',
                1402,
                '#e7c193',
            ],
            [
                'interpolate',
                ['linear'],
                ['get', 'potential'],
                1116,
                '#c5cfdd',
                1190,
                '#e9ddb4',
                1260,
                '#f8cd6b',
                1330,
                '#f5a300',
                1402,
                '#dd7a00',
            ],
        ]);
    });
});

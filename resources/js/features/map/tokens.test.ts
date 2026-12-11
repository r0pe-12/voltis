import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';

beforeEach(() => {
    document.documentElement.removeAttribute('style');
});

describe('readMapTokens', () => {
    it('reads the potential ramp and the land colour as lowercase hex', () => {
        setMapTokens();

        const tokens = readMapTokens();

        expect(tokens.potential).toEqual([
            '#c5cfdd',
            '#e9ddb4',
            '#f8cd6b',
            '#f5a300',
            '#dd7a00',
        ]);
        expect(tokens.land).toBe('#eef1f5');
    });

    it('throws when the design tokens are not there', () => {
        expect(() => readMapTokens()).toThrow(
            'Missing design token --color-map-land',
        );
    });

    it('reads every colour the map uses', () => {
        setMapTokens();

        expect(readMapTokens()).toEqual({
            land: '#eef1f5',
            road: '#ffffff',
            water: '#cfe0f2',
            green: '#dce9dd',
            background: '#f5f7fa',
            ink950: '#0a1220',
            ink600: '#44526d',
            ink500: '#5a6781',
            ink400: '#8691a6',
            ink200: '#d8dee7',
            sun400: '#ffbe3d',
            sun500: '#f5a300',
            sun600: '#d98600',
            potential: ['#c5cfdd', '#e9ddb4', '#f8cd6b', '#f5a300', '#dd7a00'],
        });
    });

    it('names the one token that is missing', () => {
        setMapTokens();
        document.documentElement.style.removeProperty('--color-potential-3');

        expect(() => readMapTokens()).toThrow(
            'Missing design token --color-potential-3',
        );
    });

    it('strips the whitespace around a value', () => {
        setMapTokens();
        document.documentElement.style.setProperty(
            '--color-map-water',
            '  #CFE0F2  ',
        );

        expect(readMapTokens().water).toBe('#cfe0f2');
    });

    it('reads from the element it is given', () => {
        const root = document.createElement('div');
        document.body.append(root);
        setMapTokens();
        root.style.cssText = document.documentElement.style.cssText;
        root.style.setProperty('--color-map-land', '#101010');

        expect(readMapTokens(root).land).toBe('#101010');
        expect(readMapTokens().land).toBe('#eef1f5');

        root.remove();
    });
});

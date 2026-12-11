/**
 * The design colours MapLibre needs. MapLibre cannot resolve `var()`, so the
 * values are read from the `--color-*` variables of app.css rather than
 * repeated in code.
 */
export type MapTokens = {
    land: string;
    road: string;
    water: string;
    green: string;
    background: string;
    ink950: string;
    ink600: string;
    ink500: string;
    ink400: string;
    ink200: string;
    sun400: string;
    sun500: string;
    sun600: string;
    potential: [string, string, string, string, string];
};

export function readMapTokens(
    root: HTMLElement = document.documentElement,
): MapTokens {
    const styles = getComputedStyle(root);

    const color = (name: string): string => {
        const variable = `--color-${name}`;
        const value = styles.getPropertyValue(variable).trim().toLowerCase();

        if (value === '') {
            throw new Error(`Missing design token ${variable}`);
        }

        return value;
    };

    return {
        land: color('map-land'),
        road: color('map-road'),
        water: color('map-water'),
        green: color('map-green'),
        background: color('background'),
        ink950: color('ink-950'),
        ink600: color('ink-600'),
        ink500: color('ink-500'),
        ink400: color('ink-400'),
        ink200: color('ink-200'),
        sun400: color('sun-400'),
        sun500: color('sun-500'),
        sun600: color('sun-600'),
        potential: [
            color('potential-1'),
            color('potential-2'),
            color('potential-3'),
            color('potential-4'),
            color('potential-5'),
        ],
    };
}

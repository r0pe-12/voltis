/**
 * The colour tokens the map reads, copied from docs/design/tokens.json in the
 * upper case of that file, so tests also cover the lower-casing of
 * `readMapTokens`.
 */
const MAP_TOKEN_VALUES: Record<string, string> = {
    'map-land': '#EEF1F5',
    'map-road': '#FFFFFF',
    'map-water': '#CFE0F2',
    'map-green': '#DCE9DD',
    background: '#F5F7FA',
    'ink-950': '#0A1220',
    'ink-600': '#44526D',
    'ink-500': '#5A6781',
    'ink-400': '#8691A6',
    'ink-200': '#D8DEE7',
    'sun-400': '#FFBE3D',
    'sun-500': '#F5A300',
    'sun-600': '#D98600',
    'potential-1': '#C5CFDD',
    'potential-2': '#E9DDB4',
    'potential-3': '#F8CD6B',
    'potential-4': '#F5A300',
    'potential-5': '#DD7A00',
};

/** Give jsdom the `--color-*` variables that app.css defines in the browser. */
export function setMapTokens(): void {
    for (const [name, value] of Object.entries(MAP_TOKEN_VALUES)) {
        document.documentElement.style.setProperty(`--color-${name}`, value);
    }
}

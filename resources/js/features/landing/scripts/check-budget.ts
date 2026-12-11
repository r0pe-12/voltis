/**
 * The JavaScript budget of the landing (docs/design/MOTION.md §7): the
 * landing's own first-paint JS takes at most 170 KB gzip, the lazy 3D part at
 * most 250 KB gzip. The shared app shell (`app.tsx` with react-dom, Inertia
 * and the layouts) is printed as information only: it is not the stream's
 * code (orchestrator decision of 11.12.2026; the total goes to Phase C).
 *
 *     node resources/js/features/landing/scripts/check-budget.ts [--manifest=<path>]
 *
 * Reads the Vite manifest (default `public/build/manifest.json`), sums the
 * gzip sizes, prints them and exits with 1 when a budget is broken. Other
 * lazy loads of the page (the chat panel, loaded when it is opened) are
 * printed as information: they are not part of the 3D budget.
 *
 * One file without relative imports, run by Node 24 directly; the pure
 * functions are exported for vitest and `main()` runs only when the file is
 * started.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export type ManifestChunk = {
    file: string;
    imports?: string[];
    dynamicImports?: string[];
    isEntry?: boolean;
};

export type Manifest = Record<string, ManifestChunk>;

/** The page whose dynamic imports are the lazy part (the 3D canvases). */
export const LANDING_PAGE = 'resources/js/pages/landing/index.tsx';

/** The entries of the first paint of `/`: the app and the landing page. */
const ENTRIES = ['resources/js/app.tsx', LANDING_PAGE];

const INITIAL_BUDGET_KB = 170;

const LAZY_BUDGET_KB = 250;

/** `key` and everything it imports statically, minus the keys in `skip`. */
function staticClosure(
    manifest: Manifest,
    key: string,
    skip: ReadonlySet<string>,
    into: Set<string> = new Set(),
): Set<string> {
    if (into.has(key) || skip.has(key) || manifest[key] === undefined) {
        return into;
    }

    into.add(key);

    for (const imported of manifest[key].imports ?? []) {
        staticClosure(manifest, imported, skip, into);
    }

    return into;
}

/** The lazy 3D part: the landing's own canvases (scene, Montenegro, stills). */
const THREE_D_PREFIX = 'resources/js/features/landing/';

export const isThreeDLoad = (key: string): boolean =>
    key.startsWith(THREE_D_PREFIX);

const files = (manifest: Manifest, keys: Iterable<string>): string[] =>
    [...keys].map((key) => manifest[key].file);

/**
 * The chunks of the first paint (the entries and their static imports,
 * recursively) and the lazy 3D chunks (the landing page's dynamic imports of
 * its canvases and their static imports that the first paint does not
 * already have).
 */
export function collectChunks(
    manifest: Manifest,
    entries: string[],
): { initial: string[]; lazy: string[] } {
    const initial = new Set<string>();

    for (const entry of entries) {
        staticClosure(manifest, entry, new Set(), initial);
    }

    const lazy = new Set<string>();

    for (const loaded of manifest[LANDING_PAGE]?.dynamicImports ?? []) {
        if (isThreeDLoad(loaded)) {
            staticClosure(manifest, loaded, initial, lazy);
        }
    }

    return { initial: files(manifest, initial), lazy: files(manifest, lazy) };
}

/**
 * The first paint split into the shared app shell (`app.tsx` and its static
 * imports) and the landing's own chunks (the landing page and its static
 * imports the shell does not already have).
 */
export function initialSplit(manifest: Manifest): {
    shell: string[];
    landing: string[];
} {
    const shell = staticClosure(manifest, ENTRIES[0], new Set());

    return {
        shell: files(manifest, shell),
        landing: files(manifest, staticClosure(manifest, LANDING_PAGE, shell)),
    };
}

/**
 * Each lazy load on its own: one dynamic import of the landing page with
 * the static imports the first paint does not have (the house scene, the
 * Montenegro canvas, a still).
 */
export function lazyLoads(
    manifest: Manifest,
    entries: string[],
): { name: string; files: string[] }[] {
    const initial = new Set<string>();

    for (const entry of entries) {
        staticClosure(manifest, entry, new Set(), initial);
    }

    return (manifest[LANDING_PAGE]?.dynamicImports ?? []).map((loaded) => ({
        name: loaded,
        files: files(manifest, staticClosure(manifest, loaded, initial)),
    }));
}

function main() {
    const root = resolve(
        dirname(fileURLToPath(import.meta.url)),
        '../../../../..',
    );
    const flag = process.argv.find((arg) => arg.startsWith('--manifest='));
    const path =
        flag?.slice('--manifest='.length) ??
        join(root, 'public/build/manifest.json');
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as Manifest;
    const dir = dirname(path);
    const kb = (list: string[]): number =>
        list.reduce(
            (sum, file) => sum + gzipSync(readFileSync(join(dir, file))).length,
            0,
        ) / 1024;
    const { initial, lazy } = collectChunks(manifest, ENTRIES);
    const split = initialSplit(manifest);
    const landingKb = kb(split.landing);
    const lazyKb = kb(lazy);

    console.log(
        `initial landing ${landingKb.toFixed(1)} KB gzip (budget ${INITIAL_BUDGET_KB})`,
    );
    console.log(
        `  shared app shell ${kb(split.shell).toFixed(1)} KB gzip, initial total ${kb(initial).toFixed(1)} KB gzip (information)`,
    );
    console.log(`lazy ${lazyKb.toFixed(1)} KB gzip (budget ${LAZY_BUDGET_KB})`);

    for (const load of lazyLoads(manifest, ENTRIES)) {
        const note = isThreeDLoad(load.name) ? '' : ' (information)';
        console.log(`  ${load.name}: ${kb(load.files).toFixed(1)} KB${note}`);
    }

    if (landingKb > INITIAL_BUDGET_KB || lazyKb > LAZY_BUDGET_KB) {
        process.exit(1);
    }
}

if (
    process.argv[1] !== undefined &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    main();
}

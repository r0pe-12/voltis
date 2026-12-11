import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PackFonts } from '../pdf/types';

/** Tests run from the repository root. */
const FONTS_DIR = resolve(process.cwd(), 'resources/js/features/pack/fonts');

function read(name: string): Uint8Array {
    return new Uint8Array(readFileSync(resolve(FONTS_DIR, name)));
}

/** The PDF fonts read from disk (no network in tests). */
export function testFonts(): PackFonts {
    return {
        regular: read('IBMPlexSans-Regular.ttf'),
        bold: read('IBMPlexSans-SemiBold.ttf'),
    };
}

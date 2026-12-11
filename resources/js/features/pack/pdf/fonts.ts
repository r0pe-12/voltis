/// <reference types="vite/client" />
import fontkit from '@pdf-lib/fontkit';
import boldUrl from '../fonts/IBMPlexSans-SemiBold.ttf?url';
import regularUrl from '../fonts/IBMPlexSans-Regular.ttf?url';
import type { Measure, PackFonts, Weight } from './types';

let loading: Promise<PackFonts> | null = null;

async function fetchBytes(url: string): Promise<Uint8Array> {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Font ${url}: HTTP ${response.status}`);
    }

    return new Uint8Array(await response.arrayBuffer());
}

/** Both TTF files from our own domain, loaded once and only when a PDF is made. */
export function loadPackFonts(): Promise<PackFonts> {
    if (loading === null) {
        loading = Promise.all([fetchBytes(regularUrl), fetchBytes(boldUrl)])
            .then(([regular, bold]) => ({ regular, bold }))
            .catch((error: unknown) => {
                loading = null;
                throw error;
            });
    }

    return loading;
}

/** Text width in points with the real glyph advances of the fonts. */
export function createMeasure(fonts: PackFonts): Measure {
    const faces: Record<Weight, fontkit.Font> = {
        regular: fontkit.create(fonts.regular),
        bold: fontkit.create(fonts.bold),
    };
    const unitWidths = new Map<string, number>();

    return (text, size, weight) => {
        const key = `${weight}\u0000${text}`;
        let width = unitWidths.get(key);

        if (width === undefined) {
            const face = faces[weight];
            width = face.layout(text).advanceWidth / face.unitsPerEm;
            unitWidths.set(key, width);
        }

        return width * size;
    };
}

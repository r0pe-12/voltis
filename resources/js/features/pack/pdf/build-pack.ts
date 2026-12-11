import JSZip from 'jszip';
import type { PackDocumentData } from './document-data';
import { createMeasure } from './fonts';
import { layoutAnnex1 } from './forms/annex-1';
import { layoutForm001 } from './forms/form-001';
import { layoutForm002 } from './forms/form-002';
import { layoutMunicipalLetter } from './forms/municipal-letter';
import { layoutStepsSheet } from './forms/steps-sheet';
import { renderPdf } from './render';
import type { Measure, PackFonts, PdfDoc } from './types';

export const PACK_FILES = [
    '153-DEV-001-zahtjev.pdf',
    '153-DEV-002-obavjestenje.pdf',
    '153-DEV-prilog-1-izjava-izvodjaca.pdf',
    'prijava-gradjenja-dopis-nacrt.pdf',
    'koraci-i-rokovi.pdf',
] as const;

export type PackFileName = (typeof PACK_FILES)[number];

export type PackFile = { name: PackFileName; bytes: Uint8Array };

const LAYOUTS: Record<
    PackFileName,
    (d: PackDocumentData, measure: Measure) => PdfDoc
> = {
    '153-DEV-001-zahtjev.pdf': layoutForm001,
    '153-DEV-002-obavjestenje.pdf': layoutForm002,
    '153-DEV-prilog-1-izjava-izvodjaca.pdf': layoutAnnex1,
    'prijava-gradjenja-dopis-nacrt.pdf': layoutMunicipalLetter,
    'koraci-i-rokovi.pdf': layoutStepsSheet,
};

/** The five PDFs in order of PACK_FILES and a ZIP of them, all in the browser. */
export async function buildPack(
    d: PackDocumentData,
    fonts: PackFonts,
    onFileReady?: (name: PackFileName) => void,
): Promise<{ files: PackFile[]; zip: Uint8Array }> {
    const measure = createMeasure(fonts);
    const files: PackFile[] = [];

    for (const name of PACK_FILES) {
        const bytes = await renderPdf(
            LAYOUTS[name](d, measure),
            fonts,
            d.today,
        );
        files.push({ name, bytes });
        onFileReady?.(name);
    }

    const zip = new JSZip();

    for (const file of files) {
        zip.file(file.name, file.bytes, { date: new Date(d.today) });
    }

    return {
        files,
        zip: await zip.generateAsync({
            type: 'uint8array',
            compression: 'DEFLATE',
        }),
    };
}

export function packZipName(today: string): string {
    return `voltis-cedis-paket-${today}.zip`;
}

/** Saves bytes as a file through a temporary object URL. */
export function downloadBytes(
    bytes: Uint8Array,
    name: string,
    type: 'application/pdf' | 'application/zip',
): void {
    const url = URL.createObjectURL(
        new Blob([bytes as Uint8Array<ArrayBuffer>], { type }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

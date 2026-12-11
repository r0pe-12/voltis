import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { expect, it, vi } from 'vite-plus/test';
import { emptyProgress } from '../lib/steps';
import { testFonts } from '../test/fonts';
import { filledForm, packFixture } from '../test/fixtures';
import { buildPack, PACK_FILES, packZipName } from './build-pack';
import { toDocumentData } from './document-data';

it('zips five PDFs in order', async () => {
    const data = toDocumentData(
        packFixture(),
        filledForm(),
        emptyProgress(),
        '2026-12-04',
    );
    const spy = vi.fn();

    const { files, zip } = await buildPack(data, testFonts(), spy);
    const archive = await JSZip.loadAsync(zip);

    expect(spy.mock.calls.map(([name]) => name)).toEqual([...PACK_FILES]);
    expect(files.map((file) => file.name)).toEqual([...PACK_FILES]);
    expect(Object.keys(archive.files).sort()).toEqual([...PACK_FILES].sort());

    for (const name of PACK_FILES) {
        const bytes = await archive.file(name)!.async('uint8array');
        expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
        await expect(PDFDocument.load(bytes)).resolves.toBeDefined();
    }

    expect(packZipName('2026-12-04')).toBe('voltis-cedis-paket-2026-12-04.zip');
}, 30_000);

import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { emptyProgress } from '../lib/steps';
import type { PackFileName } from '../pdf/build-pack';
import { buildPack, downloadBytes, PACK_FILES } from '../pdf/build-pack';
import { toDocumentData } from '../pdf/document-data';
import { filledForm, packFixture } from '../test/fixtures';
import { DownloadStep } from './download-step';

vi.mock('../pdf/build-pack', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../pdf/build-pack')>()),
    buildPack: vi.fn(),
    downloadBytes: vi.fn(),
}));

vi.mock('../pdf/fonts', () => ({
    loadPackFonts: vi.fn(() =>
        Promise.resolve({ regular: new Uint8Array(), bold: new Uint8Array() }),
    ),
}));

const data = toDocumentData(
    packFixture(),
    filledForm(),
    emptyProgress(),
    '2026-12-04',
);

afterEach(() => vi.clearAllMocks());

it('marks documents as they are made and downloads the ZIP', async () => {
    let fileReady: (name: PackFileName) => void = () => {};
    let finish: (
        value: Awaited<ReturnType<typeof buildPack>>,
    ) => void = () => {};
    vi.mocked(buildPack).mockImplementation((_data, _fonts, onFileReady) => {
        fileReady = onFileReady ?? (() => {});

        return new Promise((resolve) => {
            finish = resolve;
        });
    });

    render(<DownloadStep data={data} onEdit={() => {}} />);
    await waitFor(() => expect(buildPack).toHaveBeenCalled());

    act(() => {
        fileReady(PACK_FILES[0]);
        fileReady(PACK_FILES[1]);
    });
    expect(screen.getAllByText('Gotovo')).toHaveLength(2);
    expect(screen.getAllByText('Pravim…')).toHaveLength(3);
    expect(
        screen.getByRole('button', { name: /Preuzmi paket/ }),
    ).toBeDisabled();

    const zip = new Uint8Array([1, 2, 3]);
    await act(async () => {
        PACK_FILES.slice(2).forEach((name) => fileReady(name));
        finish({
            files: PACK_FILES.map((name) => ({
                name,
                bytes: new Uint8Array([1]),
            })),
            zip,
        });
    });

    fireEvent.click(
        screen.getByRole('button', { name: /Preuzmi paket \(ZIP\)/ }),
    );
    expect(downloadBytes).toHaveBeenCalledWith(
        zip,
        'voltis-cedis-paket-2026-12-04.zip',
        'application/zip',
    );
});

it('reports a failed build', async () => {
    vi.mocked(buildPack).mockRejectedValue(new Error('font'));
    render(<DownloadStep data={data} onEdit={() => {}} />);

    expect(
        await screen.findByText('PDF-ovi nijesu napravljeni. Pokušaj ponovo.'),
    ).toBeInTheDocument();
});

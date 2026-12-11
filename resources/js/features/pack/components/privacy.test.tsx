import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import packRecordJson from '@/fixtures/pack-record.json';
import parametersJson from '@/fixtures/parameters.json';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import PackPage from '@/pages/pack/index';
import type { PackRecord } from '@/types/contracts';
import { buildPack } from '../pdf/build-pack';
import { packFixture } from '../test/fixtures';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit: vi.fn() },
    usePage: vi.fn(() => ({ props: { auth: { user: { id: 1 } } } })),
    Head: () => null,
    Link: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: ReactNode;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
}));

vi.mock('../pdf/build-pack', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../pdf/build-pack')>()),
    buildPack: vi.fn(() => new Promise(() => {})),
    downloadBytes: vi.fn(),
}));

vi.mock('../pdf/fonts', () => ({
    loadPackFonts: vi.fn(() =>
        Promise.resolve({ regular: new Uint8Array(), bold: new Uint8Array() }),
    ),
}));

const PERSONAL = [
    'Đurović',
    '0101990210005',
    '067 123 456',
    'Ulica Slobode',
    'ime@primjer.me',
];
const id = packFixture().assessment_id;
const record = packRecordJson as PackRecord;

beforeEach(() => {
    vi.mocked(apiGet).mockImplementation((path: string) => {
        if (path.startsWith('/api/parameters')) {
            return Promise.resolve(parametersJson);
        }

        if (path.startsWith('/api/packs')) {
            return Promise.resolve({ packs: [record] });
        }

        return Promise.resolve(packFixture());
    });
    vi.mocked(apiPatch).mockImplementation(() => {
        const updated = structuredClone(record);
        updated.step_status.submit_request = 'done';
        updated.dates.submit_request = '2026-12-04';

        return Promise.resolve(updated);
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
});

it('never sends or stores personal data', async () => {
    const log = vi.spyOn(console, 'log');
    const info = vi.spyOn(console, 'info');
    render(<PackPage assessment={id} />);

    fireEvent.click(await screen.findByRole('button', { name: /Dalje/ }));
    fireEvent.click(screen.getByRole('button', { name: /Dalje/ }));
    const change = (element: HTMLElement, value: string): void => {
        fireEvent.change(element, { target: { value } });
    };
    change(screen.getByLabelText('Prezime'), 'Đurović');
    change(screen.getByLabelText('JMB'), '0101990210005');
    change(screen.getByLabelText('Kontakt telefon'), '067 123 456');
    change(screen.getByLabelText('E-mail'), 'ime@primjer.me');
    change(
        within(
            screen.getByRole('group', { name: 'Adresa stanovanja' }),
        ).getByLabelText('Ulica'),
        'Ulica Slobode',
    );
    fireEvent.click(screen.getByRole('button', { name: /Napravi PDF-ove/ }));

    fireEvent.click(
        await screen.findByRole('button', {
            name: 'Označi kao urađeno: Predaja zahtjeva 001 na arhivi CEDIS-a',
        }),
    );
    await waitFor(() => expect(apiPatch).toHaveBeenCalled());
    expect(await screen.findByText(/^predato: /)).toBeInTheDocument();

    const sent = JSON.stringify([
        vi.mocked(apiGet).mock.calls,
        vi.mocked(apiPost).mock.calls,
        vi.mocked(apiPatch).mock.calls,
    ]);
    const stored = Object.keys(localStorage)
        .map((key) => localStorage.getItem(key))
        .join('\n');
    const logged = JSON.stringify([log.mock.calls, info.mock.calls]);

    for (const value of PERSONAL) {
        expect(sent).not.toContain(value);
        expect(logged).not.toContain(value);
    }
    expect(stored).not.toContain('0101990210005');
    expect(
        Object.keys(sessionStorage).filter((key) =>
            key.startsWith('voltis-pack'),
        ),
    ).toEqual([]);
    expect(JSON.stringify(vi.mocked(buildPack).mock.calls[0][0])).toContain(
        '0101990210005',
    );
});

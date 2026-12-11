import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import parametersJson from '@/fixtures/parameters.json';
import { ApiError, apiGet } from '@/lib/api';
import PackPage from '@/pages/pack/index';
import { useChatStore } from '@/stores/chat';
import { saveDraft } from '../lib/draft-storage';
import { prefillForm } from '../lib/prefill';
import { packFixture } from '../test/fixtures';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit: vi.fn() },
    usePage: vi.fn(() => ({ props: { auth: { user: null } } })),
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

const id = packFixture().assessment_id;
const draftKey = `voltis-pack-draft:${id}`;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
    vi.mocked(apiGet).mockImplementation((path: string) => {
        if (path.startsWith('/api/parameters')) {
            return Promise.resolve(parametersJson);
        }

        if (path.includes('/pack')) {
            return Promise.resolve(packFixture());
        }

        return Promise.reject(new ApiError(401, 'Unauthenticated.'));
    });
});

afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    useChatStore.getState().reset();
    localStorage.clear();
});

async function openPersonalStep(): Promise<void> {
    fireEvent.click(await screen.findByRole('button', { name: /Dalje/ }));
    fireEvent.click(screen.getByRole('button', { name: /Dalje/ }));
    await screen.findByText('Podnosilac zahtjeva (fizičko lice)');
}

function field(group: string, label: string): HTMLInputElement {
    return within(screen.getByRole('group', { name: group })).getByLabelText(
        label,
    );
}

it('prefills the object address and planned connection', async () => {
    render(<PackPage assessment={id} />);
    await openPersonalStep();

    expect(field('Adresa objekta', 'Mjesto')).toHaveValue('Podgorica');
    expect(screen.getByLabelText('Planirano priključenje')).toHaveValue(
        'februar 2027.',
    );
    expect(field('Mjesto i datum', 'Datum')).toHaveValue('4.12.2026.');
    expect(
        screen.getByRole('checkbox', { name: /Sačuvaj nacrt/ }),
    ).toBeChecked();
    expect(
        screen.getByText(
            'Lokacija i parcela preuzete iz eMape. Dopuni ulicu i broj.',
        ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Broj brojila')).toHaveValue('');
});

it('prefills the meter number from the chat', async () => {
    useChatStore.setState({ context: { meterNumber: '87654321' } });
    const first = render(<PackPage assessment={id} />);
    await openPersonalStep();
    expect(screen.getByLabelText('Broj brojila')).toHaveValue('87654321');
    first.unmount();
    localStorage.clear();

    useChatStore.setState({ context: { meterNumber: '' } });
    const skipped = render(<PackPage assessment={id} />);
    await openPersonalStep();
    expect(screen.getByLabelText('Broj brojila')).toHaveValue('');
    skipped.unmount();
    localStorage.clear();

    const draft = prefillForm(packFixture(), '2026-12-04', null);
    draft.connection.meterNo = '11112222';
    saveDraft(id, draft);
    useChatStore.setState({ context: { meterNumber: '87654321' } });
    render(<PackPage assessment={id} />);
    await openPersonalStep();
    expect(screen.getByLabelText('Broj brojila')).toHaveValue('11112222');
});

it('blocks the PDF step on an invalid JMB', async () => {
    render(<PackPage assessment={id} />);
    await openPersonalStep();

    fireEvent.change(screen.getByLabelText('JMB'), {
        target: { value: '0101990210006' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Napravi PDF-ove/ }));

    expect(
        await screen.findByText('JMB nije ispravan: provjeri cifre.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('JMB')).toHaveAttribute(
        'aria-invalid',
        'true',
    );
    expect(screen.getByLabelText('JMB')).toHaveFocus();
    expect(
        screen.getByRole('button', { name: /Napravi PDF-ove/ }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('JMB'), {
        target: { value: '0101990210005' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Napravi PDF-ove/ }));

    expect(
        screen.queryByRole('button', { name: /Napravi PDF-ove/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Preuzimanje').closest('li')).toHaveAttribute(
        'aria-current',
        'step',
    );
});

it('keeps the draft without the JMB and restores it', async () => {
    const first = render(<PackPage assessment={id} />);
    await openPersonalStep();

    fireEvent.change(screen.getByLabelText('Prezime'), {
        target: { value: 'Đurović' },
    });
    fireEvent.change(screen.getByLabelText('JMB'), {
        target: { value: '0101990210005' },
    });

    expect(localStorage.getItem(draftKey)).toContain('Đurović');
    expect(localStorage.getItem(draftKey)).not.toContain('0101990210005');
    first.unmount();

    render(<PackPage assessment={id} />);
    await openPersonalStep();
    expect(screen.getByLabelText('Prezime')).toHaveValue('Đurović');
    expect(screen.getByLabelText('JMB')).toHaveValue('');

    fireEvent.click(screen.getByRole('checkbox', { name: /Sačuvaj nacrt/ }));
    expect(localStorage.getItem(draftKey)).toBeNull();
});

import { act, fireEvent, render, screen } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import magicLink from '@/fixtures/magic-link.json';
import { ApiError, apiPost } from '@/lib/api';
import { LoginFlow } from './login-flow';
import { PendingRoofCard } from './pending-roof-card';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiPost: vi.fn(),
}));

const apiPostMock = vi.mocked(apiPost);

const ASSESSMENT_ID = '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61';

const INVALID_EMAIL = 'Polje email adresa mora biti ispravna email adresa.';

const TOO_MANY_ATTEMPTS = 'Previše pokušaja. Sačekaj minut pa pokušaj ponovo.';

const SENDING_FAILED = 'Slanje nije uspjelo. Pokušaj ponovo za koji trenutak.';

const EXPIRED_LINK =
    'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.';

function emailField(): HTMLElement {
    return screen.getByLabelText('Email adresa');
}

/** Types the address and submits the form; settles the request. */
async function sendLink(email = 'ime@primjer.me'): Promise<void> {
    fireEvent.change(emailField(), { target: { value: email } });

    await act(async () => {
        fireEvent.click(
            screen.getByRole('button', { name: 'Pošalji link za prijavu' }),
        );
    });
}

describe('LoginFlow', () => {
    beforeEach(() => {
        apiPostMock.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends the email with the pending assessment and asks to check the inbox', async () => {
        apiPostMock.mockResolvedValue(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);

        await sendLink();

        expect(apiPostMock).toHaveBeenCalledTimes(1);
        expect(apiPostMock).toHaveBeenCalledWith('/auth/magic-link', {
            email: 'ime@primjer.me',
            assessment_id: ASSESSMENT_ID,
        });
        expect(
            screen.getByRole('heading', { name: 'Provjeri email' }),
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                'Poslali smo link za prijavu na ime@primjer.me. Otvori ga na ovom uređaju.',
            ),
        ).toBeInTheDocument();
    });

    it('sends a null assessment when no roof is pending', async () => {
        apiPostMock.mockResolvedValue(magicLink);
        render(<LoginFlow assessmentId={null} flashError={null} />);

        await sendLink();

        expect(apiPostMock).toHaveBeenCalledWith('/auth/magic-link', {
            email: 'ime@primjer.me',
            assessment_id: null,
        });
    });

    it('focuses the email field first', () => {
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);

        expect(emailField()).toHaveFocus();
    });

    it('sends only once while the request is running', async () => {
        apiPostMock.mockReturnValue(new Promise(() => {}));
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);
        fireEvent.change(emailField(), {
            target: { value: 'ime@primjer.me' },
        });
        const send = screen.getByRole('button', {
            name: 'Pošalji link za prijavu',
        });

        await act(async () => {
            fireEvent.click(send);
        });
        await act(async () => {
            fireEvent.click(send);
        });

        expect(apiPostMock).toHaveBeenCalledTimes(1);
        expect(send).toBeDisabled();
    });

    it('lets the user resend after 60 seconds', async () => {
        vi.useFakeTimers();
        apiPostMock.mockResolvedValue(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);

        await sendLink();

        expect(
            screen.getByRole('button', { name: 'Pošalji ponovo za 60 s' }),
        ).toBeDisabled();

        act(() => {
            vi.advanceTimersByTime(59_000);
        });

        expect(
            screen.getByRole('button', { name: 'Pošalji ponovo za 1 s' }),
        ).toBeDisabled();

        act(() => {
            vi.advanceTimersByTime(1_000);
        });

        const resend = screen.getByRole('button', { name: 'Pošalji ponovo' });
        expect(resend).toBeEnabled();

        await act(async () => {
            fireEvent.click(resend);
        });

        expect(apiPostMock).toHaveBeenCalledTimes(2);
        expect(apiPostMock).toHaveBeenLastCalledWith('/auth/magic-link', {
            email: 'ime@primjer.me',
            assessment_id: ASSESSMENT_ID,
        });
        expect(
            screen.getByRole('button', { name: 'Pošalji ponovo za 60 s' }),
        ).toBeDisabled();
    });

    it('moves the focus to the heading after a resend', async () => {
        vi.useFakeTimers();
        apiPostMock.mockResolvedValue(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);
        await sendLink();
        act(() => {
            vi.advanceTimersByTime(60_000);
        });
        const resend = screen.getByRole('button', { name: 'Pošalji ponovo' });
        resend.focus();

        await act(async () => {
            fireEvent.click(resend);
        });

        expect(resend).toBeDisabled();
        expect(
            screen.getByRole('heading', { name: 'Provjeri email' }),
        ).toHaveFocus();
    });

    it('keeps the focus on the resend button while it is sending', async () => {
        vi.useFakeTimers();
        apiPostMock.mockResolvedValueOnce(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);
        await sendLink();
        act(() => {
            vi.advanceTimersByTime(60_000);
        });
        apiPostMock.mockReturnValueOnce(new Promise(() => {}));
        const resend = screen.getByRole('button', { name: 'Pošalji ponovo' });
        resend.focus();

        await act(async () => {
            fireEvent.click(resend);
        });
        await act(async () => {
            fireEvent.click(resend);
        });

        expect(apiPostMock).toHaveBeenCalledTimes(2);
        expect(resend).toBeEnabled();
        expect(resend).toHaveAttribute('aria-disabled', 'true');
        expect(resend).toHaveAttribute('aria-busy', 'true');
        expect(resend).toHaveFocus();
    });

    it('goes back to the form with the same email', async () => {
        apiPostMock.mockResolvedValue(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);

        await sendLink();
        fireEvent.click(
            screen.getByRole('button', { name: 'Promijeni email' }),
        );

        expect(
            screen.getByRole('heading', {
                name: 'Sačuvaj krov i prati proizvodnju',
            }),
        ).toBeInTheDocument();
        expect(emailField()).toHaveValue('ime@primjer.me');
    });

    it('shows why sending failed', async () => {
        const { unmount } = render(
            <LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />,
        );

        apiPostMock.mockRejectedValueOnce(
            new ApiError(422, INVALID_EMAIL, { email: [INVALID_EMAIL] }),
        );
        await sendLink('ime@primjer');

        expect(screen.getByRole('alert')).toHaveTextContent(INVALID_EMAIL);
        expect(emailField()).toHaveAttribute('aria-invalid', 'true');
        expect(emailField()).toHaveAccessibleDescription(
            expect.stringContaining(INVALID_EMAIL),
        );
        expect(
            screen.getByRole('heading', {
                name: 'Sačuvaj krov i prati proizvodnju',
            }),
        ).toBeInTheDocument();
        unmount();

        const { unmount: unmount2 } = render(
            <LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />,
        );
        apiPostMock.mockRejectedValueOnce(
            new ApiError(429, 'Too Many Attempts.'),
        );
        await sendLink();

        expect(screen.getByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS);
        expect(emailField()).not.toHaveAttribute('aria-invalid', 'true');
        expect(
            screen.queryByText('Too Many Attempts.'),
        ).not.toBeInTheDocument();
        unmount2();

        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);
        apiPostMock.mockRejectedValueOnce(new ApiError(500, 'Server Error'));
        await sendLink();

        expect(screen.getByRole('alert')).toHaveTextContent(SENDING_FAILED);
        expect(screen.queryByText('Server Error')).not.toBeInTheDocument();
    });

    it('shows a generic message after a network failure', async () => {
        apiPostMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);

        await sendLink();

        expect(screen.getByRole('alert')).toHaveTextContent(SENDING_FAILED);
        expect(
            screen.getByRole('heading', {
                name: 'Sačuvaj krov i prati proizvodnju',
            }),
        ).toBeInTheDocument();
    });

    it('shows why resending failed on the check-your-email step', async () => {
        vi.useFakeTimers();
        apiPostMock.mockResolvedValueOnce(magicLink);
        render(<LoginFlow assessmentId={ASSESSMENT_ID} flashError={null} />);
        await sendLink();
        act(() => {
            vi.advanceTimersByTime(60_000);
        });

        apiPostMock.mockRejectedValueOnce(
            new ApiError(429, 'Too Many Attempts.'),
        );
        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: 'Pošalji ponovo' }),
            );
        });

        expect(screen.getByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS);
        expect(
            screen.getByRole('heading', { name: 'Provjeri email' }),
        ).toBeInTheDocument();
    });

    it('shows an expired link message', () => {
        render(
            <LoginFlow
                assessmentId={ASSESSMENT_ID}
                flashError={EXPIRED_LINK}
            />,
        );

        expect(screen.getByRole('alert')).toHaveTextContent(EXPIRED_LINK);
    });

    it('reads the expired link message with the focused email field', () => {
        render(
            <LoginFlow
                assessmentId={ASSESSMENT_ID}
                flashError={EXPIRED_LINK}
            />,
        );

        expect(emailField()).toHaveFocus();
        expect(emailField()).toHaveAccessibleDescription(
            expect.stringContaining(EXPIRED_LINK),
        );
        expect(emailField()).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('drops the expired link message once a new link is sent', async () => {
        apiPostMock.mockResolvedValue(magicLink);
        render(
            <LoginFlow
                assessmentId={ASSESSMENT_ID}
                flashError={EXPIRED_LINK}
            />,
        );

        await sendLink();
        fireEvent.click(
            screen.getByRole('button', { name: 'Promijeni email' }),
        );

        expect(screen.queryByText(EXPIRED_LINK)).not.toBeInTheDocument();
    });
});

describe('PendingRoofCard', () => {
    it('describes the roof being saved', () => {
        render(<PendingRoofCard kwp={3.9} kwhYear={4994} />);

        expect(screen.getByText('KROV KOJI ČUVAŠ')).toBeInTheDocument();
        expect(screen.getByText('Tvoj krov')).toBeInTheDocument();
        expect(
            screen.getByText('3,9 kWp · 4.994 kWh godišnje · PVGIS'),
        ).toBeInTheDocument();
    });
});

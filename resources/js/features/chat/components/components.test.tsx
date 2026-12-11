import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { REPLY } from '../copy';
import { summarizeResult } from '../result-summary';
import { roofCardData } from '../roof';
import { EMAPA_BUILDING } from '../test-support/fixtures';
import { showcaseAssessment } from '../test-support/showcase';
import { ChatHeader } from './chat-header';
import { Composer } from './composer';
import { QuickReplies } from './quick-replies';
import { ResultCard } from './result-card';
import { RoofCard } from './roof-card';

vi.mock('@/components/source-badge', () => ({
    SourceBadge: ({ src }: { src: string }) => (
        <span data-testid="source" data-src={src} />
    ),
}));

describe('chat components', () => {
    it('shows the step and closes', () => {
        const onClose = vi.fn();

        render(
            <ChatHeader
                variant="sidebar"
                phase="roof_type"
                onClose={onClose}
            />,
        );
        expect(screen.getByText('korak 2 od 6 · krov')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute(
            'aria-valuenow',
            '2',
        );
        expect(document.querySelectorAll('[data-done]')).toHaveLength(2);
        fireEvent.click(
            screen.getByRole('button', { name: 'Zatvori razgovor' }),
        );
        expect(onClose).toHaveBeenCalled();
    });

    it('marks the chosen reply and locks old ones', () => {
        const onPick = vi.fn();
        const { rerender } = render(
            <QuickReplies
                replies={[REPLY.roof_yes, REPLY.roof_other]}
                chosen={null}
                active
                onPick={onPick}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Izabraću drugu' }));
        expect(onPick).toHaveBeenCalledWith('roof_other');
        rerender(
            <QuickReplies
                replies={[REPLY.roof_yes, REPLY.roof_other]}
                chosen="roof_yes"
                active={false}
                onPick={onPick}
            />,
        );
        expect(
            screen.getByRole('button', { name: /Da, to je moj krov/ }),
        ).toHaveAttribute('aria-pressed', 'true');
        expect(
            screen.getByRole('button', { name: 'Izabraću drugu' }),
        ).toBeDisabled();
    });

    it('shows the roof card like the design', () => {
        render(
            <RoofCard
                data={{
                    ...roofCardData({
                        kind: 'building',
                        building: EMAPA_BUILDING,
                    }),
                    aspect: { value: 54, unit: '°', src: 'voltis' },
                }}
            />,
        );
        expect(screen.getByText('159,93 m²')).toBeInTheDocument();
        expect(screen.getByText('jugozapad · 54°')).toBeInTheDocument();
        expect(
            screen.getAllByTestId('source').map((e) => e.dataset.src),
        ).toEqual(['emapa', 'voltis']);
    });

    it('shows the result without inventing savings', () => {
        const { rerender } = render(
            <ResultCard data={summarizeResult(showcaseAssessment())} />,
        );

        // Showcase: 508,23 € (seed P1).
        expect(
            within(
                screen.getByText('Godišnja ušteda').closest('li')!,
            ).getByText(/508/),
        ).toBeInTheDocument();
        // P5: the test sets the state itself.
        rerender(
            <ResultCard
                data={summarizeResult(
                    showcaseAssessment({
                        economics: {
                            savings_year: { value: null },
                            payback_years: { value: null },
                        },
                    }),
                )}
            />,
        );
        expect(screen.getByText('3,9')).toBeInTheDocument();
        expect(
            screen.getByText('kWp je snaga panela na punom suncu.'),
        ).toBeInTheDocument();
        expect(screen.getByText(/4\.994/)).toBeInTheDocument();

        const savings = screen.getByText('Godišnja ušteda').closest('li')!;

        expect(within(savings).getByText('—')).toBeInTheDocument();
        expect(
            within(savings).getByText('čeka potvrdu tarife'),
        ).toBeInTheDocument();
        expect(screen.getByText('Zašto 3,9 kWp?')).toBeInTheDocument();
        expect(screen.getAllByTestId('rule').map((e) => e.dataset.id)).toEqual([
            'R1',
            'R4',
            'R10',
        ]);
    });

    it('sends trimmed text and nothing when empty', () => {
        const onSend = vi.fn();

        render(
            <Composer
                variant="sidebar"
                phase="address"
                disabled={false}
                onSend={onSend}
                onContinueMap={vi.fn()}
            />,
        );

        const input = screen.getByPlaceholderText('Ulica i broj, mjesto');

        fireEvent.submit(input.closest('form')!);
        expect(onSend).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: '  Aerodromska 22 ' } });
        fireEvent.submit(input.closest('form')!);
        expect(onSend).toHaveBeenCalledWith('Aerodromska 22');
        expect(input).toHaveValue('');
    });

    it('asks for numbers with a decimal keyboard and waits while busy', () => {
        render(
            <Composer
                variant="sidebar"
                phase="connection_kw"
                disabled
                onSend={vi.fn()}
                onContinueMap={vi.fn()}
            />,
        );
        expect(screen.getByPlaceholderText('Upiši broj')).toHaveAttribute(
            'inputmode',
            'decimal',
        );
        expect(screen.getByRole('button', { name: 'Pošalji' })).toBeDisabled();
    });

    it('offers only "continue on the map" in the hero after step 1', () => {
        const onContinueMap = vi.fn();

        render(
            <Composer
                variant="hero"
                phase="roof_type"
                disabled={false}
                onSend={vi.fn()}
                onContinueMap={onContinueMap}
            />,
        );
        expect(screen.queryByRole('textbox')).toBeNull();
        fireEvent.click(
            screen.getByRole('button', { name: 'Nastavi na mapi' }),
        );
        expect(onContinueMap).toHaveBeenCalled();
    });
});

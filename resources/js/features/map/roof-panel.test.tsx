import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vite-plus/test';
import emapaFixture from '@/fixtures/buildings-at.emapa.json';
import overtureFixture from '@/fixtures/buildings-at.overture.json';
import parametersFixture from '@/fixtures/parameters.json';
import type { BuildingAtResponse, ParametersResponse } from '@/types/contracts';
import { parameterSources } from './parameters';
import { fromDrawnPolygon, toRoofCandidate } from './roof-candidate';
import { RoofPanel } from './roof-panel';
import { mergeSources } from './sources';

const candidate = toRoofCandidate(emapaFixture as BuildingAtResponse);

const sources = mergeSources(
    candidate.sources,
    parameterSources(parametersFixture as ParametersResponse),
);

type Props = ComponentProps<typeof RoofPanel>;

function renderPanel(overrides: Partial<Props> = {}) {
    const props: Props = {
        candidate,
        aspectDeg: 54,
        aspectSrc: 'voltis',
        roofType: 'gable',
        sources,
        variant: 'desktop',
        onRoofTypeChange: vi.fn(),
        onAspectReset: vi.fn(),
        onContinue: vi.fn(),
        onClear: vi.fn(),
        ...overrides,
    };

    render(<RoofPanel {...props} />);

    return props;
}

describe('RoofPanel', () => {
    it('shows the showcase roof like the design', () => {
        renderPanel();

        expect(
            screen.getByRole('heading', {
                name: 'Parcela 2090/144, Podgorica',
            }),
        ).toBeInTheDocument();
        expect(screen.getByText('K.O. Podgorica III')).toBeInTheDocument();
        expect(screen.getByText('159,93 m²')).toBeInTheDocument();
        expect(screen.getByText('jugozapad · 54°')).toBeInTheDocument();
        expect(screen.getByText('12 m')).toBeInTheDocument();

        // Usable area and the largest system: the browser computes neither.
        expect(screen.getAllByText('—')).toHaveLength(2);
        expect(
            document.querySelector('[data-src="param:usable_factor"]'),
        ).not.toBeNull();
        expect(
            document.querySelector('[data-src="param:panel_wp_per_m2"]'),
        ).not.toBeNull();
        expect(document.body.textContent).not.toMatch(/\d\s*kWp/);
        expect(document.body.innerHTML).not.toContain('nepotvrđeno');

        const gable = screen.getByRole('radio', { name: /Dvovodni/ });

        expect(gable).toHaveAttribute('aria-checked', 'true');
        expect(within(gable).getByText('prema eMapi')).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'Vrati izračunatu stranu' }),
        ).not.toBeInTheDocument();
    });

    it('offers the computed side back after turning the arrow', () => {
        const { onAspectReset } = renderPanel({ aspectSrc: 'user' });

        fireEvent.click(
            screen.getByRole('button', { name: 'Vrati izračunatu stranu' }),
        );

        expect(onAspectReset).toHaveBeenCalledTimes(1);
    });

    it('hides the height row when height is unknown', () => {
        renderPanel({ candidate: { ...candidate, heightM: null } });

        expect(screen.queryByText('Visina zgrade')).not.toBeInTheDocument();
    });

    it('titles a building without a parcel', () => {
        renderPanel({
            candidate: toRoofCandidate(overtureFixture as BuildingAtResponse),
        });

        expect(
            screen.getByRole('heading', { name: 'Izabrana zgrada' }),
        ).toBeInTheDocument();
    });

    it('needs a roof type before continuing', () => {
        renderPanel({ roofType: null });

        expect(
            screen.getByRole('button', { name: 'Nastavi na detalje krova' }),
        ).toBeDisabled();
        expect(screen.getByText('Izaberi tip krova.')).toBeInTheDocument();
    });

    it('continues with the chosen roof', () => {
        const { onContinue, onRoofTypeChange, onClear } = renderPanel();

        fireEvent.click(
            screen.getByRole('button', { name: 'Nastavi na detalje krova' }),
        );
        expect(onContinue).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('radio', { name: /Ravan/ }));
        expect(onRoofTypeChange).toHaveBeenCalledWith('flat');

        fireEvent.click(
            screen.getByRole('button', { name: 'Izaberi drugu zgradu' }),
        );
        expect(onClear).toHaveBeenCalledTimes(1);
    });

    it('draws a drawn roof again only from its own button', () => {
        const onRedraw = vi.fn();
        const { onClear } = renderPanel({
            candidate: fromDrawnPolygon(candidate.polygon),
            onRedraw,
        });

        fireEvent.click(screen.getByRole('button', { name: 'Zatvori' }));
        expect(onClear).toHaveBeenCalledTimes(1);
        expect(onRedraw).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Nacrtaj ponovo' }));
        expect(onRedraw).toHaveBeenCalledTimes(1);
        expect(onClear).toHaveBeenCalledTimes(1);
    });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import { PotentialLegend } from './potential-legend';

describe('PotentialLegend', () => {
    it('explains the colours of the potential', () => {
        render(<PotentialLegend mode="pmtiles" variant="card" />);

        expect(screen.getByText('Potencijal krova')).toBeInTheDocument();
        expect(screen.getByText('kWh/kWp godišnje')).toBeInTheDocument();
        expect(
            screen.getByText('bljeđe: visina zgrade nije poznata'),
        ).toBeInTheDocument();
    });

    it('explains that potential is unavailable', () => {
        render(<PotentialLegend mode="fallback" variant="card" />);

        expect(
            screen.getByText(
                'Potencijal trenutno nije dostupan — zgrade su prikazane bez boje potencijala.',
            ),
        ).toBeInTheDocument();
        expect(screen.queryByText('kWh/kWp godišnje')).not.toBeInTheDocument();
    });

    it('opens the legend from the pill on a phone', () => {
        render(<PotentialLegend mode="pmtiles" variant="pill" />);

        const pill = screen.getByRole('button', {
            name: 'potencijal · indikativno',
        });

        expect(pill).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(pill);

        expect(pill).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Potencijal krova')).toBeInTheDocument();
    });
});

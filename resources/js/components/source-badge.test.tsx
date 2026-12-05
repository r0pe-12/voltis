import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import type { SourceInfo } from '@/types/contracts';
import { SourceBadge } from './source-badge';

const pvgis: SourceInfo = {
    label: 'PVGIS 5.3 (EU JRC)',
    url: 'https://re.jrc.ec.europa.eu/pvg_tools/en/',
    date: '2026-11-26',
    needs_source: false,
};

const teamDecision: SourceInfo = {
    label: 'SPEC §6.1',
    url: 'docs/SPEC.md',
    date: null,
    needs_source: false,
};

const unconfirmed: SourceInfo = {
    label: 'Solari 5000+ (izvedeno)',
    url: null,
    date: null,
    needs_source: true,
};

describe('SourceBadge', () => {
    it('marks a source that needs confirming', () => {
        render(
            <SourceBadge src="param:x" sources={{ 'param:x': unconfirmed }} />,
        );

        expect(screen.getByText('nepotvrđeno')).toBeInTheDocument();
    });

    it('shows no marker for a confirmed source', () => {
        render(<SourceBadge src="pvgis" sources={{ pvgis }} />);

        expect(screen.queryByText('nepotvrđeno')).not.toBeInTheDocument();
    });

    it('shows the short source name the design gives it', () => {
        render(<SourceBadge src="pvgis" sources={{ pvgis }} />);

        expect(
            screen.getByRole('button', { name: 'Izvor: PVGIS 5.3 (EU JRC)' }),
        ).toHaveTextContent('PVGIS');
    });

    it('shows the icon alone for a parameter', () => {
        render(
            <SourceBadge
                src="param:default_tilt_sloped"
                sources={{ 'param:default_tilt_sloped': teamDecision }}
            />,
        );

        expect(
            screen.getByRole('button', { name: 'Izvor: SPEC §6.1' }),
        ).toHaveTextContent(/^$/);
    });

    it('opens a popover with the name, link and date', () => {
        render(<SourceBadge src="pvgis" sources={{ pvgis }} />);

        fireEvent.click(screen.getByRole('button', { name: /PVGIS 5\.3/ }));

        expect(
            screen.getByRole('dialog', { name: 'Izvor: PVGIS 5.3 (EU JRC)' }),
        ).toBeInTheDocument();
        expect(screen.getByText('PVGIS 5.3 (EU JRC)')).toBeInTheDocument();
        expect(screen.getByText('26.11.2026.')).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /re\.jrc\.ec\.europa\.eu/ }),
        ).toHaveAttribute('href', 'https://re.jrc.ec.europa.eu/pvg_tools/en/');
    });

    it('links a team-document source to the Izvori page', () => {
        render(
            <SourceBadge
                src="param:default_tilt_sloped"
                sources={{ 'param:default_tilt_sloped': teamDecision }}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: /SPEC §6\.1/ }));

        expect(
            screen.getByRole('link', { name: /Izvori i parametri/ }),
        ).toHaveAttribute('href', '/izvori');
    });

    it('explains an unconfirmed value and an unknown date', () => {
        render(
            <SourceBadge src="param:x" sources={{ 'param:x': unconfirmed }} />,
        );

        fireEvent.click(screen.getByRole('button', { name: /Solari 5000\+/ }));

        expect(
            screen.getByText('Nepotvrđeno — koristi kao okvirnu vrijednost.'),
        ).toBeInTheDocument();
        expect(screen.getByText('—')).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('renders nothing for a key missing from the sources', () => {
        const { container } = render(<SourceBadge src="pvgis" sources={{}} />);

        expect(container).toBeEmptyDOMElement();
    });
});

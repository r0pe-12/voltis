import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { useReducedMotionPreference } from '../../lib/motion';
import {
    SHOWCASE_RULES,
    showcaseAssessment,
} from '../../test-support/showcase';
import { CountUp } from '../count-up';
import { MonthlyChart } from './monthly-chart';
import { OrientationVariants } from './orientation-variants';
import { RulesList } from './rules-list';
import { StatTiles } from './stat-tiles';

vi.mock('../../lib/motion', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../lib/motion')>()),
    useReducedMotionPreference: vi.fn(() => false),
}));

describe('result sections', () => {
    it('never shows zero for missing savings', () => {
        const { rerender } = render(
            <StatTiles result={showcaseAssessment()} />,
        );
        const savingsOf = () =>
            screen.getByText('Godišnja ušteda').closest('article')!;
        // The showcase saves 508,23 € a year (seed P1).
        expect(within(savingsOf()).getAllByText('508')).not.toHaveLength(0);
        expect(within(savingsOf()).queryByText('nepotvrđeno')).toBeNull();
        // P5: the test sets the state itself.
        rerender(
            <StatTiles
                result={showcaseAssessment({
                    economics: {
                        savings_year: { value: null },
                        payback_years: { value: null },
                    },
                })}
            />,
        );
        const savings = savingsOf();
        expect(within(savings).getByText('—')).toBeInTheDocument();
        expect(
            within(savings).getByText('čeka potvrdu tarife'),
        ).toBeInTheDocument();
        expect(within(savings).getByText('nepotvrđeno')).toBeInTheDocument();
        expect(within(savings).queryByText(/^0/)).toBeNull();
        // The visually hidden final number.
        expect(screen.getByText('4.994')).toBeInTheDocument();
    });

    it('shows the final number at once with reduced motion', () => {
        vi.mocked(useReducedMotionPreference).mockReturnValue(true);
        render(<CountUp value={3.9} decimals={1} durationMs={800} />);
        expect(screen.getAllByText('3,9')).toHaveLength(2);
    });

    it('gives screen readers the monthly values', () => {
        render(<MonthlyChart result={showcaseAssessment()} />);
        const rows = screen.getAllByRole('row');
        expect(rows).toHaveLength(13); // header + 12
        expect(
            within(screen.getByRole('row', { name: /jul/ })).getByText('620'),
        ).toBeInTheDocument();
    });

    it('expands the rule list and marks pending rules', () => {
        // The showcase has R2 false; the test sets "čeka parametar" (P5).
        const pendingRoof = SHOWCASE_RULES.map((r) =>
            r.id === 'R2' ? { ...r, fired: null } : r,
        );
        render(
            <RulesList
                result={showcaseAssessment({
                    recommendation: { rules: pendingRoof },
                })}
            />,
        );
        expect(screen.getByText('Zašto 3,9 kWp?')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(5);
        expect(
            screen.getByText('čeka parametar', { selector: '[data-status]' }),
        ).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole('button', { name: 'Prikaži svih 12 pravila' }),
        );
        expect(screen.getAllByRole('listitem')).toHaveLength(12);
    });

    it('shows the east and west variants only when R6 gives them', () => {
        const { container, rerender } = render(
            <OrientationVariants result={showcaseAssessment()} />,
        );
        expect(container).toBeEmptyDOMElement(); // the example: variants []
        // The source as in pvgis-assess (N12).
        const kwh = (value: number, side: 'east' | 'west') => ({
            value,
            unit: 'kWh',
            src: `param:orientation_yield_${side}_30`,
        });
        const north = showcaseAssessment({
            recommendation: {
                variants: [
                    {
                        side: 'istok',
                        aspect_deg: -90,
                        kwh_year: kwh(4100, 'east'),
                    },
                    {
                        side: 'zapad',
                        aspect_deg: 90,
                        kwh_year: kwh(4050, 'west'),
                    },
                ],
            },
        });
        rerender(<OrientationVariants result={north} />);
        expect(
            screen.getByText('Istočna i zapadna varijanta'),
        ).toBeInTheDocument();
        expect(screen.getByText('4.100 kWh godišnje')).toBeInTheDocument();
        expect(screen.getByText('4.050 kWh godišnje')).toBeInTheDocument();
    });
});

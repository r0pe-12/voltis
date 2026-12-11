import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vite-plus/test';
import parameters from '@/fixtures/parameters.json';
import type { ParametersResponse } from '@/types/contracts';
import { indexParameters } from '../../lib/parameters';
import { showcaseTarget } from '../../test-support/showcase';
import { AdvancedFields } from './advanced-fields';
import { ConsumptionField } from './consumption-field';
import { RoofSummary } from './roof-summary';
import { RoofTypePicker } from './roof-type-picker';
import { TiltPicker } from './tilt-picker';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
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

const index = indexParameters(parameters as ParametersResponse);

describe('Detalji krova sections', () => {
    it('picks a roof type as a radio group', () => {
        const onChange = vi.fn();
        render(
            <RoofTypePicker
                value={null}
                onChange={onChange}
                error="Izaberi tip krova."
            />,
        );
        fireEvent.click(screen.getByRole('radio', { name: /Dvovodni/ }));
        expect(onChange).toHaveBeenCalledWith('gable');
        expect(screen.getByText('Izaberi tip krova.')).toBeInTheDocument();
    });

    it('offers four tilt cards and the PVGIS default for flat roofs', () => {
        const onChange = vi.fn();
        const onReset = vi.fn();
        const { rerender } = render(
            <TiltPicker
                roofType="gable"
                value={30}
                touched={false}
                onChange={onChange}
                onReset={onReset}
            />,
        );
        expect(screen.getAllByRole('radio')).toHaveLength(4);
        fireEvent.click(screen.getByRole('radio', { name: /20°/ }));
        expect(onChange).toHaveBeenCalledWith(20);
        rerender(
            <TiltPicker
                roofType="flat"
                value={null}
                touched={false}
                onChange={onChange}
                onReset={onReset}
            />,
        );
        expect(screen.getByText('najbolji (PVGIS)')).toBeInTheDocument();
        rerender(
            <TiltPicker
                roofType="flat"
                value={20}
                touched
                onChange={onChange}
                onReset={onReset}
            />,
        );
        fireEvent.click(
            screen.getByRole('button', { name: 'Vrati na najbolji' }),
        );
        expect(onReset).toHaveBeenCalled();
    });

    it('shows twelve month inputs and the pending tariff note', () => {
        const props = {
            text: '',
            monthlyTexts: Array<string>(12).fill(''),
            onKind: vi.fn(),
            onText: vi.fn(),
            onMonth: vi.fn(),
        };
        const { rerender } = render(
            <ConsumptionField kind="kwh_monthly" billBlock={null} {...props} />,
        );
        expect(screen.getByLabelText('jul')).toBeInTheDocument();
        expect(screen.getAllByRole('textbox')).toHaveLength(12);
        rerender(
            <ConsumptionField
                kind="bill_monthly_eur"
                billBlock={{ kind: 'tariffs' }}
                {...props}
            />,
        );
        expect(screen.getByText(/tarife čekaju potvrdu/)).toBeInTheDocument();
        rerender(
            <ConsumptionField
                kind="bill_monthly_eur"
                billBlock={{ kind: 'connection', maxKw: 34.5 }}
                {...props}
            />,
        );
        expect(
            screen.getByText(
                'Za priključke iznad 34,5 kW račun još ne pretvaramo u kWh. Upiši potrošnju u kWh.',
            ),
        ).toBeInTheDocument();
        expect(screen.queryByText(/tarife čekaju/)).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Unesi u kWh' }));
        expect(props.onKind).toHaveBeenCalledWith('kwh_year');
        rerender(
            <ConsumptionField
                kind="kwh_year"
                billBlock={{ kind: 'tariffs' }}
                {...props}
            />,
        );
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveFocus();
    });

    it('opens advanced overrides with the parameter price as placeholder', () => {
        render(
            <AdvancedFields
                texts={{
                    kwp: '',
                    price_per_kwp: '',
                    usable_factor: '',
                    panel_wp_per_m2: '',
                }}
                errors={{}}
                index={index}
                onChange={vi.fn()}
            />,
        );
        expect(screen.queryByLabelText(/Cijena po kWp/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Napredno/ }));
        expect(screen.getByLabelText(/Cijena po kWp/)).toHaveAttribute(
            'placeholder',
            '1.300',
        );
    });

    it('summarises the showcase roof without inventing the max power', () => {
        const { rerender } = render(
            <RoofSummary
                target={showcaseTarget()}
                roofType="gable"
                index={index}
            />,
        );
        expect(screen.getByText('159,93')).toBeInTheDocument();
        // The server computes the largest system of the roof.
        expect(screen.getByText('—')).toBeInTheDocument();
        // Seed P1: panel_wp_per_m2 has a source.
        expect(screen.queryByText('nepotvrđeno')).toBeNull();
        // A side the user did not set.
        expect(screen.getByText('računa se u procjeni')).toBeInTheDocument();
        expect(
            screen.getByRole('img', { name: 'Obris krova' }),
        ).toBeInTheDocument();
        rerender(
            <RoofSummary
                target={{ ...showcaseTarget(), aspectDeg: 54 }}
                roofType="gable"
                index={index}
            />,
        );
        expect(screen.getByText('jugozapad · 54°')).toBeInTheDocument();
        expect(
            screen.getByRole('img', { name: 'Krov gleda na jugozapad' }),
        ).toBeInTheDocument();
    });

    it('marks roof numbers with the sources production really has', () => {
        const { container, rerender } = render(
            <RoofSummary
                target={showcaseTarget()}
                roofType="gable"
                index={index}
            />,
        );
        const marks = () =>
            [...container.querySelectorAll('[data-source]')].map((element) =>
                element.getAttribute('data-source'),
            );
        // Area and largest system; the side is not set.
        expect(marks()).toEqual(['emapa', 'param:panel_wp_per_m2']);
        rerender(
            <RoofSummary
                target={{ ...showcaseTarget(), aspectDeg: 70 }}
                roofType="gable"
                index={index}
            />,
        );
        expect(marks()).toEqual(['emapa', 'param:panel_wp_per_m2', 'user']);
        rerender(
            <RoofSummary
                target={{ ...showcaseTarget(), sources: {} }}
                roofType="gable"
                index={index}
            />,
        );
        // A source the response does not have is never made up.
        expect(marks()).not.toContain('emapa');
    });

    it('marks unknown area and flat orientation', () => {
        render(
            <RoofSummary
                target={{
                    ...showcaseTarget(),
                    areaM2: null,
                    areaSrc: null,
                    aspectDeg: 70,
                }}
                roofType="flat"
                index={index}
            />,
        );
        expect(screen.getByText('računa se u procjeni')).toBeInTheDocument();
        expect(
            screen.getByText('jug · paneli na nosačima'),
        ).toBeInTheDocument();
    });
});

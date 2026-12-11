import { fireEvent, render, screen } from '@testing-library/react';
import type * as GeoJSON from 'geojson';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { AspectHandle } from './aspect-handle';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import { SHOWCASE_RING } from './test-utils/shapes';

const polygon: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

let fake: FakeMap;

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
    fake.project.mockReturnValue({ x: 100, y: 100 });
});

describe('AspectHandle', () => {
    it('rotates with the keyboard', () => {
        const onChange = vi.fn<(aspect: number) => void>();

        render(
            <AspectHandle
                map={asMap(fake)}
                polygon={polygon}
                aspectDeg={54}
                onChange={onChange}
            />,
        );

        const slider = screen.getByRole('slider', { name: 'Strana krova' });

        fireEvent.keyDown(slider, { key: 'ArrowRight' });
        expect(onChange).toHaveBeenLastCalledWith(59);

        fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true });
        expect(onChange).toHaveBeenLastCalledWith(39);
    });

    it('wraps over north', () => {
        const onChange = vi.fn<(aspect: number) => void>();
        const { rerender } = render(
            <AspectHandle
                map={asMap(fake)}
                polygon={polygon}
                aspectDeg={178}
                onChange={onChange}
            />,
        );

        fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
        expect(onChange).toHaveBeenLastCalledWith(-177);

        rerender(
            <AspectHandle
                map={asMap(fake)}
                polygon={polygon}
                aspectDeg={-177}
                onChange={onChange}
            />,
        );

        expect(screen.getByRole('slider')).toHaveTextContent('sjever');
    });

    it('describes itself for screen readers', () => {
        render(
            <AspectHandle
                map={asMap(fake)}
                polygon={polygon}
                aspectDeg={54}
                onChange={vi.fn()}
            />,
        );

        const slider = screen.getByRole('slider', { name: 'Strana krova' });

        expect(slider).toHaveAttribute('aria-valuemin', '-180');
        expect(slider).toHaveAttribute('aria-valuemax', '180');
        expect(slider).toHaveAttribute('aria-valuenow', '54');
        expect(slider).toHaveAttribute(
            'aria-valuetext',
            'jugozapad, 54 stepeni',
        );
    });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import type { DrawState } from './draw';
import { DrawToolbar } from './draw-toolbar';
import type { LngLat } from './geo';

const VERTICES: LngLat[] = [
    [19.2772, 42.4323],
    [19.2774, 42.4322],
    [19.2773, 42.4321],
    [19.2771, 42.4322],
];

function drawing(count: number, error: DrawState['error'] = null): DrawState {
    return { vertices: VERTICES.slice(0, count), closed: false, error };
}

function renderToolbar(state: DrawState, isMobile = false) {
    const handlers = { onUndo: vi.fn(), onFinish: vi.fn(), onCancel: vi.fn() };

    render(<DrawToolbar state={state} isMobile={isMobile} {...handlers} />);

    return handlers;
}

describe('DrawToolbar', () => {
    it('cannot finish two vertices', () => {
        renderToolbar(drawing(2));

        expect(screen.getByText(/Postavljena 2 tjemena/)).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Završi oblik' }),
        ).toBeDisabled();
    });

    it('finishes four vertices', () => {
        const { onFinish } = renderToolbar(drawing(4));
        const finish = screen.getByRole('button', { name: 'Završi oblik' });

        expect(finish).toBeEnabled();

        fireEvent.click(finish);
        expect(onFinish).toHaveBeenCalledTimes(1);
    });

    it('says when the edges cross', () => {
        renderToolbar(drawing(4, 'self_intersection'));

        expect(screen.getByRole('alert')).toHaveTextContent(
            'Ivice krova se sijeku. Poništi tačku pa nastavi.',
        );
    });

    it('asks a phone to tap and can stop drawing', () => {
        const { onCancel } = renderToolbar(drawing(2), true);

        expect(
            screen.getByText('Dodirni uglove krova redom'),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole('button', { name: 'Prekini crtanje' }),
        );
        expect(onCancel).toHaveBeenCalledTimes(1);
    });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { MapNotice } from './map-notice';

function mediaQueryList(query: string, matches: boolean): MediaQueryList {
    return {
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    };
}

function onPhone(): void {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
        mediaQueryList(query, query === '(max-width: 767px)'),
    );
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('MapNotice', () => {
    it('says that no building is mapped here and offers to draw the roof', () => {
        const onDraw = vi.fn();
        const onClose = vi.fn();

        render(<MapNotice tone="missing" onDraw={onDraw} onClose={onClose} />);

        const notice = screen.getByRole('alert');

        expect(notice).toHaveTextContent('Ovdje nema ucrtane zgrade');
        expect(notice).toHaveTextContent(
            'U našim podacima na ovom mjestu nema obrisa. Nacrtaj krov u nekoliko klikova — procjena radi isto.',
        );
        expect(
            screen.getByRole('heading', { name: 'Ovdje nema ucrtane zgrade' }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Nacrtaj krov' }));
        expect(onDraw).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Zatvori' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(
            screen.queryByRole('button', { name: 'Pokušaj ponovo' }),
        ).not.toBeInTheDocument();
    });

    it('says when the building cannot be loaded and still offers to draw', () => {
        const onDraw = vi.fn();

        render(<MapNotice tone="error" onDraw={onDraw} onClose={vi.fn()} />);

        const notice = screen.getByRole('alert');

        expect(notice).toHaveTextContent('Zgrada trenutno ne može da se učita');
        expect(notice).toHaveTextContent(
            'Pokušaj ponovo za nekoliko sekundi ili nacrtaj krov sam.',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Nacrtaj krov' }));
        expect(onDraw).toHaveBeenCalledTimes(1);
        expect(
            screen.getByRole('button', { name: 'Zatvori' }),
        ).toBeInTheDocument();
    });

    it('only asks to wait when the clicks were throttled', () => {
        const onClose = vi.fn();

        render(
            <MapNotice tone="throttled" onDraw={vi.fn()} onClose={onClose} />,
        );

        const notice = screen.getByRole('alert');

        expect(notice).toHaveTextContent('Previše klikova u kratkom roku');
        expect(notice).toHaveTextContent('Sačekaj minut pa pokušaj ponovo.');
        expect(
            screen.queryByRole('button', { name: 'Nacrtaj krov' }),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Zatvori' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('offers a retry when the basemap does not load', () => {
        const onRetry = vi.fn();

        render(<MapNotice tone="basemap" onRetry={onRetry} />);

        const notice = screen.getByRole('alert');

        expect(notice).toHaveTextContent('Podloga mape se ne učitava');
        expect(notice).toHaveTextContent(
            'OpenFreeMap trenutno ne odgovara. Pokušaj ponovo za koji minut.',
        );
        expect(screen.getAllByRole('button')).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('offers a retry when the map itself cannot be shown', () => {
        const onRetry = vi.fn();

        render(<MapNotice tone="display" onRetry={onRetry} />);

        const notice = screen.getByRole('alert');

        expect(notice).toHaveTextContent('Mapa ne može da se prikaže');
        expect(notice).toHaveTextContent(
            'Pregledač nije uspio da pokrene 3D prikaz mape. Pokušaj ponovo ili otvori stranicu u drugom pregledaču.',
        );
        expect(screen.getAllByRole('button')).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('leaves out a button nobody listens to', () => {
        render(<MapNotice tone="missing" onClose={vi.fn()} />);

        expect(
            screen.queryByRole('button', { name: 'Nacrtaj krov' }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Zatvori' }),
        ).toBeInTheDocument();
    });

    it('gives every button a touch target of 44 px', () => {
        render(<MapNotice tone="missing" onDraw={vi.fn()} onClose={vi.fn()} />);

        for (const button of screen.getAllByRole('button')) {
            expect(button).toHaveClass('h-11');
        }
    });

    it('hands the clicked point to the layout, which places the card next to it from md up', () => {
        render(
            <MapNotice
                tone="missing"
                anchor={{ x: 570, y: 418 }}
                onDraw={vi.fn()}
                onClose={vi.fn()}
            />,
        );

        const placed = screen.getByTestId('map-notice-place');

        expect(placed.style.getPropertyValue('--notice-x')).toBe('570px');
        expect(placed.style.getPropertyValue('--notice-y')).toBe('418px');
        expect(placed).toHaveClass('md:absolute');
        // Below md the same card stays at the bottom: no unprefixed position.
        expect(placed).not.toHaveClass('absolute');
    });

    it('stays in the middle without a clicked point', () => {
        render(<MapNotice tone="basemap" onRetry={vi.fn()} />);

        const placed = screen.getByTestId('map-notice-place');

        expect(placed.style.getPropertyValue('--notice-x')).toBe('');
        expect(placed).not.toHaveClass('md:absolute');
    });

    it('comes in the same on a phone', () => {
        onPhone();

        render(<MapNotice tone="missing" onClose={vi.fn()} />);

        expect(screen.getByRole('alert')).toHaveTextContent(
            'Ovdje nema ucrtane zgrade',
        );
    });
});

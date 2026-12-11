import { render, screen } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { ClickMarker } from './click-marker';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';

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

function reduceMotion(): void {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
        mediaQueryList(query, query === '(prefers-reduced-motion: reduce)'),
    );
}

let fake: FakeMap;

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
    fake.project.mockReturnValue({ x: 200, y: 150 });
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('ClickMarker', () => {
    it('marks the clicked place on the screen', () => {
        render(
            <ClickMarker
                map={asMap(fake)}
                lngLat={[19.27727, 42.43223]}
                ring={false}
            />,
        );

        const marker = screen.getByTestId('click-marker');

        expect(marker.style.transform).toBe('translate(200px, 150px)');
        expect(fake.project).toHaveBeenCalledWith([19.27727, 42.43223]);
        expect(screen.queryByTestId('click-marker-ring')).toBeNull();
    });

    it('never takes a click away from the map', () => {
        render(
            <ClickMarker
                map={asMap(fake)}
                lngLat={[19.27727, 42.43223]}
                ring
            />,
        );

        const marker = screen.getByTestId('click-marker');

        expect(marker).toHaveClass('pointer-events-none');
        expect(marker).toHaveAttribute('aria-hidden', 'true');
    });

    it('rings once where no building was found', () => {
        render(
            <ClickMarker
                map={asMap(fake)}
                lngLat={[19.27727, 42.43223]}
                ring
            />,
        );

        expect(screen.getByTestId('click-marker-ring')).toBeInTheDocument();
    });

    it('leaves the ring out with reduced motion', () => {
        reduceMotion();

        render(
            <ClickMarker
                map={asMap(fake)}
                lngLat={[19.27727, 42.43223]}
                ring
            />,
        );

        expect(screen.getByTestId('click-marker')).toBeInTheDocument();
        expect(screen.queryByTestId('click-marker-ring')).toBeNull();
    });

    it('draws nothing before the map can place it', () => {
        render(<ClickMarker map={null} lngLat={[19.27727, 42.43223]} ring />);

        expect(screen.queryByTestId('click-marker')).toBeNull();
    });
});

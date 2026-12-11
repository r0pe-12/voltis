import { fireEvent, render, screen } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { MapControls } from './map-controls';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';

type GetCurrentPosition = Geolocation['getCurrentPosition'];

/** jsdom has no geolocation: the test gives it one. */
function mockGeolocation(getCurrentPosition: GetCurrentPosition): void {
    Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: { getCurrentPosition },
    });
}

let fake: FakeMap;

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
});

afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
    vi.restoreAllMocks();
});

describe('MapControls', () => {
    it('zooms in and turns the map to the north', () => {
        render(<MapControls map={asMap(fake)} chatOpen={false} />);

        fireEvent.click(screen.getByRole('button', { name: 'Uvećaj' }));
        expect(fake.zoomIn).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole('button', { name: 'Okreni mapu ka sjeveru' }),
        );
        expect(fake.resetNorth).toHaveBeenCalledTimes(1);
    });

    it('flies to the location of the user', () => {
        mockGeolocation((success) =>
            success({
                coords: { longitude: 19.26, latitude: 42.44 },
            } as GeolocationPosition),
        );

        render(<MapControls map={asMap(fake)} chatOpen={false} />);

        fireEvent.click(
            screen.getByRole('button', { name: 'Prikaži moju lokaciju' }),
        );

        expect(fake.flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [19.26, 42.44] }),
        );
    });

    it('says when the location cannot be found', () => {
        mockGeolocation((_success, error) =>
            error?.({ code: 1 } as GeolocationPositionError),
        );

        render(<MapControls map={asMap(fake)} chatOpen={false} />);

        fireEvent.click(
            screen.getByRole('button', { name: 'Prikaži moju lokaciju' }),
        );

        expect(screen.getByRole('status')).toHaveTextContent(
            'Ne mogu da odredim tvoju lokaciju.',
        );
        expect(fake.flyTo).not.toHaveBeenCalled();
    });
});

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { flyToPlace, mapPadding, prefersReducedMotion } from './camera';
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
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('prefersReducedMotion', () => {
    it('is false unless the system asks for less motion', () => {
        expect(prefersReducedMotion()).toBe(false);
    });

    it('is true when the system asks for less motion', () => {
        reduceMotion();

        expect(prefersReducedMotion()).toBe(true);
    });
});

describe('flyToPlace', () => {
    it('flies to the place with the camera of the design', () => {
        flyToPlace(asMap(fake), 19.27, 42.43);

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
        expect(fake.flyTo).toHaveBeenCalledWith({
            center: [19.27, 42.43],
            zoom: 17.5,
            pitch: 55,
            bearing: -20,
            duration: 1600,
            essential: false,
        });
        expect(fake.jumpTo).not.toHaveBeenCalled();
    });

    it('uses the zoom it is given', () => {
        flyToPlace(asMap(fake), 19.27, 42.43, 18);

        expect(fake.flyTo).toHaveBeenCalledWith({
            center: [19.27, 42.43],
            zoom: 18,
            pitch: 55,
            bearing: -20,
            duration: 1600,
            essential: false,
        });
    });

    it('jumps instead of flying with reduced motion', () => {
        reduceMotion();

        flyToPlace(asMap(fake), 19.27, 42.43);

        expect(fake.jumpTo).toHaveBeenCalledTimes(1);
        expect(fake.jumpTo).toHaveBeenCalledWith({
            center: [19.27, 42.43],
            zoom: 17.5,
            pitch: 55,
            bearing: -20,
        });
        expect(fake.flyTo).not.toHaveBeenCalled();
    });

    it('jumps to the zoom it is given with reduced motion', () => {
        reduceMotion();

        flyToPlace(asMap(fake), 19.27, 42.43, 18);

        expect(fake.jumpTo).toHaveBeenCalledWith({
            center: [19.27, 42.43],
            zoom: 18,
            pitch: 55,
            bearing: -20,
        });
    });

    it.each([
        ['NaN longitude', Number.NaN, 42.43],
        ['NaN latitude', 19.27, Number.NaN],
        ['infinite longitude', Number.POSITIVE_INFINITY, 42.43],
        ['infinite latitude', 19.27, Number.NEGATIVE_INFINITY],
    ])('leaves the camera alone for a %s', (_name, lng, lat) => {
        flyToPlace(asMap(fake), lng, lat);

        expect(fake.flyTo).not.toHaveBeenCalled();
        expect(fake.jumpTo).not.toHaveBeenCalled();
    });

    it('falls back to the design zoom when the zoom is not a number', () => {
        flyToPlace(asMap(fake), 19.27, 42.43, Number.NaN);

        expect(fake.flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ zoom: 17.5 }),
        );
    });
});

describe('mapPadding', () => {
    it('leaves room for the roof panel on the right on desktop', () => {
        expect(
            mapPadding({
                isMobile: false,
                panelOpen: true,
                chatOpen: false,
                viewportHeight: 900,
            }),
        ).toEqual({ top: 0, left: 0, right: 440, bottom: 0 });
    });

    it('leaves room for the chat on the right on desktop', () => {
        expect(
            mapPadding({
                isMobile: false,
                panelOpen: false,
                chatOpen: true,
                viewportHeight: 900,
            }),
        ).toEqual({ top: 0, left: 0, right: 400, bottom: 0 });
    });

    it('gives the chat precedence over the panel on desktop', () => {
        expect(
            mapPadding({
                isMobile: false,
                panelOpen: true,
                chatOpen: true,
                viewportHeight: 900,
            }).right,
        ).toBe(400);
    });

    it('leaves room for the bottom sheet on a phone', () => {
        expect(
            mapPadding({
                isMobile: true,
                panelOpen: true,
                chatOpen: false,
                viewportHeight: 844,
            }),
        ).toEqual({ top: 0, left: 0, right: 0, bottom: 396 });
    });

    it('leaves 76 % of the height for the chat on a phone', () => {
        expect(
            mapPadding({
                isMobile: true,
                panelOpen: false,
                chatOpen: true,
                viewportHeight: 844,
            }),
        ).toEqual({ top: 0, left: 0, right: 0, bottom: 641 });
    });

    it('gives the chat precedence over the panel on a phone', () => {
        expect(
            mapPadding({
                isMobile: true,
                panelOpen: true,
                chatOpen: true,
                viewportHeight: 844,
            }).bottom,
        ).toBe(641);
    });

    it.each([true, false])(
        'has no padding when nothing is open (phone: %s)',
        (isMobile) => {
            expect(
                mapPadding({
                    isMobile,
                    panelOpen: false,
                    chatOpen: false,
                    viewportHeight: 844,
                }),
            ).toEqual({ top: 0, left: 0, right: 0, bottom: 0 });
        },
    );

    it('has no chat padding for a viewport height that is not a number', () => {
        expect(
            mapPadding({
                isMobile: true,
                panelOpen: false,
                chatOpen: true,
                viewportHeight: Number.NaN,
            }).bottom,
        ).toBe(0);
    });
});

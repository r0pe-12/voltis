import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vite-plus/test';

afterEach(cleanup);

/**
 * Define a browser API that Radix, MapLibre or motion expect but jsdom lacks.
 * An API that jsdom already provides is left untouched.
 */
function defineWhenMissing(
    target: object,
    property: string,
    value: unknown,
): void {
    if (Reflect.get(target, property) !== undefined) {
        return;
    }

    Object.defineProperty(target, property, {
        configurable: true,
        writable: true,
        value,
    });
}

class ResizeObserverStub {
    observe(): void {}

    unobserve(): void {}

    disconnect(): void {}
}

class IntersectionObserverStub {
    readonly root: Element | Document | null = null;

    readonly rootMargin: string = '0px';

    readonly thresholds: readonly number[] = [0];

    observe(): void {}

    unobserve(): void {}

    disconnect(): void {}

    takeRecords(): IntersectionObserverEntry[] {
        return [];
    }
}

function matchMediaStub(query: string): MediaQueryList {
    return {
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    };
}

defineWhenMissing(globalThis, 'ResizeObserver', ResizeObserverStub);
defineWhenMissing(globalThis, 'IntersectionObserver', IntersectionObserverStub);
defineWhenMissing(window, 'matchMedia', matchMediaStub);
defineWhenMissing(Element.prototype, 'hasPointerCapture', () => false);
defineWhenMissing(Element.prototype, 'setPointerCapture', () => {});
defineWhenMissing(Element.prototype, 'releasePointerCapture', () => {});
defineWhenMissing(Element.prototype, 'scrollIntoView', () => {});

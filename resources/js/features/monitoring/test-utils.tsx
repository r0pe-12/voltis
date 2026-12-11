/**
 * Shared test helpers of the monitoring screens: a fixed "now", module
 * mocks for Inertia and the source badge, an `apiGet` stub by path and the
 * typed contract examples.
 */
import type { ReactNode } from 'react';
import { vi } from 'vite-plus/test';
import dailyJson from '@/fixtures/daily.json';
import forecastJson from '@/fixtures/forecast.json';
import previewJson from '@/fixtures/production-preview.json';
import roofJson from '@/fixtures/roof.json';
import roofsJson from '@/fixtures/roofs.json';
import { ApiError, apiGet } from '@/lib/api';
import type {
    DailyResponse,
    ForecastResponse,
    ProductionPreviewResponse,
    RoofResponse,
    RoofsResponse,
} from '@/types/contracts';

/** The design's moment: 4.12.2026. at 10:45 in Podgorica. */
export const NOW = new Date('2026-12-04T09:45:49Z');

export function fixNow(at: Date = NOW): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at);
}

export const inertiaModuleMock = {
    Link: ({
        href,
        children,
        className,
    }: {
        href: string;
        children?: ReactNode;
        className?: string;
    }) => (
        <a href={href} className={className}>
            {children}
        </a>
    ),
    Head: () => null,
    router: { visit: vi.fn() },
    usePage: vi.fn(() => ({ url: '/moj-krov', props: {}, flash: {} })),
};

export const sourceBadgeMock = {
    SourceBadge: ({ src }: { src: string }) => (
        <span data-testid="source-badge" data-src={src} />
    ),
};

/** The `data-src` of every source badge under `root`, in DOM order. */
export function badgeSources(root: HTMLElement = document.body): string[] {
    return Array.from(
        root.querySelectorAll<HTMLElement>('[data-testid="source-badge"]'),
    ).map((badge) => badge.dataset.src ?? '');
}

/**
 * Answers `apiGet` by path (query ignored); an `Error` value is thrown.
 * Expects `@/lib/api` to be mocked with `apiGet: vi.fn()`.
 */
export function mockApiGet(byPath: Record<string, unknown>): void {
    vi.mocked(apiGet).mockImplementation(async (path: string) => {
        const pathname = path.split('?')[0];

        if (!(pathname in byPath)) {
            throw new Error(`No mock for ${pathname}`);
        }

        const value = byPath[pathname];

        if (value instanceof Error) {
            throw value;
        }

        return structuredClone(value) as never;
    });
}

export function apiError(status: number, message: string): ApiError {
    return new ApiError(status, message);
}

export const roofFixture = roofJson as RoofResponse;

export const roofsFixture = roofsJson as RoofsResponse;

export const forecastFixture = forecastJson as ForecastResponse;

export const dailyFixture = dailyJson as DailyResponse;

export const previewFixture = previewJson as ProductionPreviewResponse;

/** Roof 8 after its first hourly fetch. */
export const syncedRoof: RoofResponse = {
    ...roofFixture,
    forecast_fetched_at: '2026-12-04T09:45:49Z',
    satellite_fetched_at: '2026-12-04T09:45:49Z',
};

const DESIGN_ACTUAL: Record<string, number> = {
    '2026-11-22': 3.6,
    '2026-11-23': 3.0,
    '2026-11-24': 10.9,
    '2026-11-25': 2.7,
    '2026-11-26': 1.4,
    '2026-11-28': 1.8,
    '2026-11-29': 6.1,
    '2026-11-30': 10.8,
    '2026-12-01': 11.1,
    '2026-12-02': 11.0,
    '2026-12-03': 10.9,
};

/** The design variant: entries on every past day except 27.11. */
export function dailyWithActual(): DailyResponse {
    return {
        ...dailyFixture,
        days: dailyFixture.days.map((day) => ({
            ...day,
            actual_kwh: DESIGN_ACTUAL[day.day] ?? null,
        })),
    };
}

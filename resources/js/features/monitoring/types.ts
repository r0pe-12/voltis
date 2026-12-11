import type {
    DailyResponse,
    ForecastResponse,
    ProductionPreviewResponse,
    RoofResponse,
    RoofsResponse,
} from '@/types/contracts';

/** What a page knows about one API resource while it loads and reloads. */
export type ResourceState<T> = {
    data: T | null;
    error: Error | null;
    loading: boolean;
    reload: () => void;
};

export type DailyRangeDays = 14 | 30;

export type ForecastDay = ForecastResponse['days'][number];

export type DailyDay = DailyResponse['days'][number];

export type DailyCalibration = DailyResponse['calibration'];

export type PreviewRow = ProductionPreviewResponse['rows'][number];

export type RoofSummary = RoofsResponse['roofs'][number];

/** The fields both a roof and a roof of the list carry for its subtitle. */
export type RoofFacts = Pick<
    RoofResponse,
    'kwp' | 'roof_type' | 'tilt_deg' | 'aspect_deg'
>;

export type RoofHeading = Pick<
    RoofResponse,
    'id' | 'label' | 'kwp' | 'roof_type' | 'tilt_deg' | 'aspect_deg'
>;

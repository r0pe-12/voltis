/**
 * API contracts. Every JSON example in `resources/js/fixtures/` satisfies
 * its type here (`fixtures/fixtures.test.ts`); the Pest helper
 * `expectMatchesContract` checks the same examples against the backend.
 */

import type * as GeoJSON from 'geojson';

/** A value the UI shows, with the key of its entry in `sources`. */
export type Sourced<T> = { value: T; unit?: string; src: string };

/** What a response says about one source key. */
export type SourceInfo = {
    label: string;
    url: string | null;
    date: string | null;
    needs_source: boolean;
};

/* GET /api/geocode */

export type GeocodeCandidate = {
    label: string;
    lat: number;
    lng: number;
    source: 'emapa' | 'nominatim';
};

export type GeocodeResponse = {
    candidates: GeocodeCandidate[];
    sources: Record<string, SourceInfo>;
};

/* GET /api/parameters */

export type ParameterItem = {
    key: string;
    value: number | null;
    unit: string | null;
    valid_from: string;
    valid_to: string | null;
    source: SourceInfo;
};

export type ParametersResponse = { parameters: ParameterItem[] };

/* GET /api/buildings/at — 404: { "message": "Ovdje nema ucrtane zgrade." } */

export type BuildingAtResponse = {
    source: 'emapa' | 'overture';
    /** Overture GERS id; null for eMapa. */
    building_id: string | null;
    emapa_id: number | null;
    /** Overture `class`; null for eMapa. */
    building_class: string | null;
    /** Always a Polygon: the part of the building at the clicked point. */
    geometry: GeoJSON.Polygon;
    /** unit 'm²'; src 'emapa' | 'voltis' */
    area_m2: Sourced<number> | null;
    /** unit 'm'; src 'emapa' | 'overture' */
    height_m: Sourced<number> | null;
    /** src 'overture' */
    num_floors: Sourced<number> | null;
    /** Overture `roof_shape`. */
    roof_shape: string | null;
    /** eMapa `hs`. */
    roof_code: string | null;
    /** Ridge direction; unit '°'; src 'overture'. */
    roof_direction_deg: Sourced<number> | null;
    parcel: {
        id: number | null;
        parcel_no: string;
        cadastral_municipality: string;
        municipality: string;
    } | null;
    sources: Record<string, SourceInfo>;
};

/* POST /api/assess, GET /api/assessments/{assessment} */

export type AssessRequest = {
    building_id: string | null;
    emapa_building_id?: number | null;
    polygon: GeoJSON.Polygon | null;
    roof_type: 'flat' | 'mono' | 'gable';
    /** null when the user did not touch the tilt. */
    tilt_deg: number | null;
    /** 0 = south, −90 = east, 90 = west; null when the user did not turn it. */
    aspect_deg: number | null;
    consumption: {
        kind: 'kwh_year' | 'bill_monthly_eur' | 'kwh_monthly';
        value: number | null;
        /** 12 monthly values for `kwh_monthly`. */
        values: number[] | null;
    };
    connection_kw: number;
    phases: 1 | 3;
    has_discount: boolean;
    building_type: 'house' | 'apartment_building' | 'other';
    overrides: {
        kwp: number | null;
        price_per_kwp: number | null;
        usable_factor: number | null;
        panel_wp_per_m2: number | null;
    };
};

/**
 * The economics block of an assessment (plan economics, section 3; the
 * breakdown of `SavingsCalculator`). `AssessResponse.economics` is this or
 * null.
 */
export type AssessEconomics = {
    investment: Sourced<number | null>;
    savings_year: Sourced<number | null>;
    payback_years: Sourced<number | null>;
    co2_kg_year: Sourced<number | null>;
    breakdown: {
        regime: 'net_metering' | 'net_billing' | 'out_of_scope' | null;
        status: 'complete' | 'awaiting_tariffs' | 'out_of_scope';
        /** Y-m-d */
        valid_on: string;
        unconfirmed: string[];
        nt_share: number | null;
        kwh: {
            production: number;
            consumption: number;
            self_covered: number;
            surplus: number;
        };
        items: {
            energy: number | null;
            network_fee: number | null;
            network_losses_fee: number | null;
            oie_fee: number | null;
            surplus_energy: number | null;
            discount: number | null;
            vat: number | null;
        };
        discount: {
            applied: boolean;
            key: string | null;
            rate: number | null;
        };
        months: { month: number; kwh: number; savings: number | null }[];
    };
};

export type AssessResponse = {
    id: string;
    /** Exactly the request body (`assessments.inputs`). */
    inputs: AssessRequest;
    roof: {
        area_m2: Sourced<number>;
        usable_area_m2: Sourced<number | null>;
        max_kwp: Sourced<number | null>;
        aspect_deg: Sourced<number>;
        tilt_deg: Sourced<number>;
        /** [lat, lng] */
        centroid: number[];
        in_montenegro: boolean;
    };
    /** 36 values each, from north clockwise in 10° steps. */
    horizon: {
        terrain: number[];
        buildings: number[] | null;
        combined: number[];
    };
    production: {
        kwp: Sourced<number>;
        kwh_year: Sourced<number>;
        kwh_month: Sourced<number[]>;
        specific_yield: Sourced<number>;
    };
    recommendation: {
        kwp: number;
        regime: 'net_metering' | 'net_billing' | 'out_of_scope';
        pack_eligible: boolean;
        /** R1…R12; `fired` is null when a rule could not be evaluated. */
        rules: {
            id: string;
            fired: boolean | null;
            title: string;
            explanation: string;
            basis: string;
        }[];
        warnings: string[];
        /** East and west variants (R6); empty when R6 does not apply. */
        variants: {
            side: 'istok' | 'zapad';
            aspect_deg: number;
            kwh_year: Sourced<number>;
        }[];
    };
    /** null for a roof outside Montenegro. */
    economics: AssessEconomics | null;
    sources: Record<string, SourceInfo>;
    stale: boolean;
    fetched_at: string;
};

/* GET /api/assessments/{assessment}/pack */

export type PackResponse = {
    assessment_id: string;
    eligible: boolean;
    regime: 'net_metering' | 'net_billing' | 'out_of_scope';
    building_type: 'house' | 'apartment_building' | 'other';
    /** The municipality. */
    location: Sourced<string | null>;
    parcel_no: Sourced<string | null>;
    cadastral_municipality: Sourced<string | null>;
    /** [lat, lng] */
    centroid: number[];
    in_montenegro: boolean;
    installed_kw: Sourced<number | null>;
    connection_kw: Sourced<number>;
    phases: 1 | 3;
    kwh_year: Sourced<number | null>;
    kwh_month: Sourced<number[]>;
    cedis_decision_days: Sourced<number | null>;
    assessed_at: string;
    sources: Record<string, SourceInfo>;
};

/* GET|POST /api/packs, PATCH /api/packs/{pack} */

export type PackStepKey =
    | 'submit_request'
    | 'technical_conditions'
    | 'building_notice'
    | 'installation'
    | 'completion_notice'
    | 'cedis_inspection'
    | 'supply_contract';

export type PackStepStatus = 'todo' | 'done';

export type PackRecord = {
    id: number;
    assessment_id: string;
    step_status: Record<PackStepKey, PackStepStatus>;
    /** 'YYYY-MM-DD' */
    dates: Record<PackStepKey, string | null>;
    created_at: string;
    updated_at: string;
};

export type PacksResponse = { packs: PackRecord[] };

export type PackStoreRequest = { assessment_id: string };

export type PackUpdateRequest = {
    step_status?: Partial<Record<PackStepKey, PackStepStatus>>;
    dates?: Partial<Record<PackStepKey, string | null>>;
};

/* POST /api/roofs, GET /api/roofs, GET /api/roofs/{roof} */

export type RoofStoreRequest = { assessment_id: string };

export type RoofResponse = {
    id: number;
    label: string;
    roof_type: 'flat' | 'mono' | 'gable';
    building_type: 'house' | 'apartment_building' | 'other';
    geometry: GeoJSON.Polygon;
    /** [lat, lng] */
    centroid: number[];
    grid_cell: string;
    area_m2: Sourced<number>;
    tilt_deg: Sourced<number>;
    aspect_deg: Sourced<number>;
    kwp: Sourced<number>;
    connection_kw: number;
    phases: 1 | 3;
    has_discount: boolean;
    forecast_fetched_at: string | null;
    satellite_fetched_at: string | null;
    created_at: string;
    /** The latest assessment; null for a roof without one. */
    assessment: {
        id: string;
        kwh_year: Sourced<number>;
        specific_yield: Sourced<number>;
        fetched_at: string;
    } | null;
    calibration: { k: Sourced<number | null>; computed_at: string | null };
    sources: Record<string, SourceInfo>;
};

export type RoofsResponse = {
    roofs: {
        id: number;
        label: string;
        roof_type: 'flat' | 'mono' | 'gable';
        /** [lat, lng] */
        centroid: number[];
        tilt_deg: Sourced<number>;
        aspect_deg: Sourced<number>;
        kwp: Sourced<number>;
        /** null for a roof without an assessment. */
        kwh_year: Sourced<number> | null;
        forecast_fetched_at: string | null;
        satellite_fetched_at: string | null;
        created_at: string;
    }[];
    sources: Record<string, SourceInfo>;
};

/* POST /auth/magic-link */

export type MagicLinkResponse = {
    message: string;
    email: string;
    expires_at: string;
};

/* GET /api/roofs/{roof}/forecast|daily, POST /api/roofs/{roof}/production */

export type MonitoringRefresh = {
    forecast: string | null;
    satellite: string | null;
};

export type ForecastResponse = {
    refreshed_at: MonitoringRefresh;
    calibration_k: Sourced<number | null>;
    days: {
        day: string;
        total_kwh: Sourced<number | null>;
        best_hours: { start: string; end: string; kwh: number } | null;
        hours: { start: string; kwh: number | null }[];
    }[];
    sources: Record<string, SourceInfo>;
};

export type DailyResponse = {
    from: string;
    to: string;
    refreshed_at: MonitoringRefresh;
    layers: Record<
        'expected' | 'measured' | 'actual',
        { unit: string; src: string }
    >;
    days: {
        day: string;
        expected_kwh: number | null;
        measured_kwh: number | null;
        actual_kwh: number | null;
        in_progress: boolean;
        measured_until: string | null;
    }[];
    calibration: {
        k: Sourced<number | null>;
        deviation_before_pct: Sourced<number | null>;
        deviation_after_pct: Sourced<number | null>;
        window_days: number | null;
        usable_days: number;
        min_days: Sourced<number>;
        max_days: Sourced<number>;
        k_min: Sourced<number>;
        k_max: Sourced<number>;
        computed_at: string | null;
    };
    sources: Record<string, SourceInfo>;
};

export type ProductionError =
    | 'invalid_format'
    | 'invalid_date'
    | 'empty_value'
    | 'invalid_number'
    | 'negative_value'
    | 'future_day'
    | 'exceeds_capacity'
    | 'duplicate_day';

export type ProductionRequest =
    | { day: string; kwh: number; dry_run?: boolean }
    | { csv: string; dry_run?: boolean };

export type ProductionPreviewResponse = {
    dry_run: boolean;
    source: 'manual' | 'csv';
    rows: {
        line: number | null;
        input: string | null;
        day: string | null;
        kwh: number | null;
        status: 'new' | 'replace' | 'unchanged' | 'error';
        previous_kwh: number | null;
        error: ProductionError | null;
    }[];
    summary: { new: number; replace: number; unchanged: number; error: number };
    written: number;
};

/* GET /api/public/showcase */

export type ShowcaseSide = 'south' | 'southeast' | 'east' | 'north';

export type ShowcaseDay = {
    day: string;
    expected_kwh: number | null;
    measured_kwh: number | null;
    measured_partial: boolean;
    actual_kwh: number | null;
};

export type ShowcaseResponse = {
    roof: { label: string | null; system_kw: Sourced<number> };
    refreshed: { forecast: string | null; satellite: string | null };
    /** Exactly 8: the last 7 local days and tomorrow. */
    days: ShowcaseDay[];
    /** Exactly 4, in this order. */
    orientation: { side: ShowcaseSide; yield: Sourced<number | null> }[];
    yearly: {
        kwh_year: Sourced<number | null>;
        co2_kg_year: Sourced<number | null>;
        fetched_at: string | null;
    };
    facts: Record<
        | 'system_loss'
        | 'panel_wp_per_m2'
        | 'emission_factor'
        | 'neighbor_radius'
        | 'simplified_max_kw'
        | 'cedis_decision_days',
        Sourced<number | null>
    >;
    sources: Record<string, SourceInfo>;
};

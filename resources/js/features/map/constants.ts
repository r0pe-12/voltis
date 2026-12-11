/** Opening camera: roof 2090/144 in Podgorica, as in the design. */
export const INITIAL_VIEW: {
    center: [number, number];
    zoom: number;
    pitch: number;
    bearing: number;
} = { center: [19.27724, 42.43226], zoom: 16.9, pitch: 56, bearing: -18 };

export const SELECTED_ZOOM = 18.5;

export const FLY_TO = { zoom: 17.5, pitch: 55, bearing: -20, duration: 1600 };

/**
 * The motion tokens of app.css (`--ease-out`, `--duration-*`) in the shape
 * `motion/react` takes: a bezier and seconds.
 */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DURATION_S = { fast: 0.15, base: 0.25, slow: 0.6 };

/** How a bottom sheet comes up on a phone (MOTION §3.1). */
export const SHEET_SPRING = {
    type: 'spring',
    stiffness: 380,
    damping: 36,
} as const;

/** Camera padding in px; the phone chat sheet is a share of the viewport height. */
export const PADDING = {
    desktopPanel: 440,
    desktopChat: 400,
    mobilePanel: 396,
    mobileChatShare: 0.76,
};

export const BASEMAP_STYLE_URL =
    'https://tiles.openfreemap.org/styles/positron';

export const TERRAIN_TILES_URL =
    'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export const BUILDING_TILES_PATH = '/tiles/buildings.pmtiles';

export const BUILDING_SOURCE_LAYER = 'buildings';

/** Legend stops in kWh/kWp: display bounds only, never a calculation input. */
export const POTENTIAL_STOPS = [1116, 1190, 1260, 1330, 1402] as const;

export const ATTRIBUTION = {
    basemap:
        '<a href="https://openfreemap.org">OpenFreeMap</a> · © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    overture: '© Overture Maps Foundation',
    terrain:
        'Teren: <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen / AWS Terrain Tiles</a>, EU-DEM (Copernicus, EU)',
    // A condition of the eMapa permission: never shortened, on any screen.
    emapa: '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
    data: 'Vrijeme: Open-Meteo.com (CC BY 4.0) · PVGIS © European Union',
};

/**
 * Credits for the attribution control, the same on desktop and phone. The
 * basemap and the building tiles carry their own credit on their sources.
 */
export function mapAttribution(sourcesUrl: string): string[] {
    return [
        ATTRIBUTION.terrain,
        ATTRIBUTION.emapa,
        ATTRIBUTION.data,
        `<a href="${sourcesUrl}">CEDIS, zakoni i svi izvori</a>`,
    ];
}

export const LAYER = {
    buildings: 'buildings-3d',
    selectionOutline: 'selection-outline',
    selection3d: 'selection-3d',
    selectionFill: 'selection-fill',
    selectionLine: 'selection-line',
    gizmo: 'gizmo-3d',
    drawFill: 'draw-fill',
    drawLine: 'draw-line',
    drawGuide: 'draw-guide',
    hillshade: 'hillshade',
} as const;

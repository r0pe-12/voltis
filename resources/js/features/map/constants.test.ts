import { describe, expect, it } from 'vite-plus/test';
import {
    ATTRIBUTION,
    BASEMAP_STYLE_URL,
    BUILDING_SOURCE_LAYER,
    BUILDING_TILES_PATH,
    DURATION_S,
    EASE_OUT,
    FLY_TO,
    INITIAL_VIEW,
    LAYER,
    PADDING,
    POTENTIAL_STOPS,
    SELECTED_ZOOM,
    SHEET_SPRING,
    TERRAIN_TILES_URL,
    mapAttribution,
} from './constants';

describe('mapAttribution', () => {
    it('lists every required credit, eMapa in full', () => {
        const attribution = mapAttribution('/izvori');
        const text = attribution.join(' · ');

        expect(ATTRIBUTION.emapa).toBe(
            '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
        );
        expect(attribution).toContain(ATTRIBUTION.emapa);
        expect(text).toContain('Open-Meteo');
        expect(text).toContain('PVGIS');
        expect(text).toContain('EU-DEM');
        expect(text).toContain('Mapzen');
        expect(attribution).toContain(
            '<a href="/izvori">CEDIS, zakoni i svi izvori</a>',
        );
    });

    it('is terrain, eMapa, data and the link to the sources page', () => {
        expect(mapAttribution('/izvori')).toEqual([
            'Teren: <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen / AWS Terrain Tiles</a>, EU-DEM (Copernicus, EU)',
            '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
            'Vrijeme: Open-Meteo.com (CC BY 4.0) · PVGIS © European Union',
            '<a href="/izvori">CEDIS, zakoni i svi izvori</a>',
        ]);
    });

    it('links to the sources page it is given', () => {
        expect(mapAttribution('https://voltis-map.test/izvori')[3]).toBe(
            '<a href="https://voltis-map.test/izvori">CEDIS, zakoni i svi izvori</a>',
        );
    });
});

describe('ATTRIBUTION', () => {
    it('credits OpenStreetMap contributors on the basemap', () => {
        expect(ATTRIBUTION.basemap).toContain('OpenStreetMap contributors');
        expect(ATTRIBUTION.basemap).toBe(
            '<a href="https://openfreemap.org">OpenFreeMap</a> · © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        );
    });

    it('credits Overture on the building tiles', () => {
        expect(ATTRIBUTION.overture).toBe('© Overture Maps Foundation');
    });
});

describe('map constants', () => {
    it('opens on roof 2090/144 with the camera of the design', () => {
        expect(INITIAL_VIEW).toEqual({
            center: [19.27724, 42.43226],
            zoom: 16.9,
            pitch: 56,
            bearing: -18,
        });
        expect(SELECTED_ZOOM).toBe(18.5);
        expect(FLY_TO).toEqual({
            zoom: 17.5,
            pitch: 55,
            bearing: -20,
            duration: 1600,
        });
    });

    it('pads the camera by the panel that covers the map', () => {
        expect(PADDING).toEqual({
            desktopPanel: 440,
            desktopChat: 400,
            mobilePanel: 396,
            mobileChatShare: 0.76,
        });
    });

    it('loads tiles only from the allowed hosts', () => {
        expect(BASEMAP_STYLE_URL).toBe(
            'https://tiles.openfreemap.org/styles/positron',
        );
        expect(TERRAIN_TILES_URL).toBe(
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        );
        expect(BUILDING_TILES_PATH).toBe('/tiles/buildings.pmtiles');
        expect(BUILDING_SOURCE_LAYER).toBe('buildings');
    });

    it('uses the legend stops for the potential ramp', () => {
        expect(POTENTIAL_STOPS).toEqual([1116, 1190, 1260, 1330, 1402]);
    });

    it('names the layers the map adds', () => {
        expect(LAYER).toEqual({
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
        });
    });
});

describe('motion tokens', () => {
    it('repeats the motion tokens of the design for motion/react', () => {
        expect(EASE_OUT).toEqual([0.22, 1, 0.36, 1]);
        expect(DURATION_S).toEqual({ fast: 0.15, base: 0.25, slow: 0.6 });
        expect(SHEET_SPRING).toEqual({
            type: 'spring',
            stiffness: 380,
            damping: 36,
        });
    });
});

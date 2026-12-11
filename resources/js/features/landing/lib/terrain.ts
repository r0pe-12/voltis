import type { Vec3 } from './camera';
import { chapterProgress } from './chapters';
import { easeInOut } from './easing';

/**
 * Montenegro from the air (chapter 7, docs/design/MOTION.md §2.4 and
 * prototypes/montenegro.html?look=film): the maths of the terrain, the
 * colours, the lights of the settlements and the camera. No `three` here.
 */

/** The height map: terrarium tiles z 9, x 281–285, y 186–190, 1280 px. */
export const TERRAIN = {
    zoom: 9,
    x0: 281,
    y0: 186,
    tileSize: 256,
    /** Width and height of the stitched image, in pixels. */
    size: 1280,
    /** Width of the terrain in scene units. */
    world: 100,
} as const;

/** Metres in one scene unit at the latitude of Montenegro (MOTION §2.4). */
const METRES_PER_UNIT = 2870;

/** Heights are shown three times as high. */
const EXAGGERATION = 3;

/** Metres above sea level from a terrarium pixel. */
export function terrariumHeight(r: number, g: number, b: number): number {
    return r * 256 + g + b / 256 - 32768;
}

/** Scene units of a height in metres, exaggerated. */
export function heightUnits(m: number): number {
    return (m / METRES_PER_UNIT) * EXAGGERATION;
}

/**
 * Pixel of the stitched height map (1280 px wide) at a longitude and
 * latitude (Web Mercator, as the tiles).
 */
export function terrainPixel(lng: number, lat: number): [number, number] {
    const n = 2 ** TERRAIN.zoom * TERRAIN.tileSize;
    const s = Math.sin((lat * Math.PI) / 180);
    const x = ((lng + 180) / 360) * n - TERRAIN.x0 * TERRAIN.tileSize;
    const y =
        (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n -
        TERRAIN.y0 * TERRAIN.tileSize;

    return [x, y];
}

/** Scene `x` and `z` of a pixel of the height map; the centre is 0, 0. */
export function terrainWorld(px: number, py: number): [number, number] {
    const { size, world } = TERRAIN;

    return [((px - size / 2) / size) * world, ((py - size / 2) / size) * world];
}

/** Where the camera starts: low over Podgorica (MOTION §2.4). */
export const PODGORICA_LNG_LAT: readonly [number, number] = [19.2636, 42.4411];

/**
 * Lake Skadar: the flat part of the height data under 9 m inside this box
 * of longitude and latitude (west, north, east, south).
 */
export const LAKE_BOX: readonly [number, number, number, number] = [
    19.03, 42.37, 19.62, 42.0,
];

export const LAKE_BELOW_M = 9;

type Place = 'city' | 'town' | 'village';

/**
 * Size of a settlement's light by its population; without one a village
 * is the smallest light and a town a little larger.
 */
export function settlementSize(population: number | null, place: Place) {
    if (population !== null && population > 0) {
        return Math.min(9, 0.9 + Math.sqrt(population) / 48);
    }

    return place === 'village' ? 0.7 : 1.2;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** City names show once the camera is most of the way up. */
export function cityLabelOpacity(t: number): number {
    return clamp01((easeInOut(clamp01(t)) - 0.6) / 0.4);
}

/**
 * On a phone the text and the buttons stand under the country: a city name
 * fades out over the band above them (66 → 69 % of the height), so none
 * shows through the lead (landing-7-crna-gora-390). A desktop keeps all.
 */
export function cityLabelBandOpacity(
    y: number,
    width: number,
    height: number,
): number {
    if (width >= height) {
        return 1;
    }

    return clamp01((0.69 * height - y) / (0.03 * height));
}

const lerp = (a: number, b: number, e: number): number => a * (1 - e) + b * e;

/**
 * The hand-over from the house to Montenegro (MOTION §2.4), in local
 * progress of chapter 7: the house lifts off and goes into a night fog over
 * 0–0.3, the Montenegro canvas fades in over it from 0.2 to 0.38 (driven by
 * the scroll, never a cut) and its camera flies from 0.2 to the end.
 */
const HOUSE_FOG_UNTIL = 0.3;

export const MONTENEGRO_FROM = 0.2;

const MONTENEGRO_FULL = 0.38;

/** How far the house scene has gone into the fog at `p`, 0–1. */
export function houseFogAt(p: number): number {
    return clamp01(chapterProgress(p, 7) / HOUSE_FOG_UNTIL);
}

/** Opacity of the Montenegro canvas over the house at `p`, 0–1. */
export function montenegroOpacity(p: number): number {
    return easeInOut(
        clamp01(
            (chapterProgress(p, 7) - MONTENEGRO_FROM) /
                (MONTENEGRO_FULL - MONTENEGRO_FROM),
        ),
    );
}

/** True once the Montenegro canvas covers the house completely. */
export function montenegroShown(p: number): boolean {
    return chapterProgress(p, 7) >= MONTENEGRO_FULL;
}

/** The camera's flight at `p`: from the hand-over to the end of the story. */
export function montenegroFlight(p: number): number {
    return clamp01(
        (chapterProgress(p, 7) - MONTENEGRO_FROM) / (1 - MONTENEGRO_FROM),
    );
}

/**
 * The flight of chapter 7 (MOTION §2.4): from a look over Podgorica
 * `(x_P, 18, z_P + 26)`, high enough that the relief reads, up to the
 * whole country at `(4, 82, 74)` (a phone: `(−3,7, 118, 84)` aimed at
 * `(−5,7, 0, 2)`, which puts the cities where kadar-7-390 and
 * landing-7-crna-gora-390 have them), the aim moving from Podgorica to the
 * middle. `t` is the
 * flight, 0–1, eased in and out.
 */
export function montenegroCamera(
    t: number,
    phone: boolean,
    podgorica: Vec3,
): { position: Vec3; target: Vec3; fov: number } {
    const e = easeInOut(clamp01(t));
    const [px, , pz] = podgorica;
    const far: Vec3 = phone ? [-3.7, 118, 84] : [4, 82, 74];
    const aim: Vec3 = phone ? [-5.7, 0, 2] : [2, 0, 6];

    return {
        position: [
            lerp(px, far[0], e),
            lerp(START_HEIGHT, far[1], e),
            lerp(pz + START_BACK, far[2], e),
        ],
        target: [lerp(px, aim[0], e), 0, lerp(pz, aim[2], e)],
        fov: phone ? 44 : 30,
    };
}

/** Where the flight starts: above and south of Podgorica. */
const START_HEIGHT = 18;

const START_BACK = 26;

/** Colours of `look=film` (MOTION §2.4). */
const FILM = {
    sea: '#0C2150',
    lake: '#0A1B3D',
    insideLow: '#4A5A85',
    insideHigh: '#F3EEE6',
    outsideLow: '#081228',
    outsideHigh: '#132346',
};

/** The colour ramps go from sea level to this height. */
const RAMP_TOP_M = 2300;

/** Ground at or under this height is sea. */
export const SEA_LEVEL_M = 0.5;

const toLinear = (c: number): number =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

const toSrgb = (c: number): number =>
    c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

/**
 * Two colours mixed in linear light, as `THREE.Color.lerp` mixes them in
 * the prototype; `#RRGGBB`, upper case.
 */
function mixLinear(from: string, to: string, e: number): string {
    const channels = (hex: string) => {
        const value = Number.parseInt(hex.slice(1), 16);

        return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((v) =>
            toLinear(v / 255),
        );
    };
    const a = channels(from);
    const b = channels(to);

    return (
        '#' +
        a
            .map((v, i) =>
                Math.round(toSrgb(lerp(v, b[i], e)) * 255)
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
            .toUpperCase()
    );
}

/**
 * Colour of the terrain at a height: the sea, Lake Skadar, the land of
 * Montenegro from blue-grey to warm white, and the land around it dark.
 */
export function filmColor(
    heightM: number,
    insideBorder: boolean,
    isLake: boolean,
): string {
    if (heightM <= SEA_LEVEL_M) {
        return FILM.sea;
    }

    const e = Math.min(1, heightM / RAMP_TOP_M);

    if (!insideBorder) {
        return mixLinear(FILM.outsideLow, FILM.outsideHigh, e);
    }

    return isLake ? FILM.lake : mixLinear(FILM.insideLow, FILM.insideHigh, e);
}

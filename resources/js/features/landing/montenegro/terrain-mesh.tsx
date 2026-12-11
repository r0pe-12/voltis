import { useEffect, useMemo } from 'react';
import {
    BufferAttribute,
    Color,
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    ObjectSpaceNormalMap,
    PlaneGeometry,
    RGBAFormat,
} from 'three';
import type { Vec3 } from '../lib/camera';
import {
    filmColor,
    heightUnits,
    LAKE_BELOW_M,
    LAKE_BOX,
    SEA_LEVEL_M,
    TERRAIN,
    terrainPixel,
    terrainWorld,
    terrariumHeight,
} from '../lib/terrain';

/**
 * The real relief of Montenegro (MOTION §2.4, `look=film`): a grid from the
 * height map, three times as high, coloured by height inside and outside
 * the border, and a normal map from the same image for the detail between
 * the vertices. Data: public/landing/ (docs/design/ASSETS.md §3).
 */

/** `[lng, lat, population, city name, place]`, as the build script writes. */
export type Settlement = [
    number,
    number,
    number | null,
    string | null,
    'city' | 'town' | 'village',
];

export type TerrainData = {
    /** Width and height of the height map in pixels (1280 or 640). */
    width: number;
    /** Metres above sea level, row by row from the north-west. */
    heights: Float32Array;
    /** 1 where the pixel is inside the border of Montenegro. */
    inside: Uint8Array;
    /** The border ring, longitude and latitude. */
    border: [number, number][];
    settlements: Settlement[];
};

const URLS = {
    terrain: '/landing/terrain/montenegro-z9.png',
    border: '/landing/data/montenegro-border.geojson',
    settlements: '/landing/data/settlements.json',
};

/** Pixel of the height map at a position of the 1280 px grid. */
function pixelIndex(data: TerrainData, px: number, py: number): number {
    const k = data.width / TERRAIN.size;
    const at = (v: number) =>
        Math.min(data.width - 1, Math.max(0, Math.round((v + 0.5) * k - 0.5)));

    return at(py) * data.width + at(px);
}

export function heightAt(data: TerrainData, px: number, py: number): number {
    return data.heights[pixelIndex(data, px, py)];
}

/** A place on the ground: scene position and height in metres. */
export function groundPoint(
    data: TerrainData,
    lng: number,
    lat: number,
): { position: Vec3; metres: number } {
    const [px, py] = terrainPixel(lng, lat);
    const metres = heightAt(data, px, py);
    const [x, z] = terrainWorld(px, py);

    return { position: [x, heightUnits(Math.max(0, metres)), z], metres };
}

async function loadImageData(url: string): Promise<ImageData> {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (context === null) {
        throw new Error('No 2D canvas.');
    }

    context.drawImage(image, 0, 0);

    return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** The border filled into a mask of the height map's size. */
function borderMask(ring: [number, number][], width: number): Uint8Array {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = width;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const inside = new Uint8Array(width * width);

    if (context === null) {
        return inside;
    }

    const k = width / TERRAIN.size;
    context.beginPath();
    ring.forEach(([lng, lat], i) => {
        const [px, py] = terrainPixel(lng, lat);
        const x = (px + 0.5) * k;
        const y = (py + 0.5) * k;

        if (i === 0) {
            context.moveTo(x, y);
        } else {
            context.lineTo(x, y);
        }
    });
    context.closePath();
    context.fillStyle = '#fff';
    context.fill();
    const pixels = context.getImageData(0, 0, width, width).data;

    for (let i = 0; i < inside.length; i++) {
        inside[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }

    return inside;
}

/** Fetches the height map, the border and the settlements. */
export async function loadTerrain(signal: AbortSignal): Promise<TerrainData> {
    const [image, border, settlements] = await Promise.all([
        loadImageData(URLS.terrain),
        fetch(URLS.border, { signal }).then(
            (r) => r.json() as Promise<GeoJSON.FeatureCollection>,
        ),
        fetch(URLS.settlements, { signal }).then(
            (r) => r.json() as Promise<Settlement[]>,
        ),
    ]);
    const width = image.width;
    const heights = new Float32Array(width * image.height);

    for (let i = 0; i < heights.length; i++) {
        heights[i] = terrariumHeight(
            image.data[i * 4],
            image.data[i * 4 + 1],
            image.data[i * 4 + 2],
        );
    }

    const geometry = border.features[0].geometry as
        | GeoJSON.Polygon
        | GeoJSON.MultiPolygon;
    const ring = (
        geometry.type === 'MultiPolygon'
            ? geometry.coordinates[0][0]
            : geometry.coordinates[0]
    ) as [number, number][];

    return {
        width,
        heights,
        inside: borderMask(ring, width),
        border: ring,
        settlements,
    };
}

/**
 * Land outside the border fades out and flattens from 34 to 49 units from
 * the middle, into the dark ground under it.
 */
function edgeFade(x: number, z: number): number {
    return Math.min(1, Math.max(0, (Math.hypot(x, z) - 34) / 15));
}

const [LAKE_WEST, LAKE_NORTH] = terrainPixel(LAKE_BOX[0], LAKE_BOX[1]);

const [LAKE_EAST, LAKE_SOUTH] = terrainPixel(LAKE_BOX[2], LAKE_BOX[3]);

function inLake(px: number, py: number, metres: number): boolean {
    return (
        metres < LAKE_BELOW_M &&
        px > LAKE_WEST &&
        px < LAKE_EAST &&
        py > LAKE_NORTH &&
        py < LAKE_SOUTH
    );
}

/** Scene height of a pixel, with the fade outside the border. */
function shownHeight(
    data: TerrainData,
    index: number,
    x: number,
    z: number,
): { units: number; land: boolean; metres: number } {
    const metres = data.heights[index];
    const land = metres > SEA_LEVEL_M && data.inside[index] === 1;
    const units =
        heightUnits(Math.max(0, metres)) * (land ? 1 : 1 - edgeFade(x, z));

    return { units, land, metres };
}

function terrainGeometry(data: TerrainData, segments: number): PlaneGeometry {
    const { world, size } = TERRAIN;
    const geometry = new PlaneGeometry(world, world, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 4);
    const colour = new Color();

    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i);
        const px = (x / world + 0.5) * size;
        const py = (z / world + 0.5) * size;
        const index = pixelIndex(data, px, py);
        const { units, land, metres } = shownHeight(data, index, x, z);
        position.setY(i, units);
        colour.set(
            filmColor(
                metres,
                data.inside[index] === 1,
                land && inLake(px, py, metres),
            ),
        );
        colors.set(
            [colour.r, colour.g, colour.b, land ? 1 : 1 - edgeFade(x, z)],
            i * 4,
        );
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 4));
    geometry.computeVertexNormals();

    return geometry;
}

/**
 * Normals of the relief at every pixel of the height map, in object space
 * (the grid lies flat with +Y up), so the light finds the ridges between
 * the vertices. Rows go from the south up, as the plane's UVs do.
 */
function normalTexture(data: TerrainData): DataTexture {
    const { width } = data;
    const step = TERRAIN.world / width;
    const units = new Float32Array(width * width);

    for (let row = 0; row < width; row++) {
        for (let col = 0; col < width; col++) {
            const index = row * width + col;
            units[index] = shownHeight(
                data,
                index,
                (col + 0.5) * step - TERRAIN.world / 2,
                (row + 0.5) * step - TERRAIN.world / 2,
            ).units;
        }
    }

    const pixels = new Uint8Array(width * width * 4);
    const at = (col: number, row: number) =>
        units[
            Math.min(width - 1, Math.max(0, row)) * width +
                Math.min(width - 1, Math.max(0, col))
        ];

    for (let row = 0; row < width; row++) {
        for (let col = 0; col < width; col++) {
            const dx = (at(col + 1, row) - at(col - 1, row)) / (2 * step);
            const dz = (at(col, row + 1) - at(col, row - 1)) / (2 * step);
            const length = Math.hypot(dx, 1, dz);
            const out = ((width - 1 - row) * width + col) * 4;
            pixels[out] = ((-dx / length) * 0.5 + 0.5) * 255;
            pixels[out + 1] = ((1 / length) * 0.5 + 0.5) * 255;
            pixels[out + 2] = ((-dz / length) * 0.5 + 0.5) * 255;
            pixels[out + 3] = 255;
        }
    }

    const texture = new DataTexture(pixels, width, width, RGBAFormat);
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;

    return texture;
}

export function TerrainMesh({
    data,
    segments,
}: {
    data: TerrainData;
    segments: number;
}) {
    const { geometry, normalMap } = useMemo(
        () => ({
            geometry: terrainGeometry(data, segments),
            normalMap: normalTexture(data),
        }),
        [data, segments],
    );

    useEffect(
        () => () => {
            geometry.dispose();
            normalMap.dispose();
        },
        [geometry, normalMap],
    );

    return (
        <>
            <mesh geometry={geometry} castShadow receiveShadow>
                <meshStandardMaterial
                    vertexColors
                    transparent
                    roughness={1}
                    metalness={0}
                    normalMap={normalMap}
                    normalMapType={ObjectSpaceNormalMap}
                />
            </mesh>
            {/* The dark ground the faded edges sink into. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                <planeGeometry args={[900, 900]} />
                <meshBasicMaterial color="#060B15" />
            </mesh>
        </>
    );
}

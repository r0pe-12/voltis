import { useTexture } from '@react-three/drei';
import { useLayoutEffect } from 'react';
import type { Texture } from 'three';
import { MeshStandardMaterial, RepeatWrapping } from 'three';
import { chapterProgress } from '../lib/chapters';
import { houseChapterAt } from '../lib/sky';

/**
 * The shared materials of the house scene (MOTION §2.0: matte PBR with a fine
 * roughness). One instance each, so the chapters change a colour or a glow
 * in one place: chapter 3 paints the tracked roof face, chapter 6 turns the
 * ground and the foliage green, chapter 4 lights the windows again.
 */

const matte = (color: string, roughness = 0.92) =>
    new MeshStandardMaterial({
        color,
        roughness,
        metalness: 0,
        flatShading: true,
    });

/** Warm light of a window at dawn and at night (`sun` side of the palette). */
export const WINDOW_LIGHT = '#FFB35C';

export const sceneMaterials = {
    /**
     * The round plot under the house (r 22). Lighter and greyer than the
     * prototype's `#3A4A6B`, after the frames (MOTION §2.0); chapter 6 turns
     * it green.
     */
    ground: matte('#58647C', 0.96),
    /** Land beyond the plot, lost in the fog. */
    farGround: matte('#2C3A55', 1),
    mountains: matte('#2C3A55', 1),
    /** Crowns of the trees; chapter 6: greener. */
    foliage: matte('#56647F', 0.9),
    trunks: matte('#1B2740', 0.9),
    /** Plastered walls of the house. */
    walls: matte('#E9EDF3', 0.9),
    neighborWalls: matte('#B5BDCB', 0.9),
    /** Both roof planes of the neighbours and the north plane of the house. */
    roof: matte('#26334D', 0.8),
    /** The roof plane facing +Z, the one the story follows; chapter 3: `sun-500`. */
    trackedRoof: matte('#33415F', 0.8),
    chimney: matte('#44526D'),
    /** Door, porch posts and canopy. */
    wood: matte('#3D4354', 0.85),
    /** Steps, stones of the path and rocks. */
    stone: matte('#5A6781', 0.95),
    /** Window panes: their glow follows `windowGlowAt`. */
    windows: new MeshStandardMaterial({
        color: '#1B2740',
        emissive: WINDOW_LIGHT,
        emissiveIntensity: 0,
        roughness: 0.6,
    }),
    /** Lamp by the door and the top of the chimney. */
    porchLight: new MeshStandardMaterial({
        color: '#2C3A55',
        emissive: WINDOW_LIGHT,
        emissiveIntensity: 0,
        roughness: 0.6,
    }),
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Window glow of a lit house. */
const GLOW_DAWN = 1.6;

const GLOW_NIGHT = 0.9;

/**
 * Emissive intensity of the windows at progress `p` (MOTION §2.1): lit at
 * dawn, out by `t = 0.2` of chapter 2, dark while the sun is up, lit again
 * from `t = 0.9` of chapter 4 to the end of the house chapters.
 */
export function windowGlowAt(p: number): number {
    const { index, t } = houseChapterAt(p);

    switch (index) {
        case 0:
            return GLOW_DAWN;
        case 1:
            return GLOW_DAWN * (1 - clamp01(t / 0.2));
        case 2:
            return 0;
        case 3:
            return GLOW_NIGHT * clamp01((chapterProgress(p, 4) - 0.9) / 0.1);
        default:
            return GLOW_NIGHT;
    }
}

const TEXTURES = (size: 512 | 1024) => ({
    roofNormal: `/landing/textures/roof-normal-${size}.webp`,
    roofRoughness: `/landing/textures/roof-roughness-${size}.webp`,
    plasterNormal: `/landing/textures/plaster-normal-${size}.webp`,
    plasterRoughness: `/landing/textures/plaster-roughness-${size}.webp`,
    woodNormal: `/landing/textures/wood-normal-${size}.webp`,
    gravelNormal: `/landing/textures/gravel-normal-${size}.webp`,
});

function tile(texture: Texture, x: number, y: number): Texture {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(x, y);

    return texture;
}

/**
 * Loads the CC0 surface maps (docs/design/ASSETS.md §1; 512 px on a phone)
 * and puts them on the shared materials. Suspends until they are there.
 */
export function SurfaceMaps({ phone }: { phone: boolean }) {
    const maps = useTexture(TEXTURES(phone ? 512 : 1024));

    useLayoutEffect(() => {
        const m = sceneMaterials;

        tile(maps.roofNormal, 3, 1.5);
        tile(maps.roofRoughness, 3, 1.5);
        tile(maps.plasterNormal, 2, 1);
        tile(maps.plasterRoughness, 2, 1);
        tile(maps.woodNormal, 1, 1);
        tile(maps.gravelNormal, 10, 10);

        for (const roof of [m.roof, m.trackedRoof]) {
            roof.normalMap = maps.roofNormal;
            roof.roughnessMap = maps.roofRoughness;
            roof.normalScale.setScalar(0.3);
        }

        for (const wall of [m.walls, m.neighborWalls]) {
            wall.normalMap = maps.plasterNormal;
            wall.roughnessMap = maps.plasterRoughness;
            wall.normalScale.setScalar(0.5);
        }

        m.wood.normalMap = maps.woodNormal;
        m.ground.normalMap = maps.gravelNormal;
        m.ground.normalScale.setScalar(0.35);

        for (const material of Object.values(m)) {
            material.needsUpdate = true;
        }
    }, [maps]);

    return null;
}

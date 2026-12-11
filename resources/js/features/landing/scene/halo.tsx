import { useMemo } from 'react';
import type { Ref } from 'react';
import type { SpriteMaterial } from 'three';
import { AdditiveBlending, CanvasTexture, SRGBColorSpace } from 'three';
import type { Vec3 } from '../lib/camera';

/**
 * A soft additive glow around a light in the scene (windows, chimney, later
 * the sun disc and the energy line). The canvas is transparent and
 * `@react-three/postprocessing` is not installed, so these sprites stand in
 * for bloom (plan of the landing stream, "Odluke").
 */

let glowTexture: CanvasTexture | null = null;

/** One radial gradient for every halo, made on first use. */
function haloTexture(): CanvasTexture {
    if (glowTexture === null) {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');

        if (context !== null) {
            const gradient = context.createRadialGradient(
                size / 2,
                size / 2,
                0,
                size / 2,
                size / 2,
                size / 2,
            );
            gradient.addColorStop(0, 'rgba(255,255,255,1)');
            gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)');
            gradient.addColorStop(1, 'rgba(255,255,255,0)');
            context.fillStyle = gradient;
            context.fillRect(0, 0, size, size);
        }

        glowTexture = new CanvasTexture(canvas);
        glowTexture.colorSpace = SRGBColorSpace;
    }

    return glowTexture;
}

export function Halo({
    position,
    size,
    color,
    materialRef,
}: {
    position: Vec3;
    /** Diameter in metres. */
    size: number;
    color: string;
    /** The caller sets `opacity` every frame. */
    materialRef?: Ref<SpriteMaterial>;
}) {
    const map = useMemo(haloTexture, []);

    return (
        <sprite position={position} scale={[size, size, 1]}>
            <spriteMaterial
                ref={materialRef}
                map={map}
                color={color}
                opacity={0}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
                fog={false}
            />
        </sprite>
    );
}

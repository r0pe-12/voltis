import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    RGBAFormat,
    UnsignedByteType,
} from 'three';

/**
 * A white texture whose alpha is computed per texel. Not a canvas gradient:
 * Safari dithers those with coloured noise, which the scene magnifies into
 * visible specks around the glows (the sun of chapter 2, the dawn). `u` runs
 * left to right and `v` bottom to top, both 0–1 at the texel centres.
 */
export function alphaTexture(
    width: number,
    height: number,
    alpha: (u: number, v: number) => number,
): DataTexture {
    const data = new Uint8Array(width * height * 4);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const a = alpha((x + 0.5) / width, (y + 0.5) / height);
            data[i] = 255;
            data[i + 1] = 255;
            data[i + 2] = 255;
            data[i + 3] = Math.round(255 * Math.min(1, Math.max(0, a)));
        }
    }

    const texture = new DataTexture(
        data,
        width,
        height,
        RGBAFormat,
        UnsignedByteType,
    );
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;

    return texture;
}

/** The value at `t` of a gradient through `[at, value]` stops, linearly. */
export function gradientAt(
    stops: readonly (readonly [number, number])[],
    t: number,
): number {
    if (t <= stops[0][0]) {
        return stops[0][1];
    }

    for (let i = 1; i < stops.length; i++) {
        const [at, value] = stops[i];

        if (t <= at) {
            const [lastAt, lastValue] = stops[i - 1];

            return (
                lastValue + ((value - lastValue) * (t - lastAt)) / (at - lastAt)
            );
        }
    }

    return stops[stops.length - 1][1];
}

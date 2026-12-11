import type { Measure, Weight } from './types';

/**
 * Lines of `text` no wider than `maxWidth`: breaks at spaces, and a word wider
 * than a line is broken between characters. `''` is one empty line.
 */
export function fitText(
    text: string,
    maxWidth: number,
    size: number,
    weight: Weight,
    measure: Measure,
): string[] {
    const words = text.split(/\s+/).filter((word) => word !== '');

    if (words.length === 0) {
        return [''];
    }

    const fits = (candidate: string): boolean =>
        measure(candidate, size, weight) <= maxWidth;
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const candidate = current === '' ? word : `${current} ${word}`;

        if (fits(candidate)) {
            current = candidate;
            continue;
        }

        if (current !== '') {
            lines.push(current);
            current = '';
        }

        if (fits(word)) {
            current = word;
            continue;
        }

        let piece = '';

        for (const character of word) {
            if (piece !== '' && !fits(piece + character)) {
                lines.push(piece);
                piece = '';
            }

            piece += character;
        }

        current = piece;
    }

    if (current !== '') {
        lines.push(current);
    }

    return lines;
}

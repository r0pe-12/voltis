/** A value inside running text, or a stretch of underscores to write it by hand. */
export function valueOrBlank(value: string, length = 14): string {
    return value.trim() === '' ? '_'.repeat(length) : value.trim();
}

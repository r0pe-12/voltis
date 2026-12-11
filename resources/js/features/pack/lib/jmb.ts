const WEIGHTS = [7, 6, 5, 4, 3, 2] as const;

/** 13 digits whose last one is the control digit of the JMB (mod 11). */
export function isValidJmb(value: string): boolean {
    if (!/^\d{13}$/.test(value)) {
        return false;
    }

    const digits = value.split('').map(Number);
    const sum = WEIGHTS.reduce(
        (total, weight, index) =>
            total + weight * (digits[index] + digits[index + 6]),
        0,
    );
    const control = 11 - (sum % 11);

    return (control > 9 ? 0 : control) === digits[12];
}

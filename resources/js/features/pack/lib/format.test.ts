import { expect, it } from 'vite-plus/test';
import { footerText } from '../copy';
import {
    formatDotDate,
    formatKw,
    formatPlaceName,
    monthYearAfter,
    todayIso,
} from './format';

it('formats like the design', () => {
    expect(formatKw(3.9)).toBe('3,9');
    expect(formatKw(11)).toBe('11');
    expect(formatDotDate('2026-12-04')).toBe('4.12.2026.');
    expect(todayIso(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
    expect(monthYearAfter('2026-12-04', 2)).toBe('februar 2027.');
    expect(monthYearAfter('2026-11-30', 2)).toBe('januar 2027.');
    expect(monthYearAfter('2026-03-31', 2)).toBe('maj 2026.');
    expect(formatPlaceName('PODGORICA III')).toBe('Podgorica III');
    expect(formatPlaceName('HERCEG NOVI')).toBe('Herceg Novi');
    expect(formatPlaceName('ŽABLJAK')).toBe('Žabljak');
    expect(formatPlaceName('Podgorica III')).toBe('Podgorica III');
});

it('shows the check date only after the manual comparison', () => {
    expect(footerText(null)).toBe(
        'Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); nije pravni savjet.',
    );
    expect(footerText('2026-12-04')).toBe(
        'Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); provjereno 4.12.2026.; nije pravni savjet.',
    );
});

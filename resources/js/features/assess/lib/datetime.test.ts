import { describe, expect, it } from 'vite-plus/test';
import { formatDate } from '@/lib/format';
import { formatDateTime, formatTime } from './datetime';

describe('formatTime and formatDateTime', () => {
    it('shows Podgorica time', () => {
        expect(formatTime('2026-12-04T09:45:49Z')).toBe('10:45');
        expect(formatTime('2026-07-01T12:00:00Z')).toBe('14:00');
        expect(formatDateTime('2026-12-04T09:45:49Z')).toBe(
            `${formatDate('2026-12-04T09:45:49Z')} u 10:45`,
        );
    });

    it('joins the Podgorica date and time with "u"', () => {
        expect(formatDateTime('2026-12-04T09:45:49Z')).toBe(
            '4.12.2026. u 10:45',
        );
        expect(formatDateTime('2026-11-20T08:00:00Z')).toBe(
            '20.11.2026. u 09:00',
        );
    });

    it('pads hours and minutes to two digits', () => {
        expect(formatTime('2026-12-04T05:07:00Z')).toBe('06:07');
        expect(formatTime('2026-07-01T00:00:00Z')).toBe('02:00');
    });

    it('shows midnight as 00, never 24', () => {
        expect(formatTime('2026-12-03T23:00:00Z')).toBe('00:00');
        expect(formatTime('2026-12-03T23:05:00Z')).toBe('00:05');
        expect(formatTime('2026-07-01T22:30:00Z')).toBe('00:30');
    });

    it('moves the date with the time across midnight', () => {
        expect(formatDateTime('2026-12-03T23:05:00Z')).toBe(
            '4.12.2026. u 00:05',
        );
        expect(formatDateTime('2026-12-31T23:30:00Z')).toBe(
            '1.1.2027. u 00:30',
        );
    });

    it('cuts seconds off instead of rounding them', () => {
        expect(formatTime('2026-12-04T09:45:59Z')).toBe('10:45');
        expect(formatTime('2026-12-04T09:59:59.999Z')).toBe('10:59');
    });

    it('follows daylight saving time in Podgorica', () => {
        expect(formatTime('2026-03-29T00:59:59Z')).toBe('01:59');
        expect(formatTime('2026-03-29T01:00:00Z')).toBe('03:00');
        expect(formatTime('2026-10-25T00:59:59Z')).toBe('02:59');
        expect(formatTime('2026-10-25T01:00:00Z')).toBe('02:00');
    });

    it('reads an instant written with an offset', () => {
        expect(formatTime('2026-12-04T10:45:49+01:00')).toBe('10:45');
        expect(formatTime('2026-12-04T04:45:49-05:00')).toBe('10:45');
        expect(formatTime('2026-12-04T09:45:49.000000Z')).toBe('10:45');
    });

    it('gives text that is no date back unchanged instead of throwing', () => {
        expect(formatTime('nije datum')).toBe('nije datum');
        expect(formatTime('')).toBe('');
        expect(formatDateTime('nije datum')).toBe('nije datum');
        expect(formatDateTime('')).toBe('');
    });
});

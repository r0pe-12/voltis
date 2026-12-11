import { expect, it } from 'vite-plus/test';
import { initialEntryDay, parseKwh, rowStatusText } from './production-input';
import { NOW, previewFixture } from './test-utils';

it('reads kWh with a comma or a dot', () => {
    expect(parseKwh('3,2')).toEqual({ ok: true, value: 3.2 });
    expect(parseKwh('3.2')).toEqual({ ok: true, value: 3.2 });
    expect(parseKwh(' 10,84 ')).toEqual({ ok: true, value: 10.84 });
    expect(parseKwh('0')).toEqual({ ok: true, value: 0 });
});

it('refuses ambiguous or wrong input', () => {
    expect(parseKwh('')).toEqual({ ok: false, error: 'empty' });
    expect(parseKwh('abc')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('1.234,5')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('1e3')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('-1')).toEqual({ ok: false, error: 'negative' });
});

it('starts on yesterday or the requested day', () => {
    expect(initialEntryDay('', NOW)).toBe('2026-12-03');
    expect(initialEntryDay('?dan=2026-11-27', NOW)).toBe('2026-11-27');
    expect(initialEntryDay('?dan=2026-12-09', NOW)).toBe('2026-12-03');
    expect(initialEntryDay('?dan=27.11.2026', NOW)).toBe('2026-12-03');
});

it('describes each preview row', () => {
    const rows = previewFixture.rows;
    expect(rowStatusText(rows[0])).toBe('novo');
    expect(rowStatusText(rows[2])).toBe('zamjenjuje raniji unos (3,2 kWh)');
    expect(rowStatusText(rows[6])).toBe(
        'greška: prazna vrijednost, red se preskače',
    );
    expect(rowStatusText({ ...rows[0], status: 'unchanged' })).toBe(
        'isto kao raniji unos',
    );
    expect(
        rowStatusText({
            ...rows[0],
            status: 'error',
            error: 'exceeds_capacity',
        }),
    ).toBe(
        'greška: više nego što sistem može dati za dan (Wh umjesto kWh?), red se preskače',
    );
});

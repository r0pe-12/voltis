import { describe, expect, it } from 'vite-plus/test';
import type { SourceInfo } from '@/types/contracts';
import { mergeSources, USER_SOURCE, VOLTIS_SOURCE } from './sources';

const E: SourceInfo = {
    label: '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
    url: 'https://emapa.me',
    date: null,
    needs_source: false,
};

const V2: SourceInfo = {
    label: 'Proračun Voltisa',
    url: null,
    date: null,
    needs_source: false,
};

describe('mergeSources', () => {
    it('lets API sources override local ones', () => {
        const merged = mergeSources({ emapa: E }, { voltis: V2 });

        expect(merged.emapa).toBe(E);
        expect(merged.voltis).toBe(V2);
        expect(merged.user).toBe(USER_SOURCE);
    });

    it('starts from our own two sources', () => {
        expect(mergeSources()).toEqual({
            voltis: VOLTIS_SOURCE,
            user: USER_SOURCE,
        });
    });

    it('skips a dictionary that has not arrived yet', () => {
        const merged = mergeSources(undefined, { emapa: E }, undefined);

        expect(merged).toEqual({
            voltis: VOLTIS_SOURCE,
            user: USER_SOURCE,
            emapa: E,
        });
    });

    it('lets a later dictionary override an earlier one', () => {
        expect(mergeSources({ emapa: V2 }, { emapa: E }).emapa).toBe(E);
        expect(mergeSources({ emapa: E }, { emapa: V2 }).emapa).toBe(V2);
    });

    it('returns a new dictionary and leaves its arguments alone', () => {
        const api = { emapa: E };
        const first = mergeSources(api);

        first.emapa = V2;

        expect(api).toEqual({ emapa: E });
        expect(mergeSources().emapa).toBeUndefined();
    });
});

describe('local sources', () => {
    it('links our method to the sources page', () =>
        expect(VOLTIS_SOURCE.url).toBe('/izvori'));

    it('names our method and the choice of the user', () => {
        expect(VOLTIS_SOURCE).toEqual({
            label: 'Voltis — proračun iz obrisa (naša metoda)',
            url: '/izvori',
            date: null,
            needs_source: false,
        });
        expect(USER_SOURCE).toEqual({
            label: 'Tvoj izbor na mapi',
            url: null,
            date: null,
            needs_source: false,
        });
    });
});

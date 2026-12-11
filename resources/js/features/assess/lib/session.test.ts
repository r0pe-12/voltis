import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import {
    SHOWCASE_REQUEST,
    showcaseAssessment,
    showcaseTarget,
} from '../test-support/showcase';
import { detailsFormReducer, emptyDetailsForm } from './details-form';
import { roofTargetFromMap } from './roof-target';
import {
    loadDetailsSession,
    recallAssessment,
    rememberAssessment,
    saveDetailsSession,
} from './session';

beforeEach(() => {
    sessionStorage.clear();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('details session', () => {
    it('stores and restores the details state and the last assessment', () => {
        saveDetailsSession({ target: showcaseTarget(), form: null });
        expect(loadDetailsSession()).toEqual({
            target: showcaseTarget(),
            form: null,
        });
        rememberAssessment(showcaseAssessment());
        expect(
            recallAssessment(showcaseAssessment().id)?.production.kwh_year
                .value,
        ).toBe(4994);
        expect(recallAssessment('other')).toBeNull();
    });

    it('survives blocked or corrupt storage', () => {
        sessionStorage.setItem('voltis-assess', '{nije json');
        expect(loadDetailsSession()).toBeNull();

        const spy = vi
            .spyOn(Storage.prototype, 'getItem')
            .mockImplementation(() => {
                throw new Error('blocked');
            });

        expect(recallAssessment('x')).toBeNull();
        spy.mockRestore();
    });

    it('restores the form the user was filling in', () => {
        const form = detailsFormReducer(
            {
                ...emptyDetailsForm(showcaseTarget(), 30),
                consumptionText: '5.000',
                connectionText: '11,',
            },
            { type: 'tilt', value: 20 },
        );
        const target = { ...showcaseTarget(), aspectDeg: 70 };

        saveDetailsSession({ target, form });

        expect(loadDetailsSession()).toEqual({ target, form });
    });

    it('restores a drawn roof', () => {
        const target = roofTargetFromMap(
            { kind: 'drawn', polygon: SHOWCASE_REQUEST.polygon! },
            null,
        )!;

        saveDetailsSession({ target, form: null });

        expect(loadDetailsSession()).toEqual({ target, form: null });
    });

    it('stores under the key voltis-assess as { v: 1, target, form }', () => {
        saveDetailsSession({ target: showcaseTarget(), form: null });

        expect(JSON.parse(sessionStorage.getItem('voltis-assess')!)).toEqual({
            v: 1,
            target: showcaseTarget(),
            form: null,
        });
    });

    it('has nothing to restore in a fresh session', () => {
        expect(loadDetailsSession()).toBeNull();
        expect(recallAssessment(showcaseAssessment().id)).toBeNull();
    });

    it('ignores a state saved by another version', () => {
        sessionStorage.setItem(
            'voltis-assess',
            JSON.stringify({ v: 2, target: showcaseTarget(), form: null }),
        );
        expect(loadDetailsSession()).toBeNull();

        sessionStorage.setItem(
            'voltis-assess',
            JSON.stringify({ target: showcaseTarget(), form: null }),
        );
        expect(loadDetailsSession()).toBeNull();
    });

    it.each([
        'null',
        '5',
        '"text"',
        '[]',
        '{}',
        '{"v":1}',
        '{"v":1,"target":null,"form":null}',
        '{"v":1,"target":{"source":"other"},"form":null}',
        '{"v":1,"target":{"source":"emapa"},"form":null}',
    ])('ignores %s as a saved state', (stored) => {
        sessionStorage.setItem('voltis-assess', stored);

        expect(loadDetailsSession()).toBeNull();
    });

    it('keeps the roof but drops a form it cannot read', () => {
        const form = emptyDetailsForm(showcaseTarget(), 30);
        const broken = [
            { ...form, monthlyTexts: ['1', '2'] },
            { ...form, monthlyTexts: Array(12).fill(5) },
            { ...form, roofType: 'dome' },
            { ...form, phases: 2 },
            { ...form, consumptionText: 5000 },
            { ...form, overrideTexts: { kwp: '' } },
            { ...form, tiltDeg: '30' },
            'form',
            [],
        ];

        for (const stored of broken) {
            sessionStorage.setItem(
                'voltis-assess',
                JSON.stringify({
                    v: 1,
                    target: showcaseTarget(),
                    form: stored,
                }),
            );

            expect(loadDetailsSession()).toEqual({
                target: showcaseTarget(),
                form: null,
            });
        }
    });

    it('does not throw when the state cannot be saved', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota');
        });

        expect(() =>
            saveDetailsSession({ target: showcaseTarget(), form: null }),
        ).not.toThrow();
        expect(() => rememberAssessment(showcaseAssessment())).not.toThrow();
    });

    it('does not throw when the state cannot be read', () => {
        saveDetailsSession({ target: showcaseTarget(), form: null });
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });

        expect(loadDetailsSession()).toBeNull();
    });
});

describe('remembered assessment', () => {
    it('returns the whole assessment for its id', () => {
        rememberAssessment(showcaseAssessment());

        expect(recallAssessment(showcaseAssessment().id)).toEqual(
            showcaseAssessment(),
        );
    });

    it('remembers only the last assessment', () => {
        const first = showcaseAssessment();
        const second = showcaseAssessment({
            id: '8f0c7c1e-0000-4000-8000-000000000000',
        });

        rememberAssessment(first);
        rememberAssessment(second);

        expect(recallAssessment(first.id)).toBeNull();
        expect(recallAssessment(second.id)?.id).toBe(second.id);
    });

    it('keeps missing numbers as null', () => {
        rememberAssessment(
            showcaseAssessment({
                economics: { savings_year: { value: null } },
            }),
        );

        expect(
            recallAssessment(showcaseAssessment().id)?.economics?.savings_year
                .value,
        ).toBeNull();
    });

    it.each(['{nije json', 'null', '[]', '{}', '{"v":2,"result":{"id":"x"}}'])(
        'ignores %s as a remembered assessment',
        (stored) => {
            sessionStorage.setItem('voltis-assess-result', stored);

            expect(recallAssessment('x')).toBeNull();
        },
    );

    it('keeps the details state and the assessment apart', () => {
        saveDetailsSession({ target: showcaseTarget(), form: null });
        rememberAssessment(showcaseAssessment());

        expect(loadDetailsSession()?.target).toEqual(showcaseTarget());
        expect(sessionStorage.getItem('voltis-assess-result')).not.toBeNull();
    });
});

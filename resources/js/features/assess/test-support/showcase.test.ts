import { describe, expect, it } from 'vite-plus/test';
import assessRequest from '@/fixtures/assess.request.json';
import assess from '@/fixtures/assess.json';
import {
    SHOWCASE_REQUEST,
    SHOWCASE_RULES,
    showcaseAssessment,
    showcaseTarget,
} from './showcase';

describe('showcase helpers', () => {
    it('keeps the request of the example as it is', () => {
        expect(SHOWCASE_REQUEST).toEqual(assessRequest);
        expect(SHOWCASE_REQUEST).toMatchObject({
            building_id: null,
            emapa_building_id: 173393,
            tilt_deg: null,
            aspect_deg: null,
        });
    });

    it('selects the eMapa building with no side turned', () => {
        expect(showcaseTarget()).toMatchObject({
            source: 'emapa',
            emapaId: 173393,
            aspectDeg: null,
            polygon: assessRequest.polygon,
        });
    });

    it('carries the rule texts of the design screen and placeholders', () => {
        const rule = (id: string) =>
            SHOWCASE_RULES.find((candidate) => candidate.id === id);

        expect(SHOWCASE_RULES).toHaveLength(12);
        expect(rule('R1')).toEqual({
            id: 'R1',
            fired: true,
            title: 'Snaga prati godišnju potrošnju',
            explanation: '5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.',
            basis: 'naše zaključivanje iz čl. 68',
        });
        expect(rule('R2')?.title).toBe('Krov ograničava snagu');
        expect(rule('R3')?.title).toBe('Priključna snaga ograničava');
        expect(rule('R4')?.title).toBe('Do 16 kW: neto mjerenje');
        expect(rule('R10')?.title).toBe('Možeš dobiti paket dokumenata');
        expect(
            SHOWCASE_RULES.filter((candidate) =>
                candidate.title.startsWith('Pravilo '),
            ).map((candidate) => candidate.title),
        ).toEqual([
            'Pravilo R5',
            'Pravilo R6',
            'Pravilo R7',
            'Pravilo R8',
            'Pravilo R9',
            'Pravilo R11',
            'Pravilo R12',
        ]);
    });

    it('keeps everything of the example but the rules', () => {
        const a = showcaseAssessment();

        expect({
            ...a,
            recommendation: { ...a.recommendation, rules: [] },
        }).toEqual({
            ...assess,
            recommendation: { ...assess.recommendation, rules: [] },
        });
        expect(a.recommendation.rules).toEqual(SHOWCASE_RULES);
    });

    it('builds the assessment of the example with the showcase rules', () => {
        const a = showcaseAssessment();

        expect(a.inputs).toEqual(SHOWCASE_REQUEST);
        expect(a.fetched_at).toBe('2026-12-04T09:45:49Z');
        expect(a.stale).toBe(false);
        expect(a.recommendation.variants).toEqual([]);
        expect(a.recommendation.rules.map((rule) => rule.id)).toEqual([
            'R1',
            'R2',
            'R3',
            'R4',
            'R5',
            'R6',
            'R7',
            'R8',
            'R9',
            'R10',
            'R11',
            'R12',
        ]);
        expect(a.recommendation.rules.map((rule) => rule.fired)).toEqual([
            true,
            false,
            false,
            true,
            false,
            false,
            false,
            false,
            true,
            true,
            false,
            false,
        ]);
    });

    it('merges overrides deeply and replaces arrays', () => {
        const a = showcaseAssessment({
            stale: true,
            roof: { in_montenegro: false },
            economics: { savings_year: { value: null } },
            production: { kwh_month: { value: [1, 2, 3] } },
            recommendation: { warnings: ['x'] },
        });
        const base = showcaseAssessment();

        expect(a.stale).toBe(true);
        expect(a.roof).toEqual({ ...base.roof, in_montenegro: false });
        expect(a.economics?.savings_year).toEqual({
            ...base.economics!.savings_year,
            value: null,
        });
        expect(a.economics?.investment).toEqual(base.economics!.investment);
        expect(a.production.kwh_month.value).toEqual([1, 2, 3]);
        expect(a.production.kwh_month.src).toBe('pvgis');
        expect(a.recommendation.warnings).toEqual(['x']);
        expect(a.recommendation.kwp).toBe(3.9);
        expect(showcaseAssessment({ economics: null }).economics).toBeNull();
    });

    it('gives every caller its own copy', () => {
        const a = showcaseAssessment();

        a.production.kwh_month.value[0] = -1;
        a.recommendation.rules[0].fired = null;
        showcaseTarget().sources.emapa.label = 'x';

        expect(showcaseAssessment().production.kwh_month.value[0]).toBe(246);
        expect(showcaseAssessment().recommendation.rules[0].fired).toBe(true);
        expect(showcaseTarget().sources.emapa.label).not.toBe('x');
    });
});

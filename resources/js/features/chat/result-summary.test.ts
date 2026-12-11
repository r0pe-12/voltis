import { describe, expect, it } from 'vite-plus/test';
import { packOffer, summarizeResult } from './result-summary';
import { SHOWCASE_RULES, showcaseAssessment } from './test-support/showcase';

describe('result summary', () => {
    it('summarises the showcase result with fired rules only', () => {
        const data = summarizeResult(showcaseAssessment());

        expect(data.kwp.value).toBe(3.9);
        expect(data.tiles.map((t) => t.key)).toEqual([
            'production',
            'investment',
            'savings',
            'payback',
            'co2',
        ]);
        expect(data.rules.map((r) => r.id)).toEqual(['R1', 'R4', 'R10']);
    });

    it('explains why there is no pack', () => {
        const shared = SHOWCASE_RULES.map((r) =>
            r.id === 'R12'
                ? {
                      ...r,
                      fired: true,
                      explanation:
                          'Zgrada sa više stanova: paket se ne pravi automatski.',
                  }
                : r,
        );

        expect(
            packOffer(
                showcaseAssessment({
                    recommendation: { pack_eligible: false, rules: shared },
                }),
            ),
        ).toEqual({
            kind: 'refused',
            ruleId: 'R12',
            explanation:
                'Zgrada sa više stanova: paket se ne pravi automatski.',
        });
        expect(packOffer(showcaseAssessment())).toEqual({ kind: 'offer' });
    });
});

import { describe, expect, it } from 'vite-plus/test';
import { REPLY } from './copy';
import { foldText, matchReply } from './text-match';

const roofReplies = [REPLY.roof_yes, REPLY.roof_other, REPLY.roof_draw];

describe('text matching', () => {
    it('folds Montenegrin letters', () => {
        expect(foldText('  Đurđevića  ŽABLJAK, Čađavica! ')).toBe(
            'djurdjevica zabljak cadjavica',
        );
    });

    it.each([
        ['Da', 'roof_yes'],
        ['da, to je moj krov', 'roof_yes'],
        ['nacrtacu', 'roof_draw'],
        ['IZABRAĆU', 'roof_other'],
    ])('matches %s loosely', (text, value) =>
        expect(matchReply(text, roofReplies, 'loose')?.value).toBe(value),
    );

    it('matches phases and roof types by synonym', () => {
        expect(
            matchReply('tro', [REPLY['phases:1'], REPLY['phases:3']], 'loose')
                ?.value,
        ).toBe('phases:3');
        expect(
            matchReply(
                'dvovod',
                [REPLY['type:flat'], REPLY['type:mono'], REPLY['type:gable']],
                'loose',
            )?.value,
        ).toBe('type:gable');
    });

    it('does not take an address for a reply', () => {
        const greeting = [REPLY.show_map, REPLY.how];

        expect(matchReply('Kako ovo radi?', greeting, 'exact')?.value).toBe(
            'how',
        );
        expect(matchReply('Pokaži', greeting, 'exact')).toBeNull();
        expect(
            matchReply('Dositeja Obradovića 2, Podgorica', greeting, 'exact'),
        ).toBeNull();
    });

    it('refuses ambiguous or unknown text', () => {
        expect(matchReply('mozda', roofReplies, 'loose')).toBeNull();
        expect(matchReply('d', roofReplies, 'loose')).toBeNull();
    });
});

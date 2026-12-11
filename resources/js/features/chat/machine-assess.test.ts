import { describe, expect, it } from 'vite-plus/test';
import type { AssessResponse } from '@/types/contracts';
import { REPLY } from './copy';
import { activeReplies, reduce } from './machine';
import { OVERTURE_BUILDING, lastBot, toPhase } from './test-support/fixtures';
import { SHOWCASE_RULES, showcaseAssessment } from './test-support/showcase';

const assessed = (result: AssessResponse) => {
    const s = reduce(toPhase('discount'), {
        type: 'reply',
        value: 'discount:no',
    }).snapshot;

    return reduce(s, { type: 'assessed', id: s.context.pending!.id, result });
};

describe('conversation: connection, consumption, result and pack', () => {
    it('asks the connection questions in order', () => {
        const s = toPhase('phases');

        expect(lastBot(s).text).toBe(
            'Sad priključak. Je li monofazni ili trofazni? Piše na računu ili na brojilu.',
        );

        const kw = reduce(s, { type: 'reply', value: 'phases:3' }).snapshot;

        expect(lastBot(kw).text).toBe(
            'Kolika je priključna snaga u kW? Piše na računu.',
        );

        const bad = reduce(kw, { type: 'text', text: 'jedanaest' });

        expect(lastBot(bad.snapshot).text).toBe(
            'Upiši priključnu snagu u kW, broj veći od 0.',
        );
        expect(bad.snapshot.phase).toBe('connection_kw');

        const ok = reduce(kw, { type: 'text', text: '11,5' }).snapshot;

        expect(ok.context.connectionKw).toBe(11.5);
        expect(lastBot(ok).text).toBe(
            'Koji je broj brojila sa računa? Treba za papire za CEDIS i ostaje samo u ovom pregledaču.',
        );
        expect(
            reduce(ok, { type: 'reply', value: 'meter_skip' }).snapshot.context
                .meterNumber,
        ).toBe('');
    });

    it('loads tariffs once before asking about consumption', () => {
        const s = toPhase('meter_number');
        const waiting = reduce(s, { type: 'reply', value: 'meter_skip' });

        expect(waiting.effects).toContainEqual({
            type: 'load_parameters',
            id: waiting.snapshot.context.pending!.id,
            connectionKw: 11,
        });

        const pending = reduce(waiting.snapshot, {
            type: 'parameters',
            id: waiting.snapshot.context.pending!.id,
            billBlock: { kind: 'tariffs' },
        }).snapshot;

        expect(lastBot(pending).text).toBe(
            'Koliko struje trošiš? Izaberi kako ćeš upisati. Iznos računa još ne možemo pretvoriti u kWh jer tarife čekaju potvrdu, pa upiši kWh.',
        );
        expect(lastBot(pending).replies.map((r) => r.value)).toEqual([
            'kind:kwh_year',
            'kind:kwh_monthly',
        ]);

        const known = reduce(waiting.snapshot, {
            type: 'parameters',
            id: waiting.snapshot.context.pending!.id,
            billBlock: null,
        }).snapshot;

        expect(lastBot(known).replies.map((r) => r.value)).toEqual([
            'kind:bill_monthly_eur',
            'kind:kwh_year',
            'kind:kwh_monthly',
        ]);
    });

    it('says a bill is not converted above the largest connection tier', () => {
        const waiting = reduce(toPhase('meter_number'), {
            type: 'reply',
            value: 'meter_skip',
        });
        const above = reduce(waiting.snapshot, {
            type: 'parameters',
            id: waiting.snapshot.context.pending!.id,
            billBlock: { kind: 'connection', maxKw: 34.5 },
        }).snapshot;

        expect(lastBot(above).text).toBe(
            'Koliko struje trošiš? Izaberi kako ćeš upisati. Za priključke iznad 34,5 kW račun još ne pretvaramo u kWh. Upiši potrošnju u kWh.',
        );
        expect(lastBot(above).text).not.toMatch(/tarife čekaju/);
        expect(lastBot(above).replies.map((r) => r.value)).toEqual([
            'kind:kwh_year',
            'kind:kwh_monthly',
        ]);
    });

    it('reads consumption and refuses bad numbers without a request', () => {
        const s = reduce(toPhase('consumption_kind'), {
            type: 'reply',
            value: 'kind:kwh_monthly',
        }).snapshot;
        const bad = reduce(s, {
            type: 'text',
            text: '246 273 409 468 533 569 620 578 460 374 244',
        });

        expect(lastBot(bad.snapshot).text).toBe(
            'Upiši 12 brojeva odvojenih razmakom; zbir mora biti veći od 0.',
        );
        expect(bad.effects).toEqual([]);

        const y = reduce(
            reduce(toPhase('consumption_kind'), {
                type: 'reply',
                value: 'kind:kwh_year',
            }).snapshot,
            { type: 'text', text: '5.000' },
        ).snapshot;

        expect(y.context.consumptionValue).toBe(5000);
        expect(lastBot(y).text).toBe('Imaš li popust na struju?');
    });

    it('assesses after the last answer', () => {
        const { snapshot, effects } = reduce(toPhase('discount'), {
            type: 'reply',
            value: 'discount:no',
        });

        expect(snapshot.phase).toBe('assessing');
        expect(lastBot(snapshot).text).toBe(
            'Računam procjenu. Obično traje manje od 5 s.',
        );
        expect(effects).toEqual([
            { type: 'assess', id: snapshot.context.pending!.id },
        ]);
    });

    it('shows the result and offers the documents for the showcase roof', () => {
        const { snapshot } = assessed(showcaseAssessment());

        expect(snapshot.phase).toBe('pack');
        expect(snapshot.entries.at(-2)).toMatchObject({
            text: 'Preporučujem sistem od 3,9 kWp.',
            widget: { kind: 'result' },
        });
        expect(lastBot(snapshot)).toMatchObject({
            text: 'Za ovaj krov mogu pripremiti papire za CEDIS: obrasce 153-DEV-001, 153-DEV-002 i Prilog 1, popunjene tehničkim podacima. Lične podatke upisuješ samo u pregledaču.',
            replies: [REPLY.open_pack, REPLY.open_result, REPLY.restart],
        });
        expect(
            reduce(snapshot, { type: 'reply', value: 'open_pack' }).effects,
        ).toEqual([{ type: 'visit', to: 'pack' }]);
    });

    it('does not offer documents outside Montenegro', () => {
        const rules = SHOWCASE_RULES.map((r) =>
            r.id === 'R10'
                ? {
                      ...r,
                      fired: false,
                      explanation: 'Ne važi: objekat nije u Crnoj Gori.',
                  }
                : r,
        );
        const { snapshot } = assessed(
            showcaseAssessment({
                roof: { in_montenegro: false },
                recommendation: { pack_eligible: false, rules },
            }),
        );

        expect(lastBot(snapshot).text).toBe(
            'Papire za CEDIS ne pripremam automatski za ovaj krov. Razlog (pravilo R10): Ne važi: objekat nije u Crnoj Gori.',
        );
        expect(lastBot(snapshot).replies.map((r) => r.value)).toEqual([
            'open_result',
            'restart',
        ]);
    });

    it.each([
        [
            'unavailable',
            'PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Ništa ne izmišljamo — pokušaj ponovo za nekoliko minuta.',
            ['retry'],
        ],
        [
            'throttled',
            'Previše procjena za kratko vrijeme. Sačekaj minut pa pokušaj ponovo.',
            ['retry'],
        ],
        [
            'invalid',
            'Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.',
            ['edit_consumption', 'other_roof'],
        ],
        [
            'invalid',
            'Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.',
            ['edit_consumption', 'other_roof'],
        ],
        [
            'failed',
            'Procjena nije stigla. Provjeri vezu sa internetom i pokušaj ponovo.',
            ['retry'],
        ],
    ] as const)('explains a %s assessment', (kind, text, replies) => {
        const s = reduce(toPhase('discount'), {
            type: 'reply',
            value: 'discount:no',
        }).snapshot;
        const { snapshot } = reduce(s, {
            type: 'assess_failed',
            id: s.context.pending!.id,
            kind,
            message: text,
        });

        expect(lastBot(snapshot)).toMatchObject({ text });
        expect(snapshot.entries.some((e) => e.widget?.kind === 'result')).toBe(
            false,
        );
        expect(lastBot(snapshot).replies.map((r) => r.value)).toEqual(replies);
        expect(
            reduce(snapshot, { type: 'reply', value: replies[0] }).snapshot
                .phase,
        ).toBe(kind === 'invalid' ? 'consumption_kind' : 'assessing');
    });

    it('asks the side again when retrying after the aspect was cleared', () => {
        const s = reduce(toPhase('discount'), {
            type: 'reply',
            value: 'discount:no',
        }).snapshot;
        const failed = reduce(s, {
            type: 'assess_failed',
            id: s.context.pending!.id,
            kind: 'failed',
            message: '',
        }).snapshot;
        const cleared = reduce(failed, {
            type: 'aspect_changed',
            selection: failed.context.roof!.selection,
            deg: null,
        }).snapshot;
        const retried = reduce(cleared, { type: 'reply', value: 'retry' });

        expect(retried.snapshot.phase).toBe('roof_aspect');
        expect(retried.effects.some((e) => e.type === 'assess')).toBe(false);
    });

    it('keeps answers when the roof changes after the result', () => {
        const after = assessed(showcaseAssessment()).snapshot;
        const change = reduce(after, {
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: true,
        });
        const changed = change.snapshot;

        expect(changed.entries.at(-2)!.text).toBe(
            'Na mapi je izabrana druga zgrada. Nastavljam sa njom.',
        );
        expect(changed.phase).toBe('roof_type');
        expect(changed.context).toMatchObject({
            roofType: null,
            aspectDeg: null,
            buildingType: null,
            assessmentId: null,
            phases: 3,
            connectionKw: 11,
            consumptionValue: 5000,
            hasDiscount: false,
        });
        expect(change.effects).toContainEqual({
            type: 'set_draft',
            roofType: null,
        });
        expect(
            reduce(after, {
                type: 'map_selected',
                selection: { kind: 'building', building: OVERTURE_BUILDING },
                panelOpen: false,
            }).snapshot,
        ).toEqual(after);

        const typed = reduce(
            reduce(changed, { type: 'reply', value: 'type:flat' }).snapshot,
            { type: 'reply', value: 'building:house' },
        );

        expect(typed.snapshot.phase).toBe('assessing');
        expect(typed.effects).toEqual([
            { type: 'assess', id: typed.snapshot.context.pending!.id },
        ]);
    });

    it('offers only "continue on the map" in the hero after step 1', () => {
        const roofType = toPhase('roof_type');
        const s = {
            ...roofType,
            context: { ...roofType.context, surface: 'hero' as const },
        };

        expect(activeReplies(s)).toEqual([REPLY.continue_map]);
        expect(
            reduce(s, { type: 'reply', value: 'continue_map' }).effects,
        ).toEqual([{ type: 'visit', to: 'map' }]);
    });
});

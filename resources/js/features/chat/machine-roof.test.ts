import { describe, expect, it } from 'vite-plus/test';
import { aspectLabel } from '@/features/map/aspect';
import { REPLY } from './copy';
import { reduce } from './machine';
import { candidateOf, startAspect } from './roof';
import {
    DRAWN,
    EMAPA_BUILDING,
    OTHER_PLACE,
    OVERTURE_BUILDING,
    PLACE,
    found,
    lastBot,
    run,
} from './test-support/fixtures';

const confirmedRoof = () =>
    reduce(found().snapshot, { type: 'reply', value: 'roof_yes' }).snapshot;

const SHOWCASE_SELECTION = {
    kind: 'building',
    building: EMAPA_BUILDING,
} as const;

describe('conversation: address and roof', () => {
    it('greets with the design text', () => {
        const { snapshot } = run([{ type: 'open', surface: 'hero' }]);

        expect(snapshot.phase).toBe('address');
        expect(lastBot(snapshot)).toMatchObject({
            text: 'Zdravo! Za dva minuta procijenićemo koliko struje može dati tvoj krov. Na kojoj adresi je objekat?',
            replies: [
                { value: 'show_map', label: 'Pokaži mi na mapi' },
                { value: 'how', label: 'Kako ovo radi?' },
            ],
        });
    });

    it('looks up a typed address', () => {
        const { snapshot, effects } = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: ' Aerodromska 22 Podgorica ' },
        ]);

        expect(snapshot.entries.at(-1)).toMatchObject({
            role: 'user',
            text: 'Aerodromska 22 Podgorica',
        });
        expect(effects).toContainEqual({
            type: 'geocode',
            id: snapshot.context.pending!.id,
            query: 'Aerodromska 22 Podgorica',
        });
    });

    it('asks for three letters', () => {
        const { snapshot, effects } = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Ae' },
        ]);

        expect(lastBot(snapshot).text).toBe('Upiši bar 3 slova adrese.');
        expect(effects.some((e) => e.type === 'geocode')).toBe(false);
    });

    it('flies to a single place, fetches its building and leaves the landing', () => {
        const s = run([
            { type: 'open', surface: 'hero' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;
        const { snapshot, effects } = reduce(s, {
            type: 'geocoded',
            id: s.context.pending!.id,
            candidates: [PLACE],
        });

        expect(snapshot.phase).toBe('roof_confirm');
        expect(effects).toEqual(
            expect.arrayContaining([
                { type: 'fly_to', lng: 19.277539, lat: 42.431993 },
                {
                    type: 'fetch_building',
                    id: snapshot.context.pending!.id,
                    lat: 42.431993,
                    lng: 19.277539,
                },
                { type: 'visit', to: 'map' },
            ]),
        );
    });

    it('lets the user pick between places', () => {
        const s = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;
        const picked = reduce(s, {
            type: 'geocoded',
            id: s.context.pending!.id,
            candidates: [PLACE, OTHER_PLACE],
        }).snapshot;

        expect(picked.phase).toBe('address_pick');
        expect(lastBot(picked).replies.map((r) => r.label)).toEqual([
            'Podgorica, Aerodromska 22',
            'Berane, Aerodromska 22',
            'Nijedno — pokaži mapu',
        ]);

        const { effects } = reduce(picked, {
            type: 'reply',
            value: 'candidate:1',
        });

        expect(effects).toContainEqual({
            type: 'fly_to',
            lng: 19.8705,
            lat: 42.8423,
        });
        expect(effects.some((e) => e.type === 'visit')).toBe(false);
    });

    it('explains a missing address and a failing search', () => {
        const s = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Nepostojeća 999' },
        ]).snapshot;

        expect(
            lastBot(
                reduce(s, {
                    type: 'geocoded',
                    id: s.context.pending!.id,
                    candidates: [],
                }).snapshot,
            ).text,
        ).toBe(
            'Nisam našao „Nepostojeća 999". Probaj ulicu i broj sa mjestom ili izaberi zgradu na mapi.',
        );
        expect(
            lastBot(
                reduce(s, {
                    type: 'geocode_failed',
                    id: s.context.pending!.id,
                    status: 429,
                }).snapshot,
            ).text,
        ).toBe(
            'Previše pretraga u kratkom roku. Sačekaj minut pa pokušaj ponovo.',
        );
        expect(
            lastBot(
                reduce(s, {
                    type: 'geocode_failed',
                    id: s.context.pending!.id,
                    status: 503,
                }).snapshot,
            ).replies[0].value,
        ).toBe('show_map');
    });

    it('ignores a stale geocode answer', () => {
        const first = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;
        const staleId = first.context.pending!.id;
        const second = reduce(first, {
            type: 'text',
            text: 'Bulevar Svetog Petra Cetinjskog 1',
        }).snapshot;
        const after = reduce(second, {
            type: 'geocoded',
            id: staleId,
            candidates: [PLACE],
        });

        expect(after.snapshot).toEqual(second);
        expect(after.effects).toEqual([]);
    });

    it('shows the found roof like the design and highlights it', () => {
        const { snapshot, effects } = found();

        expect(lastBot(snapshot)).toMatchObject({
            text: 'Našao sam tu adresu i istakao najbližu zgradu na mapi (parcela 2090/144). Je li ovo tvoj krov?',
            widget: { kind: 'roof' },
            replies: [
                { value: 'roof_yes', label: 'Da, to je moj krov' },
                { value: 'roof_other', label: 'Izabraću drugu' },
                { value: 'roof_draw', label: 'Nacrtaću krov' },
            ],
        });
        expect(effects).toContainEqual({
            type: 'select_roof',
            building: EMAPA_BUILDING,
            highlightId: '173393',
        });
        expect(effects.some((e) => e.type === 'set_aspect')).toBe(false);
        expect(snapshot.context.aspectDeg).toBeNull();
    });

    it('asks for the roof type with the eMapa hint after confirmation', () => {
        const { snapshot } = reduce(found().snapshot, {
            type: 'reply',
            value: 'roof_yes',
        });

        expect(snapshot.phase).toBe('roof_type');
        expect(snapshot.entries.at(-2)!.chosen).toBe('roof_yes');
        expect(lastBot(snapshot).text).toBe(
            'Odlično. Kakav je krov? Strelicu na mapi možeš okrenuti ako ne gleda na pravu stranu. Prema eMapi je dvovodni.',
        );
        expect(lastBot(snapshot).replies.map((r) => r.label)).toEqual([
            'Ravan',
            'Jednovodni',
            'Dvovodni',
        ]);
    });

    it('asks to confirm the roof side, and not for a flat roof', () => {
        const typed = reduce(confirmedRoof(), {
            type: 'reply',
            value: 'type:gable',
        });

        expect(typed.snapshot.phase).toBe('roof_aspect');
        expect(typed.effects).toContainEqual({
            type: 'set_draft',
            roofType: 'gable',
        });

        const start = startAspect(candidateOf(SHOWCASE_SELECTION));

        expect(lastBot(typed.snapshot)).toMatchObject({
            text: `Strelica na mapi pokazuje da krov gleda na ${aspectLabel(start)} (${start}°). Je li tako? Ako nije, okreni strelicu na mapi, pa potvrdi.`,
            replies: [REPLY.aspect_ok],
        });

        const ok = reduce(typed.snapshot, {
            type: 'reply',
            value: 'aspect_ok',
        });

        expect(ok.snapshot.phase).toBe('building_type');
        expect(ok.snapshot.context.aspectDeg).toBe(start);
        expect(ok.effects).toContainEqual({ type: 'set_aspect', deg: start });

        const flat = reduce(confirmedRoof(), {
            type: 'reply',
            value: 'type:flat',
        });

        expect(flat.snapshot.phase).toBe('building_type');
        expect(flat.snapshot.context.aspectDeg).toBeNull();
        expect(flat.effects.some((e) => e.type === 'set_aspect')).toBe(false);
    });

    it('remembers a side the user turned on the map', () => {
        const asking = reduce(confirmedRoof(), {
            type: 'reply',
            value: 'type:gable',
        }).snapshot;
        const turned = reduce(asking, {
            type: 'aspect_changed',
            selection: SHOWCASE_SELECTION,
            deg: 90,
        });

        expect(turned.snapshot.context.aspectDeg).toBe(90);
        expect(turned.snapshot.phase).toBe('roof_aspect');
        expect(turned.snapshot.entries).toEqual(asking.entries);
        expect(turned.effects).toEqual([]);

        const ok = reduce(turned.snapshot, {
            type: 'reply',
            value: 'aspect_ok',
        });

        expect(ok.snapshot.context.aspectDeg).toBe(90);
        expect(ok.effects.some((e) => e.type === 'set_aspect')).toBe(false);
        expect(
            reduce(asking, {
                type: 'aspect_changed',
                selection: { kind: 'building', building: OVERTURE_BUILDING },
                deg: 90,
            }).snapshot,
        ).toEqual(asking);

        const early = reduce(confirmedRoof(), {
            type: 'aspect_changed',
            selection: SHOWCASE_SELECTION,
            deg: 90,
        }).snapshot;

        expect(
            reduce(early, { type: 'reply', value: 'type:gable' }).snapshot
                .phase,
        ).toBe('building_type');
    });

    it('leaves the conversation alone while the panel is closed', () => {
        const click = {
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: false,
        } as const;
        const s = found().snapshot;

        expect(reduce(s, click)).toEqual({ snapshot: s, effects: [] });

        const waiting = reduce(s, {
            type: 'reply',
            value: 'roof_other',
        }).snapshot;
        const taken = reduce(waiting, click);

        expect(taken.snapshot.phase).toBe('roof_type');
        expect(taken.effects).toEqual([
            { type: 'set_open', open: true, phoneOnly: true },
        ]);
    });

    it('takes a newer pick when it opens and puts its roof back on an empty map', () => {
        const s = found().snapshot;

        expect(
            reduce(s, { type: 'open', surface: 'sidebar', mapSelection: null })
                .effects,
        ).toEqual([
            {
                type: 'restore_map',
                selection: SHOWCASE_SELECTION,
                aspectDeg: null,
            },
        ]);
        expect(
            reduce(s, {
                type: 'open',
                surface: 'sidebar',
                mapSelection: structuredClone(SHOWCASE_SELECTION),
            }).effects,
        ).toEqual([]);
        expect(
            reduce(s, { type: 'open', surface: 'hero', mapSelection: null })
                .effects,
        ).toEqual([]);

        const newer = reduce(s, {
            type: 'open',
            surface: 'sidebar',
            mapSelection: { kind: 'building', building: OVERTURE_BUILDING },
        });

        expect(newer.snapshot.context.roof!.selection).toEqual({
            kind: 'building',
            building: OVERTURE_BUILDING,
        });
        expect(newer.snapshot.entries.at(-2)!.text).toBe(
            'Uzimam zgradu sa mape.',
        );
        expect(lastBot(newer.snapshot).text).toMatch(/^Kakav je krov\?/);
        expect(newer.effects.some((e) => e.type === 'set_open')).toBe(false);
    });

    it('sends the user to the map when there is no building', () => {
        const s = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;
        const r = reduce(s, {
            type: 'geocoded',
            id: s.context.pending!.id,
            candidates: [PLACE],
        }).snapshot;
        const { snapshot } = reduce(r, {
            type: 'building_missing',
            id: r.context.pending!.id,
        });

        expect(snapshot.phase).toBe('roof_pick_map');
        expect(lastBot(snapshot).text).toBe(
            'Na toj adresi na mapi nema ucrtane zgrade. Klikni svoju zgradu na mapi ili nacrtaj krov.',
        );
    });

    it('prefers a map click over a pending address lookup', () => {
        const s = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;
        const r = reduce(s, {
            type: 'geocoded',
            id: s.context.pending!.id,
            candidates: [PLACE],
        }).snapshot;
        const lateId = r.context.pending!.id;
        const clicked = reduce(r, {
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: true,
        });

        expect(clicked.snapshot.phase).toBe('roof_type');
        expect(clicked.snapshot.context.pending).toBeNull();
        expect(clicked.effects.some((e) => e.type === 'set_open')).toBe(false);
        expect(
            reduce(clicked.snapshot, {
                type: 'building_found',
                id: lateId,
                building: EMAPA_BUILDING,
            }).snapshot,
        ).toEqual(clicked.snapshot);
    });

    it('ignores its own selection coming back from the map', () => {
        const s = found().snapshot;

        expect(
            reduce(s, {
                type: 'map_selected',
                selection: { kind: 'building', building: EMAPA_BUILDING },
                panelOpen: true,
            }).snapshot,
        ).toEqual(s);
    });

    it('starts drawing and takes the drawn roof', () => {
        const draw = reduce(found().snapshot, {
            type: 'reply',
            value: 'roof_draw',
        });

        expect(draw.snapshot.phase).toBe('roof_draw');
        expect(draw.effects).toEqual(
            expect.arrayContaining([
                { type: 'start_drawing' },
                { type: 'set_open', open: false, phoneOnly: true },
            ]),
        );

        // On a phone the panel is closed while the user draws.
        const { snapshot, effects } = reduce(draw.snapshot, {
            type: 'map_selected',
            selection: DRAWN,
            panelOpen: false,
        });

        expect(effects).toContainEqual({
            type: 'set_open',
            open: true,
            phoneOnly: true,
        });
        expect(snapshot.entries.at(-2)).toMatchObject({
            text: 'Uzimam krov nacrtan na mapi.',
            widget: { kind: 'roof' },
        });
        expect(lastBot(snapshot).text).toBe(
            'Kakav je krov? Strelicu na mapi možeš okrenuti ako ne gleda na pravu stranu.',
        );
    });

    it('repeats the question it did not understand', () => {
        const { snapshot } = reduce(found().snapshot, {
            type: 'text',
            text: 'možda',
        });

        expect(lastBot(snapshot)).toMatchObject({
            text: 'Nisam razumio. Izaberi jedan od ponuđenih odgovora.',
            replies: [REPLY.roof_yes, REPLY.roof_other, REPLY.roof_draw],
        });
    });

    it('explains how it works and leaves the landing on "show me the map"', () => {
        const how = run([
            { type: 'open', surface: 'hero' },
            { type: 'reply', value: 'how' },
        ]).snapshot;

        expect(lastBot(how).text).toMatch(/^Pitam te nekoliko stvari/);
        expect(
            run([
                { type: 'open', surface: 'hero' },
                { type: 'reply', value: 'show_map' },
            ]).effects,
        ).toContainEqual({ type: 'visit', to: 'map' });
    });
});

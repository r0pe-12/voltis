import emapaBuilding from '@/fixtures/buildings-at.emapa.json';
import overtureBuilding from '@/fixtures/buildings-at.overture.json';
import geocodeFixture from '@/fixtures/geocode.json';
import { toCandidates } from '@/features/map/geocode';
import type { PlaceCandidate } from '@/features/map/geocode';
import type { ChatPhase } from '../progress';
import type { BuildingAtResponse, GeocodeResponse } from '@/types/contracts';
import { initialSnapshot, reduce } from '../machine';
import { showcaseAssessment } from './showcase';
import type {
    ChatEntry,
    ChatEvent,
    ChatSnapshot,
    ChatSurface,
    MapSelection,
    Transition,
} from '../types';

export const EMAPA_BUILDING = emapaBuilding as BuildingAtResponse;

export const OVERTURE_BUILDING = overtureBuilding as BuildingAtResponse;

/** „Podgorica, Aerodromska 22", 42.431993 / 19.277539. */
export const PLACE: PlaceCandidate = toCandidates(
    geocodeFixture as GeocodeResponse,
)[0];

export const OTHER_PLACE: PlaceCandidate = {
    label: 'Berane, Aerodromska 22',
    lat: 42.8423,
    lng: 19.8705,
    source: 'emapa',
};

/** `roof.outline_lonlat` of parcel 2090/144 from `docs/design/data/real-data.json`. */
export const DRAWN: MapSelection = {
    kind: 'drawn',
    polygon: {
        type: 'Polygon',
        coordinates: [
            [
                [19.2772361, 42.4323531],
                [19.2773565, 42.4322291],
                [19.2772613, 42.4321798],
                [19.2772139, 42.43223],
                [19.2771435, 42.4323044],
                [19.2772361, 42.4323531],
            ],
        ],
    },
};

/** The events in order from the first snapshot; the last step, every effect. */
export function run(
    events: ChatEvent[],
    surface: ChatSurface = 'sidebar',
): Transition {
    let snapshot = initialSnapshot(surface);
    const effects: Transition['effects'] = [];

    for (const event of events) {
        const step = reduce(snapshot, event);

        snapshot = step.snapshot;
        effects.push(...step.effects);
    }

    return { snapshot, effects };
}

/** Like `run`, but each event is built from the snapshot before it. */
export function runWith(
    start: Transition,
    events: Array<(snapshot: ChatSnapshot) => ChatEvent>,
): Transition {
    let { snapshot } = start;
    const effects = [...start.effects];

    for (const event of events) {
        const step = reduce(snapshot, event(snapshot));

        snapshot = step.snapshot;
        effects.push(...step.effects);
    }

    return { snapshot, effects };
}

export function pendingId(snapshot: ChatSnapshot): number {
    const id = snapshot.context.pending?.id;

    if (id === undefined) {
        throw new Error(`Nothing is pending in phase ${snapshot.phase}.`);
    }

    return id;
}

export function lastBot(snapshot: ChatSnapshot): ChatEntry {
    const entry = snapshot.entries.findLast((e) => e.role === 'bot');

    if (entry === undefined) {
        throw new Error('The bot has said nothing.');
    }

    return entry;
}

/** Sidebar: the showcase address found and its building shown (`roof_confirm`). */
export function found(): Transition {
    return runWith(
        run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]),
        [
            (s) => ({
                type: 'geocoded',
                id: pendingId(s),
                candidates: [PLACE],
            }),
            (s) => ({
                type: 'building_found',
                id: pendingId(s),
                building: EMAPA_BUILDING,
            }),
        ],
    );
}

/**
 * The first snapshot in `phase` on the way from `found()` through the showcase
 * answers (gable, confirmed side, house, three-phase 11 kW, no meter number,
 * 5.000 kWh a year, no discount) to the showcase result.
 */
export function toPhase(
    phase: ChatPhase,
    answers: { kind?: string; value?: string } = {},
): ChatSnapshot {
    const steps: Array<(snapshot: ChatSnapshot) => ChatEvent> = [
        () => ({ type: 'reply', value: 'roof_yes' }),
        () => ({ type: 'reply', value: 'type:gable' }),
        () => ({ type: 'reply', value: 'aspect_ok' }),
        () => ({ type: 'reply', value: 'building:house' }),
        () => ({ type: 'reply', value: 'phases:3' }),
        () => ({ type: 'text', text: '11' }),
        () => ({ type: 'reply', value: 'meter_skip' }),
        (s) => ({
            type: 'parameters',
            id: pendingId(s),
            tariffsPending: false,
        }),
        () => ({ type: 'reply', value: answers.kind ?? 'kind:kwh_year' }),
        () => ({ type: 'text', text: answers.value ?? '5000' }),
        () => ({ type: 'reply', value: 'discount:no' }),
        (s) => ({
            type: 'assessed',
            id: pendingId(s),
            result: showcaseAssessment(),
        }),
    ];
    let { snapshot } = found();

    for (const step of [null, ...steps]) {
        if (step !== null) {
            snapshot = reduce(snapshot, step(snapshot)).snapshot;
        }

        if (snapshot.phase === phase) {
            return snapshot;
        }
    }

    throw new Error(`The showcase conversation never reaches ${phase}.`);
}

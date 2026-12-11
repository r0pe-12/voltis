/**
 * The guided conversation as a pure state machine: `reduce(snapshot, event)`
 * gives the next snapshot and the effects to run. No React, no network.
 * The questions have a fixed order and `nextPhase` always picks the first
 * one without an answer, so a changed roof asks again only what depends on it.
 */

import type { RoofType } from '@/features/map/aspect';
import { aspectLabel } from '@/features/map/aspect';
import type { AssessResponse } from '@/types/contracts';
import { parseMeterNumber, parseMonths, parsePositive } from './answers';
import type { PlaceCandidate } from '@/features/map/geocode';
import { CHAT_COPY, REPLY } from './copy';
import type { ChatReply } from './copy';
import type { ChatPhase } from './progress';
import { stepOf } from './progress';
import {
    candidateOf,
    highlightIdOf,
    roofCardData,
    sameSelection,
    startAspect,
} from './roof';
import { packOffer, resultText, summarizeResult } from './result-summary';
import { matchReply } from './text-match';
import type {
    BuildingType,
    ChatContext,
    ConsumptionKind,
    ChatEffect,
    ChatEntry,
    ChatEvent,
    ChatSnapshot,
    ChatSurface,
    ChatWidget,
    MapSelection,
    PendingKind,
    Transition,
} from './types';

const MIN_QUERY_LENGTH = 3;

const MAX_CANDIDATES = 5;

const MAP_WAITING_PHASES: readonly ChatPhase[] = ['roof_pick_map', 'roof_draw'];

const ADDRESS_PHASES: readonly ChatPhase[] = ['address', 'address_pick'];

const ROOF_TYPES: Record<string, RoofType> = {
    'type:flat': 'flat',
    'type:mono': 'mono',
    'type:gable': 'gable',
};

const CONSUMPTION_KINDS: Record<string, ConsumptionKind> = {
    'kind:bill_monthly_eur': 'bill_monthly_eur',
    'kind:kwh_year': 'kwh_year',
    'kind:kwh_monthly': 'kwh_monthly',
};

/** Replies that leave the page; they stay active for the way back. */
const VISIT_REPLIES: readonly string[] = [
    'continue_map',
    'open_result',
    'open_pack',
];

const BUILDING_TYPES: Record<string, BuildingType> = {
    'building:house': 'house',
    'building:apartment_building': 'apartment_building',
    'building:other': 'other',
};

function emptyContext(surface: ChatSurface): ChatContext {
    return {
        v: 1,
        surface,
        seq: 0,
        pending: null,
        query: null,
        candidates: [],
        place: null,
        roof: null,
        confirmed: false,
        roofType: null,
        aspectDeg: null,
        buildingType: null,
        phases: null,
        connectionKw: null,
        meterNumber: null,
        consumptionKind: null,
        consumptionValue: null,
        consumptionValues: null,
        hasDiscount: null,
        billBlock: null,
        assessmentId: null,
    };
}

export function initialSnapshot(surface: ChatSurface): ChatSnapshot {
    return { phase: 'address', context: emptyContext(surface), entries: [] };
}

/** The first question without an answer. */
export function nextPhase(context: ChatContext): ChatPhase {
    if (context.roof === null) {
        return 'roof_pick_map';
    }

    if (!context.confirmed) {
        return 'roof_confirm';
    }

    if (context.roofType === null) {
        return 'roof_type';
    }

    if (context.roofType !== 'flat' && context.aspectDeg === null) {
        return 'roof_aspect';
    }

    if (context.buildingType === null) {
        return 'building_type';
    }

    if (context.phases === null) {
        return 'phases';
    }

    if (context.connectionKw === null) {
        return 'connection_kw';
    }

    if (context.meterNumber === null) {
        return 'meter_number';
    }

    if (context.consumptionKind === null) {
        return 'consumption_kind';
    }

    const consumptionMissing =
        context.consumptionKind === 'kwh_monthly'
            ? context.consumptionValues === null
            : context.consumptionValue === null;

    if (consumptionMissing) {
        return 'consumption_value';
    }

    if (context.hasDiscount === null) {
        return 'discount';
    }

    return 'assessing';
}

/** The replies of the last message, while it is the bot's and unanswered. */
export function activeReplies(snapshot: ChatSnapshot): ChatReply[] {
    if (snapshot.context.surface === 'hero' && stepOf(snapshot.phase) > 1) {
        return [REPLY.continue_map];
    }

    const last = snapshot.entries.at(-1);

    if (
        last === undefined ||
        last.role !== 'bot' ||
        last.chosen !== null ||
        snapshot.context.pending !== null
    ) {
        return [];
    }

    return last.replies;
}

/** One step of the conversation, built up on copies of the snapshot. */
class Turn {
    phase: ChatPhase;

    context: ChatContext;

    entries: ChatEntry[];

    effects: ChatEffect[] = [];

    constructor(snapshot: ChatSnapshot) {
        this.phase = snapshot.phase;
        this.context = { ...snapshot.context };
        this.entries = [...snapshot.entries];
    }

    nextId(): number {
        this.context.seq += 1;

        return this.context.seq;
    }

    say(
        text: string,
        replies: ChatReply[] = [],
        widget: ChatWidget | null = null,
    ): void {
        this.entries.push({
            id: `m${this.nextId()}`,
            role: 'bot',
            text,
            widget,
            replies,
            chosen: null,
        });
    }

    userSays(text: string): void {
        this.entries.push({
            id: `m${this.nextId()}`,
            role: 'user',
            text,
            widget: null,
            replies: [],
            chosen: null,
        });
    }

    /** Marks the reply on the message it belongs to. */
    choose(value: string): void {
        const index = this.entries.length - 1;
        const last = this.entries[index];

        if (last !== undefined && last.role === 'bot') {
            this.entries[index] = { ...last, chosen: value };
        }
    }

    wait(kind: PendingKind): number {
        const id = this.nextId();

        this.context.pending = { kind, id };

        return id;
    }

    emit(effect: ChatEffect): void {
        this.effects.push(effect);
    }

    done(): Transition {
        return {
            snapshot: {
                phase: this.phase,
                context: this.context,
                entries: this.entries,
            },
            effects: this.effects,
        };
    }
}

function unchanged(snapshot: ChatSnapshot): Transition {
    return { snapshot, effects: [] };
}

function greet(turn: Turn): void {
    turn.say(CHAT_COPY.greeting, [REPLY.show_map, REPLY.how]);
    turn.phase = 'address';
}

/** Asks the question of `phase` (or starts what it waits for). */
function ask(turn: Turn, phase: ChatPhase, afterYes = false): void {
    const { context } = turn;
    const previous = turn.phase;

    turn.phase = phase;

    switch (phase) {
        case 'roof_pick_map':
            turn.say(CHAT_COPY.roof.pickMap, [REPLY.roof_draw]);

            return;
        case 'roof_type': {
            const hint =
                context.roof === null
                    ? null
                    : candidateOf(context.roof.selection).roofTypeHint;

            turn.say(CHAT_COPY.roofType.ask(afterYes, hint), [
                REPLY['type:flat'],
                REPLY['type:mono'],
                REPLY['type:gable'],
            ]);

            return;
        }
        case 'roof_aspect': {
            const deg =
                context.aspectDeg ??
                (context.roof === null
                    ? 0
                    : startAspect(candidateOf(context.roof.selection)));

            turn.say(CHAT_COPY.roofAspect.ask(aspectLabel(deg), deg), [
                REPLY.aspect_ok,
            ]);

            return;
        }
        case 'building_type':
            turn.say(CHAT_COPY.buildingType, [
                REPLY['building:house'],
                REPLY['building:apartment_building'],
                REPLY['building:other'],
            ]);

            return;
        case 'phases':
            turn.say(CHAT_COPY.phases, [REPLY['phases:1'], REPLY['phases:3']]);

            return;
        case 'connection_kw':
            turn.say(CHAT_COPY.connection.ask);

            return;
        case 'meter_number':
            turn.say(CHAT_COPY.meter.ask, [REPLY.meter_skip]);

            return;
        case 'consumption_kind':
            askConsumptionKind(turn, previous);

            return;
        case 'consumption_value':
            turn.say(
                CHAT_COPY.consumptionValue.ask[
                    context.consumptionKind ?? 'kwh_year'
                ],
            );

            return;
        case 'discount':
            turn.say(CHAT_COPY.discount, [
                REPLY['discount:no'],
                REPLY['discount:yes'],
            ]);

            return;
        case 'assessing':
            turn.say(CHAT_COPY.assessing);
            turn.emit({ type: 'assess', id: turn.wait('assess') });

            return;
        default:
            return;
    }
}

/**
 * Loads the tariffs once; the bill in € is offered only when they are known.
 * While they load the conversation stays on the question before.
 */
function askConsumptionKind(turn: Turn, previous: ChatPhase): void {
    const { context } = turn;

    // `undefined` too: a conversation stored before the bill reason existed.
    if (context.billBlock === null || context.billBlock === undefined) {
        turn.phase = previous;
        turn.emit({
            type: 'load_parameters',
            id: turn.wait('parameters'),
            connectionKw: context.connectionKw ?? 0,
        });

        return;
    }

    const block = context.billBlock === 'none' ? null : context.billBlock;

    turn.say(CHAT_COPY.consumptionKind.ask(block), [
        ...(block === null ? [REPLY['kind:bill_monthly_eur']] : []),
        REPLY['kind:kwh_year'],
        REPLY['kind:kwh_monthly'],
    ]);
}

function showResult(turn: Turn, result: AssessResponse): void {
    turn.context.assessmentId = result.id;
    turn.say(resultText(result), [], {
        kind: 'result',
        data: summarizeResult(result),
    });

    const offer = packOffer(result);

    if (offer.kind === 'offer') {
        turn.say(CHAT_COPY.pack.offer, [
            REPLY.open_pack,
            REPLY.open_result,
            REPLY.restart,
        ]);
    } else {
        turn.say(CHAT_COPY.pack.refused(offer.ruleId, offer.explanation), [
            REPLY.open_result,
            REPLY.restart,
        ]);
    }

    turn.phase = 'pack';
}

function restart(turn: Turn): void {
    const fresh = initialSnapshot(turn.context.surface);

    turn.context = fresh.context;
    turn.entries = [];
    greet(turn);
}

function advance(turn: Turn, afterYes = false): void {
    ask(turn, nextPhase(turn.context), afterYes);
}

function choosePlace(turn: Turn, place: PlaceCandidate): void {
    turn.context.place = place;
    turn.phase = 'roof_confirm';

    const id = turn.wait('building');

    turn.emit({ type: 'fly_to', lng: place.lng, lat: place.lat });
    turn.emit({ type: 'fetch_building', id, lat: place.lat, lng: place.lng });

    if (turn.context.surface === 'hero') {
        turn.emit({ type: 'visit', to: 'map' });
    }
}

function sendToMap(turn: Turn): void {
    turn.context.pending = null;
    ask(turn, 'roof_pick_map');

    if (turn.context.surface === 'hero') {
        turn.emit({ type: 'visit', to: 'map' });
    }

    turn.emit({ type: 'set_open', open: false, phoneOnly: true });
}

/** A roof picked or drawn on the map (M10 decides before this is called). */
function takeMapSelection(turn: Turn, selection: MapSelection): void {
    const { context } = turn;
    const wasWaiting = MAP_WAITING_PHASES.includes(turn.phase);
    const wasConfirmed = context.confirmed;
    const hadType = context.roofType !== null;

    context.pending = null;
    context.roof = { selection, origin: 'map' };
    context.confirmed = true;
    context.aspectDeg = null;

    if (wasConfirmed) {
        context.roofType = null;
        context.buildingType = null;
        context.assessmentId = null;

        if (hadType) {
            turn.emit({ type: 'set_draft', roofType: null });
        }
    }

    const text = wasConfirmed
        ? CHAT_COPY.roof.changed
        : selection.kind === 'drawn'
          ? CHAT_COPY.roof.fromMapDrawn
          : CHAT_COPY.roof.fromMapBuilding;

    turn.say(text, [], { kind: 'roof', data: roofCardData(selection) });

    if (wasWaiting) {
        turn.emit({ type: 'set_open', open: true, phoneOnly: true });
    }

    advance(turn);
}

function answer(turn: Turn, value: string): void {
    const { context } = turn;

    if (value.startsWith('candidate:')) {
        const place = context.candidates[Number(value.slice(10))];

        if (place !== undefined) {
            choosePlace(turn, place);
        }

        return;
    }

    if (value in ROOF_TYPES) {
        context.roofType = ROOF_TYPES[value];
        turn.emit({ type: 'set_draft', roofType: context.roofType });
        advance(turn);

        return;
    }

    if (value in BUILDING_TYPES) {
        context.buildingType = BUILDING_TYPES[value];
        advance(turn);

        return;
    }

    if (value in CONSUMPTION_KINDS) {
        context.consumptionKind = CONSUMPTION_KINDS[value];
        context.consumptionValue = null;
        context.consumptionValues = null;
        advance(turn);

        return;
    }

    switch (value) {
        case 'show_map':
        case 'roof_other':
            sendToMap(turn);

            return;
        case 'how':
            turn.say(CHAT_COPY.how, [REPLY.show_map]);
            turn.phase = 'address';

            return;
        case 'roof_yes':
            context.confirmed = true;
            advance(turn, true);

            return;
        case 'roof_draw':
            turn.context.pending = null;
            turn.say(CHAT_COPY.roof.draw);
            turn.phase = 'roof_draw';
            turn.emit({ type: 'start_drawing' });
            turn.emit({ type: 'set_open', open: false, phoneOnly: true });

            return;
        case 'aspect_ok':
            if (context.aspectDeg === null && context.roof !== null) {
                context.aspectDeg = startAspect(
                    candidateOf(context.roof.selection),
                );
                turn.emit({ type: 'set_aspect', deg: context.aspectDeg });
            }

            advance(turn);

            return;
        case 'continue_map':
            turn.emit({ type: 'visit', to: 'map' });

            return;
        case 'phases:1':
        case 'phases:3':
            context.phases = value === 'phases:1' ? 1 : 3;
            advance(turn);

            return;
        case 'meter_skip':
            context.meterNumber = '';
            advance(turn);

            return;
        case 'discount:no':
        case 'discount:yes':
            context.hasDiscount = value === 'discount:yes';
            advance(turn);

            return;
        case 'retry':
            advance(turn);

            return;
        case 'edit_consumption':
            context.consumptionKind = null;
            context.consumptionValue = null;
            context.consumptionValues = null;
            advance(turn);

            return;
        case 'other_roof':
            sendToMap(turn);

            return;
        case 'open_result':
            turn.emit({ type: 'visit', to: 'result' });

            return;
        case 'open_pack':
            turn.emit({ type: 'visit', to: 'pack' });

            return;
        case 'restart':
            restart(turn);

            return;
        default:
            return;
    }
}

function onReply(snapshot: ChatSnapshot, value: string): Transition {
    if (!activeReplies(snapshot).some((reply) => reply.value === value)) {
        return unchanged(snapshot);
    }

    const turn = new Turn(snapshot);

    if (!VISIT_REPLIES.includes(value)) {
        turn.choose(value);
    }

    answer(turn, value);

    return turn.done();
}

function onAddressText(snapshot: ChatSnapshot, text: string): Transition {
    const reply = matchReply(text, activeReplies(snapshot), 'exact');
    const turn = new Turn(snapshot);

    if (reply !== null) {
        turn.choose(reply.value);
        turn.userSays(text);
        answer(turn, reply.value);

        return turn.done();
    }

    if (text.length < MIN_QUERY_LENGTH) {
        turn.say(CHAT_COPY.address.short);

        return turn.done();
    }

    turn.userSays(text);
    turn.context.query = text;
    turn.emit({ type: 'geocode', id: turn.wait('geocode'), query: text });

    return turn.done();
}

function onText(snapshot: ChatSnapshot, raw: string): Transition {
    const text = raw.trim();

    if (text === '') {
        return unchanged(snapshot);
    }

    if (ADDRESS_PHASES.includes(snapshot.phase)) {
        return onAddressText(snapshot, text);
    }

    if (snapshot.context.pending !== null) {
        return unchanged(snapshot);
    }

    const replies = activeReplies(snapshot);
    const reply = matchReply(text, replies, 'loose');
    const turn = new Turn(snapshot);

    if (reply !== null) {
        if (!VISIT_REPLIES.includes(reply.value)) {
            turn.choose(reply.value);
        }

        turn.userSays(text);
        answer(turn, reply.value);

        return turn.done();
    }

    turn.userSays(text);

    if (!readTypedAnswer(turn, text)) {
        turn.say(CHAT_COPY.notUnderstood, replies);
    }

    return turn.done();
}

/** A number or a meter number typed for the question; false when none is asked. */
function readTypedAnswer(turn: Turn, text: string): boolean {
    const { context } = turn;

    switch (turn.phase) {
        case 'connection_kw': {
            const kw = parsePositive(text);

            if (kw === null) {
                turn.say(CHAT_COPY.connection.invalid);
            } else {
                context.connectionKw = kw;
                advance(turn);
            }

            return true;
        }
        case 'meter_number': {
            const meter = parseMeterNumber(text);

            if (meter === null) {
                turn.say(CHAT_COPY.meter.invalid, [REPLY.meter_skip]);
            } else {
                context.meterNumber = meter;
                advance(turn);
            }

            return true;
        }
        case 'consumption_value': {
            const kind = context.consumptionKind ?? 'kwh_year';

            if (kind === 'kwh_monthly') {
                context.consumptionValues = parseMonths(text);
            } else {
                context.consumptionValue = parsePositive(text);
            }

            const read =
                kind === 'kwh_monthly'
                    ? context.consumptionValues !== null
                    : context.consumptionValue !== null;

            if (read) {
                advance(turn);
            } else {
                turn.say(CHAT_COPY.consumptionValue.invalid[kind]);
            }

            return true;
        }
        default:
            return false;
    }
}

function onOpen(
    snapshot: ChatSnapshot,
    event: Extract<ChatEvent, { type: 'open' }>,
): Transition {
    const turn = new Turn(snapshot);

    turn.context.surface = event.surface;

    if (turn.entries.length === 0) {
        greet(turn);
    }

    const { roof, pending } = turn.context;

    if (
        event.surface !== 'sidebar' ||
        roof === null ||
        pending !== null ||
        event.mapSelection === undefined
    ) {
        return turn.done();
    }

    if (event.mapSelection === null) {
        turn.emit({
            type: 'restore_map',
            selection: roof.selection,
            aspectDeg: turn.context.aspectDeg,
        });

        return turn.done();
    }

    if (!sameSelection(event.mapSelection, roof.selection)) {
        takeMapSelection(turn, event.mapSelection);
    }

    return turn.done();
}

function isAnswerTo(snapshot: ChatSnapshot, id: number): boolean {
    return snapshot.context.pending?.id === id;
}

function onGeocoded(
    snapshot: ChatSnapshot,
    candidates: PlaceCandidate[],
): Transition {
    const turn = new Turn(snapshot);

    turn.context.pending = null;

    if (candidates.length === 0) {
        turn.say(CHAT_COPY.address.none(turn.context.query ?? ''), [
            REPLY.show_map,
        ]);
        turn.phase = 'address';

        return turn.done();
    }

    if (candidates.length === 1) {
        choosePlace(turn, candidates[0]);

        return turn.done();
    }

    const shown = candidates.slice(0, MAX_CANDIDATES);

    turn.context.candidates = shown;
    turn.say(CHAT_COPY.address.several, [
        ...shown.map((place, index) => ({
            value: `candidate:${index}`,
            label: place.label,
        })),
        CHAT_COPY.address.noneOfThem,
    ]);
    turn.phase = 'address_pick';

    return turn.done();
}

function onMapSelected(
    snapshot: ChatSnapshot,
    selection: MapSelection,
    panelOpen: boolean,
): Transition {
    if (sameSelection(selection, snapshot.context.roof?.selection ?? null)) {
        return unchanged(snapshot);
    }

    if (!panelOpen && !MAP_WAITING_PHASES.includes(snapshot.phase)) {
        return unchanged(snapshot);
    }

    const turn = new Turn(snapshot);

    takeMapSelection(turn, selection);

    return turn.done();
}

/** Starts the pending request again with a new id (its promise was lost). */
function onResume(snapshot: ChatSnapshot): Transition {
    const { pending, query, place, connectionKw } = snapshot.context;

    if (pending === null) {
        return unchanged(snapshot);
    }

    const turn = new Turn(snapshot);
    const id = turn.wait(pending.kind);

    switch (pending.kind) {
        case 'geocode':
            turn.emit({ type: 'geocode', id, query: query ?? '' });
            break;
        case 'building':
            if (place === null) {
                turn.context.pending = null;

                return turn.done();
            }

            turn.emit({
                type: 'fetch_building',
                id,
                lat: place.lat,
                lng: place.lng,
            });
            break;
        case 'parameters':
            turn.emit({
                type: 'load_parameters',
                id,
                connectionKw: connectionKw ?? 0,
            });
            break;
        case 'assess':
            turn.emit({ type: 'assess', id });
            break;
    }

    return turn.done();
}

export function reduce(snapshot: ChatSnapshot, event: ChatEvent): Transition {
    switch (event.type) {
        case 'open':
            return onOpen(snapshot, event);
        case 'reset': {
            const turn = new Turn(snapshot);

            restart(turn);

            return turn.done();
        }
        case 'resume':
            return onResume(snapshot);
        case 'parameters': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);

            turn.context.pending = null;
            turn.context.billBlock = event.billBlock ?? 'none';
            advance(turn);

            return turn.done();
        }
        case 'assessed': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);

            turn.context.pending = null;
            showResult(turn, event.result);

            return turn.done();
        }
        case 'assess_failed': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);

            turn.context.pending = null;

            if (event.kind === 'invalid') {
                turn.say(event.message, [
                    REPLY.edit_consumption,
                    REPLY.other_roof,
                ]);
            } else {
                turn.say(CHAT_COPY.failure[event.kind], [REPLY.retry]);
            }

            turn.phase = 'assess_failed';

            return turn.done();
        }
        case 'reply':
            return onReply(snapshot, event.value);
        case 'text':
            return onText(snapshot, event.text);
        case 'geocoded':
            return isAnswerTo(snapshot, event.id)
                ? onGeocoded(snapshot, event.candidates)
                : unchanged(snapshot);
        case 'geocode_failed': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);

            turn.context.pending = null;
            turn.say(
                event.status === 429
                    ? CHAT_COPY.address.throttled
                    : CHAT_COPY.address.failed,
                [REPLY.show_map],
            );
            turn.phase = 'address';

            return turn.done();
        }
        case 'building_found': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);
            const selection: MapSelection = {
                kind: 'building',
                building: event.building,
            };

            turn.context.pending = null;
            turn.context.roof = { selection, origin: 'chat' };
            turn.context.confirmed = false;
            turn.context.aspectDeg = null;
            turn.say(
                CHAT_COPY.roof.found(event.building.parcel?.parcel_no ?? null),
                [REPLY.roof_yes, REPLY.roof_other, REPLY.roof_draw],
                { kind: 'roof', data: roofCardData(selection) },
            );
            turn.phase = 'roof_confirm';
            turn.emit({
                type: 'select_roof',
                building: event.building,
                highlightId: highlightIdOf(event.building),
            });

            return turn.done();
        }
        case 'building_missing':
        case 'building_failed': {
            if (!isAnswerTo(snapshot, event.id)) {
                return unchanged(snapshot);
            }

            const turn = new Turn(snapshot);
            const status =
                event.type === 'building_failed' ? event.status : 404;

            turn.context.pending = null;
            turn.say(
                status === 404
                    ? CHAT_COPY.roof.missing
                    : status === 429
                      ? CHAT_COPY.roof.throttled
                      : CHAT_COPY.roof.failed,
                [REPLY.roof_draw],
            );
            turn.phase = 'roof_pick_map';

            return turn.done();
        }
        case 'map_selected':
            return onMapSelected(snapshot, event.selection, event.panelOpen);
        case 'aspect_changed': {
            if (
                !sameSelection(
                    event.selection,
                    snapshot.context.roof?.selection ?? null,
                )
            ) {
                return unchanged(snapshot);
            }

            return {
                snapshot: {
                    ...snapshot,
                    context: { ...snapshot.context, aspectDeg: event.deg },
                },
                effects: [],
            };
        }
        default:
            return unchanged(snapshot);
    }
}

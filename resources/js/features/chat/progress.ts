import { CHAT_COPY, STEP_LABELS } from './copy';

export type ChatPhase =
    | 'address'
    | 'address_pick'
    | 'roof_confirm'
    | 'roof_pick_map'
    | 'roof_draw'
    | 'roof_type'
    | 'roof_aspect'
    | 'building_type'
    | 'phases'
    | 'connection_kw'
    | 'meter_number'
    | 'consumption_kind'
    | 'consumption_value'
    | 'discount'
    | 'assessing'
    | 'assess_failed'
    | 'pack';

export type ChatStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEPS: Record<ChatPhase, ChatStep> = {
    address: 1,
    address_pick: 1,
    roof_confirm: 2,
    roof_pick_map: 2,
    roof_draw: 2,
    roof_type: 2,
    roof_aspect: 2,
    building_type: 2,
    phases: 3,
    connection_kw: 3,
    meter_number: 3,
    consumption_kind: 4,
    consumption_value: 4,
    discount: 4,
    assessing: 5,
    assess_failed: 5,
    pack: 6,
};

export function isChatPhase(value: string): value is ChatPhase {
    return Object.hasOwn(STEPS, value);
}

/** The step of the six the design shows („korak 2 od 6 · krov"). */
export function stepOf(phase: ChatPhase): ChatStep {
    return STEPS[phase];
}

export function headerSubtitle(
    variant: 'hero' | 'sidebar',
    phase: ChatPhase,
): string {
    const step = stepOf(phase);

    return CHAT_COPY.header.subtitle(variant, step, STEP_LABELS[step - 1]);
}

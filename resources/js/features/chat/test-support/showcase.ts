import assessFixture from '@/fixtures/assess.json';
import assessRequestFixture from '@/fixtures/assess.request.json';
import type { AssessRequest, AssessResponse } from '@/types/contracts';

/** A copy of the showcase helpers for the chat (not `features/assess/test-support`). */
export type DeepPartial<T> = T extends (infer U)[]
    ? U[]
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

type RuleRow = AssessResponse['recommendation']['rules'][number];

export const SHOWCASE_REQUEST = assessRequestFixture as AssessRequest;

const FIRED = [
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
];

export const SHOWCASE_RULES: RuleRow[] = FIRED.map((fired, index) => ({
    id: `R${index + 1}`,
    title: `Pravilo R${index + 1}`,
    fired,
    explanation: `Objašnjenje R${index + 1}`,
    basis: `Osnova R${index + 1}`,
}));

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function merge(base: unknown, patch: unknown): unknown {
    if (!isPlainObject(base) || !isPlainObject(patch)) {
        return patch === undefined ? base : structuredClone(patch);
    }

    const merged: Record<string, unknown> = { ...base };

    for (const [key, value] of Object.entries(patch)) {
        merged[key] = merge(base[key], value);
    }

    return merged;
}

/** `assess.json` with the 12 showcase rules and the showcase request. */
export function showcaseAssessment(
    overrides: DeepPartial<AssessResponse> = {},
): AssessResponse {
    const base = structuredClone(assessFixture) as unknown as AssessResponse;

    base.recommendation.rules = structuredClone(SHOWCASE_RULES);
    base.inputs = structuredClone(SHOWCASE_REQUEST);

    return merge(base, overrides) as AssessResponse;
}

import {
    buildStatTiles,
    packAction,
    ruleStatus,
    rulesForDisplay,
} from '@/features/assess';
import { formatDate, formatNumber } from '@/lib/format';
import type { AssessResponse } from '@/types/contracts';
import { CHAT_COPY } from './copy';
import type { ResultCardData } from './types';

type RuleRow = AssessResponse['recommendation']['rules'][number];

export type PackOffer =
    | { kind: 'offer' }
    | { kind: 'refused'; ruleId: string | null; explanation: string | null };

/** `3,9` for 3.9 kWp, `4` for 4 kWp. */
export function formatKwp(kwp: number): string {
    return formatNumber(kwp, Number.isInteger(kwp) ? 0 : 1);
}

/** The card of the result: the same tiles as Procjena and the rules that fired. */
export function summarizeResult(result: AssessResponse): ResultCardData {
    return {
        kwp: result.production.kwp,
        tiles: buildStatTiles(result),
        rules: rulesForDisplay(result.recommendation.rules, false)
            .filter((rule) => ruleStatus(rule) === 'fired')
            .map(({ id, title, explanation }) => ({ id, title, explanation })),
        warnings: result.recommendation.warnings,
        sources: result.sources,
    };
}

export function resultText(result: AssessResponse): string {
    return CHAT_COPY.result.text(
        formatKwp(result.production.kwp.value),
        result.stale ? formatDate(result.fetched_at) : null,
    );
}

function findRule(
    rules: RuleRow[],
    id: string,
    fired: boolean,
): RuleRow | undefined {
    return rules.find((rule) => rule.id === id && rule.fired === fired);
}

/**
 * The documents when `assess-ui` offers them; otherwise the rule that says
 * why: R9 or R10 that does not hold, or R12 that does.
 */
export function packOffer(result: AssessResponse): PackOffer {
    if (packAction(result) === 'offer') {
        return { kind: 'offer' };
    }

    const { rules } = result.recommendation;
    const reason =
        findRule(rules, 'R9', false) ??
        findRule(rules, 'R10', false) ??
        findRule(rules, 'R12', true);

    return {
        kind: 'refused',
        ruleId: reason?.id ?? null,
        explanation: reason?.explanation ?? null,
    };
}

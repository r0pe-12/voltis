import { indexParameters, tariffsPending } from '@/features/assess';
import type { ParametersResponse } from '@/types/contracts';

/**
 * Whether the server cannot turn a monthly bill into kWh yet for this
 * connection power: the same rule `assess-ui` uses (decision N22).
 */
export function tariffsPendingFor(
    response: ParametersResponse,
    connectionKw: number,
): boolean {
    return tariffsPending(indexParameters(response), connectionKw);
}

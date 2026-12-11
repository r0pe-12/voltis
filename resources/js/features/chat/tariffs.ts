import { billBlock, indexParameters } from '@/features/assess';
import type { BillBlock } from '@/features/assess';
import type { ParametersResponse } from '@/types/contracts';

/**
 * What stops the server from turning a monthly bill into kWh for this
 * connection power, or null: the same rule `assess-ui` uses (decision N22).
 */
export function billBlockFor(
    response: ParametersResponse,
    connectionKw: number,
): BillBlock | null {
    return billBlock(indexParameters(response), connectionKw);
}

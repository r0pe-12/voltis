/**
 * The source dictionary of Detalji krova: what the API said about the roof
 * and the parameters, and the one source the browser describes itself.
 */

import type { SourceInfo } from '@/types/contracts';
import { copy } from '../copy';
import type { ParameterIndex } from './parameters';
import type { RoofTarget } from './roof-target';

/** A side the user turned or confirmed on the map; text of the map flow. */
export const USER_SOURCE: SourceInfo = {
    label: copy.sources.user,
    url: null,
    date: null,
    needs_source: false,
};

/**
 * The sources of the roof numbers: the user source, the parameter sources
 * and the building sources of `/api/buildings/at`. A source of an API
 * response replaces the browser's own text; nothing else is added.
 */
export function roofSources(
    target: RoofTarget,
    index: ParameterIndex,
): Record<string, SourceInfo> {
    return { user: USER_SOURCE, ...index.sources, ...target.sources };
}

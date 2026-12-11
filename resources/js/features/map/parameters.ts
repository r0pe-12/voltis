import type { ParametersResponse, SourceInfo } from '@/types/contracts';

export type ParamValue = { value: number | null; needsSource: boolean };

function items(response: ParametersResponse): ParametersResponse['parameters'] {
    return Array.isArray(response.parameters) ? response.parameters : [];
}

export function findParameter(
    response: ParametersResponse,
    key: string,
): ParamValue | null {
    const parameter = items(response).find((item) => item.key === key);

    if (parameter === undefined) {
        return null;
    }

    return {
        // A value that is not a number is shown as "—", never as "NaN".
        value: Number.isFinite(parameter.value) ? parameter.value : null,
        needsSource: parameter.source.needs_source,
    };
}

/** `{ 'param:<key>': source }`, the keys `SourceBadge` looks parameters up by. */
export function parameterSources(
    response: ParametersResponse,
): Record<string, SourceInfo> {
    return Object.fromEntries(
        items(response).map((item) => [`param:${item.key}`, item.source]),
    );
}

import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { parameters } from '@/routes/api';
import type { ParametersResponse, SourceInfo } from '@/types/contracts';
import { parameterSources } from './parameters';

export type RoofParameters = {
    status: 'loading' | 'ready' | 'error';
    /** `param:<key>` sources for the badges; the map uses no values. */
    sources: Record<string, SourceInfo>;
};

const LOADING: RoofParameters = { status: 'loading', sources: {} };

// One request per page load, shared by every panel that asks.
let loaded: RoofParameters | null = null;
let request: Promise<RoofParameters> | null = null;

function load(): Promise<RoofParameters> {
    request ??= apiGet<ParametersResponse>(parameters.url()).then(
        (response): RoofParameters => {
            loaded = { status: 'ready', sources: parameterSources(response) };

            return loaded;
        },
        (): RoofParameters => {
            // A later visit to the map asks again.
            request = null;

            return { status: 'error', sources: {} };
        },
    );

    return request;
}

/** The sources of the parameters the roof panel names (FR-14). */
export function useRoofParameters(): RoofParameters {
    const [state, setState] = useState<RoofParameters>(() => loaded ?? LOADING);

    useEffect(() => {
        if (loaded !== null) {
            return;
        }

        let live = true;

        void load().then((result) => {
            if (live) {
                setState(result);
            }
        });

        return () => {
            live = false;
        };
    }, []);

    return state;
}

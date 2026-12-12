import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiGet } from '@/lib/api';
import { parameters } from '@/routes/api';
import { pack as packRoute } from '@/routes/api/assessments';
import type { PackResponse, ParametersResponse } from '@/types/contracts';

export type PackDataStatus = 'loading' | 'ready' | 'not_found' | 'failed';

type PackDataState = {
    status: PackDataStatus;
    pack: PackResponse | null;
    simplifiedMaxKw: number | null;
};

const LOADING: PackDataState = {
    status: 'loading',
    pack: null,
    simplifiedMaxKw: null,
};

/** `simplified_max_kw` from the parameters; the page works on without it. */
async function loadSimplifiedMaxKw(): Promise<number | null> {
    try {
        const response = await apiGet<ParametersResponse>(parameters.url());
        const value = response.parameters.find(
            (parameter) => parameter.key === 'simplified_max_kw',
        )?.value;

        return typeof value === 'number' ? value : null;
    } catch {
        return null;
    }
}

/** The technical fields of the pack and the limit of the simplified procedure. */
export function usePackData(assessmentId: string): PackDataState & {
    retry: () => void;
    refresh: () => Promise<void>;
} {
    const [state, setState] = useState<PackDataState>(LOADING);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;

        Promise.all([
            apiGet<PackResponse>(packRoute.url(assessmentId)),
            loadSimplifiedMaxKw(),
        ])
            .then(([pack, simplifiedMaxKw]) => {
                if (active) {
                    setState({ status: 'ready', pack, simplifiedMaxKw });
                }
            })
            .catch((error: unknown) => {
                if (active) {
                    setState({
                        status:
                            error instanceof ApiError && error.status === 404
                                ? 'not_found'
                                : 'failed',
                        pack: null,
                        simplifiedMaxKw: null,
                    });
                }
            });

        return () => {
            active = false;
        };
    }, [assessmentId, attempt]);

    const retry = useCallback(() => {
        setState(LOADING);
        setAttempt((value) => value + 1);
    }, []);

    /** Silent re-fetch: current data stays visible until the new pack arrives. */
    const refresh = useCallback(async () => {
        try {
            const pack = await apiGet<PackResponse>(
                packRoute.url(assessmentId),
            );

            setState((current) => ({ ...current, status: 'ready', pack }));
        } catch {
            // Silent refresh keeps the current pack on screen on failure.
        }
    }, [assessmentId]);

    return { ...state, retry, refresh };
}

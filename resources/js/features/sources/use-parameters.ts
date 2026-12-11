import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { parameters } from '@/routes/api';
import type { ParametersResponse } from '@/types/contracts';
import { buildParameterRows } from './parameter-rows';
import type { ParameterRow } from './parameter-rows';

export type ParametersStatus = 'loading' | 'ready' | 'error';

export type UseParametersResult = {
    status: ParametersStatus;
    rows: ParameterRow[];
    reload: () => void;
};

type ParametersState = Pick<UseParametersResult, 'status' | 'rows'>;

const LOADING: ParametersState = { status: 'loading', rows: [] };

/**
 * The current parameters from `GET /api/parameters`, grouped into display
 * rows; read on mount and again on `reload`. Any failure (an HTTP error, no
 * network, a response without a parameter list) is `error`: the page never
 * shows a value it did not get from the server.
 */
export function useParameters(): UseParametersResult {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<ParametersState>(LOADING);

    useEffect(() => {
        let isCurrent = true;

        apiGet<ParametersResponse>(parameters.url())
            .then((response) => {
                const rows = buildParameterRows(response.parameters);

                if (isCurrent) {
                    setState({ status: 'ready', rows });
                }
            })
            .catch(() => {
                if (isCurrent) {
                    setState({ status: 'error', rows: [] });
                }
            });

        return () => {
            isCurrent = false;
        };
    }, [attempt]);

    const reload = useCallback(() => {
        setState(LOADING);
        setAttempt((current) => current + 1);
    }, []);

    return { ...state, reload };
}

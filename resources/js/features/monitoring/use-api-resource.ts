import { router } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { login } from '@/routes';
import type { ResourceState } from './types';

/**
 * Loads one API resource and loads it again when `deps` change, on
 * `reload()` and, with `refreshMs`, on an interval while the browser tab
 * is visible. A failed reload keeps the data it had; an expired session
 * (401) goes to the login page. Only the latest request may set the state.
 */
export function useApiResource<T>(
    load: () => Promise<T>,
    deps: unknown[],
    options: { refreshMs?: number } = {},
): ResourceState<T> {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [loading, setLoading] = useState(true);
    const loadRef = useRef(load);
    const requestRef = useRef(0);
    loadRef.current = load;

    const run = useCallback(() => {
        const request = ++requestRef.current;
        setLoading(true);

        loadRef.current().then(
            (result) => {
                if (request !== requestRef.current) {
                    return;
                }

                setData(result);
                setError(null);
                setLoading(false);
            },
            (failure: unknown) => {
                if (request !== requestRef.current) {
                    return;
                }

                if (failure instanceof ApiError && failure.status === 401) {
                    router.visit(login.url());
                }

                setError(
                    failure instanceof Error
                        ? failure
                        : new Error(String(failure)),
                );
                setLoading(false);
            },
        );
    }, []);

    useEffect(() => {
        run();
        // `deps` are the caller's reload keys.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    const refreshMs = options.refreshMs;

    useEffect(() => {
        if (refreshMs === undefined) {
            return;
        }

        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                run();
            }
        }, refreshMs);

        return () => clearInterval(timer);
    }, [refreshMs, run]);

    return { data, error, loading, reload: run };
}

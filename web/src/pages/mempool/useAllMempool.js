// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef, useState } from 'react';

import { pageParams, urlPage, useUrlState, writeUrlParams } from '../../shell/urlState.js';
import { loadAllMempool } from './mempoolData.js';

// Holds the page number in the URL; a page turn adds one history entry.
function useMempoolPageNumber(size) {
    const [page, setPage] = useState(() => urlPage(window, size));
    useUrlState(() => setPage(urlPage(window, size)));
    const turnPage = useCallback((next) => {
        setPage(next);
        writeUrlParams(pageParams(next, size), { push: true }, window);
    }, [size]);
    return { page, turnPage };
}

function useMempoolRead(client, coins, attempt) {
    const [state, setState] = useState({ error: null, loading: true, result: null });
    const coinKey = coins.join(',');
    const latest = useRef(0);
    useEffect(() => {
        const request = ++latest.current;
        setState((current) => ({ ...current, error: null, loading: true }));
        loadAllMempool(client, coins).then(
            (result) => {
                if (request === latest.current) setState({ error: null, loading: false, result });
            },
            (error) => {
                if (request === latest.current) {
                    setState((current) => ({ ...current, error, loading: false }));
                }
            },
        );
    }, [attempt, client, coinKey]);
    return state;
}

export function useAllMempool(client, coins, size, attempt) {
    const { page, turnPage } = useMempoolPageNumber(size);
    const { error, loading, result } = useMempoolRead(client, coins, attempt);
    const total = result?.rows.length ?? 0;
    const shown = result ? Math.min(page, Math.max(1, Math.ceil(total / size))) : page;
    return {
        capped: result?.capped ?? [],
        error,
        loading,
        missing: result?.missing ?? [],
        page: shown,
        read: result !== null,
        rows: result?.rows.slice((shown - 1) * size, shown * size) ?? [],
        total,
        turnPage,
    };
}

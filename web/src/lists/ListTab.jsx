// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';

import { apiClient } from '../api/client.js';
import { DataTable } from '../parts/DataTable.jsx';
import { Panel } from '../parts/Panel.jsx';
import { columnsFor } from './columns.js';
import { pagerState } from './listPaging.js';
import {
    listTabRequest,
    listTabRequestKey,
} from './listPrefetch.js';
import { PagingBar } from './PagingBar.jsx';
import { countFromResponse, rowsFromResponse } from './useTabCounts.js';
import styles from './listTab.module.css';

function pageResponse(response, knownCount, mapResponse) {
    const meta = Array.isArray(response) || !response || typeof response !== 'object'
        ? {}
        : Object.fromEntries(Object.entries(response).filter(([key]) => key !== 'data'));
    const mapped = typeof mapResponse === 'function'
        ? mapResponse(response)
        : { rows: rowsFromResponse(response), total: countFromResponse(response) };
    return {
        meta,
        rows: mapped?.rows ?? [],
        total: knownCount ?? mapped?.total,
    };
}

export function ListTab({
    tab = {},
    subject,
    params = {},
    count = null,
    response = null,
    record = null,
    localRows = null,
    columns,
    client = apiClient,
    mapRows = (rows) => rows,
    emptyTitle,
    emptyBody = 'There are no records in this list.',
    id,
    labelledBy,
    legacyBase = '',
    prefetch = null,
}) {
    const endpoint = tab.endpoint;
    const hasLocalRows = Array.isArray(localRows);
    const unpaged = tab.unpaged === true || hasLocalRows;
    const [page, setPage] = useState(1);
    const requestShape = listTabRequest(tab, params, record, page);
    const firstRequest = listTabRequest(tab, params, record, 1);
    const requestKey = JSON.stringify([firstRequest.requestParams, firstRequest.options]);
    const skipRead = count === 0 || hasLocalRows;
    const [result, setResult] = useState(() => (
        !hasLocalRows && response ? pageResponse(response, count, tab.mapResponse) : null
    ));
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(response === null && !skipRead);
    const panelTop = useRef(null);

    useEffect(() => {
        setPage(1);
        setResult(!hasLocalRows && response ? pageResponse(response, count, tab.mapResponse) : null);
        setError(null);
        setLoading(response === null && !skipRead);
    }, [endpoint, hasLocalRows, requestKey, response, skipRead, tab.mapResponse]);

    useEffect(() => {
        if (response || skipRead || !endpoint) return undefined;
        let active = true;
        const prefetched = page === 1
            ? prefetch?.take(listTabRequestKey(requestShape))
            : null;
        setLoading(true);
        let request = prefetched;
        if (!request) {
            try {
                request = Promise.resolve(client.read(
                    endpoint,
                    requestShape.requestParams,
                    requestShape.options,
                ));
            } catch (reason) {
                request = Promise.reject(reason);
            }
        }
        request.then((body) => {
            if (active) {
                setResult(pageResponse(body, count, tab.mapResponse));
                setLoading(false);
            }
        }).catch((reason) => {
            if (active) {
                setError(reason);
                setLoading(false);
            }
        });
        return () => { active = false; };
    }, [client, endpoint, page, prefetch, requestKey, response, skipRead, tab.mapResponse, unpaged]);

    const displayedResult = hasLocalRows
        ? { meta: {}, rows: localRows, total: localRows.length }
        : result;
    const knownTotal = hasLocalRows ? localRows.length : count ?? displayedResult?.total;
    const total = knownTotal ?? 0;
    const rows = mapRows(displayedResult?.rows ?? []);
    const pager = pagerState(total, page);
    const tableColumns = columns ?? tab.columns ?? columnsFor(subject, tab.key) ?? [];
    const label = tab.label ?? 'Records';
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };

    return (
        <Panel id={id} labelledBy={labelledBy} className={styles.listPanel}>
            <span ref={panelTop} className={styles.panelTop} aria-hidden="true" />
            {error ? <p role="alert">This list could not be loaded.</p> : null}
            {loading && !displayedResult ? <p role="status">Loading {label.toLowerCase()}...</p> : null}
            {!loading && !error && knownTotal === 0 ? (
                <EmptyState
                    title={emptyTitle ?? `No ${label.toLowerCase()}`}
                    body={emptyBody}
                />
            ) : null}
            {!error && total > 0 && displayedResult ? (
                <>
                    <PagingBar
                        state={unpaged ? null : pager}
                        total={total}
                        onPage={setPage}
                    />
                    <div
                        className={styles.tableWrapper}
                        aria-busy={loading ? 'true' : undefined}
                    >
                        <DataTable
                            columns={tableColumns}
                            rows={rows}
                            {...(typeof tab.currentRow === 'function' ? {
                                currentRow: (row) => tab.currentRow(row, record) === true,
                            } : {})}
                            context={{
                                coin: requestShape.requestParams.COIN,
                                legacyBase,
                                list: tab.key,
                                meta: displayedResult.meta,
                            }}
                        />
                    </div>
                    <PagingBar
                        state={unpaged ? null : pager}
                        total={total}
                        onPage={selectBottomPage}
                    />
                </>
            ) : null}
        </Panel>
    );
}

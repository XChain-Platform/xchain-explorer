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
import { listQuery, pagerState } from './listPaging.js';
import { PagingBar } from './PagingBar.jsx';
import { countFromResponse, rowsFromResponse } from './useTabCounts.js';
import styles from './listTab.module.css';

function tabParams(tab, params, record) {
    return typeof tab.params === 'function'
        ? tab.params(params, record)
        : { ...params, ...tab.params };
}

function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false;

    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function tabQuery(tab, params, record) {
    const answer = typeof tab.query === 'function'
        ? tab.query(params, record)
        : tab.query;
    return isPlainObject(answer) ? { ...answer } : {};
}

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
}) {
    const endpoint = tab.endpoint;
    const hasLocalRows = Array.isArray(localRows);
    const unpaged = tab.unpaged === true || hasLocalRows;
    const requestParams = tabParams(tab, params, record);
    const requestQuery = tabQuery(tab, params, record);
    const requestKey = JSON.stringify([requestParams, requestQuery]);
    const skipRead = count === 0 || hasLocalRows;
    const [page, setPage] = useState(1);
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
        const options = unpaged
            ? Object.keys(requestQuery).length > 0 ? { query: requestQuery } : undefined
            : { query: { ...requestQuery, ...listQuery(page) } };
        setLoading(true);
        client.read(endpoint, requestParams, options).then((body) => {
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
    }, [client, endpoint, page, requestKey, response, skipRead, tab.mapResponse, unpaged]);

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
                                coin: requestParams.COIN,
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

// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';

import { apiClient } from '../api/client.js';
import { DataTable } from '../parts/DataTable.jsx';
import { Panel } from '../parts/Panel.jsx';
import { columnsFor } from './columns.js';
import { listQuery, pagerState } from './listPaging.js';
import { countFromResponse, rowsFromResponse } from './useTabCounts.js';
import styles from './listTab.module.css';

function tabParams(tab, params) {
    return typeof tab.params === 'function' ? tab.params(params) : { ...params, ...tab.params };
}

function recordText(count) {
    return `${count} ${count === 1 ? 'record' : 'records'}`;
}

function pageResponse(response, knownCount) {
    const meta = Array.isArray(response) || !response || typeof response !== 'object'
        ? {}
        : Object.fromEntries(Object.entries(response).filter(([key]) => key !== 'data'));
    return {
        meta,
        rows: rowsFromResponse(response),
        total: knownCount ?? countFromResponse(response),
    };
}

function Pager({ state, onPage }) {
    if (state.pages <= 1) return null;
    return (
        <nav className={styles.pager} aria-label="List pages">
            <Button
                variant="secondary"
                size="sm"
                icon={null}
                disabled={!state.hasPrev}
                onClick={() => onPage(state.page - 1)}
            >
                Previous
            </Button>
            <span aria-current="page">Page {state.page} of {state.pages}</span>
            <Button
                variant="secondary"
                size="sm"
                icon={null}
                disabled={!state.hasNext}
                onClick={() => onPage(state.page + 1)}
            >
                Next
            </Button>
        </nav>
    );
}

export function ListTab({
    tab = {},
    subject,
    params = {},
    count = null,
    response = null,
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
    const unpaged = tab.unpaged === true;
    const requestParams = tabParams(tab, params);
    const requestKey = JSON.stringify(requestParams);
    const skipRead = count === 0;
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(() => (response ? pageResponse(response, count) : null));
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(response === null && count !== 0);

    useEffect(() => {
        setPage(1);
        setResult(response ? pageResponse(response, count) : null);
        setError(null);
        setLoading(response === null && !skipRead);
    }, [endpoint, requestKey, response, skipRead]);

    useEffect(() => {
        if (response || skipRead || !endpoint) return undefined;
        let active = true;
        const options = unpaged ? undefined : { query: listQuery(page) };
        setLoading(true);
        client.read(endpoint, requestParams, options).then((body) => {
            if (active) {
                setResult(pageResponse(body, count));
                setLoading(false);
            }
        }).catch((reason) => {
            if (active) {
                setError(reason);
                setLoading(false);
            }
        });
        return () => { active = false; };
    }, [client, endpoint, page, requestKey, response, skipRead, unpaged]);

    const knownTotal = count ?? result?.total;
    const total = knownTotal ?? 0;
    const rows = mapRows(result?.rows ?? []);
    const pager = pagerState(total, page);
    const tableColumns = columns ?? tab.columns ?? columnsFor(subject, tab.key) ?? [];
    const label = tab.label ?? 'Records';

    return (
        <Panel
            id={id}
            labelledBy={labelledBy}
            headLeft={label}
            headRight={recordText(total)}
        >
            {error ? <p role="alert">This list could not be loaded.</p> : null}
            {loading ? <p role="status">Loading {label.toLowerCase()}...</p> : null}
            {!loading && !error && knownTotal === 0 ? (
                <EmptyState
                    title={emptyTitle ?? `No ${label.toLowerCase()}`}
                    body={emptyBody}
                />
            ) : null}
            {!loading && !error && total > 0 && result ? (
                <>
                    <DataTable
                        columns={tableColumns}
                        rows={rows}
                        context={{ coin: requestParams.COIN, legacyBase, list: tab.key, meta: result.meta }}
                    />
                    {!unpaged ? <Pager state={pager} onPage={setPage} /> : null}
                </>
            ) : null}
        </Panel>
    );
}

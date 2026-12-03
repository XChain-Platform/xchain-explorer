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
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
} from 'lucide-react';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';

import { apiClient } from '../api/client.js';
import { DataTable } from '../parts/DataTable.jsx';
import { Panel } from '../parts/Panel.jsx';
import { int } from '../parts/format.js';
import { columnsFor } from './columns.js';
import { listQuery, pagerState } from './listPaging.js';
import { countFromResponse, rowsFromResponse } from './useTabCounts.js';
import styles from './listTab.module.css';

function tabParams(tab, params) {
    return typeof tab.params === 'function' ? tab.params(params) : { ...params, ...tab.params };
}

function resultText(count) {
    return `${int(count)} ${count === 1 ? 'result' : 'results'}`;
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

function PageButton({ label, disabled, icon, onClick }) {
    return (
        <Button
            variant="secondary"
            size="sm"
            className={styles.pageButton}
            icon={icon}
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
        />
    );
}

function PagingBar({ state, total, onPage }) {
    return (
        <div className={styles.pagingBar}>
            <span className={styles.pagingEmpty} aria-hidden="true" />
            {state ? (
                <nav className={styles.pager} aria-label="List pages">
                    <span className={styles.pagerButtons}>
                        <PageButton
                            label="First"
                            disabled={!state.hasPrev}
                            icon={<ChevronsLeft size={18} />}
                            onClick={() => onPage(1)}
                        />
                        <PageButton
                            label="Previous"
                            disabled={!state.hasPrev}
                            icon={<ChevronLeft size={18} />}
                            onClick={() => onPage(state.page - 1)}
                        />
                    </span>
                    <span className={styles.pageText} aria-current="page">
                        Page {state.page} of {state.pages}
                    </span>
                    <span className={styles.pagerButtons}>
                        <PageButton
                            label="Next"
                            disabled={!state.hasNext}
                            icon={<ChevronRight size={18} />}
                            onClick={() => onPage(state.page + 1)}
                        />
                        <PageButton
                            label="Last"
                            disabled={!state.hasNext}
                            icon={<ChevronsRight size={18} />}
                            onClick={() => onPage(state.pages)}
                        />
                    </span>
                </nav>
            ) : null}
            <span className={styles.results}>{resultText(total)}</span>
        </div>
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
    const panelTop = useRef(null);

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
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };

    return (
        <Panel id={id} labelledBy={labelledBy}>
            <span ref={panelTop} className={styles.panelTop} aria-hidden="true" />
            {error ? <p role="alert">This list could not be loaded.</p> : null}
            {loading && !result ? <p role="status">Loading {label.toLowerCase()}...</p> : null}
            {!loading && !error && knownTotal === 0 ? (
                <EmptyState
                    title={emptyTitle ?? `No ${label.toLowerCase()}`}
                    body={emptyBody}
                />
            ) : null}
            {!error && total > 0 && result ? (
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
                            context={{
                                coin: requestParams.COIN,
                                legacyBase,
                                list: tab.key,
                                meta: result.meta,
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

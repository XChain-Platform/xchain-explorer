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
import { keysetCursor, keysetKey } from './keysetLists.js';
import { listPageSize, pageCount, pageStep, pagerState } from './listPaging.js';
import { usePreference } from '../shell/preferences.js';
import { pageParams, readUrlParam, urlPage, useUrlState, writeUrlParams } from '../shell/urlState.js';
import {
    listTabRequest,
    listTabRequestKey,
    readListTabPage,
} from './listPrefetch.js';
import { PagingBar } from './PagingBar.jsx';
import { countFromResponse, rowsFromResponse } from './useTabCounts.js';
import styles from './listTab.module.css';

// The tab page the URL names, and the key of its top row when it was deep in a
// keyset list, as the shown page a read of it is bounded by.
function pageFromUrl(keyField, size) {
    const page = urlPage(window, size);
    const raw = readUrlParam('at');
    const numeric = Number(raw);
    let key = Number.isSafeInteger(numeric) && numeric >= 0 ? numeric : null;
    if (Array.isArray(keyField) && typeof raw === 'string') {
        try {
            const values = JSON.parse(raw);
            if (Array.isArray(values) && values.length === keyField.length) key = raw;
        } catch {
            key = null;
        }
    }
    const valid = typeof key === 'string' || (Number.isSafeInteger(key) && key >= 0);
    const anchor = keyField && page > 1 && valid
        ? { page, keys: [key] }
        : null;
    return { page, anchor };
}

function clearUrlPage() {
    writeUrlParams({ ...pageParams(1), at: null });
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
    prefetch = null,
    extraRows = [],
    extraMore = null,
    extraOnlyTitle = null,
}) {
    const endpoint = tab.endpoint;
    const hasLocalRows = Array.isArray(localRows);
    const unpaged = tab.unpaged === true || hasLocalRows;
    const responseRows = response === null ? [] : rowsFromResponse(response);
    const responseTotal = response === null ? null : (count ?? countFromResponse(response));
    const responseComplete = response !== null
        && (unpaged || responseRows.length >= Number(responseTotal ?? responseRows.length));
    const keyField = endpoint ? keysetKey(endpoint) : null;
    // A rows change re-reads the tab (its request carries the limit) from page 1.
    const rowsPerPage = usePreference('rows');
    const size = listPageSize(rowsPerPage);
    const [page, setPage] = useState(() => (unpaged || responseComplete ? 1 : urlPage(window, size)));
    const requestShape = listTabRequest(tab, params, record, page);
    const firstRequest = listTabRequest(tab, params, record, 1);
    const requestKey = JSON.stringify([firstRequest.requestParams, firstRequest.options]);
    const skipRead = count === 0 || hasLocalRows;
    const [result, setResult] = useState(() => (
        !hasLocalRows && responseComplete ? pageResponse(response, count, tab.mapResponse) : null
    ));
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(!responseComplete && !skipRead);
    const panelTop = useRef(null);
    // The page last shown: its total serves a page past the top 100,000 rows,
    // and its row keys bound a keyset step into the middle of a long list.
    const shownTotal = useRef(null);
    const shownPage = useRef(null);
    // Set by a pager click, so the page it lands on adds one history entry.
    const turned = useRef(false);
    const paged = !unpaged && !responseComplete;

    useEffect(() => {
        const opening = !hasLocalRows && responseComplete
            ? pageResponse(response, count, tab.mapResponse) : null;
        const named = paged ? pageFromUrl(keyField, size) : { page: 1, anchor: null };
        if (paged && named.page === 1) clearUrlPage();
        shownTotal.current = opening?.total ?? null;
        shownPage.current = opening ? { page: 1, rows: opening.rows } : named.anchor;
        setPage(named.page);
        setResult(opening);
        setError(null);
        setLoading(!responseComplete && !skipRead);
    }, [endpoint, hasLocalRows, requestKey, response, responseComplete, skipRead, tab.mapResponse]);

    // Back and Forward between this tab's pages restore the page the URL names.
    useUrlState(() => {
        if (!paged) return;
        const named = pageFromUrl(keyField, size);
        if (named.page === 1) clearUrlPage();
        if (named.page === shownPage.current?.page) return;
        if (named.anchor) shownPage.current = named.anchor;
        turned.current = false;
        setPage(named.page);
    });

    useEffect(() => {
        if (responseComplete || skipRead || !endpoint) return undefined;
        const total = count ?? shownTotal.current;
        const step = pageStep(page, shownPage.current?.page, total, size, keyField !== null);
        if (step !== page) {
            setPage(step);
            return undefined;
        }
        const anchor = shownPage.current;
        const keyAt = keyField && anchor
            ? (position) => anchor.keys?.[position - (anchor.page - 1) * size]
                ?? keysetCursor(endpoint, anchor.rows?.[position - (anchor.page - 1) * size])
            : undefined;
        let active = true;
        const prefetched = page === 1
            ? prefetch?.take(listTabRequestKey(requestShape))
            : null;
        setLoading(true);
        let request = prefetched;
        if (!request) {
            try {
                request = Promise.resolve(readListTabPage(
                    (...args) => client.read(...args),
                    tab,
                    params,
                    record,
                    page,
                    total,
                    keyAt,
                ));
            } catch (reason) {
                request = Promise.reject(reason);
            }
        }
        request.then((body) => {
            if (active) {
                // A typed or stale URL: page 1 for a middle with no key to read
                // it by, the last page for one past the end.
                if ((body?.unreachable || body?.pastEnd) && page > 1) {
                    shownTotal.current = body.total ?? shownTotal.current;
                    shownPage.current = null;
                    const last = Math.min(page - 1, pageCount(shownTotal.current ?? 0, size));
                    setPage(body.pastEnd ? Math.max(1, last) : 1);
                    return;
                }
                const loaded = pageResponse(body, count, tab.mapResponse);
                shownTotal.current = loaded.total;
                shownPage.current = { page, rows: loaded.rows,
                    keys: loaded.rows.map((row) => keysetCursor(endpoint, row)) };
                if (paged) {
                    const top = page > 1 && keyField ? keysetCursor(endpoint, loaded.rows[0]) : null;
                    writeUrlParams({ ...pageParams(page, size), at: top }, { push: turned.current });
                    turned.current = false;
                }
                setResult(loaded);
                setLoading(false);
            }
        }).catch((reason) => {
            if (active) {
                setError(reason);
                setLoading(false);
            }
        });
        return () => { active = false; };
    }, [client, endpoint, page, prefetch, requestKey, responseComplete, skipRead, tab.mapResponse, unpaged]);

    const displayedResult = hasLocalRows
        ? { meta: {}, rows: localRows, total: localRows.length }
        : result;
    const knownTotal = hasLocalRows ? localRows.length : count ?? displayedResult?.total;
    const total = knownTotal ?? 0;
    const rows = [
        ...(page === 1 ? extraRows : []),
        ...mapRows(displayedResult?.rows ?? [], { page }),
    ];
    const hasExtraRows = page === 1 && extraRows.length > 0;
    const hasRows = rows.length > 0;
    const showList = (total > 0 && displayedResult) || (hasExtraRows && hasRows);
    const pager = pagerState(total, page, rowsPerPage, keyField !== null);
    const tableColumns = columns ?? tab.columns ?? columnsFor(subject, tab.key) ?? [];
    const label = tab.label ?? 'Records';
    const turnPage = (nextPage) => {
        turned.current = true;
        setPage(nextPage);
    };
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        turnPage(nextPage);
    };

    return (
        <Panel id={id} labelledBy={labelledBy} className={styles.listPanel}>
            <span ref={panelTop} className={styles.panelTop} aria-hidden="true" />
            {error ? <p role="alert">This list could not be loaded.</p> : null}
            {loading && !displayedResult ? <p role="status">Loading {label.toLowerCase()}...</p> : null}
            {!loading && !error && knownTotal === 0 && !hasExtraRows ? (
                <EmptyState
                    title={emptyTitle ?? `No ${label.toLowerCase()}`}
                    body={emptyBody}
                />
            ) : null}
            {!error && hasExtraRows && total === 0 && extraOnlyTitle ? (
                <p className={styles.extraOnlyTitle}>{extraOnlyTitle}</p>
            ) : null}
            {!error && showList ? (
                <>
                    {total > 0 ? (
                        <PagingBar
                            state={unpaged ? null : pager}
                            total={total}
                            onPage={turnPage}
                        />
                    ) : null}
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
                                meta: displayedResult?.meta ?? {},
                            }}
                        />
                    </div>
                    {page === 1 && extraMore?.count > 0 ? (
                        <p className={styles.extraMore}>
                            <a href={extraMore.href}>and {extraMore.count} more waiting</a>
                        </p>
                    ) : null}
                    {total > 0 ? (
                        <PagingBar
                            state={unpaged ? null : pager}
                            total={total}
                            onPage={selectBottomPage}
                        />
                    ) : null}
                </>
            ) : null}
        </Panel>
    );
}
